import React, { useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Coins,
  Compass,
  Crosshair,
  Flame,
  Hammer,
  Hand,
  Handshake,
  Home,
  Pause,
  Rocket,
  RotateCcw,
  Shield,
  Sprout,
  Store,
  Swords,
  Trash2,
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
  COIN_ICON_SRC,
  COIN_SUPPLY_PACKS,
  MISSILE_BLUEPRINTS,
  UNIT_BLUEPRINTS,
  canAffordBuilding,
  canAffordUnitFull,
  formatGameDollars,
  getBuildingDollarCost,
  getUnitDollarCost,
} from '../game/economy';
import { SpriteAtlas } from '../game/sprites';
import {
  BuildingKind,
  LanguageCode,
  MissileKind,
  Resources,
  UnitKind,
  WalletProfile,
} from '../game/types';
import { getBiomeLabel, t } from '../i18n/translations';
import { HudSnapshot } from './BattlefieldCanvas';

interface GameHudProps {
  lang: LanguageCode;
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
  onSelectMissileKind: (kind: MissileKind | null) => void;
  onDemolishSelectedBuilding: () => void;
  onTransferToAlliedBase: (targetBuildingId: string) => void;
  onSetBatchSize: (size: 1 | 3 | 5) => void;
  onTrainUnit: (kind: UnitKind) => void;
  onCycleBarracks: () => void;
  onSelectAllArmy: () => void;
  onDeselectUnits: () => void;
  onSpendCoinPack: (packId: 'rations' | 'materials' | 'tank_squad') => void;
  onOpenWalletModal: () => void;
  onOpenDiplomacy: () => void;
  onOpenMarket: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

const BUILD_OPTIONS: BuildingKind[] = ['house', 'apartment', 'barracks', 'farm', 'quarry', 'wall', 'trench'];
const MISSILE_OPTIONS: MissileKind[] = ['missile_1', 'missile_2', 'missile_3'];
const UNIT_OPTIONS: UnitKind[] = [
  'rifle_square',
  'rifle_diamond',
  'rifle_scout',
  'rifle_elite',
  'flag_bearer',
  'bomber',
  'tank',
];

function formatCompactUsd(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (amount >= 1000) {
    const k = amount / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return `$${amount}`;
}

function renderBuildingIcon(kind: BuildingKind, sprites: SpriteAtlas, className = 'w-4 h-4 shrink-0') {
  switch (kind) {
    case 'house': {
      const thumb = sprites.house?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="House"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Home className={className} />;
    }
    case 'apartment': {
      const thumb = sprites.apartment_mid?.dataUrl || sprites.apartment_tall?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="Tower"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Building2 className={className} />;
    }
    case 'barracks': {
      const thumb = sprites.barracks?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="Barracks"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Shield className={className} />;
    }
    case 'farm': {
      const thumb = sprites.farm?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="Farm"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Sprout className={className} />;
    }
    case 'wall':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <polygon points="3,8 8,4 21,4 16,8" fill="#A47148" stroke="#24221C" strokeWidth="1.5" />
          <rect x="3" y="8" width="13" height="12" fill="#6E4427" stroke="#24221C" strokeWidth="1.5" />
          <polygon points="16,8 21,4 21,16 16,20" fill="#4B2E1A" stroke="#24221C" strokeWidth="1.5" />
        </svg>
      );
    case 'trench':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <rect x="2" y="13" width="20" height="7" rx="1" fill="#4A3B28" stroke="#24221C" strokeWidth="1.4" />
          <ellipse cx="7" cy="11" rx="4.2" ry="2.6" fill="#C2A673" stroke="#24221C" strokeWidth="1.3" />
          <ellipse cx="13" cy="11" rx="4.2" ry="2.6" fill="#A88B59" stroke="#24221C" strokeWidth="1.3" />
          <ellipse cx="18" cy="11" rx="3.5" ry="2.5" fill="#C2A673" stroke="#24221C" strokeWidth="1.3" />
          <ellipse cx="10" cy="8" rx="4" ry="2.4" fill="#C2A673" stroke="#24221C" strokeWidth="1.3" />
          <ellipse cx="16" cy="8" rx="4" ry="2.4" fill="#A88B59" stroke="#24221C" strokeWidth="1.3" />
        </svg>
      );
    case 'quarry':
    default: {
      const thumb = sprites.quarry?.dataUrl;
      if (thumb) {
        return (
          <img
            src={thumb}
            alt="Workshop"
            referrerPolicy="no-referrer"
            className={`${className} object-contain`}
          />
        );
      }
      return <Hammer className={className} />;
    }
  }
}

