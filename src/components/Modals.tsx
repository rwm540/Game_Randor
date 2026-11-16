import React, { useState } from 'react';
import { Coins, Play, RotateCcw, Trophy, Wallet, X } from 'lucide-react';
import {
  BASE_COIN_PRICE_USD,
  COIN_ICON_SRC,
  calculateUsdCost,
  formatGameDollars,
} from '../game/economy';
import { CoinMarketState, LanguageCode, WalletProfile } from '../game/types';
import { t } from '../i18n/translations';
import { shortenAddress } from '../utils/wallet';
import { HudSnapshot } from './BattlefieldCanvas';

interface PauseModalProps {
  lang: LanguageCode;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  lang,
  onResume,
  onRestart,
  onBackToTitle,
}) => {
  const dict = t(lang);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/55 p-4">
      <div
        className="w-full max-w-sm p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
        style={{ borderRadius: '8px' }}
      >
        <h2 className="text-2xl font-extrabold text-[#24221C] text-center">{dict.pauseTitle}</h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
            style={{ borderRadius: '6px' }}
          >
            <Play className="w-4 h-4" />
            <span>{dict.resumeBtn}</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 bg-white hover:bg-[#EDE7DA] text-[#24221C] font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
            style={{ borderRadius: '6px' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{dict.restartBtn}</span>
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-4 text-[#57534E] hover:text-[#24221C] text-xs font-semibold cursor-pointer"
          >
            {dict.backToTitleBtn}
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  lang: LanguageCode;
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  lang,
  hud,
  onPlayAgain,
  onBackToTitle,
}) => {
  const dict = t(lang);
  const isVictory = hud.outcome === 'victory';
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/60 p-4">
      <div
        className="w-full max-w-md p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
        style={{ borderRadius: '8px' }}
      >
        <div className="flex items-center justify-center gap-2">
          <Trophy className={`w-7 h-7 ${isVictory ? 'text-[#15803D]' : 'text-[#B91C1C]'}`} />
          <h2 className="text-2xl font-extrabold text-[#24221C]">
            {isVictory ? dict.victoryTitle : dict.defeatTitle}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-[#24221C]/15 text-center">
          <div>
            <div className="text-[11px] text-[#57534E]">Time</div>
            <div className="text-lg font-bold font-mono-num text-[#24221C]">{hud.elapsedSeconds}s</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">{dict.enemiesLabel}</div>
            <div className="text-lg font-bold font-mono-num text-[#1D4ED8]">{hud.enemyUnitsDefeated}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">{dict.gameDollarsLabel}</div>
            <div className="text-lg font-bold font-mono-num text-[#15803D]" dir="ltr">
              {formatGameDollars(hud.gameDollars, hud.mode)}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border border-[#24221C] cursor-pointer"
            style={{ borderRadius: '6px' }}
          >
            {dict.playAgainBtn}
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-4 text-xs font-semibold text-[#57534E] hover:text-[#24221C] cursor-pointer"
          >
            {dict.backToTitleBtn}
          </button>
        </div>
      </div>
    </div>
  );
};

interface WalletModalProps {
  lang: LanguageCode;
  wallet: WalletProfile | null;
  market: CoinMarketState;
  onConnectWallet: (
    username: string,
    providerChoice?: 'metamask' | 'trustwallet',
    manualAddress?: string
  ) => Promise<void>;
  onBuyCoins: (amount: number) => Promise<void>;
  onClose: () => void;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  lang,
  wallet,
  market,
  onConnectWallet,
  onBuyCoins,
  onClose,
}) => {
  const dict = t(lang);
  const [username, setUsername] = useState(wallet?.username ?? '');
  const [coinAmount, setCoinAmount] = useState('25');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const parsedCoins = Math.max(0, Math.floor(Number(coinAmount) || 0));
  const usdCost = calculateUsdCost(parsedCoins, market.currentPriceUsd);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 2) return;
    setBusy(true);
    try {
      await onConnectWallet(username, 'metamask');
      setMsg('Connected.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuy = async () => {
    if (!wallet || parsedCoins <= 0) return;
    setBusy(true);
    try {
      await onBuyCoins(parsedCoins);
      setMsg(`+${parsedCoins} Coins`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/55 p-4">
      <div
        className="w-full max-w-md p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
        style={{ borderRadius: '8px' }}
      >
        <div className="flex items-center justify-between border-b border-[#24221C]/15 pb-3">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-lg font-bold text-[#24221C]">{dict.connectWalletBtn}</h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="p-1 text-[#57534E] hover:text-[#24221C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!wallet ? (
          <form onSubmit={handleConnect} className="flex flex-col gap-3">
            <label htmlFor="modal-username" className="text-xs font-semibold text-[#3E3A30]">
              {dict.liveUsernameLabel}
            </label>
            <input
              id="modal-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Commander"
              className="px-3 py-2 bg-white border border-[#24221C] text-sm text-[#24221C]"
              style={{ borderRadius: '6px' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="py-2.5 px-4 bg-[#24221C] text-white text-sm font-bold cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              {dict.connectWalletBtn}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between p-3 bg-[#EDE7DA] border border-[#24221C]/30" style={{ borderRadius: '6px' }}>
              <div>
                <div className="text-sm font-bold">{wallet.username}</div>
                <div className="text-xs font-mono-num text-[#57534E]" dir="ltr">
                  {shortenAddress(wallet.walletAddress)}
                </div>
              </div>
              <div className="text-end">
                <div className="text-sm font-bold font-mono-num text-[#15803D] flex items-center gap-1" dir="ltr">
                  <img src={COIN_ICON_SRC} alt="$" className="w-4 h-4" />
                  {formatGameDollars(wallet.gameDollars ?? 0, 'live')}
                </div>
                <div className="text-xs font-mono-num text-[#1D4ED8]">{wallet.coinBalance} Coins</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#57534E]">
              <span>Base ${BASE_COIN_PRICE_USD.toFixed(2)}:</span>
              <span className="font-mono-num font-bold text-[#15803D]">
                ${market.currentPriceUsd.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={coinAmount}
                onChange={(e) => setCoinAmount(e.target.value)}
                className="w-28 px-3 py-2 bg-white border border-[#24221C] text-sm font-mono-num"
                style={{ borderRadius: '6px' }}
                dir="ltr"
              />
              <button
                type="button"
                disabled={busy || parsedCoins <= 0}
                onClick={handleBuy}
                className="flex-1 py-2 px-4 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer flex items-center justify-center gap-2"
                style={{ borderRadius: '6px' }}
              >
                <Coins className="w-4 h-4" />
                <span>{dict.buyBtn} (${usdCost.toFixed(2)})</span>
              </button>
            </div>
          </div>
        )}

        {msg && <p className="text-xs font-medium text-[#15803D]">{msg}</p>}
      </div>
    </div>
  );
};
