import type { GameState, SaveSlotMeta } from '../types';
import { getExploredPercentage } from '../simulation/engine';

const STORAGE_PREFIX = 'sotu_save_v1_';
export const SAVE_SLOTS = ['slot-1', 'slot-2', 'slot-3'] as const;

export function saveGameToSlot(slotId: string, state: GameState): SaveSlotMeta {
  const port = state.ports.find((p) => p.id === state.fleet.dockedPortId);
  const meta: SaveSlotMeta = {
    slotId,
    savedAt: new Date().toISOString(),
    day: state.day,
    gold: state.gold,
    fame: state.fame,
    portName: port ? port.name : '海上航行中',
    exploredPct: getExploredPercentage(state),
  };

  const payload = JSON.stringify({ meta, state });
  localStorage.setItem(`${STORAGE_PREFIX}${slotId}`, payload);
  return meta;
}

export function loadGameFromSlot(slotId: string): GameState | null {
  const raw = localStorage.getItem(`${STORAGE_PREFIX}${slotId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { meta?: SaveSlotMeta; state?: GameState };
    if (parsed?.state && Array.isArray(parsed.state.fogGrid)) {
      return parsed.state;
    }
  } catch {
    return null;
  }
  return null;
}

export function listSaveSlots(): Record<string, SaveSlotMeta | null> {
  const result: Record<string, SaveSlotMeta | null> = {};
  for (const slotId of SAVE_SLOTS) {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${slotId}`);
    if (!raw) {
      result[slotId] = null;
      continue;
    }
    try {
      const parsed = JSON.parse(raw) as { meta?: SaveSlotMeta };
      result[slotId] = parsed?.meta ?? null;
    } catch {
      result[slotId] = null;
    }
  }
  return result;
}

export function exportSaveJson(state: GameState): string {
  return JSON.stringify(state, null, 2);
}

export function importSaveJson(jsonText: string): GameState | null {
  try {
    const parsed = JSON.parse(jsonText) as GameState;
    if (
      parsed &&
      typeof parsed.day === 'number' &&
      Array.isArray(parsed.fogGrid) &&
      parsed.fleet &&
      Array.isArray(parsed.ports)
    ) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}
