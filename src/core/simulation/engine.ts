import {
  DOCK_DISTANCE,
  FOG_COLS,
  FOG_ROWS,
  LANDMARK_DISCOVER_DISTANCE,
  PORT_DISCOVER_DISTANCE,
  SHIP_CLASSES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  createInitialLandmarks,
  createInitialPorts,
} from '../data/worldData';
import type {
  GameState,
  LogEntry,
  Ship,
  SpeedMultiplier,
  Vec2,
  WindFieldSample,
} from '../types';
import {
  distance,
  findNearestWaterPoint,
  isPointOnLand,
  normalizeAngle,
} from './geometry';

export const DAYS_PER_REAL_SECOND = 0.42;
export const WATER_PRICE = 6;
export const FOOD_PRICE = 9;
export const SAILOR_HIRE_PRICE = 24;
export const REPAIR_PRICE_PER_HP = 8;

export interface SteerInput {
  turn: number; // -1 left, 0 straight, 1 right
  forward: boolean;
}

export function revealFogAround(
  fogGrid: number[],
  pos: Vec2,
  radiusWorld: number
): number[] {
  const cellW = WORLD_WIDTH / FOG_COLS;
  const cellH = WORLD_HEIGHT / FOG_ROWS;
  const minCol = Math.max(0, Math.floor((pos.x - radiusWorld) / cellW));
  const maxCol = Math.min(FOG_COLS - 1, Math.ceil((pos.x + radiusWorld) / cellW));
  const minRow = Math.max(0, Math.floor((pos.y - radiusWorld) / cellH));
  const maxRow = Math.min(FOG_ROWS - 1, Math.ceil((pos.y + radiusWorld) / cellH));

  let changed = false;
  const rSq = radiusWorld * radiusWorld;

  for (let r = minRow; r <= maxRow; r++) {
    const cy = (r + 0.5) * cellH;
    for (let c = minCol; c <= maxCol; c++) {
      const idx = r * FOG_COLS + c;
      if (fogGrid[idx] === 1) continue;
      const cx = (c + 0.5) * cellW;
      const dx = cx - pos.x;
      const dy = cy - pos.y;
      if (dx * dx + dy * dy <= rSq) {
        if (!changed) {
          fogGrid = fogGrid.slice();
          changed = true;
        }
        fogGrid[idx] = 1;
      }
    }
  }
  return fogGrid;
}

export function getExploredPercentage(state: GameState): number {
  let revealed = 0;
  for (let i = 0; i < state.fogGrid.length; i++) {
    if (state.fogGrid[i] === 1) revealed++;
  }
  return Math.round((revealed / state.fogGrid.length) * 1000) / 10;
}

/**
 * Sample regional wind vector at a world coordinate and day.
 * Northern trade belt blows East-Southeast; southern return belt blows West-Northwest.
 */
export function sampleWind(pos: Vec2, day: number): WindFieldSample {
  const seasonalDrift = Math.sin(day * 0.08) * 0.28;

  // Inner Sea (West)
  if (pos.x < 900) {
    return {
      angle: normalizeAngle(0.35 + seasonalDrift * 1.4),
      strength: 0.72 + Math.sin(day * 0.13) * 0.16,
    };
  }

  // Northern Trade Winds corridor (blows eastward toward Spice Reefs)
  if (pos.y < WORLD_HEIGHT * 0.52) {
    return {
      angle: normalizeAngle(0.18 + seasonalDrift * 0.6),
      strength: 1.15 + Math.cos(day * 0.1) * 0.18,
    };
  }

  // Southern Return Trade Belt (blows westward back toward Inner Sea)
  return {
    angle: normalizeAngle(Math.PI - 0.22 + seasonalDrift * 0.6),
    strength: 1.1 + Math.sin(day * 0.11) * 0.18,
  };
}

