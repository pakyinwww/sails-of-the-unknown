import { GOODS } from '../data/worldData';
import type { GameState, Port, RegionId, Ship } from '../types';

const REGION_SPREAD: Record<RegionId, Record<RegionId, number>> = {
  inner_sea: {
    inner_sea: 1.0,
    trade_winds: 1.72,
    spice_reefs: 2.55,
  },
  trade_winds: {
    inner_sea: 1.65,
    trade_winds: 1.0,
    spice_reefs: 1.78,
  },
  spice_reefs: {
    inner_sea: 2.4,
    trade_winds: 1.72,
    spice_reefs: 1.0,
  },
};

export function getUsedCargo(ship: Ship): number {
  return ship.cargo.reduce((sum, slot) => sum + slot.quantity, 0);
}

export function getFreeCargo(ship: Ship): number {
  return Math.max(0, ship.cargoCapacity - getUsedCargo(ship));
}

export function getFleetCommerceBonus(state: GameState): number {
  const officers = state.fleet.officers;
  if (officers.length === 0) return 0;
  const maxCommerce = Math.max(...officers.map((o) => o.commerce));
  // Up to ~12% better prices at 100 commerce
  return Math.min(0.12, (maxCommerce / 100) * 0.12);
}

export function getBuyPrice(
  state: GameState,
  port: Port,
  goodId: string
): number {
  const good = GOODS[goodId];
  const entry = port.market.find((m) => m.goodId === goodId);
  if (!good || !entry) return 0;

  const specialtyDiscount = entry.isSpecialty ? 0.82 : 1.1;
  const commerceBonus = getFleetCommerceBonus(state);
  const raw =
    good.basePrice *
    specialtyDiscount *
    entry.priceModifier *
    (1 - commerceBonus * 0.6);
  return Math.max(5, Math.round(raw));
}

export function getSellPrice(
  state: GameState,
  port: Port,
  goodId: string
): number {
  const good = GOODS[goodId];
  if (!good) return 0;

  const entry = port.market.find((m) => m.goodId === goodId);
  const isLocalSpecialty = entry?.isSpecialty ?? false;

  // Compute best regional demand multiplier based on good origin vs current port region
  let regionMult = 1.0;
  if (isLocalSpecialty) {
    regionMult = 0.72; // selling a port's own specialty back to it loses money
  } else {
    const multipliers = good.originRegions.map(
      (origin) => REGION_SPREAD[origin][port.region]
    );
    regionMult = Math.min(...multipliers);
    if (regionMult === 1.0) {
      // Same region but different port that doesn't produce it -> modest 18% spread
      regionMult = 1.18;
    }
  }

  const priceMod = entry ? entry.priceModifier : 1.0;
  const commerceBonus = getFleetCommerceBonus(state);
  const raw =
    good.basePrice * regionMult * priceMod * (1 + commerceBonus * 0.5);
  return Math.max(4, Math.round(raw));
}

