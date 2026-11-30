import React, { useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Trophy, Users } from 'lucide-react';
import { LanguageCode } from '../game/types';
import { t } from '../i18n/translations';
import { PaidTournamentRow, PaidUserSession, enterPaidTournament } from '../utils/paidApi';
import { formatUsdFromCents } from './PaidTopBar';

interface TournamentPanelsSectionProps {
  lang: LanguageCode;
  tournaments: PaidTournamentRow[];
  session: PaidUserSession | null;
  balanceCents: number;
  onOpenWallet: () => void;
  onRefreshAll: () => Promise<void>;
}

const FALLBACK_PANELS: PaidTournamentRow[] = [
  {
    id: 'panel-1',
    panel_number: 1,
    title: 'پنل ۱ · نبرد مقدماتی',
    entry_fee_cents: 500,
    registration_closes_at: new Date(Date.now() + 6 * 3600_000).toISOString(),
    starts_at: new Date(Date.now() + 6.25 * 3600_000).toISOString(),
    ends_at: new Date(Date.now() + 9 * 3600_000).toISOString(),
    min_participants: 500,
    max_participants: 2000,
    max_winners: 5,
    prize_split_bps: [4500, 2500, 1500, 1000, 500],
    status: 'registration_open',
    prize_pool_cents: 0,
    participants_count: 0,
    entered: false,
  },
  {
    id: 'panel-2',
    panel_number: 2,
    title: 'پنل ۲ · جام تاکتیکی',
    entry_fee_cents: 1000,
    registration_closes_at: new Date(Date.now() + 8 * 3600_000).toISOString(),
    starts_at: new Date(Date.now() + 8.25 * 3600_000).toISOString(),
    ends_at: new Date(Date.now() + 11 * 3600_000).toISOString(),
    min_participants: 500,
    max_participants: 2000,
    max_winners: 5,
    prize_split_bps: [4500, 2500, 1500, 1000, 500],
    status: 'registration_open',
    prize_pool_cents: 0,
    participants_count: 0,
    entered: false,
  },
  {
    id: 'panel-3',
    panel_number: 3,
    title: 'پنل ۳ · لیگ فرماندهان',
    entry_fee_cents: 2000,
    registration_closes_at: new Date(Date.now() + 10 * 3600_000).toISOString(),
    starts_at: new Date(Date.now() + 10.25 * 3600_000).toISOString(),
    ends_at: new Date(Date.now() + 13 * 3600_000).toISOString(),
    min_participants: 500,
    max_participants: 2000,
    max_winners: 5,
    prize_split_bps: [4500, 2500, 1500, 1000, 500],
    status: 'registration_open',
    prize_pool_cents: 0,
    participants_count: 0,
    entered: false,
  },
  {
    id: 'panel-4',
    panel_number: 4,
    title: 'پنل ۴ · نبرد زرهی نخبه',
    entry_fee_cents: 3000,
    registration_closes_at: new Date(Date.now() + 12 * 3600_000).toISOString(),
    starts_at: new Date(Date.now() + 12.25 * 3600_000).toISOString(),
    ends_at: new Date(Date.now() + 15 * 3600_000).toISOString(),
    min_participants: 500,
    max_participants: 2000,
    max_winners: 5,
    prize_split_bps: [4500, 2500, 1500, 1000, 500],
    status: 'registration_open',
    prize_pool_cents: 0,
    participants_count: 0,
    entered: false,
  },
  {
    id: 'panel-5',
    panel_number: 5,
    title: 'پنل ۵ · کاپ امپراتوری',
    entry_fee_cents: 5000,
    registration_closes_at: new Date(Date.now() + 14 * 3600_000).toISOString(),
    starts_at: new Date(Date.now() + 14.25 * 3600_000).toISOString(),
    ends_at: new Date(Date.now() + 17 * 3600_000).toISOString(),
    min_participants: 500,
    max_participants: 2000,
    max_winners: 5,
    prize_split_bps: [4500, 2500, 1500, 1000, 500],
    status: 'registration_open',
    prize_pool_cents: 0,
    participants_count: 0,
    entered: false,
  },
];

function formatTimeRemaining(isoDate: string, lang: LanguageCode): string {
  const diffMs = Math.max(0, Date.parse(isoDate) - Date.now());
  const totalMins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return lang === 'fa' ? `${hours}س ${mins}د` : `${hours}h ${mins}m`;
}