export function getFleetTotalSupplies(ships: Ship[]): {
  water: number;
  food: number;
  crew: number;
  dailyWaterUse: number;
  dailyFoodUse: number;
  daysRemaining: number;
} {
  let water = 0;
  let food = 0;
  let crew = 0;
  let dailyWaterUse = 0;
  let dailyFoodUse = 0;

  for (const s of ships) {
    water += s.water;
    food += s.food;
    crew += s.crew;
    const rate = Math.max(0.4, s.crew / 10);
    dailyWaterUse += rate;
    dailyFoodUse += rate;
  }

  const waterDays = dailyWaterUse > 0 ? water / dailyWaterUse : 99;
  const foodDays = dailyFoodUse > 0 ? food / dailyFoodUse : 99;

  return {
    water: Math.round(water * 10) / 10,
    food: Math.round(food * 10) / 10,
    crew,
    dailyWaterUse: Math.round(dailyWaterUse * 10) / 10,
    dailyFoodUse: Math.round(dailyFoodUse * 10) / 10,
    daysRemaining: Math.floor(Math.min(waterDays, foodDays)),
  };
}

export function calculateFleetSpeed(
  state: GameState,
  heading: number,
  wind: WindFieldSample
): number {
  if (state.fleet.ships.length === 0) return 0;

  let slowest = Infinity;
  const alignment = Math.cos(heading - wind.angle); // 1 = tailwind, -1 = headwind

  for (const ship of state.fleet.ships) {
    const cls = SHIP_CLASSES[ship.classId] ?? SHIP_CLASSES.caravel;
    const captain = state.fleet.officers.find((o) => o.id === ship.captainId);
    const navBonus = captain ? 1 + (captain.navigation / 100) * 0.18 : 0.85;
    const crewRatio = Math.min(1, ship.crew / Math.max(1, ship.minCrew));
    const crewFactor = 0.35 + crewRatio * 0.65;
    const hpFactor = 0.55 + (ship.hp / Math.max(1, ship.maxHp)) * 0.45;

    let windFactor = 1.0;
    if (cls.sailType === 'lateen') {
      // Lateen sails handle headwind gracefully
      windFactor = 0.72 + ((alignment + 1) / 2) * 0.56 * wind.strength;
    } else if (cls.sailType === 'square') {
      // Square rigs fly downwind, sluggish upwind
      windFactor = 0.48 + ((alignment + 1) / 2) * 0.88 * wind.strength;
    } else {
      windFactor = 0.6 + ((alignment + 1) / 2) * 0.72 * wind.strength;
    }

    const shipSpeed = cls.baseSpeed * navBonus * crewFactor * hpFactor * windFactor;
    if (shipSpeed < slowest) slowest = shipSpeed;
  }

  return Math.max(14, Math.round(slowest * 10) / 10);
}

export function createInitialGameState(): GameState {
  const ports = createInitialPorts();
  const landmarks = createInitialLandmarks();
  const homePort = ports[0]; // Solaria
  const veronaPort = ports[1]; // Verona Bay
  const startPos = findNearestWaterPoint(homePort.pos, 32);

  let fogGrid = new Array<number>(FOG_COLS * FOG_ROWS).fill(0);
  fogGrid = revealFogAround(fogGrid, homePort.pos, 260);
  fogGrid = revealFogAround(fogGrid, veronaPort.pos, 190);

  const captainId = 'officer-marco';
  const flagship: Ship = {
    id: 'ship-1',
    name: '晨星號',
    classId: 'caravel',
    hp: 100,
    maxHp: 100,
    captainId,
    crew: 14,
    minCrew: 8,
    maxCrew: 26,
    water: 18,
    food: 18,
    cargoCapacity: 54,
    supplyCapacity: 36,
    crewCapacity: 20,
    cargo: [],
  };

  const wind = sampleWind(startPos, 1);

  return {
    version: 1,
    day: 1,
    dayProgress: 0,
    gold: 1800,
    fame: 10,
    speedMultiplier: 1,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    fogCols: FOG_COLS,
    fogRows: FOG_ROWS,
    fogGrid,
    fleet: {
      ships: [flagship],
      officers: [
        {
          id: captainId,
          name: '馬可・瓦倫蒂',
          role: 'captain',
          navigation: 56,
          commerce: 48,
          leadership: 54,
          wagePerMonth: 0,
        },
      ],
      pos: startPos,
      heading: 0.4,
      currentSpeed: 0,
      waypoint: null,
      morale: 92,
      dockedPortId: homePort.id,
      trail: [startPos],
    },
    ports,
    landmarks,
    windAngle: wind.angle,
    windStrength: wind.strength,
    logs: [
      {
        id: 'log-init',
        day: 1,
        type: 'info',
        text: '公元 1502 年春，你駕駛「晨星號」停泊於索拉里亞港。買齊特產與水糧，朝未知海域揚帆啟航吧！',
      },
    ],
    gameOver: false,
  };
}

