import React, { useCallback, useEffect, useState } from 'react';
import {
  Flag,
  Flame,
  Globe,
  Shield,
  Smartphone,
  Swords,
  Trees,
  User,
} from 'lucide-react';
import { CREST_OPTIONS, getCrestOption } from '../game/crests';
import { COIN_ICON_SRC } from '../game/economy';
import { MAX_ENEMIES, clampEnemyCount } from '../game/rtsEngine';
import { CrestId, LanguageCode } from '../game/types';
import { LANGUAGE_OPTIONS, t } from '../i18n/translations';
import {
  P2PMarketListingRow,
  PaidHealthResponse,
  PaidLedgerEntry,
  PaidTournamentRow,
  PaidUserSession,
  VaultItemRow,
  clearInMemoryPaidSession,
  fetchP2PMarketListings,
  fetchPaidHealth,
  fetchPaidTournaments,
  fetchPaidWallet,
  fetchPlayerVaultItems,
} from '../utils/paidApi';
import { sanitizeUsername } from '../utils/security';
import { WalletSignerSession, startEip6963Discovery } from '../utils/web3Wallet';
import { PaidTopBar } from './PaidTopBar';
import { TournamentPanelsSection } from './TournamentPanelsSection';
import { VaultMarketModal } from './VaultMarketModal';
import { WalletModal } from './WalletModal';

