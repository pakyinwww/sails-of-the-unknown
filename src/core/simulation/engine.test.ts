import { describe, expect, it } from 'vitest';
import { buyGood, getBuyPrice, getSellPrice, sellGood } from './economy';
import {
  calculateFleetSpeed,
  createInitialGameState,
  getExploredPercentage,
  setWaypoint,
  stepSimulation,
  undock,
} from './engine';

describe('Sails of the Unknown Core Simulation', () => {
  it('initializes at Solaria with flagship and starting fog revealed', () => {
    const state = createInitialGameState();
    expect(state.fleet.dockedPortId).toBe('solaria');
    expect(state.fleet.ships).toHaveLength(1);
    expect(state.fleet.ships[0].name).toBe('晨星號');
    expect(getExploredPercentage(state)).toBeGreaterThan(2);
  });

  it('calculates higher speed with tailwind than headwind', () => {
    const state = createInitialGameState();
    const tailwind = calculateFleetSpeed(state, 0, { angle: 0, strength: 1.2 });
    const headwind = calculateFleetSpeed(state, Math.PI, {
      angle: 0,
      strength: 1.2,
    });
    expect(tailwind).toBeGreaterThan(headwind);
  });

  it('yields strong profit selling Spice Reef goods in Inner Sea', () => {
    const state = createInitialGameState();
    const cinnamonPort = state.ports.find((p) => p.id === 'cinnamon_atoll')!;
    const solaria = state.ports.find((p) => p.id === 'solaria')!;

    const buyAtOrigin = getBuyPrice(state, cinnamonPort, 'cinnamon');
    const sellAtHome = getSellPrice(state, solaria, 'cinnamon');
    expect(sellAtHome).toBeGreaterThan(buyAtOrigin * 2);

    const bought = buyGood(state, cinnamonPort.id, 'ship-1', 'cinnamon', 5);
    expect(bought.error).toBeUndefined();
    const sold = sellGood(bought.state, solaria.id, 'ship-1', 'cinnamon', 5);
    expect(sold.error).toBeUndefined();
    expect(sold.profit).toBeGreaterThan(1000);
  });

  it('sails toward waypoint, consumes daily supplies, and reveals fog', () => {
    let state = undock(createInitialGameState());
    const startExplored = getExploredPercentage(state);
    const startWater = state.fleet.ships[0].water;

    state = setWaypoint(state, { x: 920, y: 675 });
    for (let i = 0; i < 40; i++) {
      state = stepSimulation(state, 0.25);
    }

    expect(state.day).toBeGreaterThan(1);
    expect(state.fleet.ships[0].water).toBeLessThan(startWater);
    expect(getExploredPercentage(state)).toBeGreaterThan(startExplored);
  });
});
