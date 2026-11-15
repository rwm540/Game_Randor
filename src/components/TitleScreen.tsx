import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Flag,
  Flame,
  Shield,
  Smartphone,
  Swords,
  Trees,
  TrendingDown,
  User,
  Wallet,
} from 'lucide-react';
import { CREST_OPTIONS, getCrestOption } from '../game/crests';
import { BASE_COIN_PRICE_USD, calculateUsdCost } from '../game/economy';
import { MAX_ENEMIES, clampEnemyCount } from '../game/rtsEngine';
import { CoinMarketState, CrestId, DifficultyLevel, WalletProfile } from '../game/types';
import { PolygonConfigInfo } from '../utils/polygon';
import { sanitizeUsername } from '../utils/security';
import { shortenAddress } from '../utils/wallet';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  wallet: WalletProfile | null;
  market: CoinMarketState;
  polygonConfig: PolygonConfigInfo;
  selectedCrest: CrestId;
  difficulty: DifficultyLevel;
  onSelectCrest: (crest: CrestId) => void;
  onSelectDifficulty: (diff: DifficultyLevel) => void;
  onConnectWallet: (
    username: string,
    providerChoice: 'metamask' | 'trustwallet',
    manualAddress?: string
  ) => Promise<void>;
  onDisconnectWallet: () => void;
  onPayPolygonWithExtension: () => Promise<void>;
  onVerifyPolygonTxHash: (txHash: string) => Promise<void>;
  onBuyCoins: (amount: number) => Promise<void>;
  onStartDemo: (demoUsername: string, enemyCount: number) => void;
  onStartLive: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  wallet,
  market,
  polygonConfig,
  selectedCrest,
  difficulty,
  onSelectCrest,
  onSelectDifficulty,
  onConnectWallet,
  onDisconnectWallet,
  onPayPolygonWithExtension,
  onVerifyPolygonTxHash,
  onBuyCoins,
  onStartDemo,
  onStartLive,
}) => {
  // Demo mode state (username + user-selected enemy count 1..12, zero crypto wallet connection)
  const [demoUsername, setDemoUsername] = useState('');
  const [demoEnemyCountInput, setDemoEnemyCountInput] = useState('3');
  const [demoError, setDemoError] = useState<string | null>(null);

  // Live mode state (username + MetaMask/Trust Wallet + $5 Polygon entry + random 3..12 enemies)
  const [username, setUsername] = useState(wallet?.username ?? '');
  const [walletChoice, setWalletChoice] = useState<'metamask' | 'trustwallet'>('metamask');
  const [manualAddress, setManualAddress] = useState('');
  const [txHashInput, setTxHashInput] = useState('');
  const [coinAmount, setCoinAmount] = useState('20');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedTreasury, setCopiedTreasury] = useState(false);

  const parsedCoins = Math.max(0, Math.floor(Number(coinAmount) || 0));
  const usdCost = calculateUsdCost(parsedCoins, market.currentPriceUsd);
  const entryFeeUsd = polygonConfig.entryFeeUsd || 5;
  const parsedDemoEnemies = clampEnemyCount(Number(demoEnemyCountInput) || 3, 1, MAX_ENEMIES);

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    const clean = sanitizeUsername(demoUsername);
    if (clean.length < 2) {
      setDemoError('لطفاً یک نام کاربری معتبر (حداقل ۲ کاراکتر) برای حالت دمو وارد کنید.');
      return;
    }
    const rawCount = Number(demoEnemyCountInput);
    if (!Number.isFinite(rawCount) || rawCount < 1 || rawCount > MAX_ENEMIES) {
      setDemoError(`تعداد دشمنان باید عددی بین ۱ تا ${MAX_ENEMIES} باشد.`);
      return;
    }
    onStartDemo(clean, clampEnemyCount(rawCount, 1, MAX_ENEMIES));
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (username.trim().length < 2) {
      setErrorMsg('لطفاً نام کاربری فرمانده (حداقل ۲ کاراکتر) وارد کنید.');
      return;
    }
    setBusy(true);
    try {
      await onConnectWallet(username, walletChoice, manualAddress || undefined);
      setSuccessMsg(
        `کیف پول ${walletChoice === 'trustwallet' ? 'تراست والت' : 'متاماسک'} متصل و در دیتابیس ثبت شد.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در اتصال کیف پول');
    } finally {
      setBusy(false);
    }
  };

  const handlePolygonExtensionPay = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await onPayPolygonWithExtension();
      setSuccessMsg(`پرداخت ${entryFeeUsd} دلار روی شبکه Polygon تایید شد. اکنون می‌توانید وارد نبرد لایو شوید!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'پرداخت Polygon انجام نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTx = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!txHashInput.trim()) {
      setErrorMsg('لطفاً هش تراکنش Polygon (0x...) را وارد کنید.');
      return;
    }
    setBusy(true);
    try {
      await onVerifyPolygonTxHash(txHashInput);
      setSuccessMsg(`تراکنش ${entryFeeUsd} دلاری روی شبکه Polygon با موفقیت تایید و ثبت شد!`);
      setTxHashInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'هش تراکنش تایید نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuy = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!wallet) {
      setErrorMsg('ابتدا نام کاربری بسازید و کیف پول را متصل کنید.');
      return;
    }
    if (parsedCoins <= 0) {
      setErrorMsg('مقدار کوین معتبر وارد کنید.');
      return;
    }
    setBusy(true);
    try {
      await onBuyCoins(parsedCoins);
      setSuccessMsg(`${parsedCoins} کوین با نرخ $${market.currentPriceUsd.toFixed(2)} به کیف پول اضافه شد.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خرید کوین');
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

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-6 overflow-y-auto pointer-events-none">
      <div className="w-full max-w-6xl mx-auto my-auto flex flex-col gap-3 sm:gap-4 pointer-events-auto">
        {/* Top Game Title Banner + Android/Web PWA Install Button */}
        <div
          className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[5px_5px_0px_#24221C]"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="نبرد قلمرو ۲بعدی"
              className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 border border-[#24221C]"
              style={{ borderRadius: '8px' }}
            />
            <div>
              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#24221C]">
                نبرد قلمرو ۲بعدی
              </h1>
              <p className="text-[11px] sm:text-xs font-display font-bold text-[#1D4ED8] flex items-center gap-1.5" dir="ltr">
                <span>REALM TACTICS · ANDROID & WEB 2D RTS</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between md:justify-end gap-2.5 text-xs text-[#3E3A30]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#15803D]" />
                <strong>۴۲ ثانیه تنفس</strong>
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-[#B91C1C]" />
                <strong>تنش سریع و سخت</strong>
              </span>
              <span>·</span>
              <span className="flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-[#1D4ED8]" />
                <strong>موبایل و وب</strong>
              </span>
            </div>
            <PWAInstallButton />
          </div>
        </div>

        {/* Commander Flag Crest Picker (13 Crests) + Difficulty & Dynamic World Strip */}
        <section
          aria-label="انتخاب پرچم فرماندهی و درجه سختی"
          data-testid="crest-and-difficulty-bar"
          className="flex flex-col md:flex-row md:items-center justify-between gap-3 px-4 py-3 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[4px_4px_0px_#24221C]"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#24221C]">
              <span className="flex items-center gap-1.5">
                <Flag className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span>انتخاب پرچم قلعه و پادگان:</span>
                <span className="text-[#1D4ED8]">{getCrestOption(selectedCrest).labelFa}</span>
              </span>
              <span className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                <Trees className="w-3.5 h-3.5 shrink-0" />
                <span>زمین، درختان و منابع هر نبرد تغییر می‌کند</span>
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
                    aria-label={`انتخاب پرچم ${crest.labelFa}`}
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

          <div className="flex flex-col gap-1 shrink-0 md:border-r md:border-[#24221C]/15 md:pr-3">
            <span className="text-xs font-bold text-[#24221C] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#B91C1C]" />
              <span>سختی نبرد و نقشه وسیع:</span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'normal', label: 'متعادل' },
                  { id: 'hard', label: 'سخت' },
                  { id: 'brutal', label: 'بسیار سخت' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  data-testid={`difficulty-btn-${d.id}`}
                  aria-pressed={difficulty === d.id}
                  onClick={() => onSelectDifficulty(d.id)}
                  className={`px-2.5 py-1.5 text-xs font-bold border cursor-pointer whitespace-nowrap ${
                    difficulty === d.id
                      ? d.id === 'brutal'
                        ? 'bg-[#B91C1C] text-white border-[#24221C]'
                        : 'bg-[#24221C] text-white border-[#24221C]'
                      : 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]/40'
                  }`}
                  style={{ borderRadius: '5px' }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Two Distinct Entry Menus: Demo Mode (Custom 1-12 Enemies, No Wallet) vs Live Polygon Mode (Random 3-12 Enemies) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          {/* MENU 1: DEMO / EXHIBITION MODE (USERNAME + CUSTOM 1..12 ENEMIES, NO WALLET) */}
          <section
            aria-label="منوی حالت دمو و نمایشی"
            data-testid="demo-menu-card"
            className="flex flex-col justify-between gap-3.5 p-4 sm:p-6 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[6px_6px_0px_#24221C]"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-[#24221C]/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <Swords className="w-5 h-5 text-[#1D4ED8]" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#24221C]">۱. حالت دمو (نمایشی)</h2>
                </div>
                <span className="text-[11px] sm:text-xs font-bold text-[#15803D]">رایگان · بدون کیف پول</span>
              </div>

              <p className="text-xs sm:text-sm text-[#3E3A30] leading-relaxed">
                بخش نمایشی بدون نیاز به کیف پول ارز دیجیتال. نام کاربری و{' '}
                <strong>تعداد دشمنان (حداکثر ۱۲ قلعه)</strong> را مشخص کنید. ابتدا{' '}
                <strong>۴۲ ثانیه فرصت تنفس</strong> دارید و سپس تهاجم سخت دشمنان آغاز می‌شود.
              </p>

              <div
                className="grid grid-cols-2 gap-2 p-2.5 bg-[#EDE7DA] border border-[#24221C]/25 text-[11px] sm:text-xs"
                style={{ borderRadius: '6px' }}
              >
                <div className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#15803D] shrink-0" />
                  <div>
                    <div className="text-[#57534E]">شروع آرام</div>
                    <div className="font-bold text-[#24221C]">۴۲ ثانیه آماده‌سازی</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-[#B91C1C] shrink-0" />
                  <div>
                    <div className="text-[#57534E]">درجه سختی</div>
                    <div className="font-bold text-[#B91C1C]">تهاجم سریع و سخت</div>
                  </div>
                </div>
              </div>
            </div>

            <form onSubmit={handleDemoSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="demo-username" className="text-xs font-semibold text-[#3E3A30] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span>نام کاربری برای ورود به دمو</span>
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
                  placeholder="مثلاً: Amir_Commander"
                  className="w-full px-3 py-2 bg-white border border-[#24221C] text-sm text-[#24221C] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
                  style={{ borderRadius: '6px' }}
                />
              </div>

              {/* User-defined Enemy Count (1..12) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#3E3A30]">
                  <label htmlFor="demo-enemy-count" className="flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-[#B91C1C]" />
                    <span>تعداد قلعه‌های دشمن (۱ تا ۱۲)</span>
                  </label>
                  <span className="font-mono-num font-bold text-[#B91C1C]">{parsedDemoEnemies} دشمن</span>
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
                <span>شروع دمو با {parsedDemoEnemies} دشمن</span>
              </button>
            </form>
          </section>

          {/* MENU 2: LIVE MODE ($5 POLYGON + RANDOM 3..12 ENEMIES + AUTO $0.50/COIN CREDITING) */}
          <section
            aria-label="منوی حالت لایو با شبکه Polygon"
            data-testid="live-menu-card"
            className="flex flex-col justify-between gap-3.5 p-4 sm:p-6 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[6px_6px_0px_#24221C]"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between border-b border-[#24221C]/15 pb-2.5">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#7C3AED]" />
                  <h2 className="text-base sm:text-lg font-extrabold text-[#24221C]">۲. حالت لایو (Polygon)</h2>
                </div>
                <span className="text-[11px] sm:text-xs font-bold font-mono-num text-[#7C3AED]" dir="ltr">
                  Entry: ${entryFeeUsd.toFixed(2)} Polygon
                </span>
              </div>

              <div
                className="p-2.5 bg-[#F3E8FF] border border-[#7C3AED]/40 text-[11px] sm:text-xs text-[#4C1D95] leading-relaxed"
                style={{ borderRadius: '6px' }}
              >
                ورودی: <strong>${entryFeeUsd.toFixed(0)} دلار (Polygon)</strong> · تعداد دشمنان{' '}
                <strong>به‌صورت رندوم بین ۳ تا ۱۲ قلعه سخت</strong> انتخاب می‌شود · هر کوین غنیمت ={' '}
                <strong>$0.50 واریز خودکار به کیف پول و ثبت کامل در دیتابیس</strong>.
              </div>

              {!wallet ? (
                <form onSubmit={handleRegister} className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="rts-username" className="text-xs font-semibold text-[#3E3A30]">
                      نام کاربری فرمانده (حالت لایو)
                    </label>
                    <input
                      id="rts-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="مثلاً: Sardar_Ali"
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

                  <div className="flex flex-col gap-1">
                    <label htmlFor="manual-wallet-input" className="text-[11px] text-[#57534E]">
                      آدرس کیف پول Polygon (اختیاری برای موبایل تراست والت)
                    </label>
                    <input
                      id="manual-wallet-input"
                      type="text"
                      value={manualAddress}
                      onChange={(e) => setManualAddress(e.target.value)}
                      placeholder="0x... (خالی بماند = اتصال مستقیم افزونه)"
                      dir="ltr"
                      className="w-full px-3 py-1.5 bg-white border border-[#24221C]/40 text-xs font-mono-num text-[#24221C]"
                      style={{ borderRadius: '6px' }}
                    />
                  </div>

                  <button
                    type="submit"
                    data-testid="live-connect-btn"
                    disabled={busy}
                    className="w-full py-2.5 px-4 bg-[#24221C] hover:bg-[#3A372E] disabled:opacity-60 text-white text-sm font-bold cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                    style={{ borderRadius: '6px' }}
                  >
                    <Wallet className="w-4 h-4" />
                    <span>
                      {busy
                        ? 'در حال اتصال...'
                        : `اتصال کیف پول (${walletChoice === 'trustwallet' ? 'Trust Wallet' : 'MetaMask'})`}
                    </span>
                  </button>
                </form>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between p-2.5 bg-[#EDE7DA] border border-[#24221C]/30" style={{ borderRadius: '6px' }}>
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-[#24221C]">
                        {wallet.username}{' '}
                        <span className="text-[11px] font-normal text-[#57534E]">
                          ({wallet.providerType === 'trustwallet' ? 'Trust Wallet' : 'MetaMask'})
                        </span>
                      </span>
                      <span className="text-xs font-mono-num text-[#57534E]" dir="ltr">
                        {shortenAddress(wallet.walletAddress)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-left">
                        <div className="text-[10px] text-[#57534E]">موجودی کوین</div>
                        <div className="text-sm font-bold font-mono-num text-[#1D4ED8]" data-testid="wallet-coin-balance">
                          {wallet.coinBalance} کوین
                        </div>
                        {(wallet.earnedCoins ?? 0) > 0 && (
                          <div className="text-[10px] font-mono-num text-[#15803D]" dir="ltr">
                            Earned: ${Number(wallet.earnedUsd ?? 0).toFixed(2)}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={onDisconnectWallet}
                        className="px-2 py-1 text-xs border border-[#24221C]/40 bg-white text-[#24221C] cursor-pointer"
                        style={{ borderRadius: '4px' }}
                      >
                        تغییر
                      </button>
                    </div>
                  </div>

                  {wallet.liveEntryPaid ? (
                    <div
                      className="flex items-center justify-between p-2.5 bg-[#DCFCE7] border border-[#15803D] text-xs text-[#14532D]"
                      style={{ borderRadius: '6px' }}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                        <span>ورودی ۵ دلار Polygon تایید شده</span>
                      </div>
                      {wallet.liveEntryTxHash && (
                        <span className="font-mono-num" dir="ltr">
                          {shortenAddress(wallet.liveEntryTxHash)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 p-2.5 bg-white border border-[#7C3AED]/40" style={{ borderRadius: '6px' }}>
                      <div className="flex items-center justify-between text-[11px] text-[#3E3A30]">
                        <span>
                          واریز ورودی: <strong>{entryFeeUsd.toFixed(2)} USDC</strong> (Polygon)
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyTreasury}
                          className="flex items-center gap-1 font-mono-num text-[#7C3AED] hover:underline cursor-pointer"
                          dir="ltr"
                        >
                          <Copy className="w-3 h-3" />
                          <span>
                            {copiedTreasury
                              ? 'Copied!'
                              : shortenAddress(polygonConfig.treasuryAddress || '0x...')}
                          </span>
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={handlePolygonExtensionPay}
                        className="w-full py-2 px-3 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                        style={{ borderRadius: '5px' }}
                      >
                        پرداخت ۵ دلار خودکار روی شبکه Polygon (MetaMask / Trust)
                      </button>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={txHashInput}
                          onChange={(e) => setTxHashInput(e.target.value)}
                          placeholder="هش تراکنش ۵ دلاری Polygon (0x...)"
                          dir="ltr"
                          className="flex-1 px-2.5 py-1.5 bg-[#F9F7F2] border border-[#24221C]/40 text-xs font-mono-num"
                          style={{ borderRadius: '4px' }}
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleVerifyTx}
                          className="px-3 py-1.5 bg-[#24221C] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                          style={{ borderRadius: '4px' }}
                        >
                          تایید TxHash
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-1.5 pt-1 border-t border-[#24221C]/15">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#3E3A30]">خرید کوین بازی:</span>
                      <span className="font-mono-num text-[#15803D] font-bold flex items-center gap-1" dir="ltr">
                        <TrendingDown className="w-3.5 h-3.5" />
                        ${market.currentPriceUsd.toFixed(2)} (Base ${BASE_COIN_PRICE_USD.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        id="coin-buy-input"
                        type="number"
                        min={1}
                        step={1}
                        value={coinAmount}
                        onChange={(e) => setCoinAmount(e.target.value)}
                        className="w-16 px-2 py-1.5 bg-white border border-[#24221C] text-xs font-mono-num"
                        style={{ borderRadius: '5px' }}
                        dir="ltr"
                      />
                      {[10, 25, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCoinAmount(String(preset))}
                          className="px-2 py-1.5 text-[11px] font-mono-num font-semibold border border-[#24221C]/30 bg-white hover:bg-[#EDE7DA] cursor-pointer"
                          style={{ borderRadius: '4px' }}
                        >
                          +{preset}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleBuy}
                        disabled={busy || parsedCoins <= 0}
                        className="flex-1 py-1.5 px-2.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap"
                        style={{ borderRadius: '5px' }}
                      >
                        <Coins className="w-3.5 h-3.5" />
                        <span>خرید {parsedCoins} کوین (${usdCost.toFixed(2)})</span>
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
                  setErrorMsg('برای ورود به حالت لایو ابتدا نام کاربری و کیف پول را ثبت کنید.');
                  return;
                }
                if (!wallet.liveEntryPaid) {
                  setErrorMsg(`ورود به حالت لایو نیازمند پرداخت ${entryFeeUsd} دلار روی شبکه Polygon است.`);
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
              <span>
                {wallet?.liveEntryPaid
                  ? 'ورود به نبرد لایو (۳ تا ۱۲ دشمن رندوم)'
                  : `ورود به حالت لایو (پرداخت ${entryFeeUsd}$ Polygon)`}
              </span>
            </button>
          </section>
        </div>
      </div>

      <div className="text-center text-[11px] sm:text-xs font-medium text-[#3E3A30] pointer-events-none pt-2">
        موبایل: لمس و کشیدن / دو انگشت بزرگنمایی · دسکتاپ: کشیدن ماوس یا WASD · P: توقف
      </div>
    </div>
  );
};
