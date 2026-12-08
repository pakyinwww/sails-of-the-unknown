import {
  Anchor,
  BookOpen,
  Coins,
  Compass,
  Crosshair,
  Droplets,
  FastForward,
  Map as MapIcon,
  Pause,
  Play,
  Shield,
  Users,
  Utensils,
  Wind,
} from 'lucide-react';
import {
  findNearbyDockablePort,
  getExploredPercentage,
  getFleetTotalSupplies,
} from '../../core/simulation/engine';
import type { GameState, SpeedMultiplier } from '../../core/types';

interface SailingHudProps {
  state: GameState;
  onSetSpeed: (speed: SpeedMultiplier) => void;
  onCenterFleet: () => void;
  onOpenLedger: () => void;
  onDockPort: (portId: string) => void;
}

function getWindCardinal(rad: number): string {
  const dirs = ['東', '東南', '南', '西南', '西', '西北', '北', '東北'];
  const norm = ((rad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const idx = Math.round(norm / (Math.PI / 4)) % 8;
  return dirs[idx];
}

export function SailingHud({
  state,
  onSetSpeed,
  onCenterFleet,
  onOpenLedger,
  onDockPort,
}: SailingHudProps) {
  const exploredPct = getExploredPercentage(state);
  const supplies = getFleetTotalSupplies(state.fleet.ships);
  const flagship = state.fleet.ships[0];
  const nearbyPort = findNearbyDockablePort(state);
  const isDocked = state.fleet.dockedPortId !== null;
  const lowSupply = supplies.daysRemaining <= 3;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        {/* Left: Core Resource Ribbon */}
        <div className="parchment-panel pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg px-3.5 py-2 text-sm">
          <div className="flex items-center gap-1.5 border-r border-[#6b4c2a]/30 pr-3">
            <span className="font-display text-xs tracking-wider text-[#6b4c2a]">
              DAY
            </span>
            <span className="text-base font-bold text-[#2b1d12]">
              第 {state.day} 日
            </span>
          </div>

          <div className="flex items-center gap-1.5 border-r border-[#6b4c2a]/30 pr-3">
            <Coins className="h-4 w-4 text-[#9a6b19]" />
            <span className="font-bold text-[#2b1d12]">
              {state.gold.toLocaleString()} G
            </span>
          </div>

          <div className="flex items-center gap-1.5 border-r border-[#6b4c2a]/30 pr-3">
            <Compass className="h-4 w-4 text-[#7c3d22]" />
            <span className="font-semibold">聲望 {state.fame}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <MapIcon className="h-4 w-4 text-[#3e6454]" />
            <span className="font-semibold">海圖 {exploredPct.toFixed(1)}%</span>
          </div>
        </div>

        {/* Center/Right: Time Speed + Wind Dial */}
        <div className="flex flex-wrap items-center gap-2.5">
          {!isDocked && (
            <div className="parchment-panel pointer-events-auto flex items-center gap-1 rounded-lg p-1">
              {([0, 1, 2, 4] as SpeedMultiplier[]).map((spd) => {
                const active = state.speedMultiplier === spd;
                return (
                  <button
                    key={spd}
                    onClick={() => onSetSpeed(spd)}
                    className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#6b4c2a] text-[#fbf3df]'
                        : 'text-[#4c341c] hover:bg-[#6b4c2a]/15'
                    }`}
                    title={spd === 0 ? '暫停 (Space)' : `${spd} 倍速`}
                  >
                    {spd === 0 ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : spd === 1 ? (
                      <Play className="h-3.5 w-3.5" />
                    ) : (
                      <FastForward className="h-3.5 w-3.5" />
                    )}
                    {spd === 0 ? '暫停' : `${spd}x`}
                  </button>
                );
              })}
            </div>
          )}

          {/* Wind Compass Widget */}
          <div className="parchment-panel pointer-events-auto flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs">
            <div className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#6b4c2a]/60 bg-[#f9f1dc]">
              <div
                style={{
                  transform: `rotate(${(state.windAngle * 180) / Math.PI}deg)`,
                }}
                className="transition-transform duration-300"
              >
                <span className="block text-sm font-bold leading-none text-[#3d6b73]">
                  ➜
                </span>
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 font-bold text-[#2b1d12]">
                <Wind className="h-3.5 w-3.5 text-[#3d6b73]" />
                往{getWindCardinal(state.windAngle)}風
              </div>
              <div className="text-[11px] text-[#5e4326]">
                航速 {(state.fleet.currentSpeed / 6).toFixed(1)} kt
              </div>
            </div>
          </div>

          <button
            onClick={onCenterFleet}
            className="parchment-panel pointer-events-auto flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold text-[#3b2816] hover:bg-[#ead8b3] cursor-pointer"
            title="視角置中於艦隊"
          >
            <Crosshair className="h-4 w-4" />
            定位
          </button>

          <button
            onClick={onOpenLedger}
            className="parchment-panel pointer-events-auto flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold text-[#3b2816] hover:bg-[#ead8b3] cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
            艦隊與圖鑑
          </button>
        </div>
      </div>

      {/* Bottom Area: Captain's Log + Fleet Supply Strip */}
      {!isDocked && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {/* Captain's Log */}
          <div className="parchment-panel pointer-events-auto w-full max-w-md rounded-lg p-2.5">
            <div className="mb-1 flex items-center justify-between border-b border-[#6b4c2a]/25 pb-1 text-[11px] font-bold tracking-wide text-[#6b4c2a]">
              <span>航海日誌</span>
              <span className="font-normal">左鍵設航點 · 右鍵拖曳 · 滾輪縮放 · WASD 操舵</span>
            </div>
            <div className="max-h-24 space-y-1 overflow-y-auto pr-1 text-xs leading-relaxed">
              {state.logs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className={
                    log.type === 'warning'
                      ? 'font-semibold text-[#9b2c1a]'
                      : log.type === 'discovery'
                        ? 'font-semibold text-[#7d520c]'
                        : log.type === 'trade'
                          ? 'text-[#2c5c43]'
                          : 'text-[#3a2817]'
                  }
                >
                  <span className="mr-1.5 text-[10px] opacity-70">
                    [D{log.day}]
                  </span>
                  {log.text}
                </div>
              ))}
            </div>
          </div>

          {/* Right: Dock CTA + Supply Strip */}
          <div className="flex flex-col items-end gap-2">
            {nearbyPort && (
              <button
                onClick={() => onDockPort(nearbyPort.id)}
                className="wax-btn pointer-events-auto flex animate-pulse items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold cursor-pointer"
              >
                <Anchor className="h-4 w-4" />
                進港停泊：{nearbyPort.name}
              </button>
            )}

            {flagship && (
              <div className="parchment-panel pointer-events-auto flex flex-wrap items-center gap-3.5 rounded-lg px-3.5 py-2 text-xs">
                <div className="border-r border-[#6b4c2a]/30 pr-3">
                  <div className="font-bold text-[#2b1d12]">
                    {flagship.name}
                  </div>
                  <div className="text-[11px] text-[#6b4c2a]">
                    艦隊 {state.fleet.ships.length} 艘 · 士氣 {state.fleet.morale}
                  </div>
                </div>

                <div className="flex items-center gap-1" title="船體耐久">
                  <Shield className="h-3.5 w-3.5 text-[#5c4024]" />
                  <span className="font-semibold">
                    {flagship.hp}/{flagship.maxHp}
                  </span>
                </div>

                <div className="flex items-center gap-1" title="水手人數">
                  <Users className="h-3.5 w-3.5 text-[#5c4024]" />
                  <span className="font-semibold">
                    {supplies.crew}/{flagship.maxCrew}
                  </span>
                </div>

                <div
                  className={`flex items-center gap-1 ${lowSupply ? 'font-bold text-[#a32718]' : ''}`}
                  title="淡水存量"
                >
                  <Droplets className="h-3.5 w-3.5 text-[#2d6d82]" />
                  <span>{supplies.water}</span>
                </div>

                <div
                  className={`flex items-center gap-1 ${lowSupply ? 'font-bold text-[#a32718]' : ''}`}
                  title="糧食存量"
                >
                  <Utensils className="h-3.5 w-3.5 text-[#8a5b1f]" />
                  <span>{supplies.food}</span>
                </div>

                <div
                  className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                    lowSupply
                      ? 'bg-[#a32718]/15 text-[#a32718]'
                      : 'bg-[#3e6454]/15 text-[#2d4e40]'
                  }`}
                >
                  約可航行 {supplies.daysRemaining} 日
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