export const GameHud: React.FC<GameHudProps> = ({
  lang,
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
  onSelectMissileKind,
  onDemolishSelectedBuilding,
  onTransferToAlliedBase,
  onSetBatchSize,
  onTrainUnit,
  onCycleBarracks,
  onSelectAllArmy,
  onDeselectUnits,
  onSpendCoinPack,
  onOpenWalletModal,
  onOpenDiplomacy,
  onOpenMarket,
  onToggleMute,
  onTogglePause,
  onRestart,
}) => {
  const [mobileTab, setMobileTab] = useState<'build' | 'army' | 'tactics'>('build');
  const dict = t(lang);

  const getBuildingShortLabel = (kind: BuildingKind): string => {
    switch (kind) {
      case 'house':
        return dict.house;
      case 'apartment':
        return dict.apartment;
      case 'barracks':
        return dict.barracks;
      case 'farm':
        return dict.farm;
      case 'wall':
        return dict.wall;
      case 'trench':
        return dict.trench;
      case 'quarry':
      default:
        return dict.quarry;
    }
  };

  const getUnitShortLabel = (kind: UnitKind): string => {
    switch (kind) {
      case 'rifle_square':
        return dict.rifleSquare;
      case 'rifle_diamond':
        return dict.rifleDiamond;
      case 'rifle_scout':
        return dict.rifleScout;
      case 'rifle_elite':
        return dict.rifleElite;
      case 'bomber':
        return dict.bomber;
      case 'flag_bearer':
        return dict.flagBearer;
      case 'tank':
      default:
        return dict.tank;
    }
  };

  const tensionBadge = (() => {
    if (hud.tensionPhase === 'skirmish') {
      return {
        label: 'I · Skirmish',
        cls: 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]',
        icon: <Swords className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    if (hud.tensionPhase === 'intense') {
      return {
        label: 'II · Intense',
        cls: 'bg-[#FFEDD5] text-[#9A3412] border-[#EA580C]',
        icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
      };
    }
    return {
      label: 'III · Total War',
      cls: 'bg-[#FEE2E2] text-[#991B1B] border-[#B91C1C]',
      icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
    };
  })();

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3">
      {/* TOP PERIMETER BAR */}
      <div className="flex flex-col gap-1.5 w-full">
        <div className="flex flex-wrap items-center justify-between gap-1.5 w-full">
          {/* Resources + Game Dollars + Army */}
          <div
            className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-2.5 px-2.5 sm:px-3 py-1.5 bg-[#F9F7F2]/95 border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
            style={{ borderRadius: '6px' }}
          >
            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path
                  d="M12 2.5C12 2.5 5.5 10.2 5.5 14.5C5.5 18.1 8.4 21 12 21C15.6 21 18.5 18.1 18.5 14.5C18.5 10.2 12 2.5 12 2.5Z"
                  fill="#2563EB"
                  stroke="#24221C"
                  strokeWidth="1.8"
                />
              </svg>
              <span className="text-[11px] text-[#57534E]">{dict.water}</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#1D4ED8]">{hud.water}</span>
            </div>

            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path
                  d="M12 21V5M12 8L8 5M12 11L16 8M12 14L8 11M12 17L16 14"
                  stroke="#B45309"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-[11px] text-[#57534E]">{dict.wheat}</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#B45309]">{hud.wheat}</span>
            </div>

            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <polygon points="12,3 5,15 19,15" fill="#15803D" stroke="#24221C" strokeWidth="1.6" />
                <rect x="10.5" y="15" width="3" height="6" fill="#552200" />
              </svg>
              <span className="text-[11px] text-[#57534E]">{dict.wood}</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#15803D]">{hud.wood}</span>
            </div>

            <div className="flex items-center gap-1">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <polygon points="4,18 7,8 14,5 20,11 19,18" fill="#78716C" stroke="#24221C" strokeWidth="1.8" />
              </svg>
              <span className="text-[11px] text-[#57534E]">{dict.stone}</span>
              <span className="text-xs sm:text-sm font-bold font-mono-num text-[#44403C]">{hud.stone}</span>
            </div>

            {/* Game Dollars Reserve with Bronze Coin SVG */}
            <div
              data-testid="hud-game-dollars"
              title={dict.gameDollarsLabel}
              className="flex items-center gap-1 px-1.5 py-0.5 bg-[#FEF3C7] border border-[#24221C] font-mono-num font-extrabold text-xs sm:text-sm text-[#92400E]"
              style={{ borderRadius: '4px' }}
              dir="ltr"
            >
              <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4 shrink-0" />
              <span>{formatGameDollars(hud.gameDollars, hud.mode)}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs border-s border-[#24221C]/20 ps-2">
              <Users className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              <span
                data-testid="hud-population"
                className="font-mono-num font-bold text-[#24221C]"
                title={
                  lang === 'fa'
                    ? `نظامی: ${hud.militaryPop} · کارگر مزرعه/کارگاه: ${hud.workerPop} · بازده نیروی کار: ${hud.workforceEffPct}%`
                    : `Army: ${hud.militaryPop} · Workers: ${hud.workerPop} · Efficiency: ${hud.workforceEffPct}%`
                }
              >
                {dict.populationLabel}: {hud.popCount}/{hud.popCap}
              </span>
              <span
                data-testid="hud-workforce-breakdown"
                className="hidden sm:inline font-mono-num text-[10px] text-[#57534E]"
                dir="ltr"
              >
                ({hud.militaryPop}⚔+{hud.workerPop}⚒)
              </span>
              {hud.workforceEffPct < 100 && (
                <span
                  data-testid="hud-workforce-eff"
                  className="font-mono-num text-[10px] font-bold text-[#B45309]"
                  title={lang === 'fa' ? 'کمبود جمعیت کارگر' : 'Worker shortage'}
                >
                  ⚒{hud.workforceEffPct}%
                </span>
              )}
              <span
                className={`font-mono-num font-bold ${
                  hud.rationPct >= 90 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {hud.rationPct}%
              </span>
              <span
                data-testid="hud-territory-area"
                className="font-mono-num font-bold text-[#14532D] bg-[#DCFCE7] border border-[#15803D]/40 px-1.5 py-0.5 text-[10px]"
                style={{ borderRadius: '4px' }}
                title={dict.territoryAreaLabel}
              >
                {dict.territoryAreaLabel}: {hud.territoryAreaSqM.toLocaleString('en-US')}
              </span>
            </div>
          </div>

          {/* Center: Tension Phase + Castle HP & Enemy Count */}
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
                {dict.enemiesLabel} {hud.enemyCastlesAlive}/{hud.enemyCount}
              </span>
            </div>

            <span
              data-testid="hud-biome-badge"
              className="hidden sm:flex items-center gap-1 text-[10px] font-bold text-[#14532D] bg-[#DCFCE7] px-1.5 py-0.5 border border-[#15803D]/50 whitespace-nowrap"
              style={{ borderRadius: '4px' }}
            >
              <Trees className="w-3 h-3 shrink-0" />
              <span>{getBiomeLabel(lang, hud.biome)}</span>
            </span>

            <div className="hidden lg:flex items-center gap-1.5 border-s border-[#24221C]/20 ps-2">
              {hud.enemyCastles.slice(0, 5).map((ec) => {
                const ecCrest = getCrestOption(ec.crestId);
                return (
                  <div key={ec.faction} className="flex items-center gap-1" title={`${ec.labelFa}: ${ec.hp}`}>
                    <img
                      src={ecCrest.src}
                      alt={ec.labelFa}
                      referrerPolicy="no-referrer"
                      className={`w-3.5 h-3.5 object-cover border border-[#24221C]/50 ${ec.hp <= 0 ? 'opacity-25 grayscale' : ''}`}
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

          {/* Top Right: Mode / Multiplayer Room Badge + Utility Icons */}
          <div className="pointer-events-auto flex items-center gap-1">
            {hud.roomCode && (
              <span
                data-testid="hud-room-code-badge"
                className="px-2 py-1.5 bg-[#1D4ED8] text-white border border-[#24221C] text-[11px] font-mono-num font-bold"
                style={{ borderRadius: '6px' }}
                dir="ltr"
              >
                MP {hud.roomCode}
              </span>
            )}

            {hud.mode === 'demo' ? (
              <div
                data-testid="demo-player-badge"
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#F9F7F2]/95 border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[11px] sm:text-xs font-bold text-[#24221C] whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                <img
                  src={getCrestOption(hud.playerCrestId).src}
                  alt={hud.demoPlayerName}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-cover border border-[#24221C]/60"
                  style={{ borderRadius: '3px' }}
                />
                <span>{hud.demoPlayerName || 'Commander'}</span>
              </div>
            ) : (
              <>
                <div
                  data-testid="live-earnings-badge"
                  className="flex items-center gap-1 px-2 py-1.5 bg-[#DCFCE7] border border-[#15803D] shadow-[2px_2px_0px_#24221C] text-[11px] font-bold text-[#14532D] whitespace-nowrap"
                  style={{ borderRadius: '6px' }}
                >
                  <Coins className="w-3.5 h-3.5 text-[#15803D]" />
                  <span className="font-mono-num" dir="ltr">
                    +{hud.liveCoinsEarned} (${(hud.liveCoinsEarned * 0.5).toFixed(2)})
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
                    alt={hud.demoPlayerName}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-cover border border-[#24221C]/60"
                    style={{ borderRadius: '3px' }}
                  />
                  <Wallet className="w-3.5 h-3.5 text-[#7C3AED]" />
                  <span className="font-mono-num" data-testid="hud-coin-balance">
                    {wallet ? `${wallet.coinBalance}` : 'Wallet'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label="Center Camera"
              title={dict.myCastle}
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

      {/* MOBILE FLOATING TOUCH MODE & ZOOM CONTROLS */}
      <div className="flex md:hidden justify-end pointer-events-none my-auto" dir="ltr">
        <div
          dir={lang === 'fa' ? 'rtl' : 'ltr'}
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
            <span>{touchTool === 'command' ? dict.toolCommand : dict.toolPan}</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Zoom In"
              onClick={() => onZoomDelta(0.12)}
              className="flex-1 p-1.5 bg-white border border-[#24221C]/60 flex items-center justify-center cursor-pointer"
              style={{ borderRadius: '4px' }}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Zoom Out"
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
      <div className="flex flex-col gap-1 w-full max-w-[1440px] mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-1 px-0.5 text-[10px] sm:text-[11px] font-medium text-[#24221C]">
          <div className="flex flex-wrap items-center gap-1.5 max-w-full">
            <span className="bg-[#F9F7F2]/95 px-2 py-0.5 border border-[#24221C]/50 truncate max-w-full" style={{ borderRadius: '4px' }}>
              {hud.selectedMissileKind
                ? lang === 'fa'
                  ? `${MISSILE_BLUEPRINTS[hud.selectedMissileKind].labelFa} مستقر و آماده شلیک (${MISSILE_BLUEPRINTS[hud.selectedMissileKind].rangeKm} ${dict.kmLabel}) → روی هدف کلیک کنید`
                  : `${MISSILE_BLUEPRINTS[hud.selectedMissileKind].labelFa} armed (${MISSILE_BLUEPRINTS[hud.selectedMissileKind].rangeKm} ${dict.kmLabel}) → Click target`
                : hud.activeMissileKind
                  ? lang === 'fa'
                    ? `${MISSILE_BLUEPRINTS[hud.activeMissileKind].labelFa} → محل استقرار داخل قلمرو را انتخاب کنید`
                    : `${MISSILE_BLUEPRINTS[hud.activeMissileKind].labelFa} → Place pad inside territory`
                  : hud.activeBuildMode
                    ? `${getBuildingShortLabel(hud.activeBuildMode)} → Click / Tap map`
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
                <span>{dict.cancelBuild}</span>
              </button>
            )}
            {(hud.activeMissileKind || hud.selectedMissileId) && (
              <button
                type="button"
                data-testid="hud-cancel-missile-btn"
                onClick={() => onSelectMissileKind(null)}
                className="pointer-events-auto px-2 py-0.5 bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border border-[#B91C1C] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                style={{ borderRadius: '4px' }}
              >
                <X className="w-3 h-3" />
                <span>{dict.cancelBuild}</span>
              </button>
            )}
            {hud.selectedBuildingIsDemolishable && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-demolish-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDemolishSelectedBuilding();
                }}
                className="pointer-events-auto px-2 py-0.5 bg-[#B91C1C] hover:bg-[#991B1B] text-white border border-[#24221C] font-bold flex items-center gap-1 cursor-pointer shrink-0 shadow-[2px_2px_0px_#24221C]"
                style={{ borderRadius: '4px' }}
              >
                <Trash2 className="w-3 h-3" />
                <span>
                  {dict.demolishBtn}
                  {hud.selectedBuildingName ? ` (${hud.selectedBuildingName})` : ''}
                </span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Desktop Ballistic Missile Launcher Pod */}
            <div
              className="hidden md:flex pointer-events-auto items-center gap-1 bg-[#F9F7F2]/95 px-1.5 py-0.5 border border-[#24221C] shadow-[2px_2px_0px_#24221C]"
              style={{ borderRadius: '5px' }}
            >
              <Rocket className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
              {MISSILE_OPTIONS.map((mKind, idx) => {
                const mbp = MISSILE_BLUEPRINTS[mKind];
                const active = hud.activeMissileKind === mKind;
                const affordable = hud.gameDollars >= mbp.costDollars;
                const thumb = sprites[mKind]?.dataUrl;
                const mLabel = idx === 0 ? dict.missile1 : idx === 1 ? dict.missile2 : dict.missile3;
                return (
                  <button
                    key={mKind}
                    type="button"
                    tabIndex={-1}
                    data-testid={`hud-missile-${mKind}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectMissileKind(active ? null : mKind);
                    }}
                    title={`${mLabel} · ${formatCompactUsd(mbp.costDollars)} · ${mbp.rangeKm} km`}
                    className={`px-1.5 py-0.5 border flex items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#B91C1C] text-white border-[#24221C]'
                        : affordable
                          ? 'bg-white hover:bg-[#FEE2E2] text-[#24221C] border-[#24221C]'
                          : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                    }`}
                    style={{ borderRadius: '4px' }}
                  >
                    {thumb && (
                      <img
                        src={thumb}
                        alt={mLabel}
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 object-contain shrink-0"
                      />
                    )}
                    <span className="text-[10px] font-bold whitespace-nowrap">{mLabel}</span>
                    <span className="text-[9px] font-mono-num opacity-85" dir="ltr">
                      {formatCompactUsd(mbp.costDollars)} · {mbp.rangeKm}km
                    </span>
                  </button>
                );
              })}
            </div>

            {hud.selectedUnitCount > 0 && hud.alliedBarracks.length > 0 && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-transfer-ally-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTransferToAlliedBase(hud.alliedBarracks[0].id);
                }}
                className="pointer-events-auto flex items-center gap-1 bg-[#15803D] hover:bg-[#166534] text-white px-2 py-1 border border-[#24221C] font-bold whitespace-nowrap cursor-pointer shadow-[2px_2px_0px_#24221C]"
                style={{ borderRadius: '4px' }}
                title={`${hud.alliedBarracks[0].name} (${hud.alliedBarracks[0].ownerLabel})`}
              >
                <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {dict.transferToAllyBtn}: {hud.alliedBarracks[0].name}
                </span>
              </button>
            )}

            {hud.selectedUnitCount > 0 && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-deselect-units-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDeselectUnits();
                }}
                className="pointer-events-auto flex items-center gap-1 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white px-2.5 py-1 border border-[#24221C] font-mono-num font-bold whitespace-nowrap cursor-pointer shadow-[2px_2px_0px_#24221C]"
                style={{ borderRadius: '4px' }}
                title={dict.cancelBuild}
              >
                <span>
                  {hud.selectedUnitCount} {dict.army}
                </span>
                <X className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>

        {/* MOBILE ICONIFIED TABBED MENU (< md) */}
        <div
          className="flex flex-col md:hidden pointer-events-auto bg-[#F9F7F2] border-2 border-[#24221C] shadow-[4px_4px_0px_#24221C] overflow-hidden"
          style={{ borderRadius: '8px' }}
        >
          <div className="grid grid-cols-5 border-b border-[#24221C]/20 bg-[#EDE7DA]">
            <button
              type="button"
              onClick={() => setMobileTab('build')}
              data-testid="mobile-tab-build"
              className={`py-2 px-1 text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                mobileTab === 'build' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>{dict.tabBuild}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('army')}
              data-testid="mobile-tab-army"
              className={`py-2 px-1 text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 border-s border-[#24221C]/20 cursor-pointer ${
                mobileTab === 'army' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{dict.tabArmy}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('tactics')}
              data-testid="mobile-tab-tactics"
              className={`py-2 px-1 text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 border-s border-[#24221C]/20 cursor-pointer ${
                mobileTab === 'tactics' ? 'bg-[#1D4ED8] text-white' : 'text-[#24221C]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{dict.tabTactics}</span>
            </button>
            <button
              type="button"
              onClick={onOpenDiplomacy}
              data-testid="mobile-tab-diplomacy"
              className="py-2 px-1 text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 border-s border-[#24221C]/20 bg-[#FEF3C7] text-[#92400E] cursor-pointer"
            >
              <Handshake className="w-3.5 h-3.5" />
              <span>{dict.tabDiplomacy}</span>
            </button>
            <button
              type="button"
              onClick={onOpenMarket}
              data-testid="mobile-tab-market"
              className="py-2 px-1 text-[10px] font-bold flex flex-col items-center justify-center gap-0.5 border-s border-[#24221C]/20 bg-[#DCFCE7] text-[#14532D] cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" />
              <span>{dict.tabMarket}</span>
            </button>
          </div>

          <div className="p-2">
            {mobileTab === 'build' && (
              <div className="grid grid-cols-4 gap-1">
                {BUILD_OPTIONS.map((kind) => {
                  const bp = BUILDING_BLUEPRINTS[kind];
                  const usdCost = getBuildingDollarCost(kind, hud.mode);
                  const active = hud.activeBuildMode === kind;
                  const affordable = canAffordBuilding(resources, kind, hud.gameDollars, hud.mode);
                  return (
                    <button
                      key={kind}
                      type="button"
                      data-testid={`mobile-build-${kind}`}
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
                      <span className="text-[10px] font-bold truncate max-w-full">{getBuildingShortLabel(kind)}</span>
                      <span className="text-[8px] font-mono-num opacity-85" dir="ltr">
                        {usdCost === 0
                          ? `${bp.woodCost}/${bp.stoneCost}`
                          : bp.woodCost === 0 && bp.stoneCost === 0
                            ? formatCompactUsd(usdCost)
                            : `${formatCompactUsd(usdCost)} · ${bp.woodCost}/${bp.stoneCost}`}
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
                    <button
                      type="button"
                      data-testid="mobile-cycle-barracks-btn"
                      onClick={onCycleBarracks}
                      className="px-2 py-1 text-[10px] font-mono-num font-bold bg-[#EDE7DA] border border-[#24221C] text-[#1D4ED8] cursor-pointer"
                      style={{ borderRadius: '4px' }}
                    >
                      {hud.selectedBarracksIndex
                        ? `#${hud.selectedBarracksIndex}/${Math.max(1, hud.totalOwnBarracks)} (${hud.selectedBarracksQueueCount})`
                        : `${dict.barracks} (${hud.totalOwnBarracks})`}
                    </button>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectAllArmy();
                    }}
                    className="px-2.5 py-1 bg-[#1D4ED8] text-white text-[10px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                    style={{ borderRadius: '5px' }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{dict.selectAllArmy}</span>
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {UNIT_OPTIONS.map((kind) => {
                    const unitDollar = getUnitDollarCost(kind, hud.mode);
                    const affordable = canAffordUnitFull(resources, hud.gameDollars, kind, hud.mode);
                    const thumb = sprites[kind]?.dataUrl;
                    return (
                      <button
                        key={kind}
                        type="button"
                        data-testid={`mobile-train-${kind}`}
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
                            alt={getUnitShortLabel(kind)}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 object-contain"
                          />
                        )}
                        <span className="text-[9px] font-bold truncate max-w-full">{getUnitShortLabel(kind)}</span>
                        <span className="text-[8px] font-mono-num font-bold text-[#92400E]" dir="ltr">
                          {formatCompactUsd(unitDollar)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mobileTab === 'tactics' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectAllArmy();
                    }}
                    className="flex-1 py-2 px-2 bg-[#1D4ED8] text-white text-[11px] font-bold border border-[#24221C] flex items-center justify-center gap-1 cursor-pointer"
                    style={{ borderRadius: '6px' }}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{dict.selectAllArmy}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCenterCamera}
                    className="py-2 px-2.5 bg-white text-[#24221C] text-[11px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                    style={{ borderRadius: '6px' }}
                  >
                    <Compass className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>{dict.myCastle}</span>
                  </button>
                  {hud.selectedBuildingIsDemolishable && (
                    <button
                      type="button"
                      onClick={onDemolishSelectedBuilding}
                      className="py-2 px-2.5 bg-[#B91C1C] text-white text-[11px] font-bold border border-[#24221C] flex items-center gap-1 cursor-pointer"
                      style={{ borderRadius: '6px' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{dict.demolishBtn}</span>
                    </button>
                  )}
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
                        <span>({pack.coinCost})</span>
                      </button>
                    ))}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {MISSILE_OPTIONS.map((mKind, idx) => {
                    const mbp = MISSILE_BLUEPRINTS[mKind];
                    const active = hud.activeMissileKind === mKind;
                    const affordable = hud.gameDollars >= mbp.costDollars;
                    const thumb = sprites[mKind]?.dataUrl;
                    const mLabel = idx === 0 ? dict.missile1 : idx === 1 ? dict.missile2 : dict.missile3;
                    return (
                      <button
                        key={mKind}
                        type="button"
                        data-testid={`mobile-missile-${mKind}`}
                        onClick={() => onSelectMissileKind(active ? null : mKind)}
                        className={`py-1.5 px-1 border flex flex-col items-center gap-0.5 cursor-pointer ${
                          active
                            ? 'bg-[#B91C1C] text-white border-[#24221C]'
                            : affordable
                              ? 'bg-white text-[#24221C] border-[#24221C]'
                              : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                        }`}
                        style={{ borderRadius: '6px' }}
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={mLabel}
                            referrerPolicy="no-referrer"
                            className="w-5 h-5 object-contain"
                          />
                        )}
                        <span className="text-[9px] font-bold truncate max-w-full">{mLabel}</span>
                        <span className="text-[8px] font-mono-num" dir="ltr">
                          {formatCompactUsd(mbp.costDollars)} · {mbp.rangeKm}km
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP ICONIFIED STRATEGIC BAR (>= md) */}
        <div
          className="hidden md:flex flex-wrap xl:flex-nowrap pointer-events-auto items-center justify-between gap-1 px-1.5 py-1 bg-[#F9F7F2] border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
          style={{ borderRadius: '7px' }}
        >
          {/* Building Buttons */}
          <div className="flex items-center gap-0.5 shrink-0">
            {BUILD_OPTIONS.map((kind) => {
              const bp = BUILDING_BLUEPRINTS[kind];
              const usdCost = getBuildingDollarCost(kind, hud.mode);
              const active = hud.activeBuildMode === kind;
              const affordable = canAffordBuilding(resources, kind, hud.gameDollars, hud.mode);
              return (
                <button
                  key={kind}
                  type="button"
                  tabIndex={-1}
                  data-testid={`hud-build-${kind}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectBuildMode(active ? null : kind);
                  }}
                  className={`px-1 py-0.5 border transition-colors cursor-pointer flex items-center gap-1 ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                      : affordable
                        ? 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]'
                        : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                  }`}
                  style={{ borderRadius: '5px' }}
                >
                  {renderBuildingIcon(kind, sprites, 'w-3.5 h-3.5 shrink-0')}
                  <div className="flex flex-col text-start leading-tight">
                    <span className="text-[9.5px] font-bold whitespace-nowrap">{getBuildingShortLabel(kind)}</span>
                    <span className="text-[7.5px] font-mono-num whitespace-nowrap flex items-center gap-0.5" dir="ltr">
                      {usdCost === 0 ? (
                        <span className={`font-bold ${active ? 'text-[#A7F3D0]' : 'text-[#15803D]'}`}>{bp.woodCost}/{bp.stoneCost}</span>
                      ) : bp.woodCost === 0 && bp.stoneCost === 0 ? (
                        <span className={`font-bold ${active ? 'text-[#FDE68A]' : 'text-[#92400E]'}`}>{formatCompactUsd(usdCost)}</span>
                      ) : (
                        <>
                          <span className={`font-bold ${active ? 'text-[#FDE68A]' : 'text-[#92400E]'}`}>{formatCompactUsd(usdCost)}</span>
                          <span className="opacity-75">·{bp.woodCost}/{bp.stoneCost}</span>
                        </>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="h-6 w-px bg-[#24221C]/20 shrink-0" aria-hidden="true" />

          {/* Barracks Training + Dollar Costs */}
          <div className="flex items-center gap-0.5 shrink-0">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-0.5">
                {([1, 3, 5] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSetBatchSize(sz);
                    }}
                    className={`px-1 py-0.5 text-[9px] font-mono-num font-bold border cursor-pointer ${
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
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-cycle-barracks-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleBarracks();
                }}
                title={dict.barracks}
                className="px-1 py-0.5 text-[8px] font-mono-num font-bold text-[#1D4ED8] bg-[#EDE7DA] hover:bg-[#DBEAFE] border border-[#24221C]/50 text-center cursor-pointer whitespace-nowrap"
                style={{ borderRadius: '3px' }}
              >
                {hud.selectedBarracksIndex
                  ? `#${hud.selectedBarracksIndex}/${Math.max(1, hud.totalOwnBarracks)}·Q:${hud.selectedBarracksQueueCount}`
                  : hud.queueCount > 0
                    ? `Q:${hud.queueCount}`
                    : dict.barracks}
              </button>
            </div>

            {UNIT_OPTIONS.map((kind) => {
              const bp = UNIT_BLUEPRINTS[kind];
              const unitUsd = getUnitDollarCost(kind, hud.mode);
              const affordable = canAffordUnitFull(resources, hud.gameDollars, kind, hud.mode);
              const thumb = sprites[kind]?.dataUrl;
              return (
                <button
                  key={kind}
                  type="button"
                  tabIndex={-1}
                  data-testid={`hud-train-${kind}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onTrainUnit(kind);
                  }}
                  className={`px-1 py-0.5 border flex items-center gap-1 cursor-pointer transition-colors ${
                    affordable
                      ? 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]'
                      : 'bg-[#E6DFD1] text-[#78716C] border-[#24221C]/40'
                  }`}
                  style={{ borderRadius: '5px' }}
                >
                  {thumb && (
                    <img
                      src={thumb}
                      alt={getUnitShortLabel(kind)}
                      referrerPolicy="no-referrer"
                      className="w-3.5 h-3.5 object-contain shrink-0"
                    />
                  )}
                  <div className="flex flex-col text-start leading-tight">
                    <span className="text-[9.5px] font-bold whitespace-nowrap">{getUnitShortLabel(kind)}</span>
                    <span className="text-[7.5px] font-mono-num whitespace-nowrap flex items-center gap-0.5" dir="ltr">
                      <span className="font-bold text-[#92400E]">{formatCompactUsd(unitUsd)}</span>
                      <span className="opacity-70">·{bp.waterCost}/{bp.wheatCost}</span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="h-6 w-px bg-[#24221C]/20 shrink-0" aria-hidden="true" />

          {/* Diplomacy, Market & Tactical Actions */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-diplomacy-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenDiplomacy();
              }}
              className="px-1.5 py-1 bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#24221C] text-[9.5px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
              style={{ borderRadius: '5px' }}
            >
              <Handshake className="w-3 h-3 shrink-0" />
              <span>{dict.diplomacyBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-market-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMarket();
              }}
              className="px-1.5 py-1 bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#14532D] border border-[#24221C] text-[9.5px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
              style={{ borderRadius: '5px' }}
            >
              <Store className="w-3 h-3 shrink-0" />
              <span>{dict.marketBtn}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-select-all-army-btn"
              title={dict.selectAllArmy}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectAllArmy();
              }}
              className="px-1.5 py-1 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white border border-[#24221C] text-[9.5px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
              style={{ borderRadius: '5px' }}
            >
              <Users className="w-3 h-3 shrink-0" />
              <span>{dict.selectAllArmy.replace(/\s*\[Ctrl\+A\]/i, '')}</span>
            </button>

            {hud.mode === 'live' &&
              COIN_SUPPLY_PACKS.map((pack) => (
                <button
                  key={pack.id}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSpendCoinPack(pack.id);
                  }}
                  className="px-1.5 py-1 bg-white hover:bg-[#EDE7DA] border border-[#24221C] text-[#24221C] text-[9.5px] font-bold cursor-pointer flex items-center gap-1 whitespace-nowrap"
                  style={{ borderRadius: '5px' }}
                >
                  <Coins className="w-3 h-3 text-[#B45309]" />
                  <span>{pack.coinCost}$</span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
