import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bot,
  Handshake,
  Pause,
  Play,
  Repeat,
  ShieldAlert,
  ShieldCheck,
  Store,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { getCrestOption } from '../game/crests';
import {
  COIN_ICON_SRC,
  formatGameDollars,
  getSystemResourcePrices,
} from '../game/economy';
import { FACTION_META } from '../game/rtsEngine';
import {
  CrestId,
  EnemyFaction,
  Faction,
  LanguageCode,
  MarketListing,
  PactKind,
  ResourceNodeKind,
  Resources,
} from '../game/types';
import { getResourceLabel, t } from '../i18n/translations';
import { HudSnapshot } from './BattlefieldCanvas';

interface DiplomacyMarketModalProps {
  lang: LanguageCode;
  initialTab: 'diplomacy' | 'market';
  hud: HudSnapshot;
  resources: Resources;
  p2pListings: MarketListing[];
  onSignPact: (targetFaction: Faction, kind: PactKind, durationMinutes: number) => void;
  onBreakPact: (targetFaction: Faction) => void;
  onSystemTrade: (resource: ResourceNodeKind, side: 'buy' | 'sell', quantity: number) => void;
  onUpsertAutoTradeRule: (input: {
    id?: string;
    resource: ResourceNodeKind;
    side: 'sell' | 'buy';
    threshold: number;
    quantity: number;
  }) => { ok: boolean; reason?: string };
  onToggleAutoTradeRule: (ruleId: string) => void;
  onRemoveAutoTradeRule: (ruleId: string) => void;
  onCreateP2PListing: (
    resource: ResourceNodeKind,
    quantity: number,
    priceDollars: number
  ) => Promise<{ ok: boolean; error?: string }>;
  onBuyP2PListing: (listing: MarketListing) => Promise<{ ok: boolean; error?: string }>;
  onCancelP2PListing: (listingId: string) => Promise<void>;
  onTransferToAlliedBase?: (targetBuildingId: string) => void;
  onClose: () => void;
}

const RESOURCE_LIST: ResourceNodeKind[] = ['water', 'wheat', 'wood', 'stone'];

interface AutoTradeCopy {
  sectionTitle: string;
  hint: string;
  aiActiveLabel: (count: number) => string;
  sideSell: string;
  sideBuy: string;
  sellShort: string;
  buyShort: string;
  resourceLabel: string;
  modeLabel: string;
  thresholdLabelSell: string;
  thresholdLabelBuy: string;
  qtyLabel: string;
  addBtn: string;
  emptyText: string;
  activeLabel: string;
  pausedLabel: string;
  stockLabel: string;
  qtyShort: string;
  addedOk: string;
}