export function setSpeedMultiplier(
  state: GameState,
  speedMultiplier: SpeedMultiplier
): GameState {
  return { ...state, speedMultiplier };
}

export function setWaypoint(state: GameState, target: Vec2): GameState {
  if (state.gameOver || state.fleet.dockedPortId) return state;
  return {
    ...state,
    fleet: {
      ...state.fleet,
      waypoint: {
        x: Math.max(16, Math.min(state.worldWidth - 16, target.x)),
        y: Math.max(16, Math.min(state.worldHeight - 16, target.y)),
      },
    },
  };
}

export function undock(state: GameState): GameState {
  if (!state.fleet.dockedPortId) return state;
  const port = state.ports.find((p) => p.id === state.fleet.dockedPortId);
  const spawn = port ? findNearestWaterPoint(port.pos, 34) : state.fleet.pos;
  return {
    ...state,
    speedMultiplier: state.speedMultiplier === 0 ? 1 : state.speedMultiplier,
    fleet: {
      ...state.fleet,
      pos: spawn,
      dockedPortId: null,
      waypoint: null,
      trail: [spawn],
    },
    logs: [
      {
        id: `undock-${state.day}-${Date.now()}`,
        day: state.day,
        type: 'info' as const,
        text: `艦隊起錨離開 ${port?.name ?? '港口'}，駛入大海。`,
      },
      ...state.logs,
    ].slice(0, 60),
  };
}

export function dockAtPort(state: GameState, portId: string): GameState {
  const port = state.ports.find((p) => p.id === portId);
  if (!port) return state;
  return {
    ...state,
    fleet: {
      ...state.fleet,
      dockedPortId: port.id,
      waypoint: null,
      currentSpeed: 0,
      morale: Math.min(100, state.fleet.morale + 6),
    },
    logs: [
      {
        id: `dock-${state.day}-${Date.now()}`,
        day: state.day,
        type: 'info' as const,
        text: `艦隊平安停泊於 ${port.name}。`,
      },
      ...state.logs,
    ].slice(0, 60),
  };
}

export function findNearbyDockablePort(state: GameState) {
  if (state.fleet.dockedPortId) return null;
  for (const port of state.ports) {
    if (distance(state.fleet.pos, port.pos) <= DOCK_DISTANCE) {
      return port;
    }
  }
  return null;
}

export function buySupply(
  state: GameState,
  shipId: string,
  supplyType: 'water' | 'food',
  amount: number
): { state: GameState; error?: string } {
  if (amount <= 0) return { state };
  const idx = state.fleet.ships.findIndex((s) => s.id === shipId);
  if (idx < 0) return { state, error: '找不到船隻' };

  const ship = state.fleet.ships[idx];
  const usedSupply = Math.ceil(ship.water + ship.food);
  const freeSupply = Math.max(0, ship.supplyCapacity - usedSupply);
  const actual = Math.min(amount, freeSupply);
  if (actual <= 0) return { state, error: '補給艙空間已滿' };

  const unitPrice = supplyType === 'water' ? WATER_PRICE : FOOD_PRICE;
  const cost = actual * unitPrice;
  if (state.gold < cost) return { state, error: '金幣不足' };

  const nextShips = state.fleet.ships.map((s, i) =>
    i === idx
      ? {
          ...s,
          water: supplyType === 'water' ? s.water + actual : s.water,
          food: supplyType === 'food' ? s.food + actual : s.food,
        }
      : s
  );

  return {
    state: {
      ...state,
      gold: state.gold - cost,
      fleet: { ...state.fleet, ships: nextShips },
    },
  };
}

