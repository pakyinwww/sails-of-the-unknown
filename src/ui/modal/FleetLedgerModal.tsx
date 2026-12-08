import { X } from 'lucide-react';
import { GOODS, REGION_META, SHIP_CLASSES } from '../../core/data/worldData';
import { getUsedCargo } from '../../core/simulation/economy';
import type { GameState } from '../../core/types';

interface FleetLedgerModalProps {
  state: GameState;
  onClose: () => void;
}

export function FleetLedgerModal({ state, onClose }: FleetLedgerModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#181009]/55 p-4 backdrop-blur-[2px]">
      <div className="parchment-panel flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-[#6b4c2a]/40 bg-[#e6d1a5] px-5 py-3">
          <h2 className="text-lg font-bold text-[#2b1d12]">艦隊編制與航海圖鑑</h2>
          <button
            onClick={onClose}
            className="rounded p-1 text-[#4c341c] hover:bg-[#6b4c2a]/15 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* Fleet Roster */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#2b1d12]">
              艦隊船隻（{state.fleet.ships.length} 艘）
            </h3>
            {state.fleet.ships.map((ship) => {
              const cls = SHIP_CLASSES[ship.classId];
              const captain = state.fleet.officers.find(
                (o) => o.id === ship.captainId
              );
              return (
                <div
                  key={ship.id}
                  className="parchment-card space-y-2 rounded-lg p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-bold">{ship.name}</span>
                      <span className="ml-2 text-[#6b4c2a]">
                        {cls?.name ?? ship.classId}
                      </span>
                    </div>
                    <span className="rounded bg-[#6b4c2a]/15 px-2 py-0.5 font-semibold">
                      船長：{captain ? captain.name : '未指派'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>耐久：{ship.hp}/{ship.maxHp}</div>
                    <div>水手：{ship.crew}/{ship.maxCrew}</div>
                    <div>
                      貨艙：{getUsedCargo(ship)}/{ship.cargoCapacity}
                    </div>
                    <div>
                      水/糧：{ship.water} / {ship.food}
                    </div>
                  </div>
                  {ship.cargo.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-[#6b4c2a]/20 pt-2">
                      {ship.cargo.map((c) => (
                        <span
                          key={c.goodId}
                          className="rounded bg-[#efe0be] px-2 py-0.5 font-semibold"
                        >
                          {GOODS[c.goodId]?.name ?? c.goodId} ×{c.quantity}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* Discovered Ports */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-[#2b1d12]">
              已知港口（{state.ports.filter((p) => p.discovered).length} /{' '}
              {state.ports.length}）
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {state.ports
                .filter((p) => p.discovered)
                .map((p) => (
                  <div key={p.id} className="parchment-card rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{p.name}</span>
                      <span className="text-[11px] text-[#6b4c2a]">
                        {REGION_META[p.region].name}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#5e4429]">
                      特產：
                      {p.market
                        .map((m) => GOODS[m.goodId]?.name ?? m.goodId)
                        .join('、')}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