const AUTO_TRADE_COPY: Record<LanguageCode, AutoTradeCopy> = {
  fa: {
    sectionTitle: 'قرارداد خرید و فروش اتوماتیک منابع',
    hint: 'مثال: وقتی گندم به ۱۰۰۰ رسید، ۸۰۰ واحد به‌صورت خودکار فروخته شود.',
    aiActiveLabel: (n) => `${n} قرارداد فعال دشمنان`,
    sideSell: 'فروش (≥)',
    sideBuy: 'خرید (≤)',
    sellShort: 'فروش خودکار',
    buyShort: 'خرید خودکار',
    resourceLabel: 'منبع',
    modeLabel: 'نوع دستور',
    thresholdLabelSell: 'حد آستانه (≥)',
    thresholdLabelBuy: 'حد آستانه (≤)',
    qtyLabel: 'مقدار معامله',
    addBtn: 'ثبت قرارداد',
    emptyText: 'هنوز قرارداد اتوماتیکی ثبت نشده است.',
    activeLabel: 'فعال',
    pausedLabel: 'متوقف',
    stockLabel: 'موجودی',
    qtyShort: 'مقدار',
    addedOk: 'قرارداد اتوماتیک ثبت و فعال شد.',
  },
  en: {
    sectionTitle: 'Automated Trade Contracts',
    hint: 'Example: When Wheat reaches 1000, automatically sell 800 units.',
    aiActiveLabel: (n) => `${n} AI contracts active`,
    sideSell: 'Sell (≥)',
    sideBuy: 'Buy (≤)',
    sellShort: 'Auto-Sell',
    buyShort: 'Auto-Buy',
    resourceLabel: 'Resource',
    modeLabel: 'Order Type',
    thresholdLabelSell: 'Trigger At (≥)',
    thresholdLabelBuy: 'Trigger At (≤)',
    qtyLabel: 'Trade Qty',
    addBtn: 'Add Contract',
    emptyText: 'No automated contracts configured yet.',
    activeLabel: 'Active',
    pausedLabel: 'Paused',
    stockLabel: 'Stock',
    qtyShort: 'Qty',
    addedOk: 'Auto-trade contract activated.',
  },
  ru: {
    sectionTitle: 'Авто-контракты рынка',
    hint: 'Пример: когда пшеницы ≥ 1000, автоматически продать 800.',
    aiActiveLabel: (n) => `${n} активных ИИ-контрактов`,
    sideSell: 'Продать ≥',
    sideBuy: 'Купить ≤',
    sellShort: 'Авто-продажа',
    buyShort: 'Авто-покупка',
    resourceLabel: 'Ресурс',
    modeLabel: 'Тип',
    thresholdLabelSell: 'Порог (≥)',
    thresholdLabelBuy: 'Порог (≤)',
    qtyLabel: 'Кол-во',
    addBtn: 'Добавить',
    emptyText: 'Авто-контракты еще не добавлены.',
    activeLabel: 'Активен',
    pausedLabel: 'Пауза',
    stockLabel: 'Запас',
    qtyShort: 'Кол-во',
    addedOk: 'Авто-контракт активирован.',
  },
  uk: {
    sectionTitle: 'Авто-контракти ринку',
    hint: 'Приклад: коли пшениці ≥ 1000, автоматично продати 800.',
    aiActiveLabel: (n) => `${n} активних ШІ-контрактів`,
    sideSell: 'Продати ≥',
    sideBuy: 'Купити ≤',
    sellShort: 'Авто-продаж',
    buyShort: 'Авто-купівля',
    resourceLabel: 'Ресурс',
    modeLabel: 'Тип',
    thresholdLabelSell: 'Поріг (≥)',
    thresholdLabelBuy: 'Поріг (≤)',
    qtyLabel: 'Кількість',
    addBtn: 'Додати',
    emptyText: 'Авто-контракти ще не налаштовано.',
    activeLabel: 'Активний',
    pausedLabel: 'Пауза',
    stockLabel: 'Запас',
    qtyShort: 'К-сть',
    addedOk: 'Авто-контракт активовано.',
  },
  zh: {
    sectionTitle: '自动资源交易合约',
    hint: '示例：当小麦达到 1000 时，自动卖出 800 单位。',
    aiActiveLabel: (n) => `${n} 项敌军自动合约`,
    sideSell: '卖出 (≥)',
    sideBuy: '买入 (≤)',
    sellShort: '自动卖出',
    buyShort: '自动买入',
    resourceLabel: '资源',
    modeLabel: '指令类型',
    thresholdLabelSell: '触发上限 (≥)',
    thresholdLabelBuy: '触发下限 (≤)',
    qtyLabel: '交易数量',
    addBtn: '添加合约',
    emptyText: '尚未设置自动交易合约。',
    activeLabel: '运行中',
    pausedLabel: '已暂停',
    stockLabel: '库存',
    qtyShort: '数量',
    addedOk: '自动交易合约已启用。',
  },
  ja: {
    sectionTitle: '自動資源取引コントラクト',
    hint: '例：小麦が1000に達したら、自動で800を売却します。',
    aiActiveLabel: (n) => `敵AI契約 ${n}件稼働`,
    sideSell: '売却 (≥)',
    sideBuy: '購入 (≤)',
    sellShort: '自動売却',
    buyShort: '自動購入',
    resourceLabel: '資源',
    modeLabel: '種別',
    thresholdLabelSell: '発動 (≥)',
    thresholdLabelBuy: '発動 (≤)',
    qtyLabel: '取引数量',
    addBtn: '契約追加',
    emptyText: '自動取引コントラクトはまだありません。',
    activeLabel: '稼働中',
    pausedLabel: '停止中',
    stockLabel: '在庫',
    qtyShort: '数量',
    addedOk: '自動契約を有効化しました。',
  },
  de: {
    sectionTitle: 'Automatische Handelsverträge',
    hint: 'Beispiel: Sobald Weizen 1000 erreicht, automatisch 800 verkaufen.',
    aiActiveLabel: (n) => `${n} KI-Verträge aktiv`,
    sideSell: 'Verkauf ≥',
    sideBuy: 'Kauf ≤',
    sellShort: 'Auto-Verkauf',
    buyShort: 'Auto-Kauf',
    resourceLabel: 'Ressource',
    modeLabel: 'Auftrag',
    thresholdLabelSell: 'Schwelle (≥)',
    thresholdLabelBuy: 'Schwelle (≤)',
    qtyLabel: 'Menge',
    addBtn: 'Speichern',
    emptyText: 'Noch keine automatischen Verträge eingerichtet.',
    activeLabel: 'Aktiv',
    pausedLabel: 'Pausiert',
    stockLabel: 'Bestand',
    qtyShort: 'Menge',
    addedOk: 'Automatischer Handelsvertrag aktiviert.',
  },
};