export function hireCrew(
  state: GameState,
  shipId: string,
  count: number
): { state: GameState; error?: string } {
  if (count <= 0) return { state };
  const idx = state.fleet.ships.findIndex((s) => s.id === shipId);
  if (idx < 0) return { state, error: '找不到船隻' };

  const ship = state.fleet.ships[idx];
  const maxAllowed = Math.min(ship.maxCrew, ship.crewCapacity);
  const actual = Math.min(count, Math.max(0, maxAllowed - ship.crew));
  if (actual <= 0) return { state, error: '船員艙已達人數上限' };

  const cost = actual * SAILOR_HIRE_PRICE;
  if (state.gold < cost) return { state, error: '金幣不足' };

  const nextShips = state.fleet.ships.map((s, i) =>
    i === idx ? { ...s, crew: s.crew + actual } : s
  );

  return {
    state: {
      ...state,
      gold: state.gold - cost,
      fleet: { ...state.fleet, ships: nextShips },
    },
  };
}

export function repairShip(
  state: GameState,
  shipId: string
): { state: GameState; error?: string } {
  const idx = state.fleet.ships.findIndex((s) => s.id === shipId);
  if (idx < 0) return { state, error: '找不到船隻' };

  const ship = state.fleet.ships[idx];
  const missing = ship.maxHp - ship.hp;
  if (missing <= 0) return { state, error: '船體無需維修' };

  const cost = missing * REPAIR_PRICE_PER_HP;
  if (state.gold < cost) return { state, error: '金幣不足' };

  const nextShips = state.fleet.ships.map((s, i) =>
    i === idx ? { ...s, hp: s.maxHp } : s
  );

  return {
    state: {
      ...state,
      gold: state.gold - cost,
      fleet: { ...state.fleet, ships: nextShips },
    },
  };
}

export function restAtInn(state: GameState, days = 1): GameState {
  const restCost = days * 15;
  if (state.gold < restCost) return state;

  const nextPorts = state.ports.map((p) => ({
    ...p,
    market: p.market.map((m) => ({
      ...m,
      stock: Math.min(m.maxStock, m.stock + days * 2),
      priceModifier:
        m.priceModifier + (1.0 - m.priceModifier) * Math.min(1, days * 0.08),
    })),
  }));

  return {
    ...state,
    day: state.day + days,
    gold: state.gold - restCost,
    ports: nextPorts,
    fleet: {
      ...state.fleet,
      morale: Math.min(100, state.fleet.morale + days * 15),
    },
    logs: [
      {
        id: `rest-${state.day + days}-${Date.now()}`,
        day: state.day + days,
        type: 'info' as const,
        text: `在旅館休整了 ${days} 天，船員士氣恢復！`,
      },
      ...state.logs,
    ].slice(0, 60),
  };
}

