import React from 'react';
import { Package, Trophy, Volume2, VolumeX, Wallet } from 'lucide-react';
import { LanguageCode } from '../game/types';
import { t } from '../i18n/translations';
import { PaidUserSession } from '../utils/paidApi';
import { PWAInstallButton } from './PWAInstallButton';

interface PaidTopBarProps {
  lang: LanguageCode;
  session: PaidUserSession | null;
  balanceCents: number;
  vaultCount: number;
  muted: boolean;
  onOpenWallet: () => void;
  onOpenVault: () => void;
  onJumpToTournaments: () => void;
  onToggleMute: () => void;
}

export function formatUsdFromCents(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function shortenWalletAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export const PaidTopBar: React.FC<PaidTopBarProps> = ({
  lang,
  session,
  balanceCents,
  vaultCount,
  muted,
  onOpenWallet,
  onOpenVault,
  onJumpToTournaments,
  onToggleMute,
}) => {
  const dict = t(lang);

  return (
    <header
      data-testid="paid-top-bar"
      className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[4px_4px_0px_#24221C]"
      style={{ borderRadius: '8px' }}
    >
      {/* Left/Start Cluster strictly ordered: Wallet -> Vault (beside Wallet) -> Tournaments */}
      <nav aria-label="Paid Arena Navigation" className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="top-wallet-btn"
          onClick={onOpenWallet}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-bold border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap transition-colors ${
            session
              ? 'bg-[#15803D] text-white hover:bg-[#166534]'
              : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
          }`}
          style={{ borderRadius: '6px' }}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span>{dict.walletBtn}</span>
          {session ? (
            <span dir="ltr" className="font-mono-num text-[11px] bg-black/20 px-1.5 py-0.5 rounded-[4px]">
              {formatUsdFromCents(balanceCents)}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          data-testid="top-vault-btn"
          onClick={onOpenVault}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-bold bg-[#EDE7DA] hover:bg-[#E2D9C5] text-[#24221C] border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap transition-colors"
          style={{ borderRadius: '6px' }}
        >
          <Package className="w-4 h-4 text-[#B45309] shrink-0" />
          <span>{dict.vaultBtn}</span>
          {session && vaultCount > 0 ? (
            <span dir="ltr" className="font-mono-num text-[11px] text-[#78350F]">
              ({vaultCount})
            </span>
          ) : null}
        </button>

        <button
          type="button"
          data-testid="top-tournaments-btn"
          onClick={onJumpToTournaments}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-bold bg-white hover:bg-[#EDE7DA] text-[#24221C] border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap transition-colors"
          style={{ borderRadius: '6px' }}
        >
          <Trophy className="w-4 h-4 text-[#B91C1C] shrink-0" />
          <span>{dict.tournamentsBtn}</span>
          <span dir="ltr" className="font-mono-num text-[11px] text-[#B91C1C]">
            5×
          </span>
        </button>
      </nav>

      {/* Connected Wallet Address + Audio & PWA */}
      <div className="flex items-center gap-2 ms-auto">
        {session && (
          <button
            type="button"
            onClick={onOpenWallet}
            data-testid="connected-wallet-address"
            dir="ltr"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono-num font-bold bg-[#EDE7DA] text-[#24221C] border border-[#24221C]/50 cursor-pointer whitespace-nowrap"
            style={{ borderRadius: '6px' }}
          >
            <span>{shortenWalletAddress(session.walletAddress)}</span>
          </button>
        )}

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
    </header>
  );
};