export function buyGood(
  state: GameState,
  portId: string,
  shipId: string,
  goodId: string,
  quantity: number
): { state: GameState; error?: string } {
  if (quantity <= 0) return { state, error: '數量必須大於 0' };

  const portIdx = state.ports.findIndex((p) => p.id === portId);
  const shipIdx = state.fleet.ships.findIndex((s) => s.id === shipId);
  if (portIdx < 0 || shipIdx < 0) return { state, error: '找不到港口或船隻' };

  const port = state.ports[portIdx];
  const ship = state.fleet.ships[shipIdx];
  const entryIdx = port.market.findIndex((m) => m.goodId === goodId);
  if (entryIdx < 0) return { state, error: '此港不販售該商品' };

  const entry = port.market[entryIdx];
  const freeCargo = getFreeCargo(ship);
  const actualQty = Math.min(quantity, entry.stock, freeCargo);
  if (actualQty <= 0) {
    return {
      state,
      error: freeCargo <= 0 ? '貨艙空間不足' : '港口庫存不足',
    };
  }

  const unitPrice = getBuyPrice(state, port, goodId);
  const totalCost = unitPrice * actualQty;
  if (state.gold < totalCost) {
    return { state, error: '金幣不足' };
  }

  const nextMarket = port.market.map((m, idx) =>
    idx === entryIdx
      ? {
          ...m,
          stock: m.stock - actualQty,
          priceModifier: Math.min(1.5, m.priceModifier + actualQty * 0.008),
        }
      : m
  );

  const existingSlot = ship.cargo.find((c) => c.goodId === goodId);
  const nextCargo = existingSlot
    ? ship.cargo.map((c) => {
        if (c.goodId !== goodId) return c;
        const newQty = c.quantity + actualQty;
        const newAvg = Math.round(
          (c.avgCost * c.quantity + unitPrice * actualQty) / newQty
        );
        return { ...c, quantity: newQty, avgCost: newAvg };
      })
    : [...ship.cargo, { goodId, quantity: actualQty, avgCost: unitPrice }];

  const nextShips = state.fleet.ships.map((s, idx) =>
    idx === shipIdx ? { ...s, cargo: nextCargo } : s
  );
  const nextPorts = state.ports.map((p, idx) =>
    idx === portIdx ? { ...p, market: nextMarket } : p
  );

  const goodName = GOODS[goodId]?.name ?? goodId;
  return {
    state: {
      ...state,
      gold: state.gold - totalCost,
      ports: nextPorts,
      fleet: { ...state.fleet, ships: nextShips },
      logs: [
        {
          id: `buy-${state.day}-${Date.now()}-${Math.random()}`,
          day: state.day,
          type: 'trade' as const,
          text: `於 ${port.name} 購入 ${goodName} ×${actualQty}（花費 ${totalCost.toLocaleString()} G）`,
        },
        ...state.logs,
      ].slice(0, 60),
    },
  };
}

export function sellGood(
  state: GameState,
  portId: string,
  shipId: string,
  goodId: string,
  quantity: number
): { state: GameState; profit: number; error?: string } {
  if (quantity <= 0) return { state, profit: 0, error: '數量必須大於 0' };

  const portIdx = state.ports.findIndex((p) => p.id === portId);
  const shipIdx = state.fleet.ships.findIndex((s) => s.id === shipId);
  if (portIdx < 0 || shipIdx < 0)
    return { state, profit: 0, error: '找不到港口或船隻' };

  const port = state.ports[portIdx];
  const ship = state.fleet.ships[shipIdx];
  const slot = ship.cargo.find((c) => c.goodId === goodId);
  if (!slot || slot.quantity <= 0)
    return { state, profit: 0, error: '船艙內沒有該商品' };

  const actualQty = Math.min(quantity, slot.quantity);
  const unitPrice = getSellPrice(state, port, goodId);
  const revenue = unitPrice * actualQty;
  const profit = (unitPrice - slot.avgCost) * actualQty;

  const nextCargo = ship.cargo
    .map((c) =>
      c.goodId === goodId ? { ...c, quantity: c.quantity - actualQty } : c
    )
    .filter((c) => c.quantity > 0);

  const entryIdx = port.market.findIndex((m) => m.goodId === goodId);
  const nextMarket =
    entryIdx >= 0
      ? port.market.map((m, idx) =>
          idx === entryIdx
            ? {
                ...m,
                stock: Math.min(m.maxStock, m.stock + actualQty),
                priceModifier: Math.max(
                  0.68,
                  m.priceModifier - actualQty * 0.006
                ),
              }
            : m
        )
      : port.market;

  const nextShips = state.fleet.ships.map((s, idx) =>
    idx === shipIdx ? { ...s, cargo: nextCargo } : s
  );
  const nextPorts = state.ports.map((p, idx) =>
    idx === portIdx ? { ...p, market: nextMarket } : p
  );

  const goodName = GOODS[goodId]?.name ?? goodId;
  const profitLabel = profit >= 0 ? `+${profit.toLocaleString()}` : `${profit.toLocaleString()}`;
  const fameGain = profit > 0 ? Math.max(1, Math.floor(profit / 180)) : 0;

  return {
    profit,
    state: {
      ...state,
      gold: state.gold + revenue,
      fame: state.fame + fameGain,
      ports: nextPorts,
      fleet: { ...state.fleet, ships: nextShips },
      logs: [
        {
          id: `sell-${state.day}-${Date.now()}-${Math.random()}`,
          day: state.day,
          type: 'trade' as const,
          text: `於 ${port.name} 售出 ${goodName} ×${actualQty}（收入 ${revenue.toLocaleString()} G，淨利 ${profitLabel} G）`,
        },
        ...state.logs,
      ].slice(0, 60),
    },
  };
}