interface TitleScreenProps {
  lang: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  selectedCrest: CrestId;
  muted: boolean;
  onSelectCrest: (crest: CrestId) => void;
  onToggleMute: () => void;
  onStartDemo: (demoUsername: string, enemyCount: number) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  lang,
  onChangeLanguage,
  selectedCrest,
  muted,
  onSelectCrest,
  onToggleMute,
  onStartDemo,
}) => {
  const dict = t(lang);

  const [demoUsername, setDemoUsername] = useState('');
  const [demoEnemyCountInput, setDemoEnemyCountInput] = useState('3');
  const [demoError, setDemoError] = useState<string | null>(null);

  // Paid / Web3 Arena State
  const [health, setHealth] = useState<PaidHealthResponse | null>(null);
  const [session, setSession] = useState<PaidUserSession | null>(null);
  const [signer, setSigner] = useState<WalletSignerSession | null>(null);
  const [balanceCents, setBalanceCents] = useState<number>(0);
  const [ledger, setLedger] = useState<PaidLedgerEntry[]>([]);
  const [tournaments, setTournaments] = useState<PaidTournamentRow[]>([]);
  const [vaultItems, setVaultItems] = useState<VaultItemRow[]>([]);
  const [marketListings, setMarketListings] = useState<P2PMarketListingRow[]>([]);

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [vaultModalTab, setVaultModalTab] = useState<'vault' | 'market' | null>(null);

  const refreshPublicPaidData = useCallback(async () => {
    try {
      const [tRes, mRes] = await Promise.all([
        fetchPaidTournaments().catch(() => ({ tournaments: [] })),
        fetchP2PMarketListings().catch(() => ({ listings: [] })),
      ]);
      setTournaments(tRes.tournaments);
      setMarketListings(mRes.listings);
    } catch {
      // ignore offline preview fetch errors
    }
  }, []);

  const refreshAuthedData = useCallback(async () => {
    try {
      const [wRes, iRes, tRes, mRes] = await Promise.all([
        fetchPaidWallet(),
        fetchPlayerVaultItems(),
        fetchPaidTournaments(),
        fetchP2PMarketListings(),
      ]);
      if (wRes.account) {
        setBalanceCents(Number(wRes.account.balance_cents || 0));
      }
      setLedger(wRes.ledger);
      setVaultItems(iRes.items);
      setTournaments(tRes.tournaments);
      setMarketListings(mRes.listings);
    } catch {
      // ignore if token expired or offline
    }
  }, []);

  useEffect(() => {
    startEip6963Discovery();
    fetchPaidHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
    refreshPublicPaidData();
  }, [refreshPublicPaidData]);

  const handleWalletAuthenticated = useCallback(
    async (user: PaidUserSession, activeSigner: WalletSignerSession) => {
      setSession(user);
      setSigner(activeSigner);
      setBalanceCents(user.balanceCents);
      await refreshAuthedData();
    },
    [refreshAuthedData]
  );

  const handleDisconnectWallet = useCallback(() => {
    clearInMemoryPaidSession();
    setSession(null);
    setSigner(null);
    setBalanceCents(0);
    setLedger([]);
    setVaultItems([]);
    refreshPublicPaidData();
  }, [refreshPublicPaidData]);

  const handleJumpToTournaments = useCallback(() => {
    const el = document.getElementById('tournaments-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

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

  return (
    <>
    <div className="fixed inset-0 z-20 flex flex-col px-3 py-2.5 sm:px-5 sm:py-3.5 overflow-y-auto pointer-events-none">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-2.5 pointer-events-auto pb-4">
        {/* Top Bar ABOVE Start Menu: Wallet -> Vault (beside Wallet) -> Tournaments */}
        <PaidTopBar
          lang={lang}
          session={session}
          balanceCents={balanceCents}
          vaultCount={vaultItems.length}
          muted={muted}
          onOpenWallet={() => setWalletModalOpen(true)}
          onOpenVault={() => setVaultModalTab('vault')}
          onJumpToTournaments={handleJumpToTournaments}
          onToggleMute={onToggleMute}
        />

        {/* Game Title Banner + 7-Language Selector */}
        <div
          className="flex flex-col gap-2.5 px-4 py-2.5 sm:px-5 sm:py-3 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[5px_5px_0px_#24221C]"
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
                <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-[#24221C]">
                  {dict.brandTitle}
                </h1>
                <p className="text-[11px] sm:text-xs font-display font-bold text-[#1D4ED8]" dir="ltr">
                  {dict.brandSubtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#3E3A30]">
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

        {/* Single-Player Setup Card */}
        <section
          aria-label={dict.demoHeading}
          data-testid="demo-menu-card"
          className="flex flex-col justify-between gap-3.5 p-4 sm:p-5 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[6px_6px_0px_#24221C] w-full"
          style={{ borderRadius: '8px' }}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2">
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

          <form onSubmit={handleDemoSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5 flex flex-col gap-1">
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

            <div className="md:col-span-4 flex flex-col gap-1">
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
                  className="w-16 px-2 py-2 bg-white border border-[#24221C] text-sm font-mono-num font-bold text-[#24221C]"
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

            <div className="md:col-span-3">
              <button
                type="submit"
                data-testid="enter-demo-btn"
                data-start="true"
                className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border-2 border-[#24221C] shadow-[4px_4px_0px_#24221C] active:translate-x-[2px] active:translate-y-[2px] transition-all cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
                style={{ borderRadius: '6px' }}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span>
                  {dict.startDemoBtn} ({parsedDemoEnemies} {dict.enemiesLabel})
                </span>
              </button>
            </div>

            {demoError && (
              <p className="md:col-span-12 text-xs font-medium text-[#B91C1C]" role="alert">
                {demoError}
              </p>
            )}
          </form>
        </section>

        {/* 5-Panel Official Tournaments Section ($5, $10, $20, $30, $50 · Min 500 Players) */}
        <TournamentPanelsSection
          lang={lang}
          tournaments={tournaments}
          session={session}
          balanceCents={balanceCents}
          onOpenWallet={() => setWalletModalOpen(true)}
          onRefreshAll={session ? refreshAuthedData : refreshPublicPaidData}
        />

        <div className="text-center text-[11px] sm:text-xs font-medium text-[#3E3A30] pointer-events-none pt-1">
          {dict.controlsHint}
        </div>
      </div>
    </div>

      {/* Wallet Modal */}
      {walletModalOpen && (
        <WalletModal
          lang={lang}
          health={health}
          session={session}
          signer={signer}
          balanceCents={balanceCents}
          ledger={ledger}
          onClose={() => setWalletModalOpen(false)}
          onAuthenticated={handleWalletAuthenticated}
          onRefreshWallet={refreshAuthedData}
          onDisconnect={handleDisconnectWallet}
        />
      )}

      {/* Vault & Player-Only P2P Market Modal */}
      {vaultModalTab && (
        <VaultMarketModal
          lang={lang}
          initialTab={vaultModalTab}
          session={session}
          balanceCents={balanceCents}
          items={vaultItems}
          listings={marketListings}
          onClose={() => setVaultModalTab(null)}
          onOpenWallet={() => {
            setVaultModalTab(null);
            setWalletModalOpen(true);
          }}
          onRefreshAll={session ? refreshAuthedData : refreshPublicPaidData}
        />
      )}
    </>
  );
};
