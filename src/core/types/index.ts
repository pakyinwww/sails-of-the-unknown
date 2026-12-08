export interface Vec2 {
  x: number;
  y: number;
}

export type RegionId = 'inner_sea' | 'trade_winds' | 'spice_reefs';

export type SailType = 'lateen' | 'square' | 'mixed';

export type PortFacilityId =
  | 'market'
  | 'tavern'
  | 'shipyard'
  | 'guild'
  | 'governor'
  | 'bank'
  | 'inn';

export interface Officer {
  id: string;
  name: string;
  role: 'captain' | 'mate';
  navigation: number; // 1-100: improves speed & reduces storm/supply loss
  commerce: number; // 1-100: improves buy/sell prices
  leadership: number; // 1-100: improves morale stability
  wagePerMonth: number;
}

export interface ShipClass {
  id: string;
  name: string;
  sailType: SailType;
  maxHp: number;
  baseSpeed: number; // world units per game day at neutral wind
  totalCapacity: number; // split between cargoCapacity + supplyCapacity + crewCapacity
  minCrew: number;
  maxCrew: number;
  price: number;
  description: string;
}

export interface CargoSlot {
  goodId: string;
  quantity: number;
  avgCost: number;
}

export interface Ship {
  id: string;
  name: string;
  classId: string;
  hp: number;
  maxHp: number;
  captainId: string | null;
  crew: number;
  minCrew: number;
  maxCrew: number;
  water: number; // units of water (1 unit feeds 10 sailors for 1 day)
  food: number; // units of food (1 unit feeds 10 sailors for 1 day)
  cargoCapacity: number;
  supplyCapacity: number;
  crewCapacity: number;
  cargo: CargoSlot[];
}

export interface Fleet {
  ships: Ship[];
  officers: Officer[];
  pos: Vec2;
  heading: number; // radians, 0 = East, PI/2 = South
  currentSpeed: number; // world units per day
  waypoint: Vec2 | null;
  morale: number; // 0-100
  dockedPortId: string | null;
  trail: Vec2[];
}

export interface GoodDef {
  id: string;
  name: string;
  category: 'staple' | 'craft' | 'luxury' | 'spice';
  basePrice: number;
  originRegions: RegionId[];
  description: string;
}

export interface PortMarketEntry {
  goodId: string;
  stock: number;
  maxStock: number;
  priceModifier: number; // dynamic 0.65 - 1.55
  isSpecialty: boolean;
}

export interface Port {
  id: string;
  name: string;
  subtitle: string;
  region: RegionId;
  pos: Vec2;
  discovered: boolean;
  commercialLevel: number;
  industrialLevel: number;
  facilities: PortFacilityId[];
  market: PortMarketEntry[];
  description: string;
}

export interface Landmark {
  id: string;
  name: string;
  pos: Vec2;
  discovered: boolean;
  rewardGold: number;
  rewardFame: number;
  description: string;
}

export interface Landmass {
  id: string;
  name: string;
  points: Vec2[];
}

export interface WindFieldSample {
  angle: number; // direction wind blows TOWARD (radians)
  strength: number; // 0.3 - 1.5
}

export interface LogEntry {
  id: string;
  day: number;
  text: string;
  type: 'info' | 'discovery' | 'trade' | 'warning';
}

export type SpeedMultiplier = 0 | 1 | 2 | 4;

export interface GameState {
  version: number;
  day: number;
  dayProgress: number; // 0..1 within current day
  gold: number;
  fame: number;
  speedMultiplier: SpeedMultiplier;
  worldWidth: number;
  worldHeight: number;
  fogCols: number;
  fogRows: number;
  fogGrid: number[]; // 0 = hidden, 1 = revealed
  fleet: Fleet;
  ports: Port[];
  landmarks: Landmark[];
  windAngle: number;
  windStrength: number;
  logs: LogEntry[];
  gameOver: boolean;
  gameOverReason?: string;
}

export interface SaveSlotMeta {
  slotId: string;
  savedAt: string;
  day: number;
  gold: number;
  fame: number;
  portName: string;
  exploredPct: number;
}