function advanceDailyTick(state: GameState): GameState {
  const nextDay = state.day + 1;
  const newLogs: LogEntry[] = [];
  let morale = state.fleet.morale;
  let gameOver = state.gameOver;
  let gameOverReason = state.gameOverReason;

  const nextShips = state.fleet.ships.map((ship) => {
    const consume = Math.max(0.4, ship.crew / 10);
    let water = Math.max(0, ship.water - consume);
    let food = Math.max(0, ship.food - consume);
    let crew = ship.crew;
    let hp = ship.hp;

    if (water <= 0 || food <= 0) {
      morale = Math.max(0, morale - 12);
      const loss = Math.max(1, Math.floor(crew * 0.12));
      crew = Math.max(0, crew - loss);
      newLogs.push({
        id: `starve-${nextDay}-${ship.id}`,
        day: nextDay,
        type: 'warning',
        text: `${ship.name} ${water <= 0 ? '淡水' : '糧食'}耗盡！士氣大跌，損失 ${loss} 名水手。`,
      });
    } else if (water < consume * 3 || food < consume * 3) {
      newLogs.push({
        id: `lowsup-${nextDay}-${ship.id}`,
        day: nextDay,
        type: 'warning',
        text: `${ship.name} 補給告急，僅剩不到 3 天份，請儘速靠港！`,
      });
    } else {
      // Gentle morale drift during long sea voyages
      morale = Math.max(20, morale - 0.6);
    }

    // Mild open-ocean storm chance in outer seas
    if (state.fleet.pos.x > 1100 && Math.random() < 0.05) {
      const dmg = Math.floor(3 + Math.random() * 6);
      hp = Math.max(0, hp - dmg);
      morale = Math.max(0, morale - 4);
      newLogs.push({
        id: `storm-${nextDay}-${ship.id}`,
        day: nextDay,
        type: 'warning',
        text: `遭遇外海驟風浪，${ship.name} 船體受損 -${dmg} HP！`,
      });
    }

    return {
      ...ship,
      water: Math.round(water * 10) / 10,
      food: Math.round(food * 10) / 10,
      crew,
      hp,
    };
  });

  const flagship = nextShips[0];
  if (!flagship || flagship.hp <= 0) {
    gameOver = true;
    gameOverReason = '旗艦在風暴中沉沒，艦隊覆沒於未知海域。';
  } else if (flagship.crew <= 0) {
    gameOver = true;
    gameOverReason = '補給耗盡，旗艦已無力操帆，漂流於無盡大海之中。';
  }

  // Slowly restock ports & mean-revert prices
  const nextPorts = state.ports.map((p) => ({
    ...p,
    market: p.market.map((m) => ({
      ...m,
      stock: Math.min(m.maxStock, m.stock + 1),
      priceModifier: m.priceModifier + (1.0 - m.priceModifier) * 0.04,
    })),
  }));

  return {
    ...state,
    day: nextDay,
    ports: nextPorts,
    fleet: {
      ...state.fleet,
      ships: nextShips,
      morale: Math.round(morale),
    },
    logs: [...newLogs, ...state.logs].slice(0, 60),
    gameOver,
    gameOverReason,
  };
}

