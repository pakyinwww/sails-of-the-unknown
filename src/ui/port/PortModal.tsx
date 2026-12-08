import { useState } from 'react';
import {
  Anchor,
  BedDouble,
  Beer,
  Building2,
  Compass,
  Download,
  Hammer,
  Landmark as BankIcon,
  Save,
  Store,
  Upload,
} from 'lucide-react';
import { GOODS, REGION_META } from '../../core/data/worldData';
import {
  getBuyPrice,
  getFreeCargo,
  getSellPrice,
  getUsedCargo,
} from '../../core/simulation/economy';
import {
  FOOD_PRICE,
  REPAIR_PRICE_PER_HP,
  SAILOR_HIRE_PRICE,
  WATER_PRICE,
  getExploredPercentage,
} from '../../core/simulation/engine';
import {
  SAVE_SLOTS,
  exportSaveJson,
  importSaveJson,
  listSaveSlots,
  loadGameFromSlot,
  saveGameToSlot,
} from '../../core/storage/saveSystem';
import type { GameState, PortFacilityId } from '../../core/types';

interface PortModalProps {
  state: GameState;
  onUndock: () => void;
  onBuyGood: (shipId: string, goodId: string, qty: number) => void;
  onSellGood: (shipId: string, goodId: string, qty: number) => void;
  onBuySupply: (shipId: string, type: 'water' | 'food', amount: number) => void;
  onHireCrew: (shipId: string, count: number) => void;
  onRepairShip: (shipId: string) => void;
  onRestAtInn: (days: number) => void;
  onLoadState: (nextState: GameState) => void;
  feedbackMsg: string | null;
}

const FACILITY_TABS: {
  id: PortFacilityId;
  label: string;
  icon: typeof Store;
  m2Soon?: boolean;
}[] = [
  { id: 'market', label: '市場', icon: Store },
  { id: 'tavern', label: '酒館與補給', icon: Beer },
  { id: 'inn', label: '旅館與存檔', icon: BedDouble },
  { id: 'guild', label: '公會圖鑑', icon: Compass },
  { id: 'shipyard', label: '造船廠', icon: Hammer, m2Soon: true },
  { id: 'governor', label: '總督府', icon: Building2, m2Soon: true },
  { id: 'bank', label: '銀行', icon: BankIcon, m2Soon: true },
];