export const DiplomacyMarketModal: React.FC<DiplomacyMarketModalProps> = ({
  lang,
  initialTab,
  hud,
  resources,
  p2pListings,
  onSignPact,
  onBreakPact,
  onSystemTrade,
  onUpsertAutoTradeRule,
  onToggleAutoTradeRule,
  onRemoveAutoTradeRule,
  onCreateP2PListing,
  onBuyP2PListing,
  onCancelP2PListing,
  onTransferToAlliedBase,
  onClose,
}) => {
  const dict = t(lang);
  const autoCopy = AUTO_TRADE_COPY[lang] ?? AUTO_TRADE_COPY.en;
  const [activeTab, setActiveTab] = useState<'diplomacy' | 'market'>(initialTab);
  const [peaceMinutes, setPeaceMinutes] = useState<number>(3);
  const [sysQty, setSysQty] = useState<number>(100);
  const [autoResource, setAutoResource] = useState<ResourceNodeKind>('wheat');
  const [autoSide, setAutoSide] = useState<'sell' | 'buy'>('sell');
  const [autoThreshold, setAutoThreshold] = useState<string>('1000');
  const [autoQty, setAutoQty] = useState<string>('800');
  const [autoFeedback, setAutoFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [p2pResource, setP2pResource] = useState<ResourceNodeKind>('wood');
  const [p2pQty, setP2pQty] = useState<string>('100');
  const [p2pPrice, setP2pPrice] = useState<string>(hud.mode === 'demo' ? '1000' : '0.5');
  const [marketFeedback, setMarketFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const myFaction = hud.controlledFaction || 'player';
  const diplomacyLocked = hud.livingCastlesCount <= 2;
  const sysPrices = getSystemResourcePrices(hud.mode, Math.floor(hud.elapsedSeconds / 15));

  // Build full rival list (including 'player' slot when local user controls enemy_1 in multiplayer)
  const rivals: Array<{
    faction: Faction;
    name: string;
    hp: number;
    maxHp: number;
    crestId: CrestId;
    doctrine: string;
    isHuman: boolean;
  }> = [];

  if (myFaction !== 'player') {
    rivals.push({
      faction: 'player',
      name: hud.factionNames?.player || FACTION_META.player.labelFa,
      hp: 1400,
      maxHp: 1400,
      crestId: 'crest5',
      doctrine: 'Human',
      isHuman: true,
    });
  }

  for (const ec of hud.enemyCastles) {
    if (ec.faction === myFaction) continue;
    rivals.push({
      faction: ec.faction,
      name: hud.factionNames?.[ec.faction] || ec.labelFa,
      hp: ec.hp,
      maxHp: ec.maxHp,
      crestId: ec.crestId,
      doctrine: ec.isHuman ? 'Human' : ec.doctrine,
      isHuman: Boolean(ec.isHuman),
    });
  }

  const getPactFor = (target: Faction) =>
    hud.pacts.find(
      (p) =>
        (p.factionA === myFaction && p.factionB === target) ||
        (p.factionA === target && p.factionB === myFaction)
    );

  const getTermsFor = (target: Faction) => {
    if (target === 'player') {
      return {
        peaceCostPerMinResources: { water: 15, wheat: 15, wood: 15, stone: 12 },
        peaceCostPerMinDollars: hud.mode === 'demo' ? 2500 : 4,
        allianceResources: { water: 220, wheat: 220, wood: 240, stone: 220 },
        allianceDollars: hud.mode === 'demo' ? 35000 : 50,
      };
    }
    return hud.diplomacyTerms?.[target as EnemyFaction] ?? {
      peaceCostPerMinResources: { water: 16, wheat: 16, wood: 16, stone: 14 },
      peaceCostPerMinDollars: hud.mode === 'demo' ? 2500 : 4,
      allianceResources: { water: 230, wheat: 230, wood: 260, stone: 240 },
      allianceDollars: hud.mode === 'demo' ? 35000 : 50,
    };
  };

  const handlePostP2P = async (e: React.FormEvent) => {
    e.preventDefault();
    setMarketFeedback(null);
    const qty = Math.floor(Number(p2pQty) || 0);
    const price = Number(p2pPrice) || 0;
    setBusy(true);
    try {
      const res = await onCreateP2PListing(p2pResource, qty, price);
      if (res.ok) {
        setMarketFeedback({ ok: true, text: `${qty} ${getResourceLabel(lang, p2pResource)} → $${price}` });
      } else {
        setMarketFeedback({ ok: false, text: res.error || 'Error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddAutoRule = (e: React.FormEvent) => {
    e.preventDefault();
    setAutoFeedback(null);
    const thresholdVal = Math.round(Number(autoThreshold) || 0);
    const qtyVal = Math.round(Number(autoQty) || 0);
    const res = onUpsertAutoTradeRule({
      resource: autoResource,
      side: autoSide,
      threshold: thresholdVal,
      quantity: qtyVal,
    });
    if (res.ok) {
      setAutoFeedback({ ok: true, text: autoCopy.addedOk });
    } else {
      setAutoFeedback({ ok: false, text: res.reason || 'Error' });
    }
  };

  const handleSelectAutoSide = (nextSide: 'sell' | 'buy') => {
    setAutoSide(nextSide);
    if (nextSide === 'buy' && autoThreshold === '1000' && autoQty === '800') {
      setAutoThreshold('150');
      setAutoQty('200');
    } else if (nextSide === 'sell' && autoThreshold === '150' && autoQty === '200') {
      setAutoThreshold('1000');
      setAutoQty('800');
    }
  };

  const handleBuyP2P = async (listing: MarketListing) => {
    setMarketFeedback(null);
    setBusy(true);
    try {
      const res = await onBuyP2PListing(listing);
      if (res.ok) {
        setMarketFeedback({
          ok: true,
          text: `+${listing.quantity} ${getResourceLabel(lang, listing.resource)}`,
        });
      } else {
        setMarketFeedback({ ok: false, text: res.error || 'Error' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/60 p-3 sm:p-4"
      data-testid="diplomacy-market-modal"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] overflow-hidden"
        style={{ borderRadius: '8px' }}
      >
        {/* Modal Header + Balance */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b-2 border-[#24221C] bg-[#EDE7DA]">
          <div className="flex items-center gap-2 min-w-0">
            {activeTab === 'diplomacy' ? (
              <Handshake className="w-5 h-5 text-[#1D4ED8] shrink-0" />
            ) : (
              <Store className="w-5 h-5 text-[#15803D] shrink-0" />
            )}
            <h2 className="text-sm sm:text-base font-extrabold text-[#24221C] truncate">
              {activeTab === 'diplomacy' ? dict.diplomacyTitle : dict.marketTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center gap-1 px-2 py-1 bg-white border border-[#24221C] text-xs font-mono-num font-bold text-[#15803D]"
              style={{ borderRadius: '5px' }}
              dir="ltr"
            >
              <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4 object-contain" />
              <span>{formatGameDollars(hud.gameDollars, hud.mode)}</span>
            </div>
            <button
              type="button"
              aria-label="Close"
              data-testid="close-diplomacy-market-btn"
              onClick={onClose}
              className="p-1.5 bg-white hover:bg-[#FEE2E2] border border-[#24221C] text-[#24221C] cursor-pointer"
              style={{ borderRadius: '5px' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Switch Tabs */}
        <div className="grid grid-cols-2 border-b border-[#24221C] bg-[#F9F7F2]">
          <button
            type="button"
            data-testid="tab-diplomacy-btn"
            onClick={() => setActiveTab('diplomacy')}
            className={`py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'diplomacy' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C] hover:bg-[#EDE7DA]'
            }`}
          >
            <Handshake className="w-4 h-4" />
            <span>{dict.diplomacyBtn}</span>
          </button>
          <button
            type="button"
            data-testid="tab-market-btn"
            onClick={() => setActiveTab('market')}
            className={`py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer border-s border-[#24221C] ${
              activeTab === 'market' ? 'bg-[#15803D] text-white' : 'text-[#24221C] hover:bg-[#EDE7DA]'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>{dict.marketBtn}</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {activeTab === 'diplomacy' ? (
            <>
              {/* Timed Peace Duration Selector (1 to 10 minutes) */}
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-[#EDE7DA] border border-[#24221C]"
                style={{ borderRadius: '6px' }}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#24221C]">
                  <Handshake className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>{dict.timedPeace}:</span>
                  <span className="font-mono-num text-[#1D4ED8]">{peaceMinutes}m</span>
                </div>
                <div className="flex items-center gap-2 flex-1 max-w-sm">
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    aria-label={dict.peaceMinutes}
                    data-testid="peace-duration-slider"
                    value={peaceMinutes}
                    onChange={(e) => setPeaceMinutes(Number(e.target.value))}
                    className="flex-1 accent-[#1D4ED8] cursor-pointer"
                  />
                  <div className="flex items-center gap-1">
                    {[1, 3, 5, 10].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPeaceMinutes(m)}
                        className={`px-2 py-1 text-[11px] font-mono-num font-bold border cursor-pointer ${
                          peaceMinutes === m
                            ? 'bg-[#24221C] text-white border-[#24221C]'
                            : 'bg-white text-[#24221C] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '4px' }}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {diplomacyLocked && (
                <div
                  data-testid="diplomacy-final-duel-lock"
                  className="p-3 bg-[#FEE2E2] border-2 border-[#B91C1C] text-[#991B1B] text-xs font-bold flex items-center gap-2"
                  style={{ borderRadius: '6px' }}
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{dict.diplomacyLockedNotice}</span>
                </div>
              )}

              {/* Faction Treaties List */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {rivals.map((rival) => {
                  const pact = getPactFor(rival.faction);
                  const terms = getTermsFor(rival.faction);
                  const peaceUsd = Math.round(terms.peaceCostPerMinDollars * peaceMinutes * 100) / 100;
                  const peaceWood = terms.peaceCostPerMinResources.wood * peaceMinutes;
                  const peaceStone = terms.peaceCostPerMinResources.stone * peaceMinutes;
                  const peaceFood = terms.peaceCostPerMinResources.wheat * peaceMinutes;
                  const crestOpt = getCrestOption(rival.crestId);
                  const isAlive = rival.hp > 0;

                  return (
                    <div
                      key={rival.faction}
                      data-testid={`diplomacy-row-${rival.faction}`}
                      className={`p-3 border border-[#24221C] flex flex-col justify-between gap-2 ${
                        isAlive ? 'bg-white' : 'bg-[#E7E5E4] opacity-70'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={crestOpt.src}
                            alt={rival.name}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 object-cover border border-[#24221C]"
                            style={{ borderRadius: '4px' }}
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-extrabold text-[#24221C] truncate">
                              {rival.name}
                            </div>
                            <div className="text-[10px] font-mono-num text-[#57534E]">
                              {rival.isHuman ? 'HUMAN' : `AI: ${rival.doctrine.toUpperCase()}`} · HP {rival.hp}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold border whitespace-nowrap ${
                            !isAlive
                              ? 'bg-[#E5E7EB] text-[#57534E] border-[#9CA3AF]'
                              : pact?.kind === 'alliance_permanent'
                                ? 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                                : pact?.kind === 'peace_timed'
                                  ? 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]'
                                  : 'bg-[#FEE2E2] text-[#991B1B] border-[#B91C1C]'
                          }`}
                          style={{ borderRadius: '4px' }}
                        >
                          {!isAlive
                            ? dict.statusDefeated
                            : pact?.kind === 'alliance_permanent'
                              ? dict.statusAlliance
                              : pact?.kind === 'peace_timed'
                                ? `${dict.statusPeace} (${Math.ceil(pact.remainingSeconds)}s)`
                                : dict.statusWar}
                        </span>
                      </div>

                      {isAlive && (
                        pact ? (
                          <div className="flex flex-col gap-1.5">
                            {onTransferToAlliedBase &&
                              hud.selectedUnitCount > 0 &&
                              hud.alliedBarracks
                                .filter((ab) => ab.faction === rival.faction)
                                .slice(0, 2)
                                .map((ab) => (
                                  <button
                                    key={ab.id}
                                    type="button"
                                    onClick={() => {
                                      onTransferToAlliedBase(ab.id);
                                      onClose();
                                    }}
                                    className="w-full py-1 px-2 bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[#1E3A8A] text-[11px] font-bold border border-[#1D4ED8] flex items-center justify-center gap-1 cursor-pointer"
                                    style={{ borderRadius: '5px' }}
                                  >
                                    <span>
                                      {dict.transferToAllyBtn}: {ab.name} ({hud.selectedUnitCount})
                                    </span>
                                  </button>
                                ))}
                            <button
                              type="button"
                              data-testid={`break-pact-${rival.faction}`}
                              onClick={() => onBreakPact(rival.faction)}
                              className="w-full py-1.5 px-3 bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold border border-[#24221C] flex items-center justify-center gap-1.5 cursor-pointer"
                              style={{ borderRadius: '5px' }}
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>{dict.breakPact}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={diplomacyLocked}
                              data-testid={`sign-peace-${rival.faction}`}
                              onClick={() => onSignPact(rival.faction, 'peace_timed', peaceMinutes)}
                              className={`py-1.5 px-2 text-[#24221C] text-[11px] font-bold border border-[#24221C] flex flex-col items-center ${
                                diplomacyLocked
                                  ? 'bg-[#E7E5E4] opacity-50 cursor-not-allowed'
                                  : 'bg-[#FEF3C7] hover:bg-[#FDE68A] cursor-pointer'
                              }`}
                              style={{ borderRadius: '5px' }}
                            >
                              <span className="flex items-center gap-1">
                                <Handshake className="w-3 h-3 text-[#B45309]" />
                                {dict.signPeaceBtn} ({peaceMinutes}m)
                              </span>
                              <span className="text-[9px] font-mono-num text-[#78350F]" dir="ltr">
                                {formatGameDollars(peaceUsd, hud.mode)} · {peaceFood}F/{peaceWood}W/{peaceStone}S
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={diplomacyLocked}
                              data-testid={`sign-alliance-${rival.faction}`}
                              onClick={() => onSignPact(rival.faction, 'alliance_permanent', 10)}
                              className={`py-1.5 px-2 text-[#14532D] text-[11px] font-bold border border-[#24221C] flex flex-col items-center ${
                                diplomacyLocked
                                  ? 'bg-[#E7E5E4] opacity-50 cursor-not-allowed'
                                  : 'bg-[#DCFCE7] hover:bg-[#BBF7D0] cursor-pointer'
                              }`}
                              style={{ borderRadius: '5px' }}
                            >
                              <span className="flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3 text-[#15803D]" />
                                {dict.signAllianceBtn}
                              </span>
                              <span className="text-[9px] font-mono-num" dir="ltr">
                                {formatGameDollars(terms.allianceDollars, hud.mode)} · {terms.allianceResources.wood}W
                              </span>
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              {/* MARKET SECTION 1: SYSTEM EXCHANGE */}
              <div className="p-3 bg-white border border-[#24221C] flex flex-col gap-2.5" style={{ borderRadius: '6px' }}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#24221C]">
                    <ArrowLeftRight className="w-4 h-4 text-[#1D4ED8]" />
                    <span>{dict.systemMarketTab}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-[#57534E]">{dict.quantityLabel}:</span>
                    {[50, 100, 250].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSysQty(q)}
                        className={`px-2 py-0.5 text-[11px] font-mono-num font-bold border cursor-pointer ${
                          sysQty === q
                            ? 'bg-[#24221C] text-white border-[#24221C]'
                            : 'bg-[#F9F7F2] text-[#24221C] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '4px' }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RESOURCE_LIST.map((rk) => {
                    const price = sysPrices[rk];
                    const sellTotal = Math.round(sysQty * price.sellPerUnit * 100) / 100;
                    const buyTotal = Math.round(sysQty * price.buyPerUnit * 100) / 100;
                    const stock = Math.round(resources[rk]);
                    return (
                      <div
                        key={rk}
                        className="p-2.5 bg-[#F9F7F2] border border-[#24221C]/40 flex flex-col gap-1.5"
                        style={{ borderRadius: '5px' }}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>{getResourceLabel(lang, rk)}</span>
                          <span className="font-mono-num text-[#1D4ED8]">{stock}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            data-testid={`sys-sell-${rk}`}
                            onClick={() => onSystemTrade(rk, 'sell', sysQty)}
                            className="py-1.5 px-2 bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#24221C] text-[11px] font-bold text-[#24221C] cursor-pointer flex items-center justify-center gap-1"
                            style={{ borderRadius: '4px' }}
                          >
                            <span>{dict.sellBtn}</span>
                            <span className="font-mono-num text-[#15803D]" dir="ltr">
                              +{formatGameDollars(sellTotal, hud.mode)}
                            </span>
                          </button>
                          <button
                            type="button"
                            data-testid={`sys-buy-${rk}`}
                            onClick={() => onSystemTrade(rk, 'buy', sysQty)}
                            className="py-1.5 px-2 bg-[#DCFCE7] hover:bg-[#BBF7D0] border border-[#24221C] text-[11px] font-bold text-[#14532D] cursor-pointer flex items-center justify-center gap-1"
                            style={{ borderRadius: '4px' }}
                          >
                            <span>{dict.buyBtn}</span>
                            <span className="font-mono-num text-[#B91C1C]" dir="ltr">
                              -{formatGameDollars(buyTotal, hud.mode)}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* MARKET SECTION 2: AUTOMATED TRADE CONTRACTS */}
              <div
                className="p-3 bg-white border border-[#24221C] flex flex-col gap-2.5"
                style={{ borderRadius: '6px' }}
                data-testid="auto-trade-section"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#24221C]">
                    <Repeat className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span>{autoCopy.sectionTitle}</span>
                  </div>
                  <div
                    className="flex items-center gap-1 px-2 py-0.5 bg-[#F9F7F2] border border-[#24221C]/30 text-[11px] font-semibold text-[#57534E]"
                    style={{ borderRadius: '4px' }}
                    data-testid="ai-auto-trade-count"
                  >
                    <Bot className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                    <span>{autoCopy.aiActiveLabel(hud.enemyAutoTradeActiveCount)}</span>
                  </div>
                </div>

                <p className="text-[11px] text-[#57534E]">{autoCopy.hint}</p>

                <form
                  onSubmit={handleAddAutoRule}
                  className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end"
                >
                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label
                      htmlFor="auto-res-select"
                      className="text-[11px] font-semibold text-[#3E3A30]"
                    >
                      {autoCopy.resourceLabel}
                    </label>
                    <select
                      id="auto-res-select"
                      data-testid="auto-trade-resource"
                      value={autoResource}
                      onChange={(e) => setAutoResource(e.target.value as ResourceNodeKind)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-bold"
                      style={{ borderRadius: '5px' }}
                    >
                      {RESOURCE_LIST.map((rk) => (
                        <option key={rk} value={rk}>
                          {getResourceLabel(lang, rk)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1 sm:col-span-3">
                    <span className="text-[11px] font-semibold text-[#3E3A30]">
                      {autoCopy.modeLabel}
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        data-testid="auto-trade-side-sell"
                        onClick={() => handleSelectAutoSide('sell')}
                        className={`py-1.5 px-2 text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                          autoSide === 'sell'
                            ? 'bg-[#FEF3C7] text-[#92400E] border-[#24221C]'
                            : 'bg-[#F9F7F2] text-[#57534E] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '4px' }}
                      >
                        {autoCopy.sideSell}
                      </button>
                      <button
                        type="button"
                        data-testid="auto-trade-side-buy"
                        onClick={() => handleSelectAutoSide('buy')}
                        className={`py-1.5 px-2 text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                          autoSide === 'buy'
                            ? 'bg-[#DCFCE7] text-[#14532D] border-[#24221C]'
                            : 'bg-[#F9F7F2] text-[#57534E] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '4px' }}
                      >
                        {autoCopy.sideBuy}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 sm:col-span-3">
                    <label
                      htmlFor="auto-threshold-input"
                      className="text-[11px] font-semibold text-[#3E3A30]"
                    >
                      {autoSide === 'sell' ? autoCopy.thresholdLabelSell : autoCopy.thresholdLabelBuy}
                    </label>
                    <input
                      id="auto-threshold-input"
                      data-testid="auto-trade-threshold"
                      type="number"
                      min={1}
                      max={999999}
                      value={autoThreshold}
                      onChange={(e) => setAutoThreshold(e.target.value)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-mono-num"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                  </div>

                  <div className="flex flex-col gap-1 sm:col-span-2">
                    <label
                      htmlFor="auto-qty-input"
                      className="text-[11px] font-semibold text-[#3E3A30]"
                    >
                      {autoCopy.qtyLabel}
                    </label>
                    <input
                      id="auto-qty-input"
                      data-testid="auto-trade-qty"
                      type="number"
                      min={1}
                      max={50000}
                      value={autoQty}
                      onChange={(e) => setAutoQty(e.target.value)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-mono-num"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                  </div>

                  <button
                    type="submit"
                    data-testid="auto-trade-add-btn"
                    className="col-span-2 sm:col-span-2 py-1.5 px-3 bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-bold border border-[#24221C] cursor-pointer whitespace-nowrap"
                    style={{ borderRadius: '5px' }}
                  >
                    {autoCopy.addBtn}
                  </button>
                </form>

                {autoFeedback && (
                  <p
                    className={`text-xs font-bold ${
                      autoFeedback.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {autoFeedback.text}
                  </p>
                )}

                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto" data-testid="auto-trade-list">
                  {hud.autoTradeRules.length === 0 ? (
                    <div className="text-xs text-[#57534E] text-center py-2.5 bg-[#F9F7F2] border border-dashed border-[#24221C]/30">
                      {autoCopy.emptyText}
                    </div>
                  ) : (
                    hud.autoTradeRules.map((rule) => {
                      const stock = Math.round(resources[rule.resource] ?? 0);
                      const isSell = rule.side === 'sell';
                      return (
                        <div
                          key={rule.id}
                          data-testid={`auto-trade-rule-${rule.id}`}
                          className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 border text-xs ${
                            rule.enabled
                              ? 'bg-[#F9F7F2] border-[#24221C]/40'
                              : 'bg-[#E7E5E4] border-[#24221C]/25 opacity-75'
                          }`}
                          style={{ borderRadius: '5px' }}
                        >
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-bold border ${
                                isSell
                                  ? 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]'
                                  : 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]'
                              }`}
                              style={{ borderRadius: '4px' }}
                            >
                              {isSell ? autoCopy.sellShort : autoCopy.buyShort}
                            </span>
                            <span className="font-extrabold text-[#24221C]">
                              {getResourceLabel(lang, rule.resource)}
                            </span>
                            <span className="font-mono-num font-bold text-[#1D4ED8]" dir="ltr">
                              {isSell ? '≥' : '≤'} {rule.threshold.toLocaleString('en-US')}
                            </span>
                            <span className="text-[#24221C] font-semibold">
                              {autoCopy.qtyShort}:{' '}
                              <strong className="font-mono-num">
                                {rule.quantity.toLocaleString('en-US')}
                              </strong>
                            </span>
                            <span className="text-[11px] text-[#57534E] font-mono-num">
                              ({autoCopy.stockLabel}: {stock.toLocaleString('en-US')})
                            </span>
                            {(rule.executionsCount ?? 0) > 0 && (
                              <span
                                className="px-1.5 py-0.5 bg-white border border-[#24221C]/25 text-[10px] font-mono-num font-bold text-[#15803D]"
                                style={{ borderRadius: '4px' }}
                                dir="ltr"
                              >
                                ×{rule.executionsCount}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              data-testid={`auto-trade-toggle-${rule.id}`}
                              onClick={() => onToggleAutoTradeRule(rule.id)}
                              className={`px-2 py-1 text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                                rule.enabled
                                  ? 'bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#14532D] border-[#15803D]'
                                  : 'bg-white hover:bg-[#EDE7DA] text-[#57534E] border-[#24221C]/50'
                              }`}
                              style={{ borderRadius: '4px' }}
                            >
                              {rule.enabled ? (
                                <Pause className="w-3 h-3" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              <span>{rule.enabled ? autoCopy.activeLabel : autoCopy.pausedLabel}</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Delete"
                              data-testid={`auto-trade-delete-${rule.id}`}
                              onClick={() => onRemoveAutoTradeRule(rule.id)}
                              className="p-1 bg-white hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#24221C]/60 cursor-pointer"
                              style={{ borderRadius: '4px' }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* MARKET SECTION 3: LIVE PLAYER-TO-PLAYER (P2P) ORDER BOOK */}
              <div className="p-3 bg-white border border-[#24221C] flex flex-col gap-2.5" style={{ borderRadius: '6px' }}>
                <div className="flex items-center justify-between border-b border-[#24221C]/15 pb-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#24221C]">
                    <Swords className="w-4 h-4 text-[#7C3AED]" />
                    <span>{dict.p2pMarketTab}</span>
                  </div>
                  <span className="text-[11px] font-mono-num text-[#57534E]">
                    ({p2pListings.length})
                  </span>
                </div>

                <form onSubmit={handlePostP2P} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="p2p-res-select" className="text-[11px] font-semibold text-[#3E3A30]">
                      {getResourceLabel(lang, p2pResource)}
                    </label>
                    <select
                      id="p2p-res-select"
                      data-testid="p2p-resource-select"
                      value={p2pResource}
                      onChange={(e) => setP2pResource(e.target.value as ResourceNodeKind)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-bold"
                      style={{ borderRadius: '5px' }}
                    >
                      {RESOURCE_LIST.map((rk) => (
                        <option key={rk} value={rk}>
                          {getResourceLabel(lang, rk)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="p2p-qty-input" className="text-[11px] font-semibold text-[#3E3A30]">
                      {dict.quantityLabel}
                    </label>
                    <input
                      id="p2p-qty-input"
                      data-testid="p2p-qty-input"
                      type="number"
                      min={10}
                      max={5000}
                      value={p2pQty}
                      onChange={(e) => setP2pQty(e.target.value)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-mono-num"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="p2p-price-input" className="text-[11px] font-semibold text-[#3E3A30]">
                      {dict.priceLabel}
                    </label>
                    <input
                      id="p2p-price-input"
                      data-testid="p2p-price-input"
                      type="number"
                      min={0.1}
                      step="0.5"
                      value={p2pPrice}
                      onChange={(e) => setP2pPrice(e.target.value)}
                      className="px-2 py-1.5 bg-[#F9F7F2] border border-[#24221C] text-xs font-mono-num"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    data-testid="p2p-post-btn"
                    className="py-1.5 px-3 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-xs font-bold border border-[#24221C] cursor-pointer"
                    style={{ borderRadius: '5px' }}
                  >
                    {dict.postListingBtn}
                  </button>
                </form>

                {marketFeedback && (
                  <p
                    className={`text-xs font-bold ${
                      marketFeedback.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {marketFeedback.text}
                  </p>
                )}

                <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                  {p2pListings.length === 0 ? (
                    <div className="text-xs text-[#57534E] text-center py-3 bg-[#F9F7F2] border border-dashed border-[#24221C]/30">
                      —
                    </div>
                  ) : (
                    p2pListings.map((lst) => {
                      const isOwn = lst.sellerName === hud.demoPlayerName;
                      return (
                        <div
                          key={lst.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#F9F7F2] border border-[#24221C]/30 text-xs"
                          style={{ borderRadius: '5px' }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-[#24221C] truncate">{lst.sellerName}</span>
                            <span className="font-mono-num font-bold text-[#1D4ED8]">
                              {lst.quantity} {getResourceLabel(lang, lst.resource)}
                            </span>
                            <span className="text-[10px] uppercase px-1 bg-[#EDE7DA] border border-[#24221C]/20">
                              {lst.mode}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-num font-bold text-[#15803D] flex items-center gap-1" dir="ltr">
                              <img src={COIN_ICON_SRC} alt="$" className="w-3.5 h-3.5" />
                              {formatGameDollars(lst.priceDollars, lst.mode)}
                            </span>
                            {isOwn ? (
                              <button
                                type="button"
                                onClick={() => onCancelP2PListing(lst.id)}
                                className="px-2 py-1 bg-white hover:bg-[#FEE2E2] border border-[#24221C] text-[11px] font-bold cursor-pointer"
                                style={{ borderRadius: '4px' }}
                              >
                                ×
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                data-testid={`p2p-buy-${lst.id}`}
                                onClick={() => handleBuyP2P(lst)}
                                className="px-2.5 py-1 bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold border border-[#24221C] cursor-pointer"
                                style={{ borderRadius: '4px' }}
                              >
                                {dict.buyBtn}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