export const TournamentPanelsSection: React.FC<TournamentPanelsSectionProps> = ({
  lang,
  tournaments,
  session,
  balanceCents,
  onOpenWallet,
  onRefreshAll,
}) => {
  const dict = t(lang);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const panels = (tournaments.length >= 5 ? tournaments.slice(0, 5) : FALLBACK_PANELS).map((p, idx) => ({
    ...p,
    panelNum: p.panel_number ?? idx + 1,
  }));

  const handleEnter = async (panel: PaidTournamentRow) => {
    setFeedback(null);
    if (!session) {
      onOpenWallet();
      return;
    }
    if (panel.id.startsWith('panel-')) {
      await onRefreshAll();
      return;
    }
    if (balanceCents < panel.entry_fee_cents) {
      setFeedback({
        type: 'err',
        text:
          lang === 'fa'
            ? `موجودی کیف پول (${formatUsdFromCents(balanceCents)}) برای ورودی ${formatUsdFromCents(panel.entry_fee_cents)} کافی نیست. لطفاً کیف پول را شارژ کنید.`
            : `Insufficient wallet balance (${formatUsdFromCents(balanceCents)}) for ${formatUsdFromCents(panel.entry_fee_cents)} entry.`,
      });
      onOpenWallet();
      return;
    }
    setBusyId(panel.id);
    try {
      await enterPaidTournament(panel.id);
      await onRefreshAll();
      setFeedback({
        type: 'ok',
        text:
          lang === 'fa'
            ? `ثبت‌نام شما در ${panel.title} انجام شد. در صورت نرسیدن به ۵۰۰ نفر تا پایان زمان، مبلغ ورودی به کیف پول برمی‌گردد.`
            : `Registered in ${panel.title}. Entry refunds automatically if fewer than 500 participants join.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'TOURNAMENT_ENTRY_FAILED',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      id="tournaments-section"
      data-testid="tournaments-section"
      aria-label={dict.tournamentsSectionTitle}
      className="flex flex-col gap-2.5 p-3.5 sm:p-4 border-2 border-[#24221C] bg-[#F9F7F2] shadow-[5px_5px_0px_#24221C]"
      style={{ borderRadius: '8px' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24221C]/15 pb-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-[#B91C1C] shrink-0" />
          <h2 className="text-sm sm:text-base font-extrabold text-[#24221C]">{dict.tournamentsSectionTitle}</h2>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#1D4ED8]">
          <RefreshCw className="w-3.5 h-3.5 shrink-0" />
          <span>{lang === 'fa' ? 'حداقل ۵۰۰ شرکت‌کننده · بازگشت وجه خودکار' : 'Min 500 Players · Auto-Refund Guarantee'}</span>
        </span>
      </div>

      <p className="text-[11px] sm:text-xs text-[#3E3A30] leading-snug">{dict.tournamentsMinPlayersRule}</p>

      {feedback && (
        <div
          className={`px-3 py-2 text-xs font-bold border ${
            feedback.type === 'ok'
              ? 'bg-[#DCFCE7] text-[#166534] border-[#166534]'
              : 'bg-[#FEE2E2] text-[#991B1B] border-[#991B1B]'
          }`}
          style={{ borderRadius: '6px' }}
        >
          {feedback.text}
        </div>
      )}

      {/* 5 Tournament Panels Grid ($5, $10, $20, $30, $50) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {panels.map((panel) => {
          const progressPct = Math.min(100, Math.round((panel.participants_count / panel.min_participants) * 100));
          return (
            <article
              key={panel.id}
              data-testid={`tournament-panel-${panel.panelNum}`}
              className="flex flex-col justify-between gap-2 p-2.5 bg-white border-2 border-[#24221C] shadow-[3px_3px_0px_#24221C]"
              style={{ borderRadius: '6px' }}
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#3E3A30]">
                    {dict.tournamentPanelLabel} {panel.panelNum}
                  </span>
                  <span dir="ltr" className="font-mono-num text-sm font-extrabold text-[#15803D]">
                    {formatUsdFromCents(panel.entry_fee_cents)}
                  </span>
                </div>

                <h3 className="text-xs font-extrabold text-[#24221C] leading-snug whitespace-nowrap truncate">
                  {panel.title}
                </h3>

                <div className="flex items-center justify-between text-[11px] font-mono-num text-[#3E3A30] pt-0.5">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    <span>
                      {panel.participants_count} / {panel.min_participants}
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[#B91C1C]" />
                    <span>{formatTimeRemaining(panel.registration_closes_at, lang)}</span>
                  </span>
                </div>

                {/* Progress Bar toward 500 minimum */}
                <div className="w-full h-1.5 bg-[#EDE7DA] border border-[#24221C]/30 overflow-hidden" style={{ borderRadius: '3px' }}>
                  <div className="h-full bg-[#1D4ED8]" style={{ width: `${Math.max(4, progressPct)}%` }} />
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#3E3A30]">
                  <span>{dict.prizePoolLabel}:</span>
                  <span dir="ltr" className="font-mono-num font-bold text-[#24221C]">
                    {formatUsdFromCents(panel.prize_pool_cents)}
                  </span>
                </div>
              </div>

              {panel.entered ? (
                <div
                  className="w-full py-1.5 px-2 flex items-center justify-center gap-1 text-xs font-bold bg-[#DCFCE7] text-[#166534] border border-[#166534]"
                  style={{ borderRadius: '5px' }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{dict.registeredBadge}</span>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={`enter-tournament-panel-${panel.panelNum}`}
                  disabled={busyId === panel.id}
                  onClick={() => handleEnter(panel)}
                  className="w-full py-1.5 px-2 text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-[#9CA3AF] text-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap transition-colors"
                  style={{ borderRadius: '5px' }}
                >
                  {busyId === panel.id ? '…' : dict.registerTournamentBtn}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
};
