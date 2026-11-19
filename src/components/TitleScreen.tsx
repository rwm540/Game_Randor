import React, { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Copy,
  Flag,
  Flame,
  Globe,
  Play,
  Shield,
  Smartphone,
  Swords,
  Trees,
  TrendingDown,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { CREST_OPTIONS, getCrestOption } from '../game/crests';
import {
  BASE_COIN_PRICE_USD,
  COIN_ICON_SRC,
  MAX_LIVE_DEPOSIT_USD,
  MIN_LIVE_DEPOSIT_USD,
  calculateUsdCost,
  convertDepositUsdToGameDollars,
  formatGameDollars,
} from '../game/economy';
import { MAX_ENEMIES, clampEnemyCount } from '../game/rtsEngine';
import {
  CoinMarketState,
  CrestId,
  GameMode,
  LanguageCode,
  MultiplayerRoomSummary,
  WalletProfile,
} from '../game/types';
import { LANGUAGE_OPTIONS, t } from '../i18n/translations';
import { PolygonConfigInfo } from '../utils/polygon';
import { sanitizeUsername } from '../utils/security';
import { shortenAddress } from '../utils/wallet';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  lang: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  wallet: WalletProfile | null;
  market: CoinMarketState;
  polygonConfig: PolygonConfigInfo;
  selectedCrest: CrestId;
  muted: boolean;
  openRooms: MultiplayerRoomSummary[];
  currentRoom: MultiplayerRoomSummary | null;
  mpError: string | null;
  onSelectCrest: (crest: CrestId) => void;
  onToggleMute: () => void;
  onConnectWallet: (
    username: string,
    providerChoice: 'metamask' | 'trustwallet',
    manualAddress?: string
  ) => Promise<void>;
  onDisconnectWallet: () => void;
  onPayPolygonWithExtension: (depositUsd: number) => Promise<void>;
  onVerifyPolygonTxHash: (txHash: string, depositUsd: number) => Promise<void>;
  onBuyCoins: (amount: number) => Promise<void>;
  onStartDemo: (demoUsername: string, enemyCount: number) => void;
  onStartLive: () => void;
  onCreateMultiplayerRoom: (
    username: string,
    mode: GameMode,
    enemyCount: number
  ) => void;
  onJoinMultiplayerRoom: (roomCode: string, username: string) => void;
  onLeaveMultiplayerRoom: () => void;
  onStartMultiplayerRoom: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  lang,
  onChangeLanguage,
  wallet,
  market,
  polygonConfig,
  selectedCrest,
  muted,
  openRooms,
  currentRoom,
  mpError,
  onSelectCrest,
  onToggleMute,
  onConnectWallet,
  onDisconnectWallet,
  onPayPolygonWithExtension,
  onVerifyPolygonTxHash,
  onBuyCoins,
  onStartDemo,
  onStartLive,
  onCreateMultiplayerRoom,
  onJoinMultiplayerRoom,
  onLeaveMultiplayerRoom,
  onStartMultiplayerRoom,
}) => {
  const dict = t(lang);

  // Demo mode state
  const [demoUsername, setDemoUsername] = useState('');
  const [demoEnemyCountInput, setDemoEnemyCountInput] = useState('3');
  const [demoError, setDemoError] = useState<string | null>(null);

  // Live mode state ($1–$1,000 USD -> 4x Game $)
  const [username, setUsername] = useState(wallet?.username ?? '');
  const [walletChoice, setWalletChoice] = useState<'metamask' | 'trustwallet'>('metamask');
  const [manualAddress, setManualAddress] = useState('');
  const [depositUsdInput, setDepositUsdInput] = useState('10');
  const [txHashInput, setTxHashInput] = useState('');
  const [coinAmount, setCoinAmount] = useState('20');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedTreasury, setCopiedTreasury] = useState(false);

  // Multiplayer state
  const [mpUsername, setMpUsername] = useState('');
  const [mpMode, setMpMode] = useState<GameMode>('demo');
  const [mpRoomCodeInput, setMpRoomCodeInput] = useState('');
  const [mpLocalError, setMpLocalError] = useState<string | null>(null);

  const parsedCoins = Math.max(0, Math.floor(Number(coinAmount) || 0));
  const usdCost = calculateUsdCost(parsedCoins, market.currentPriceUsd);
  const rawDepositUsd = Number(depositUsdInput);
  const clampedDepositUsd = Number.isFinite(rawDepositUsd)
    ? Math.max(MIN_LIVE_DEPOSIT_USD, Math.min(MAX_LIVE_DEPOSIT_USD, Math.round(rawDepositUsd * 100) / 100))
    : 10;
  const convertedGameDollars = convertDepositUsdToGameDollars(clampedDepositUsd);
  const parsedDemoEnemies = clampEnemyCount(Number(demoEnemyCountInput) || 3, 1, MAX_ENEMIES);

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    const clean = sanitizeUsername(demoUsername);
    if (clean.length < 2) {
      setDemoError(
        lang === 'fa'
          ? 'لطفاً یک نام کاربری معتبر (حداقل ۲ کاراکتر) وارد کنید.'
          : 'Please enter a valid username (at least 2 characters).'
      );
      return;
    }
    const rawCount = Number(demoEnemyCountInput);
    if (!Number.isFinite(rawCount) || rawCount < 1 || rawCount > MAX_ENEMIES) {
      setDemoError(
        lang === 'fa'
          ? `تعداد دشمنان باید عددی بین ۱ تا ${MAX_ENEMIES} باشد.`
          : `Enemy count must be between 1 and ${MAX_ENEMIES}.`
      );
      return;
    }
    onStartDemo(clean, clampEnemyCount(rawCount, 1, MAX_ENEMIES));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (username.trim().length < 2) {
      setErrorMsg(lang === 'fa' ? 'نام کاربری حداقل ۲ کاراکتر باشد.' : 'Username must be at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      await onConnectWallet(username, walletChoice, manualAddress || undefined);
      setSuccessMsg(`${walletChoice === 'trustwallet' ? 'Trust Wallet' : 'MetaMask'} connected.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Wallet connection error');
    } finally {
      setBusy(false);
    }
  };

  const handlePolygonExtensionPay = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await onPayPolygonWithExtension(clampedDepositUsd);
      setSuccessMsg(
        `$${clampedDepositUsd} Polygon → ${formatGameDollars(convertedGameDollars, 'live')} credited!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Polygon payment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTx = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!txHashInput.trim()) {
      setErrorMsg(lang === 'fa' ? 'هش تراکنش Polygon (0x...) را وارد کنید.' : 'Enter Polygon TxHash (0x...).');
      return;
    }
    setBusy(true);
    try {
      await onVerifyPolygonTxHash(txHashInput, clampedDepositUsd);
      setSuccessMsg(`$${clampedDepositUsd} TxHash verified → ${formatGameDollars(convertedGameDollars, 'live')}!`);
      setTxHashInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'TxHash verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuy = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!wallet || parsedCoins <= 0) return;
    setBusy(true);
    try {
      await onBuyCoins(parsedCoins);
      setSuccessMsg(`+${parsedCoins} Coins ($${usdCost.toFixed(2)})`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Coin purchase failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTreasury = () => {
    if (!polygonConfig.treasuryAddress) return;
    navigator.clipboard?.writeText(polygonConfig.treasuryAddress).catch(() => {});
    setCopiedTreasury(true);
    window.setTimeout(() => setCopiedTreasury(false), 1800);
  };

  const resolveMpUsername = (): string => {
    return sanitizeUsername(mpUsername || demoUsername || wallet?.username || '');
  };

  const handleCreateRoom = () => {
    setMpLocalError(null);
    const clean = resolveMpUsername();
    if (clean.length < 2) {
      setMpLocalError(
        lang === 'fa'
          ? 'نام کاربری فرمانده (حداقل ۲ حرف) را وارد کنید.'
          : 'Enter a commander username (min 2 chars).'
      );
      return;
    }
    if (mpMode === 'live' && !wallet?.liveEntryPaid) {
      setMpLocalError(
        lang === 'fa'
          ? 'برای اتاق لایو ابتدا کیف پول و واریز Polygon را تایید کنید.'
          : 'Connect wallet & verify Polygon deposit for Live rooms.'
      );
      return;
    }
    onCreateMultiplayerRoom(clean, mpMode, parsedDemoEnemies);
  };

  const handleJoinRoom = (codeOverride?: string) => {
    setMpLocalError(null);
    const clean = resolveMpUsername();
    if (clean.length < 2) {
      setMpLocalError(
        lang === 'fa'
          ? 'نام کاربری فرمانده (حداقل ۲ حرف) را وارد کنید.'
          : 'Enter a commander username (min 2 chars).'
      );
      return;
    }
    const targetCode = (codeOverride ?? mpRoomCodeInput).trim().toUpperCase();
    if (targetCode.length < 4) {
      setMpLocalError(lang === 'fa' ? 'کد اتاق معتبر وارد کنید.' : 'Enter a valid room code.');
      return;
    }
    onJoinMultiplayerRoom(targetCode, clean);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5 overflow-y-auto pointer-events-none">
      <div className="w-full max-w-6xl mx-auto my-auto flex flex-col gap-3 pointer-events-auto">
        {/* Top Game Title Banner + 7-Language Selector + PWA Install */}
        <div
          className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[5px_5px_0px_#24221C]"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/icon.svg"
                alt={dict.brandTitle}
                className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 border border-[#24221C]"
                style={{ borderRadius: '8px' }}
              />
              <div>
                <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#24221C] flex items-center gap-2">
                  <span>{dict.brandTitle}</span>
                  <img src={COIN_ICON_SRC} alt="Randor Coin" className="w-6 h-6 sm:w-7 sm:h-7 object-contain" />
                </h1>
                <p className="text-[11px] sm:text-xs font-display font-bold text-[#1D4ED8]" dir="ltr">
                  {dict.brandSubtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 text-xs text-[#3E3A30]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1">
                  <Trees className="w-3.5 h-3.5 text-[#15803D]" />
                  <strong>{dict.breathingTag}</strong>
                </span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#B91C1C]" />
                  <strong>{dict.hardTag}</strong>
                </span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <strong>{dict.platformTag}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="title-mute-btn"
                  aria-label={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
                  onClick={onToggleMute}
                  className="w-8 h-8 flex items-center justify-center bg-white hover:bg-[#EDE7DA] border border-[#24221C] shadow-[2px_2px_0px_#24221C] text-[#24221C] cursor-pointer"
                  style={{ borderRadius: '6px' }}
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <PWAInstallButton />
              </div>
            </div>
          </div>

          {/* 7-Language Switcher Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#24221C]/15">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#3E3A30]">
              <Globe className="w-4 h-4 text-[#1D4ED8]" />
              <span>Language / زبان:</span>
            </div>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Language selector">
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    data-testid={`lang-btn-${opt.code}`}
                    aria-pressed={active}
                    onClick={() => onChangeLanguage(opt.code)}
                    className={`px-2 py-1 text-[11px] font-bold border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                        : 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]/40'
                    }`}
                    style={{ borderRadius: '5px' }}
                  >
                    <span className="font-mono-num">{opt.shortLabel}</span> · {opt.nativeLabel}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Commander Flag Crest Picker (13 Crests) + Difficulty */}
        <section
          aria-label={dict.chooseFlag}
          data-testid="crest-and-difficulty-bar"
          className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[4px_4px_0px_#24221C]"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#24221C]">
              <span className="flex items-center gap-1.5">
                <Flag className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span>{dict.chooseFlag}</span>
                <span className="text-[#1D4ED8]">{getCrestOption(selectedCrest).labelFa}</span>
              </span>
              <span className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                <Trees className="w-3.5 h-3.5 shrink-0" />
                <span>{dict.dynamicWorldHint}</span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              {CREST_OPTIONS.map((crest) => {
                const isSelected = selectedCrest === crest.id;
                return (
                  <button
                    key={crest.id}
                    type="button"
                    data-testid={`crest-option-${crest.id}`}
                    aria-label={crest.labelFa}
                    aria-pressed={isSelected}
                    title={crest.labelFa}
                    onClick={() => onSelectCrest(crest.id)}
                    className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 p-0.5 bg-white border-2 transition-transform cursor-pointer ${
                      isSelected
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8] scale-105'
                        : 'border-[#24221C]/40 hover:border-[#24221C]'
                    }`}
                    style={{ borderRadius: '6px' }}
                  >
                    <img
                      src={crest.src}
                      alt={crest.labelFa}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      style={{ borderRadius: '4px' }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1 shrink-0 md:border-s md:border-[#24221C]/15 md:ps-3">
            <span className="text-[11px] font-bold text-[#B91C1C] flex items-center gap-1.5" data-testid="fixed-hard-badge">
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{dict.diffHard}</span>
            </span>
            <span className="text-[11px] text-[#3E3A30] font-medium max-w-[220px]">
              {dict.hardTag}
            </span>
          </div>
        </section>

        {/* Demo Mode + Live Mode Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* MENU 1: DEMO MODE */}
          <section
            aria-label={dict.demoHeading}
            data-testid="demo-menu-card"
            className="flex flex-col justify-between gap-3.5 p-4 sm:p-5 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[6px_6px_0px_#24221C]"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <Swords className="w-5 h-5 text-[#1D4ED8] shrink-0" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#24221C]">{dict.demoHeading}</h2>
                </div>
                <span className="text-[11px] font-bold text-[#15803D] flex items-center gap-1">
                  <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4" />
                  <span>{dict.demoBadge}</span>
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#3E3A30] leading-relaxed">{dict.demoDesc}</p>

              <div
                className="grid grid-cols-2 gap-2 p-2.5 bg-[#EDE7DA] border border-[#24221C]/25 text-[11px] sm:text-xs font-mono-num"
                style={{ borderRadius: '6px' }}
              >
                <div className="flex items-center gap-1.5">
                  <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4 shrink-0" />
                  <span>{dict.tank}:</span>
                  <span dir="ltr" className="font-bold">$50,000</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4 shrink-0" />
                  <span>{dict.tabArmy}:</span>
                  <span dir="ltr" className="font-bold">$1,000–$5,000</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleDemoSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="demo-username" className="text-xs font-semibold text-[#3E3A30] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>{dict.demoUsernameLabel}</span>
                </label>
                <input
                  id="demo-username"
                  data-testid="demo-username-input"
                  type="text"
                  value={demoUsername}
                  onChange={(e) => {
                    setDemoUsername(e.target.value);
                    if (demoError) setDemoError(null);
                  }}
                  placeholder="Commander_Randor"
                  className="w-full px-3 py-2 bg-white border border-[#24221C] text-sm text-[#24221C] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  style={{ borderRadius: '6px' }}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#3E3A30]">
                  <label htmlFor="demo-enemy-count" className="flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-[#B91C1C]" />
                    <span>{dict.demoEnemyLabel}</span>
                  </label>
                  <span className="font-mono-num font-bold text-[#B91C1C]">
                    {parsedDemoEnemies} {dict.enemiesLabel}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    id="demo-enemy-count"
                    data-testid="demo-enemy-count-input"
                    type="number"
                    min={1}
                    max={MAX_ENEMIES}
                    value={demoEnemyCountInput}
                    onChange={(e) => {
                      setDemoEnemyCountInput(e.target.value);
                      if (demoError) setDemoError(null);
                    }}
                    className="w-20 px-2.5 py-2 bg-white border border-[#24221C] text-sm font-mono-num font-bold text-[#24221C]"
                    style={{ borderRadius: '6px' }}
                    dir="ltr"
                  />
                  {[3, 6, 9, 12].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDemoEnemyCountInput(String(preset))}
                      className={`flex-1 py-2 text-xs font-mono-num font-bold border cursor-pointer ${
                        parsedDemoEnemies === preset
                          ? 'bg-[#24221C] text-white border-[#24221C]'
                          : 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]/40'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {demoError && (
                <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                  {demoError}
                </p>
              )}

              <button
                type="submit"
                data-testid="enter-demo-btn"
                data-start="true"
                className="w-full py-3 px-5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm sm:text-base border-2 border-[#24221C] shadow-[4px_4px_0px_#24221C] active:translate-x-[2px] active:translate-y-[2px] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                <Shield className="w-5 h-5" />
                <span>
                  {dict.startDemoBtn} ({parsedDemoEnemies} {dict.enemiesLabel})
                </span>
              </button>
            </form>
          </section>

          {/* MENU 2: LIVE MODE ($1–$1,000 USD DEPOSIT -> 4x GAME DOLLARS) */}
          <section
            aria-label={dict.liveHeading}
            data-testid="live-menu-card"
            className="flex flex-col justify-between gap-3.5 p-4 sm:p-5 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[6px_6px_0px_#24221C]"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#7C3AED] shrink-0" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#24221C]">{dict.liveHeading}</h2>
                </div>
                <span className="text-[11px] font-bold font-mono-num text-[#7C3AED] flex items-center gap-1" dir="ltr">
                  <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4" />
                  {dict.liveBadge}
                </span>
              </div>

              {/* $1–$1,000 USD Deposit Input & 4x Game $ Conversion Readout */}
              <div
                className="p-2.5 bg-[#F3E8FF] border border-[#7C3AED]/45 flex flex-col gap-2"
                style={{ borderRadius: '6px' }}
              >
                <div className="flex items-center justify-between text-[11px] sm:text-xs text-[#4C1D95]">
                  <label htmlFor="live-deposit-usd" className="font-bold">
                    {dict.liveDepositLabel}
                  </label>
                  <span className="font-mono-num font-bold text-[#15803D] flex items-center gap-1" dir="ltr" data-testid="live-converted-dollars">
                    <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4" />
                    ${clampedDepositUsd} → {formatGameDollars(convertedGameDollars, 'live')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    id="live-deposit-usd"
                    data-testid="live-deposit-usd-input"
                    type="number"
                    min={MIN_LIVE_DEPOSIT_USD}
                    max={MAX_LIVE_DEPOSIT_USD}
                    value={depositUsdInput}
                    onChange={(e) => setDepositUsdInput(e.target.value)}
                    className="w-24 px-2.5 py-1.5 bg-white border border-[#24221C] text-xs font-mono-num font-bold text-[#24221C]"
                    style={{ borderRadius: '5px' }}
                    dir="ltr"
                  />
                  {[5, 10, 50, 100, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepositUsdInput(String(amt))}
                      className={`px-2 py-1.5 text-[11px] font-mono-num font-bold border cursor-pointer ${
                        clampedDepositUsd === amt
                          ? 'bg-[#7C3AED] text-white border-[#24221C]'
                          : 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]/40'
                      }`}
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-[#4C1D95]">{dict.liveDepositHint}</div>
              </div>

              {!wallet ? (
                <form onSubmit={handleRegister} className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="rts-username" className="text-xs font-semibold text-[#3E3A30]">
                      {dict.liveUsernameLabel}
                    </label>
                    <input
                      id="rts-username"
                      data-testid="live-username-input"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Sardar_Ali"
                      className="w-full px-3 py-2 bg-white border border-[#24221C] text-sm text-[#24221C] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                      style={{ borderRadius: '6px' }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setWalletChoice('metamask')}
                      className={`py-2 px-3 border text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 ${
                        walletChoice === 'metamask'
                          ? 'bg-[#24221C] text-white border-[#24221C]'
                          : 'bg-white text-[#24221C] border-[#24221C]/40'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>MetaMask</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletChoice('trustwallet')}
                      className={`py-2 px-3 border text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 ${
                        walletChoice === 'trustwallet'
                          ? 'bg-[#1D4ED8] text-white border-[#24221C]'
                          : 'bg-white text-[#24221C] border-[#24221C]/40'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>Trust Wallet</span>
                    </button>
                  </div>

                  <input
                    id="manual-wallet-input"
                    type="text"
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder="0x... (optional)"
                    dir="ltr"
                    className="w-full px-3 py-1.5 bg-white border border-[#24221C]/40 text-xs font-mono-num text-[#24221C]"
                    style={{ borderRadius: '6px' }}
                  />

                  <button
                    type="submit"
                    data-testid="live-connect-btn"
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-[#24221C] hover:bg-[#3A372E] disabled:opacity-60 text-white text-sm font-bold cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                    style={{ borderRadius: '6px' }}
                  >
                    <Wallet className="w-4 h-4" />
                    <span>{dict.connectWalletBtn} ({walletChoice === 'trustwallet' ? 'Trust' : 'MetaMask'})</span>
                  </button>
                </form>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between p-2.5 bg-[#EDE7DA] border border-[#24221C]/30" style={{ borderRadius: '6px' }}>
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-[#24221C]">{wallet.username}</span>
                      <span className="text-xs font-mono-num text-[#57534E]" dir="ltr">
                        {shortenAddress(wallet.walletAddress)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-end">
                        <div className="text-xs font-bold font-mono-num text-[#15803D] flex items-center gap-1" dir="ltr">
                          <img src={COIN_ICON_SRC} alt="$" className="w-3.5 h-3.5" />
                          <span>{formatGameDollars(wallet.gameDollars ?? 0, 'live')}</span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[#1D4ED8]" data-testid="wallet-coin-balance">
                          {wallet.coinBalance} Coins
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onDisconnectWallet}
                        className="px-2 py-1 text-xs border border-[#24221C]/40 bg-white text-[#24221C] cursor-pointer"
                        style={{ borderRadius: '4px' }}
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {wallet.liveEntryPaid && (
                    <div
                      className="flex items-center justify-between p-2 bg-[#DCFCE7] border border-[#15803D] text-xs text-[#14532D]"
                      style={{ borderRadius: '6px' }}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                        <span>Polygon Live Active</span>
                      </div>
                      {wallet.liveEntryTxHash && (
                        <span className="font-mono-num" dir="ltr">
                          {shortenAddress(wallet.liveEntryTxHash)}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 p-2 bg-white border border-[#7C3AED]/40" style={{ borderRadius: '6px' }}>
                    <div className="flex items-center justify-between text-[11px] text-[#3E3A30]">
                      <span className="font-mono-num" dir="ltr">
                        ${clampedDepositUsd} USDC → {formatGameDollars(convertedGameDollars, 'live')}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyTreasury}
                        className="flex items-center gap-1 font-mono-num text-[#7C3AED] hover:underline cursor-pointer"
                        dir="ltr"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedTreasury ? 'Copied!' : shortenAddress(polygonConfig.treasuryAddress || '0x...')}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handlePolygonExtensionPay}
                      className="w-full py-1.5 px-3 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                      style={{ borderRadius: '5px' }}
                    >
                      {dict.depositAndEnterBtn} (${clampedDepositUsd})
                    </button>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={txHashInput}
                        onChange={(e) => setTxHashInput(e.target.value)}
                        placeholder="Polygon TxHash (0x...)"
                        dir="ltr"
                        className="flex-1 px-2 py-1 bg-[#F9F7F2] border border-[#24221C]/40 text-xs font-mono-num"
                        style={{ borderRadius: '4px' }}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleVerifyTx}
                        className="px-2.5 py-1 bg-[#24221C] text-white text-xs font-bold cursor-pointer"
                        style={{ borderRadius: '4px' }}
                      >
                        Verify
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#24221C]/15 text-[11px]">
                    <span className="font-mono-num text-[#15803D] font-bold flex items-center gap-1" dir="ltr">
                      <TrendingDown className="w-3.5 h-3.5" />
                      ${market.currentPriceUsd.toFixed(2)} (Base ${BASE_COIN_PRICE_USD.toFixed(2)})
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        id="coin-buy-input"
                        type="number"
                        min={1}
                        step={1}
                        value={coinAmount}
                        onChange={(e) => setCoinAmount(e.target.value)}
                        className="w-14 px-1.5 py-1 bg-white border border-[#24221C] text-xs font-mono-num"
                        style={{ borderRadius: '4px' }}
                        dir="ltr"
                      />
                      <button
                        type="button"
                        onClick={handleBuy}
                        disabled={busy || parsedCoins <= 0}
                        className="py-1 px-2 bg-[#15803D] text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                        style={{ borderRadius: '4px' }}
                      >
                        <Coins className="w-3 h-3" />
                        <span>+{parsedCoins} (${usdCost.toFixed(2)})</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                  {errorMsg}
                </p>
              )}
              {successMsg && (
                <p className="text-xs font-medium text-[#15803D]" role="status">
                  {successMsg}
                </p>
              )}
            </div>

            <button
              type="button"
              data-testid="enter-live-btn"
              onClick={() => {
                if (!wallet) {
                  setErrorMsg(dict.connectWalletBtn);
                  return;
                }
                if (!wallet.liveEntryPaid) {
                  setErrorMsg(`${dict.depositAndEnterBtn} ($${clampedDepositUsd})`);
                  return;
                }
                onStartLive();
              }}
              className={`w-full py-3 px-5 font-bold text-sm sm:text-base border-2 border-[#24221C] shadow-[4px_4px_0px_#24221C] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${
                wallet?.liveEntryPaid
                  ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  : 'bg-[#EDE7DA] hover:bg-[#E6DFD1] text-[#24221C]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              <Wallet className="w-5 h-5" />
              <span>{dict.enterLiveBtn} (3–12)</span>
            </button>
          </section>
        </div>

        {/* SECTION 3: ONLINE MULTIPLAYER ARENA CARD */}
        <section
          aria-label={dict.multiplayerHeading}
          data-testid="multiplayer-card"
          className="p-4 sm:p-5 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[5px_5px_0px_#24221C] flex flex-col gap-3"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#15803D]" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#24221C]">{dict.multiplayerHeading}</h2>
            </div>
            <p className="text-xs text-[#57534E]">{dict.multiplayerDesc}</p>
          </div>

          {!currentRoom ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Create / Join Controls */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    data-testid="mp-username-input"
                    value={mpUsername}
                    onChange={(e) => {
                      setMpUsername(e.target.value);
                      setMpLocalError(null);
                    }}
                    placeholder={demoUsername || wallet?.username || 'Commander_MP'}
                    className="flex-1 min-w-[140px] px-3 py-1.5 bg-white border border-[#24221C] text-xs font-bold"
                    style={{ borderRadius: '5px' }}
                  />
                  <div className="flex items-center border border-[#24221C] overflow-hidden" style={{ borderRadius: '5px' }}>
                    {(['demo', 'live'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMpMode(m)}
                        className={`px-2.5 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                          mpMode === m ? 'bg-[#24221C] text-white' : 'bg-white text-[#24221C]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    data-testid="mp-create-room-btn"
                    onClick={handleCreateRoom}
                    className="px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold border border-[#24221C] cursor-pointer whitespace-nowrap"
                    style={{ borderRadius: '5px' }}
                  >
                    {dict.createRoomBtn}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    data-testid="mp-room-code-input"
                    value={mpRoomCodeInput}
                    onChange={(e) => {
                      setMpRoomCodeInput(e.target.value.toUpperCase());
                      setMpLocalError(null);
                    }}
                    placeholder={dict.roomCodePlaceholder}
                    dir="ltr"
                    className="flex-1 px-3 py-1.5 bg-white border border-[#24221C] text-xs font-mono-num font-bold uppercase"
                    style={{ borderRadius: '5px' }}
                  />
                  <button
                    type="button"
                    data-testid="mp-join-room-btn"
                    onClick={() => handleJoinRoom()}
                    className="px-3 py-1.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold border border-[#24221C] cursor-pointer whitespace-nowrap"
                    style={{ borderRadius: '5px' }}
                  >
                    {dict.joinRoomBtn}
                  </button>
                </div>

                {(mpLocalError || mpError) && (
                  <p className="text-xs font-bold text-[#B91C1C]" role="alert">
                    {mpLocalError || mpError}
                  </p>
                )}
              </div>

              {/* Open Rooms List */}
              <div className="p-2.5 bg-[#EDE7DA] border border-[#24221C]/30 flex flex-col gap-1.5" style={{ borderRadius: '6px' }}>
                <div className="text-xs font-bold text-[#24221C]">{dict.openRoomsTitle}</div>
                {openRooms.length === 0 ? (
                  <div className="text-xs text-[#57534E]">{dict.noOpenRooms}</div>
                ) : (
                  <div className="flex flex-col gap-1 max-h-24 overflow-y-auto">
                    {openRooms.map((r) => (
                      <div
                        key={r.roomCode}
                        className="flex items-center justify-between gap-2 px-2 py-1 bg-white border border-[#24221C]/30 text-xs"
                        style={{ borderRadius: '4px' }}
                      >
                        <span className="font-mono-num font-bold text-[#1D4ED8]" dir="ltr">
                          {r.roomCode} · {r.mode.toUpperCase()} ({r.players.length}/{r.maxPlayers})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleJoinRoom(r.roomCode)}
                          className="px-2 py-0.5 bg-[#1D4ED8] text-white text-[11px] font-bold cursor-pointer"
                          style={{ borderRadius: '4px' }}
                        >
                          {dict.joinRoomBtn}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 p-3 bg-[#EDE7DA] border border-[#24221C]" style={{ borderRadius: '6px' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold">
                  <span>{dict.playersInRoom}</span>
                  <span
                    data-testid="mp-active-room-code"
                    className="px-2 py-0.5 bg-[#1D4ED8] text-white font-mono-num text-xs"
                    style={{ borderRadius: '4px' }}
                    dir="ltr"
                  >
                    {currentRoom.roomCode}
                  </span>
                  <span className="text-xs font-mono-num text-[#57534E]">
                    ({currentRoom.mode.toUpperCase()} · {currentRoom.players.length}/{currentRoom.maxPlayers})
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="mp-leave-btn"
                  onClick={onLeaveMultiplayerRoom}
                  className="px-2.5 py-1 bg-white hover:bg-[#FEE2E2] border border-[#24221C] text-xs font-bold cursor-pointer"
                  style={{ borderRadius: '4px' }}
                >
                  {dict.leaveRoomBtn}
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {currentRoom.players.map((p) => (
                  <div
                    key={p.clientId}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#24221C] text-xs font-bold"
                    style={{ borderRadius: '5px' }}
                  >
                    <img
                      src={getCrestOption(p.crestId).src}
                      alt={p.username}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 object-cover"
                    />
                    <span>{p.username}</span>
                    {p.isHost && <span className="text-[10px] text-[#15803D]">(HOST)</span>}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  data-testid="mp-start-btn"
                  onClick={onStartMultiplayerRoom}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-bold border-2 border-[#24221C] shadow-[3px_3px_0px_#24221C] flex items-center gap-1.5 cursor-pointer"
                  style={{ borderRadius: '6px' }}
                >
                  <Play className="w-4 h-4" />
                  <span>{dict.startMultiplayerBtn}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="text-center text-[11px] sm:text-xs font-medium text-[#3E3A30] pointer-events-none pt-2">
        {dict.controlsHint}
      </div>
    </div>
  );
};