export function stepSimulation(
  state: GameState,
  dtSeconds: number,
  steerInput?: SteerInput
): GameState {
  if (
    state.gameOver ||
    state.fleet.dockedPortId !== null ||
    state.speedMultiplier === 0
  ) {
    return state;
  }

  const dtDays = Math.min(0.25, dtSeconds * DAYS_PER_REAL_SECOND * state.speedMultiplier);
  if (dtDays <= 0) return state;

  const wind = sampleWind(state.fleet.pos, state.day);
  let heading = state.fleet.heading;
  let waypoint = state.fleet.waypoint;
  let isMoving = false;

  // Manual keyboard steering overrides waypoint
  if (steerInput && (steerInput.turn !== 0 || steerInput.forward)) {
    waypoint = null;
    if (steerInput.turn !== 0) {
      heading = normalizeAngle(heading + steerInput.turn * dtSeconds * 2.4);
    }
    isMoving = steerInput.forward;
  } else if (waypoint) {
    const dx = waypoint.x - state.fleet.pos.x;
    const dy = waypoint.y - state.fleet.pos.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= 10) {
      waypoint = null;
      isMoving = false;
    } else {
      const targetAngle = Math.atan2(dy, dx);
      const diff = normalizeAngle(targetAngle - heading);
      const maxTurn = dtSeconds * 4.5 * Math.max(1, state.speedMultiplier * 0.6);
      heading =
        Math.abs(diff) <= maxTurn
          ? targetAngle
          : normalizeAngle(heading + Math.sign(diff) * maxTurn);
      isMoving = true;
    }
  }

  let speed = 0;
  let pos = state.fleet.pos;
  let trail = state.fleet.trail;

  if (isMoving) {
    speed = calculateFleetSpeed(state, heading, wind);
    const stepDist = speed * dtDays;
    const nextX = pos.x + Math.cos(heading) * stepDist;
    const nextY = pos.y + Math.sin(heading) * stepDist;

    if (!isPointOnLand({ x: nextX, y: nextY })) {
      pos = { x: nextX, y: nextY };
    } else if (!isPointOnLand({ x: nextX, y: pos.y })) {
      pos = { x: nextX, y: pos.y };
    } else if (!isPointOnLand({ x: pos.x, y: nextY })) {
      pos = { x: pos.x, y: nextY };
    } else {
      // Gently stop at coastline
      waypoint = null;
      speed = 0;
    }

    const lastTrail = trail[trail.length - 1];
    if (!lastTrail || distance(lastTrail, pos) >= 14) {
      trail = [...trail.slice(-79), pos];
    }
  }

  // Vision & Fog of War
  const captain = state.fleet.officers.find(
    (o) => o.id === state.fleet.ships[0]?.captainId
  );
  const visionRadius = 155 + (captain ? captain.navigation * 0.45 : 0);
  const fogGrid = revealFogAround(state.fogGrid, pos, visionRadius);

  // Discover ports & landmarks
  let gold = state.gold;
  let fame = state.fame;
  const newLogs: LogEntry[] = [];

  let portsChanged = false;
  const ports = state.ports.map((p) => {
    if (!p.discovered && distance(pos, p.pos) <= PORT_DISCOVER_DISTANCE) {
      portsChanged = true;
      fame += 45;
      newLogs.push({
        id: `disc-port-${p.id}-${state.day}`,
        day: state.day,
        type: 'discovery',
        text: `發現新港口「${p.name}」（${p.subtitle}）！獲得聲望 +45。`,
      });
      return { ...p, discovered: true };
    }
    return p;
  });

  let landmarksChanged = false;
  const landmarks = state.landmarks.map((lm) => {
    if (!lm.discovered && distance(pos, lm.pos) <= LANDMARK_DISCOVER_DISTANCE) {
      landmarksChanged = true;
      gold += lm.rewardGold;
      fame += lm.rewardFame;
      newLogs.push({
        id: `disc-lm-${lm.id}-${state.day}`,
        day: state.day,
        type: 'discovery',
        text: `發現未知奇觀「${lm.name}」！公會記錄賞金 +${lm.rewardGold} G、聲望 +${lm.rewardFame}。`,
      });
      return { ...lm, discovered: true };
    }
    return lm;
  });

  // Auto-dock if waypoint was near a port and we arrived
  let dockedPortId: string | null = null;
  if (waypoint) {
    for (const p of ports) {
      if (
        distance(waypoint, p.pos) <= DOCK_DISTANCE + 16 &&
        distance(pos, p.pos) <= DOCK_DISTANCE
      ) {
        dockedPortId = p.id;
        waypoint = null;
        speed = 0;
        newLogs.push({
          id: `autodock-${p.id}-${state.day}-${Date.now()}`,
          day: state.day,
          type: 'info',
          text: `抵達並停泊於 ${p.name}。`,
        });
        break;
      }
    }
  }

  let nextState: GameState = {
    ...state,
    gold,
    fame,
    fogGrid,
    ports: portsChanged ? ports : state.ports,
    landmarks: landmarksChanged ? landmarks : state.landmarks,
    windAngle: wind.angle,
    windStrength: wind.strength,
    dayProgress: state.dayProgress + dtDays,
    fleet: {
      ...state.fleet,
      pos,
      heading,
      currentSpeed: speed,
      waypoint,
      dockedPortId,
      trail,
      morale: dockedPortId
        ? Math.min(100, state.fleet.morale + 5)
        : state.fleet.morale,
    },
    logs: newLogs.length > 0 ? [...newLogs, ...state.logs].slice(0, 60) : state.logs,
  };

  while (nextState.dayProgress >= 1) {
    nextState = {
      ...nextState,
      dayProgress: nextState.dayProgress - 1,
    };
    nextState = advanceDailyTick(nextState);
    if (nextState.gameOver) break;
  }

  return nextState;
}
