import React, { useState } from 'react';
import {
  Building2,
  Clock,
  Coins,
  Compass,
  Crosshair,
  Flame,
  Hammer,
  Hand,
  Home,
  Pause,
  RotateCcw,
  Shield,
  Sprout,
  Swords,
  Trees,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getCrestOption } from '../game/crests';
import {
  BUILDING_BLUEPRINTS,
  COIN_SUPPLY_PACKS,
  UNIT_BLUEPRINTS,
  canAffordBuilding,
  canAffordUnit,
} from '../game/economy';
import { SpriteAtlas } from '../game/sprites';
import { BuildingKind, Resources, UnitKind, WalletProfile } from '../game/types';
import { HudSnapshot } from './BattlefieldCanvas';

interface GameHudProps {
  hud: HudSnapshot;
  resources: Resources;
  wallet: WalletProfile | null;
  sprites: SpriteAtlas;
  muted: boolean;
  touchTool: 'command' | 'pan';
  onSetTouchTool: (tool: 'command' | 'pan') => void;
  onZoomDelta: (delta: number) => void;
  onCenterCamera: () => void;
  onSelectBuildMode: (kind: BuildingKind | null) => void;
  onSetBatchSize: (size: 1 | 3 | 5) => void;
  onTrainUnit: (kind: UnitKind) => void;
  onSelectAllArmy: () => void;
  onSpendCoinPack: (packId: 'rations' | 'materials' | 'tank_squad') => void;
  onOpenWalletModal: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

const BUILD_OPTIONS: BuildingKind[] = ['house', 'apartment', 'barracks', 'farm', 'quarry'];
const UNIT_OPTIONS: UnitKind[] = [
  'rifle_square',
  'rifle_diamond',
  'rifle_scout',
  'rifle_elite',
  'tank',
];

function renderBuildingIcon(kind: BuildingKind, sprites: SpriteAtlas, className = 'w-4 h-4 shrink-0') {
  switch (kind) {
    case 'house':
      return <Home className={className} />;
    case 'apartment':
      return <Building2 className={className} />;
    case 'barracks': {
      const thumb = sprites.barracks?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="پادگان"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Shield className={className} />;
    }
    case 'farm':
      return <Sprout className={className} />;
    case 'quarry':
    default:
      return <Hammer className={className} />;
  }
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  resources,
  wallet,
  sprites,
  muted,
  touchTool,
  onSetTouchTool,
  onZoomDelta,
  onCenterCamera,
  onSelectBuildMode,
  onSetBatchSize,
  onTrainUnit,
  onSelectAllArmy,
  onSpendCoinPack,
  onOpenWalletModal,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const [mobileTab, setMobileTab] = useState<'build' | 'army' | 'tactics'>('build');

  const tensionBadge = (() => {
    if (hud.tensionPhase === 'breathing') {
      return {
        label: `تنفس ${hud.breathingRemainingSec}s`,
        cls: 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]',
        icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    if (hud.tensionPhase === 'skirmish') {
      return {
        label: 'درگیری مرزی',
        cls: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]',
        icon: <Swords className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    if (hud.tensionPhase === 'intense') {
      return {
        label: 'تنش بالا',
        cls: 'bg-[#FFEDD5] text-[#9A3412] border-[#EA580C]',
        icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    return {
      label: 'جنگ تمام‌عیار',
      cls: 'bg-[#FEE2E2] text-[#991B1B] border-[#B91C1C]',
      icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
    };
  })();

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3">
      {/* TOP PERIMETER BAR */}
      <div className="flex flex-col gap-1.5 w-full">
        <div className="flex flex-wrap items-center justify-between gap-1.5 w-full">
          {/* Resources + Army + Ration Cohesion */}
          <div
            className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 bg-[#F9F7F2]/95 border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
            style={{ borderRadius: '6px' }}
          >
            <div className="flex items-center gap-1" title="آب (تغذیه)">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <path
                  d="M12 2.5C12 2.5 5.5 10.2 5.5 14.5C5.5 18.1 8.4 21 12 21C15.6 21 18.5 18.1 18.5 14.5C18.5 10.2 12 2.5 12 2.5Z"
                  fill="#2563EB"
                  stroke="#24221C"
                  strokeWidth="1.8"
                />
              </svg>
              <span className="text-[11px] text-[#57534E]">آب</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#1D4ED8]">{hud.water}</span>
            </div>

            <div className="flex items-center gap-1" title="گندم (تغذیه)">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <path
                  d="M12 21V5M12 8L8 5M12 11L16 8M12 14L8 11M12 17L16 14"
                  stroke="#B45309"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-[11px] text-[#57534E]">گندم</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#B45309]">{hud.wheat}</span>
            </div>

            <div className="flex items-center gap-1" title="چوب (منابع ساخت پادگان و خانه)">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <polygon points="12,3 5,15 19,15" fill="#15803D" stroke="#24221C" strokeWidth="1.6" />
                <rect x="10.5" y="15" width="3" height="6" fill="#552200" />
              </svg>
              <span className="text-[11px] text-[#57534E]">چوب</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#15803D]">{hud.wood}</span>
            </div>

            <div className="flex items-center gap-1" title="سنگ (منابع ساخت پادگان و خانه)">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true">
                <polygon points="4,18 7,8 14,5 20,11 19,18" fill="#78716C" stroke="#24221C" strokeWidth="1.8" />
              </svg>
              <span className="text-[11px] text-[#57534E]">سنگ</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#44403C]">{hud.stone}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs border-r border-[#24221C]/20 pr-2">
              <span className="font-mono-num font-bold text-[#24221C]">
                ارتش {hud.popCount}/{hud.popCap}
              </span>
              <span
                className={`font-mono-num font-bold ${
                  hud.rationPct >= 90 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {hud.rationPct}%
              </span>
            </div>
          </div>

          {/* Center: Tension Phase + Castle HP & Enemy Count (Responsive Mobile + Desktop) */}
          <div
            className="pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 bg-[#F9F7F2]/95 border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
            style={{ borderRadius: '6px' }}
          >
            <span
              data-testid="tension-phase-badge"
              className={`flex items-center gap-1 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-bold border whitespace-nowrap ${tensionBadge.cls}`}
              style={{ borderRadius: '4px' }}
            >
              {tensionBadge.icon}
              <span>{tensionBadge.label}</span>
            </span>

            <div className="flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              <div className="w-12 sm:w-16 h-2 bg-[#E6DFD1] border border-[#24221C] overflow-hidden">
                <div
                  className="h-full bg-[#1D4ED8]"
                  style={{ width: `${Math.max(0, (hud.playerCastleHp / hud.playerCastleMaxHp) * 100)}%` }}
                />
              </div>
              <span className="text-[10px] sm:text-[11px] font-mono-num font-bold text-[#24221C]">
                {hud.playerCastleHp}
              </span>
            </div>

            <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold text-[#B91C1C] whitespace-nowrap">
              <Swords className="w-3.5 h-3.5 shrink-0" />
              <span className="font-mono-num">
                دشمن {hud.enemyCastlesAlive}/{hud.enemyCount}
              </span>
            </div>

            {/* Biome + Enemy Crest Mini-bars on large desktop */}
            <span
              data-testid="hud-biome-badge"
              className="hidden sm:flex items-center gap-1 text-[10px] font-bold text-[#14532D] bg-[#DCFCE7] px-1.5 py-0.5 border border-[#15803D]/50 whitespace-nowrap"
              style={{ borderRadius: '4px' }}
              title={`اقلیم نقشه: ${hud.biomeLabelFa}`}
            >
              <Trees className="w-3 h-3 shrink-0" />
              <span>{hud.biomeLabelFa}</span>
            </span>

            <div className="hidden lg:flex items-center gap-1.5 border-r border-[#24221C]/20 pr-2">
              {hud.enemyCastles.slice(0, 5).map((ec) => {
                const ecCrest = getCrestOption(ec.crestId);
                return (
                  <div key={ec.faction} className="flex items-center gap-1" title={`قلعه ${ec.labelFa}: ${ec.hp}`}>
                    <img
                      src={ecCrest.src}
                      alt={ec.labelFa}
                      referrerPolicy="no-referrer"
                      className={`w-3.5 h-3.5 object-cover border border-[#24221C]/50 ${ec.hp <= 0 ? 'opacity-35 grayscale' : ''}`}
                      style={{ borderRadius: '2px' }}
                    />
                    <div className="w-5 h-1.5 bg-[#E6DFD1] border border-[#24221C]/70 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          backgroundColor: ec.color,
                          width: `${Math.max(0, (ec.hp / ec.maxHp) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
              {hud.enemyCastles.length > 5 && (
                <span className="text-[10px] font-mono-num text-[#57534E]">
                  +{hud.enemyCastles.length - 5}
                </span>
              )}
            </div>
          </div>

          {/* Top Right: Mode Badge / Live Wallet + Utility Icons */}
          <div className="pointer-events-auto flex items-center gap-1">
            {hud.mode === 'demo' ? (
              <div
                data-testid="demo-player-badge"
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F9F7F2]/95 border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[11px] sm:text-xs font-bold text-[#24221C] whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                <img
                  src={getCrestOption(hud.playerCrestId).src}
                  alt={getCrestOption(hud.playerCrestId).labelFa}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-cover border border-[#24221C]/60"
                  style={{ borderRadius: '3px' }}
                />
                <span>دمو · {hud.demoPlayerName || 'فرمانده'}</span>
              </div>
            ) : (
              <>
                <div
                  data-testid="live-earnings-badge"
                  className="flex items-center gap-1 px-2 py-1.5 bg-[#DCFCE7] border border-[#15803D] shadow-[2px_2px_0px_#24221C] text-[11px] font-bold text-[#14532D] whitespace-nowrap"
                  style={{ borderRadius: '6px' }}
                  title="هر کوین جایزه نبرد معادل $0.50 به‌صورت خودکار به کیف پول شما واریز می‌شود"
                >
                  <Coins className="w-3.5 h-3.5 text-[#15803D]" />
                  <span className="font-mono-num" dir="ltr">
                    +{hud.liveCoinsEarned} ($
                    {(hud.liveCoinsEarned * 0.5).toFixed(2)})
                  </span>
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenWalletModal();
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F9F7F2]/95 hover:bg-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[11px] sm:text-xs font-bold text-[#24221C] cursor-pointer whitespace-nowrap"
                  style={{ borderRadius: '6px' }}
                >
                  <img
                    src={getCrestOption(hud.playerCrestId).src}
                    alt={getCrestOption(hud.playerCrestId).labelFa}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-cover border border-[#24221C]/60"
                    style={{ borderRadius: '3px' }}
                  />
                  <Wallet className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span className="font-mono-num" data-testid="hud-coin-balance">
                    {wallet ? `${wallet.coinBalance} کوین` : 'کیف پول'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label="Center Camera"
              title="دوربین روی قلعه"
              onClick={(e) => {
                e.currentTarget.blur();
                onCenterCamera();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[#F9F7F2]/95 hover:bg-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[#24221C] cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="صدا [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[#F9F7F2]/95 hover:bg-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[#24221C] cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game [P]"
              title="توقف [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[#F9F7F2]/95 hover:bg-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[#24221C] cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              <Pause className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Match [R]"
              title="شروع مجدد [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-8 h-8 flex items-center justify-center bg-[#F9F7F2]/95 hover:bg-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[#24221C] cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE FLOATING TOUCH MODE & ZOOM CONTROLS (RIGHT SIDE ABOVE DOCK, OPPOSITE LEFT MINIMAP) */}
      <div className="flex md:hidden justify-end pointer-events-none my-auto" dir="ltr">
        <div
          dir="rtl"
          className="pointer-events-auto flex flex-col gap-1.5 bg-[#F9F7F2]/95 p-1.5 border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
          style={{ borderRadius: '8px' }}
        >
          <button
            type="button"
            onClick={() => onSetTouchTool(touchTool === 'command' ? 'pan' : 'command')}
            data-testid="mobile-touch-tool-btn"
            className={`px-2 py-1.5 text-[10px] font-bold border flex items-center gap-1 cursor-pointer ${
              touchTool === 'command'
                ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                : 'bg-[#FEF3C7] text-[#24221C] border-[#24221C]'
            }`}
            style={{ borderRadius: '5px' }}
          >
            {touchTool === 'command' ? <Crosshair className="w-3.5 h-3.5" /> : <Hand className="w-3.5 h-3.5" />}
            <span>{touchTool === 'command' ? 'فرمان' : 'نقشه'}</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="بزرگنمایی"
              onClick={() => onZoomDelta(0.12)}
              className="flex-1 p-1.5 bg-white border border-[#24221C]/60 flex items-center justify-center cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="کوچکنمایی"
              onClick={() => onZoomDelta(-0.12)}
              className="flex-1 p-1.5 bg-white border border-[#24221C]/60 flex items-center justify-center cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* BOTTOM COMMAND DOCK */}
      <div className="flex flex-col gap-1 w-full max-w-[1400px] mx-auto">
        {/* Compact Status / Event Banner */}
        <div className="flex flex-wrap items-center justify-between gap-1 px-0.5 text-[10px] sm:text-[11px] font-medium text-[#24221C]">
          <div className="flex items-center gap-1.5 max-w-full">
            <span className="bg-[#F9F7F2]/95 px-2 py-0.5 border border-[#24221C]/50 truncate max-w-full" style={{ borderRadius: '4px' }}>
              {hud.activeBuildMode
                ? `ساخت «${BUILDING_BLUEPRINTS[hud.activeBuildMode].labelFa}»: روی زمین قلمرو خود لمس/کلیک کنید`
                : hud.eventMessage}
            </span>
            {hud.activeBuildMode && (
              <button
                type="button"
                onClick={() => onSelectBuildMode(null)}
                className="pointer-events-auto px-2 py-0.5 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border border-[#B91C1C] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                style={{ borderRadius: '4px' }}
              >
                <X className="w-3 h-3" />
                <span>لغو ساخت</span>
              </button>
            )}
          </div>
          {hud.selectedUnitCount > 0 && (
            <span className="bg-[#1D4ED8] text-white px-2 py-0.5 font-mono-num whitespace-nowrap" style={{ borderRadius: '4px' }}>
              {hud.selectedUnitCount} نیرو آماده فرمان
            </span>
          )}
        </div>

        {/* MOBILE ICONIFIED TABBED STRATEGIC MENU (< md, ZERO horizontal cutoff) */}
        <div
          className="flex flex-col md:hidden pointer-events-auto bg-[#F9F7F2] border-2 border-[#24221C] shadow-[4px_4px_0px_#24221C] overflow-hidden"
          style={{ borderRadius: '8px' }}
        >
          {/* Mobile Tab Selector */}
          <div className="grid grid-cols-3 border-b border-[#24221C]/20 bg-[#EDE7DA]">
            <button
              type="button"
              onClick={() => setMobileTab('build')}
              data-testid="mobile-tab-build"
              className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileTab === 'build' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Hammer className="w-4 h-4" />
              <span>ساخت‌وساز</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('army')}
              data-testid="mobile-tab-army"
              className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 border-r border-l border-[#24221C]/20 cursor-pointer ${
                mobileTab === 'army' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Swords className="w-4 h-4" />
              <span>پادگان ({hud.queueCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('tactics')}
              data-testid="mobile-tab-tactics"
              className={`py-2 px-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                mobileTab === 'tactics' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>فرماندهی</span>
            </button>
          </div>

          {/* Mobile Tab Content */}
          <div className="p-2">
            {mobileTab === 'build' && (
              <div className="grid grid-cols-5 gap-1">
                {BUILD_OPTIONS.map((kind) => {
                  const bp = BUILDING_BLUEPRINTS[kind];
                  const active = hud.activeBuildMode === kind;
                  const affordable = canAffordBuilding(resources, kind);
                  const shortLabel =
                    kind === 'house'
                      ? 'خانه'
                      : kind === 'apartment'
                        ? 'برج'
                        : kind === 'barracks'
                          ? 'پادگان'
                          : kind === 'farm'
                            ? 'مزرعه'
                            : 'کارگاه';
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => onSelectBuildMode(active ? null : kind)}
                      className={`py-1.5 px-1 border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                        active
                          ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                          : affordable
                            ? 'bg-white text-[#24221C] border-[#24221C]'
                            : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      {renderBuildingIcon(kind, sprites, 'w-4 h-4')}
                      <span className="text-[10px] font-bold">{shortLabel}</span>
                      <span className="text-[8px] font-mono-num opacity-85">
                        {bp.woodCost}/{bp.stoneCost}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {mobileTab === 'army' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {([1, 3, 5] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onSetBatchSize(sz)}
                        className={`px-2 py-1 text-[10px] font-mono-num font-bold border cursor-pointer ${
                          hud.deployBatchSize === sz
                            ? 'bg-[#24221C] text-white border-[#24221C]'
                            : 'bg-white text-[#24221C] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '4px' }}
                      >
                        x{sz}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onSelectAllArmy}
                    className="px-2.5 py-1 bg-[#1D4ED8] text-white text-[10px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                    style={{ borderRadius: '5px' }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>انتخاب کل ارتش</span>
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {UNIT_OPTIONS.map((kind) => {
                    const bp = UNIT_BLUEPRINTS[kind];
                    const affordable = canAffordUnit(resources, kind);
                    const thumb = sprites[kind]?.dataUrl;
                    const shortUnit =
                      kind === 'rifle_square'
                        ? 'تفنگدار'
                        : kind === 'rifle_diamond'
                          ? 'تکاور'
                          : kind === 'rifle_scout'
                            ? 'پیشرو'
                            : kind === 'rifle_elite'
                              ? 'گارد'
                              : 'تانک';
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => onTrainUnit(kind)}
                        className={`py-1 px-0.5 border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          affordable
                            ? 'bg-white text-[#24221C] border-[#24221C]'
                            : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={bp.labelFa}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 object-contain"
                          />
                        )}
                        <span className="text-[10px] font-bold">{shortUnit}</span>
                        <span className="text-[8px] font-mono-num opacity-80">
                          {bp.waterCost}·{bp.wheatCost}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mobileTab === 'tactics' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSelectAllArmy}
                  className="flex-1 py-2 px-2 bg-[#1D4ED8] text-white text-[11px] font-bold border border-[#24221C] flex items-center justify-center gap-1 cursor-pointer"
                  style={{ borderRadius: '6px' }}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>کل ارتش</span>
                </button>
                <button
                  type="button"
                  onClick={onCenterCamera}
                  className="py-2 px-2.5 bg-white text-[#24221C] text-[11px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                  style={{ borderRadius: '6px' }}
                >
                  <Compass className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>قلعه من</span>
                </button>
                {hud.mode === 'live' &&
                  COIN_SUPPLY_PACKS.map((pack) => (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => onSpendCoinPack(pack.id)}
                      className="py-2 px-2 bg-[#FEF3C7] text-[#24221C] text-[10px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                      style={{ borderRadius: '6px' }}
                    >
                      <Coins className="w-3.5 h-3.5 text-[#B45309]" />
                      <span>
                        {pack.id === 'rations' ? 'غذا' : pack.id === 'materials' ? 'مصالح' : 'تانک'} ({pack.coinCost}$)
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP ICONIFIED STRATEGIC BAR (>= md) */}
        <div
          className="hidden md:flex pointer-events-auto items-center justify-between gap-1.5 px-2.5 py-1.5 bg-[#F9F7F2] border border-[#24221C] shadow-[3px_3px_0px_#24221C] overflow-x-auto"
          style={{ borderRadius: '7px' }}
        >
          {/* Iconified Building Buttons */}
          <div className="flex items-center gap-1 shrink-0">
            {BUILD_OPTIONS.map((kind) => {
              const bp = BUILDING_BLUEPRINTS[kind];
              const active = hud.activeBuildMode === kind;
              const affordable = canAffordBuilding(resources, kind);
              const shortLabel =
                kind === 'house'
                  ? 'خانه'
                  : kind === 'apartment'
                    ? 'برج'
                    : kind === 'barracks'
                      ? 'پادگان'
                      : kind === 'farm'
                        ? 'مزرعه'
                        : 'کارگاه';
              return (
                <button
                  key={kind}
                  type="button"
                  tabIndex={-1}
                  title={`${bp.labelFa} — ${bp.roleHint}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectBuildMode(active ? null : kind);
                  }}
                  className={`px-2 py-1 border text-right transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                      : affordable
                        ? 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]'
                        : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                  }`}
                  style={{ borderRadius: '5px' }}
                >
                  {renderBuildingIcon(kind, sprites, 'w-4 h-4 shrink-0')}
                  <div className="flex flex-col">
                    <span className="text-[11px] font-bold whitespace-nowrap">{shortLabel}</span>
                    <span className="text-[9px] font-mono-num opacity-85 whitespace-nowrap">
                      {bp.woodCost}چ/{bp.stoneCost}س
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="h-7 w-px bg-[#24221C]/20 shrink-0" aria-hidden="true" />

          {/* Barracks Training + Sprite Icons */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-0.5">
                {([1, 3, 5] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    tabIndex={-1}
                    title={`تعداد اعزام: ${sz}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetBatchSize(sz);
                    }}
                    className={`px-1 py-0.5 text-[10px] font-mono-num font-bold border cursor-pointer ${
                      hud.deployBatchSize === sz
                        ? 'bg-[#24221C] text-white border-[#24221C]'
                        : 'bg-white text-[#24221C] border-[#24221C]/30'
                    }`}
                    style={{ borderRadius: '3px' }}
                  >
                    x{sz}
                  </button>
                ))}
              </div>
              <span className="text-[9px] font-mono-num text-[#57534E] text-center">
                {hud.queueCount > 0 ? `صف: ${hud.queueCount}` : 'پادگان'}
              </span>
            </div>

            {UNIT_OPTIONS.map((kind) => {
              const bp = UNIT_BLUEPRINTS[kind];
              const affordable = canAffordUnit(resources, kind);
              const thumb = sprites[kind]?.dataUrl;
              const shortUnit =
                kind === 'rifle_square'
                  ? 'تفنگدار'
                  : kind === 'rifle_diamond'
                    ? 'تکاور'
                    : kind === 'rifle_scout'
                      ? 'پیشرو'
                      : kind === 'rifle_elite'
                        ? 'گارد آبی'
                        : 'تانک';
              return (
                <button
                  key={kind}
                  type="button"
                  tabIndex={-1}
                  title={`${bp.labelFa} — ${bp.roleHint}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTrainUnit(kind);
                  }}
                  className={`px-1.5 py-1 border flex items-center gap-1 cursor-pointer transition-colors ${
                    affordable
                      ? 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]'
                      : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                  }`}
                  style={{ borderRadius: '5px' }}
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt={bp.labelFa}
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 object-contain shrink-0"
                    />
                  )}
                  <div className="flex flex-col text-right">
                    <span className="text-[11px] font-bold whitespace-nowrap">{shortUnit}</span>
                    <span className="text-[9px] font-mono-num opacity-80 whitespace-nowrap">
                      {bp.waterCost}آب·{bp.wheatCost}گ
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="h-7 w-px bg-[#24221C]/20 shrink-0" aria-hidden="true" />

          {/* Tactical & Live Coin Supply Packs */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectAllArmy();
              }}
              className="px-2 py-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white border border-[#24221C] text-[11px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
              style={{ borderRadius: '5px' }}
            >
              <Users className="w-3.5 h-3.5" />
              <span>کل ارتش [A]</span>
            </button>

            {hud.mode === 'live' &&
              COIN_SUPPLY_PACKS.map((pack) => {
                const shortPack =
                  pack.id === 'rations'
                    ? '+آب/گندم'
                    : pack.id === 'materials'
                      ? '+چوب/سنگ'
                      : '+تانک';
                return (
                  <button
                    key={pack.id}
                    type="button"
                    tabIndex={-1}
                    title={`${pack.labelFa} — ${pack.roleHint}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSpendCoinPack(pack.id);
                    }}
                    className="px-1.5 py-1.5 bg-[#FEF3C7] hover:bg-[#FDE68A] border border-[#24221C] text-[#24221C] text-[11px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                    style={{ borderRadius: '5px' }}
                  >
                    <Coins className="w-3 h-3 text-[#B45309]" />
                    <span>{shortPack}</span>
                    <span className="font-mono-num text-[#92400E]">({pack.coinCost}$)</span>
                  </button>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
