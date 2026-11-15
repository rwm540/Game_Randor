import React, { useState } from 'react';
import { Coins, Play, RotateCcw, Trophy, Wallet, X } from 'lucide-react';
import { BASE_COIN_PRICE_USD, calculateUsdCost } from '../game/economy';
import { CoinMarketState, WalletProfile } from '../game/types';
import { shortenAddress } from '../utils/wallet';
import { HudSnapshot } from './BattlefieldCanvas';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onBackToTitle,
}) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/55 p-4">
    <div
      className="w-full max-w-sm p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
      style={{ borderRadius: '8px' }}
    >
      <h2 className="text-2xl font-extrabold text-[#24221C] text-center">نبرد متوقف شد</h2>
      <p className="text-xs text-[#57534E] text-center">
        فرماندهی متوقف است. می‌توانید بازی را ادامه دهید یا نبرد تازه‌ای آغاز کنید.
      </p>
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
          style={{ borderRadius: '6px' }}
        >
          <Play className="w-4 h-4" />
          <span>ادامه نبرد</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="w-full py-2.5 px-4 bg-white hover:bg-[#EDE7DA] text-[#24221C] font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
          style={{ borderRadius: '6px' }}
        >
          <RotateCcw className="w-4 h-4" />
          <span>شروع مجدد نقشه</span>
        </button>
        <button
          type="button"
          onClick={onBackToTitle}
          className="w-full py-2 px-4 text-[#57534E] hover:text-[#24221C] text-xs font-semibold cursor-pointer"
        >
          بازگشت به منوی اصلی
        </button>
      </div>
    </div>
  </div>
);

interface GameOverModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  hud,
  onPlayAgain,
  onBackToTitle,
}) => {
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
            {isVictory ? 'پیروزی در نبرد قلمرو!' : 'قلعه سقوط کرد'}
          </h2>
        </div>

        <p className="text-xs text-[#57534E] text-center">
          {isVictory
            ? `تمام ${hud.enemyCount} قلعه رقیب منهدم شدند و قلمرو به تصرف کامل شما درآمد.`
            : 'قلعه فرماندهی شما سقوط کرد. با آرایش جدید به میدان برگردید.'}
        </p>

        <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-[#24221C]/15 text-center">
          <div>
            <div className="text-[11px] text-[#57534E]">زمان نبرد</div>
            <div className="text-lg font-bold font-mono-num text-[#24221C]">{hud.elapsedSeconds}s</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">نیروهای دشمن</div>
            <div className="text-lg font-bold font-mono-num text-[#1D4ED8]">{hud.enemyUnitsDefeated}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">ساختمان‌ها</div>
            <div className="text-lg font-bold font-mono-num text-[#15803D]">{hud.buildingsConstructed}</div>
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
            نبرد مجدد
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-4 text-xs font-semibold text-[#57534E] hover:text-[#24221C] cursor-pointer"
          >
            بازگشت به منوی اصلی
          </button>
        </div>
      </div>
    </div>
  );
};

interface WalletModalProps {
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
  wallet,
  market,
  onConnectWallet,
  onBuyCoins,
  onClose,
}) => {
  const [username, setUsername] = useState(wallet?.username ?? '');
  const [coinAmount, setCoinAmount] = useState('25');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const parsedCoins = Math.max(0, Math.floor(Number(coinAmount) || 0));
  const usdCost = calculateUsdCost(parsedCoins, market.currentPriceUsd);

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 2) {
      setMsg('نام کاربری باید حداقل ۲ کاراکتر باشد.');
      return;
    }
    setBusy(true);
    try {
      await onConnectWallet(username, 'metamask');
      setMsg('کیف پول متصل شد.');
    } finally {
      setBusy(false);
    }
  };

  const handleBuy = async () => {
    if (!wallet || parsedCoins <= 0) return;
    setBusy(true);
    try {
      await onBuyCoins(parsedCoins);
      setMsg(`${parsedCoins} کوین خریداری و شارژ شد.`);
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
            <h2 className="text-lg font-bold text-[#24221C]">کیف پول و خرید کوین بازی</h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره کیف پول"
            onClick={onClose}
            className="p-1 text-[#57534E] hover:text-[#24221C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!wallet ? (
          <form onSubmit={handleConnect} className="flex flex-col gap-3">
            <label htmlFor="modal-username" className="text-xs font-semibold text-[#3E3A30]">
              نام کاربری
            </label>
            <input
              id="modal-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="نام کاربری خود را بنویسید"
              className="px-3 py-2 bg-white border border-[#24221C] text-sm text-[#24221C]"
              style={{ borderRadius: '6px' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="py-2.5 px-4 bg-[#24221C] text-white text-sm font-bold cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              اتصال کیف پول (Connect Wallet)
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
              <div className="text-base font-bold font-mono-num text-[#1D4ED8]">
                {wallet.coinBalance} $
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-[#57534E]">
              <span>نرخ فعلی هر کوین (پایه ${BASE_COIN_PRICE_USD.toFixed(2)}):</span>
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
                <span>خرید (${usdCost.toFixed(2)})</span>
              </button>
            </div>
          </div>
        )}

        {msg && <p className="text-xs font-medium text-[#15803D]">{msg}</p>}
      </div>
    </div>
  );
};