export function PortModal({
  state,
  onUndock,
  onBuyGood,
  onSellGood,
  onBuySupply,
  onHireCrew,
  onRepairShip,
  onRestAtInn,
  onLoadState,
  feedbackMsg,
}: PortModalProps) {
  const [activeTab, setActiveTab] = useState<PortFacilityId>('market');
  const [saveSlots, setSaveSlots] = useState(() => listSaveSlots());
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [importText, setImportText] = useState('');

  const port = state.ports.find((p) => p.id === state.fleet.dockedPortId);
  const ship = state.fleet.ships[0];
  if (!port || !ship) return null;

  const regionInfo = REGION_META[port.region];
  const usedCargo = getUsedCargo(ship);
  const freeCargo = getFreeCargo(ship);
  const usedSupply = Math.ceil(ship.water + ship.food);
  const freeSupply = Math.max(0, ship.supplyCapacity - usedSupply);
  const repairCost = (ship.maxHp - ship.hp) * REPAIR_PRICE_PER_HP;
  const discoveredPorts = state.ports.filter((p) => p.discovered);
  const discoveredLandmarks = state.landmarks.filter((l) => l.discovered);

  const handleSaveSlot = (slotId: string) => {
    saveGameToSlot(slotId, state);
    setSaveSlots(listSaveSlots());
    setSaveNotice(`已儲存至 ${slotId.toUpperCase()}！`);
  };

  const handleLoadSlot = (slotId: string) => {
    const loaded = loadGameFromSlot(slotId);
    if (loaded) {
      onLoadState(loaded);
      setSaveNotice(`已讀取 ${slotId.toUpperCase()}！`);
    }
  };

  const handleExport = () => {
    const json = exportSaveJson(state);
    navigator.clipboard?.writeText(json).catch(() => {});
    setImportText(json);
    setSaveNotice('已產生存檔 JSON（並嘗試複製到剪貼簿）。');
  };

  const handleImport = () => {
    const parsed = importSaveJson(importText);
    if (!parsed) {
      setSaveNotice('JSON 格式無效，無法匯入存檔。');
      return;
    }
    onLoadState(parsed);
    setSaveNotice('成功匯入存檔！');
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#181009]/55 p-3 backdrop-blur-[2px] sm:p-6">
      <div className="parchment-panel flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#6b4c2a]/50 bg-[#e6d1a5]/80 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-[#2b1d12]">{port.name}</h2>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-bold text-[#fbf3df]"
                style={{ backgroundColor: regionInfo.color }}
              >
                {regionInfo.name}
              </span>
              <span className="text-xs text-[#6b4c2a]">{port.subtitle}</span>
            </div>
            <p className="mt-1 text-xs text-[#4f3820]">{port.description}</p>
          </div>

          <button
            onClick={onUndock}
            className="wax-btn flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold cursor-pointer"
          >
            <Anchor className="h-4 w-4" />
            起錨出航
          </button>
        </div>

        {/* Facility Navigation Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#6b4c2a]/35 bg-[#eedbb5] px-4 pt-2">
          {FACILITY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-t-lg border-x border-t px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-[#6b4c2a]/60 bg-[#f6ecd5] text-[#2b1d12]'
                    : 'border-transparent bg-transparent text-[#5e4226] hover:bg-[#f6ecd5]/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.m2Soon && (
                  <span className="rounded bg-[#6b4c2a]/15 px-1 text-[10px] font-normal">
                    M2
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Feedback Banner */}
        {(feedbackMsg || saveNotice) && (
          <div className="border-b border-[#6b4c2a]/25 bg-[#f9efd8] px-5 py-1.5 text-xs font-semibold text-[#7d3618]">
            {feedbackMsg ?? saveNotice}
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {/* MARKET TAB */}
          {activeTab === 'market' && (
            <div className="grid gap-5 md:grid-cols-2">
              {/* Left: Port Specialties (Buy) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#2b1d12]">
                    港口特產（購入）
                  </h3>
                  <span className="text-xs text-[#6b4c2a]">
                    剩餘貨艙：{freeCargo} / {ship.cargoCapacity}
                  </span>
                </div>
                {port.market.map((entry) => {
                  const good = GOODS[entry.goodId];
                  if (!good) return null;
                  const price = getBuyPrice(state, port, entry.goodId);
                  const maxAffordable = Math.floor(state.gold / price);
                  const maxBuy = Math.min(
                    entry.stock,
                    freeCargo,
                    maxAffordable
                  );
                  return (
                    <div
                      key={entry.goodId}
                      className="parchment-card flex items-center justify-between gap-2 rounded-lg p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#2b1d12]">
                            {good.name}
                          </span>
                          <span className="text-xs font-bold text-[#8a5713]">
                            {price} G
                          </span>
                          <span className="text-[11px] text-[#6b4c2a]">
                            庫存 {entry.stock}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#5e4429]">
                          {good.description}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {[1, 5].map((qty) => (
                          <button
                            key={qty}
                            disabled={maxBuy < qty}
                            onClick={() =>
                              onBuyGood(ship.id, entry.goodId, qty)
                            }
                            className="brass-btn rounded px-2 py-1 text-xs font-bold disabled:opacity-40 cursor-pointer"
                          >
                            +{qty}
                          </button>
                        ))}
                        <button
                          disabled={maxBuy <= 0}
                          onClick={() =>
                            onBuyGood(ship.id, entry.goodId, maxBuy)
                          }
                          className="brass-btn rounded px-2 py-1 text-xs font-bold disabled:opacity-40 cursor-pointer"
                        >
                          滿
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right: Ship Cargo Hold (Sell) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#2b1d12]">
                    {ship.name} 貨艙（出售）
                  </h3>
                  <span className="text-xs text-[#6b4c2a]">
                    已裝載：{usedCargo} / {ship.cargoCapacity}
                  </span>
                </div>

                {ship.cargo.length === 0 ? (
                  <div className="parchment-card rounded-lg p-6 text-center text-xs text-[#6b4c2a]">
                    貨艙目前空空如也。先購入當地特產，再航向不同海域的港口高價出售！
                  </div>
                ) : (
                  ship.cargo.map((slot) => {
                    const good = GOODS[slot.goodId];
                    if (!good) return null;
                    const sellPrice = getSellPrice(state, port, slot.goodId);
                    const unitDiff = sellPrice - slot.avgCost;
                    return (
                      <div
                        key={slot.goodId}
                        className="parchment-card flex items-center justify-between gap-2 rounded-lg p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#2b1d12]">
                              {good.name} ×{slot.quantity}
                            </span>
                            <span className="text-xs text-[#6b4c2a]">
                              均價 {slot.avgCost} G
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs">
                            本港收購價{' '}
                            <span className="font-bold">{sellPrice} G</span>（
                            <span
                              className={
                                unitDiff >= 0
                                  ? 'font-bold text-[#266443]'
                                  : 'font-bold text-[#a32718]'
                              }
                            >
                              {unitDiff >= 0 ? `+${unitDiff}` : unitDiff} G/件
                            </span>
                            ）
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            onClick={() =>
                              onSellGood(
                                ship.id,
                                slot.goodId,
                                Math.min(5, slot.quantity)
                              )
                            }
                            className="brass-btn rounded px-2 py-1 text-xs font-bold cursor-pointer"
                          >
                            賣5
                          </button>
                          <button
                            onClick={() =>
                              onSellGood(ship.id, slot.goodId, slot.quantity)
                            }
                            className="wax-btn rounded px-2.5 py-1 text-xs font-bold cursor-pointer"
                          >
                            全賣
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAVERN & SUPPLIES TAB */}
          {activeTab === 'tavern' && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="parchment-card space-y-3 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold">淡水與糧食補給</h3>
                  <span className="text-xs text-[#6b4c2a]">
                    補給艙餘量：{freeSupply} / {ship.supplyCapacity}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded bg-[#efe0be] p-2.5 text-xs">
                  <div>
                    <div className="font-bold">淡水（{WATER_PRICE} G/單位）</div>
                    <div className="text-[#6b4c2a]">
                      目前存量：{ship.water}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onBuySupply(ship.id, 'water', 5)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +5
                    </button>
                    <button
                      onClick={() => onBuySupply(ship.id, 'water', 15)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +15
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded bg-[#efe0be] p-2.5 text-xs">
                  <div>
                    <div className="font-bold">糧食（{FOOD_PRICE} G/單位）</div>
                    <div className="text-[#6b4c2a]">
                      目前存量：{ship.food}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onBuySupply(ship.id, 'food', 5)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +5
                    </button>
                    <button
                      onClick={() => onBuySupply(ship.id, 'food', 15)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +15
                    </button>
                  </div>
                </div>
              </div>

              <div className="parchment-card space-y-3 rounded-lg p-4">
                <h3 className="text-sm font-bold">招募水手與緊急修繕</h3>

                <div className="flex items-center justify-between rounded bg-[#efe0be] p-2.5 text-xs">
                  <div>
                    <div className="font-bold">
                      招募水手（{SAILOR_HIRE_PRICE} G/人）
                    </div>
                    <div className="text-[#6b4c2a]">
                      船員：{ship.crew} / {Math.min(ship.maxCrew, ship.crewCapacity)}{' '}
                      （最低操帆 {ship.minCrew}）
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onHireCrew(ship.id, 1)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +1
                    </button>
                    <button
                      onClick={() => onHireCrew(ship.id, 5)}
                      className="brass-btn rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      +5
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded bg-[#efe0be] p-2.5 text-xs">
                  <div>
                    <div className="font-bold">船體修補</div>
                    <div className="text-[#6b4c2a]">
                      耐久：{ship.hp} / {ship.maxHp}
                    </div>
                  </div>
                  <button
                    disabled={repairCost <= 0 || state.gold < repairCost}
                    onClick={() => onRepairShip(ship.id)}
                    className="wax-btn rounded px-3 py-1 font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {repairCost > 0 ? `全修 (${repairCost} G)` : '狀態良好'}
                  </button>
                </div>

                <div className="rounded border border-dashed border-[#6b4c2a]/40 p-2.5 text-xs text-[#5b4125]">
                  <span className="font-bold">酒館傳聞：</span>
                  「聽說順著北方信風往東航行，能抵達盛產蔗糖與珍珠的群島；更遠的東南礁海則藏著價值連城的肉桂與雲錦絲綢，回程記得繞南方洋流！」
                </div>
              </div>
            </div>
          )}

          {/* INN & SAVE/LOAD TAB */}
          {activeTab === 'inn' && (
            <div className="space-y-4">
              <div className="parchment-card flex flex-wrap items-center justify-between gap-3 rounded-lg p-4">
                <div>
                  <h3 className="text-sm font-bold">旅館休整</h3>
                  <p className="text-xs text-[#6b4c2a]">
                    讓船員上岸休息恢復士氣，同時推進日期並讓各港行情回穩（15 G/日）。
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => onRestAtInn(1)}
                    className="brass-btn rounded px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    休息 1 日 (15 G)
                  </button>
                  <button
                    onClick={() => onRestAtInn(3)}
                    className="brass-btn rounded px-3 py-1.5 text-xs font-bold cursor-pointer"
                  >
                    休息 3 日 (45 G)
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                {SAVE_SLOTS.map((slotId) => {
                  const meta = saveSlots[slotId];
                  return (
                    <div
                      key={slotId}
                      className="parchment-card flex flex-col justify-between rounded-lg p-3.5 text-xs"
                    >
                      <div>
                        <div className="font-display font-bold text-[#5c3f21]">
                          {slotId.toUpperCase()}
                        </div>
                        {meta ? (
                          <div className="mt-1.5 space-y-0.5 text-[#3a2817]">
                            <div>
                              第 {meta.day} 日 · {meta.portName}
                            </div>
                            <div>
                              {meta.gold.toLocaleString()} G · 海圖{' '}
                              {meta.exploredPct}%
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 italic text-[#7a6042]">
                            空存檔槽
                          </div>
                        )}
                      </div>
                      <div className="mt-3 flex gap-1.5">
                        <button
                          onClick={() => handleSaveSlot(slotId)}
                          className="brass-btn flex flex-1 items-center justify-center gap-1 rounded py-1.5 font-bold cursor-pointer"
                        >
                          <Save className="h-3.5 w-3.5" />
                          存檔
                        </button>
                        <button
                          disabled={!meta}
                          onClick={() => handleLoadSlot(slotId)}
                          className="wax-btn flex flex-1 items-center justify-center gap-1 rounded py-1.5 font-bold disabled:opacity-35 cursor-pointer"
                        >
                          讀檔
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* JSON Export / Import */}
              <div className="parchment-card space-y-2 rounded-lg p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold">JSON 備份匯出／匯入</span>
                  <div className="flex gap-2">
                    <button
                      onClick={handleExport}
                      className="brass-btn flex items-center gap-1 rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      匯出 JSON
                    </button>
                    <button
                      onClick={handleImport}
                      className="wax-btn flex items-center gap-1 rounded px-2.5 py-1 font-bold cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      匯入 JSON
                    </button>
                  </div>
                </div>
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="貼上存檔 JSON 文字後點擊「匯入 JSON」..."
                  rows={3}
                  className="w-full rounded border border-[#6b4c2a]/40 bg-[#fdf8ea] p-2 font-mono text-[11px] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* GUILD TAB */}
          {activeTab === 'guild' && (
            <div className="space-y-4 text-xs">
              <div className="parchment-card grid grid-cols-3 gap-3 rounded-lg p-4 text-center">
                <div>
                  <div className="text-[#6b4c2a]">海圖繪製進度</div>
                  <div className="mt-1 text-lg font-bold text-[#2b1d12]">
                    {getExploredPercentage(state).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[#6b4c2a]">已發現港口</div>
                  <div className="mt-1 text-lg font-bold text-[#2b1d12]">
                    {discoveredPorts.length} / {state.ports.length}
                  </div>
                </div>
                <div>
                  <div className="text-[#6b4c2a]">傳說奇觀發現</div>
                  <div className="mt-1 text-lg font-bold text-[#7d520c]">
                    {discoveredLandmarks.length} / {state.landmarks.length}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {state.landmarks.map((lm) => (
                  <div
                    key={lm.id}
                    className="parchment-card rounded-lg p-3"
                  >
                    <div className="font-bold text-[#2b1d12]">
                      {lm.discovered ? `★ ${lm.name}` : '？ 未知傳說奇觀'}
                    </div>
                    <p className="mt-1 text-[#5e4429]">
                      {lm.discovered
                        ? lm.description
                        : '在未知迷霧海域中等待勇敢的航海家探索發現。'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* M2 PREVIEW TABS */}
          {(activeTab === 'shipyard' ||
            activeTab === 'governor' ||
            activeTab === 'bank') && (
            <div className="parchment-card rounded-lg p-8 text-center">
              <div className="font-display text-sm font-bold tracking-widest text-[#8b5e2b]">
                MILESTONE 2 — COMING NEXT
              </div>
              <h3 className="mt-2 text-lg font-bold text-[#2b1d12]">
                {activeTab === 'shipyard' && '造船廠：買賣新船、改裝船艙比例與多船編隊'}
                {activeTab === 'governor' && '總督府：投資港口商業／工業度解鎖隱藏特產'}
                {activeTab === 'bank' && '銀行：存款生息與遠洋貿易借貸週轉'}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[#5c4329]">
                底層完整艦隊與港口資料結構已就緒！目前 M1 垂直切片優先驗證「出航開圖、吃風向、補給生存與跨海域跑商」手感，確認順暢後立刻於 M2 開放此設施。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
