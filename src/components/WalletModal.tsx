import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { LanguageCode } from '../game/types';
import { t } from '../i18n/translations';
import {
  PaidHealthResponse,
  PaidLedgerEntry,
  PaidUserSession,
  completeWalletAuth,
  makeIdempotencyKey,
  requestPaidWithdrawal,
  requestPreviewFaucetCredit,
  requestWalletNonce,
  verifyPolygonDeposit,
} from '../utils/paidApi';
import {
  WalletProviderId,
  WalletSignerSession,
  connectWeb3Signer,
  getWalletDeepLink,
} from '../utils/web3Wallet';
import { formatUsdFromCents } from './PaidTopBar';

interface WalletModalProps {
  lang: LanguageCode;
  health: PaidHealthResponse | null;
  session: PaidUserSession | null;
  signer: WalletSignerSession | null;
  balanceCents: number;
  ledger: PaidLedgerEntry[];
  onClose: () => void;
  onAuthenticated: (user: PaidUserSession, signer: WalletSignerSession) => Promise<void>;
  onRefreshWallet: () => Promise<void>;
  onDisconnect: () => void;
}

const PROVIDERS: Array<{ id: WalletProviderId; shortCode: string }> = [
  { id: 'walletconnect', shortCode: 'WC' },
  { id: 'trust_wallet', shortCode: 'TW' },
  { id: 'metamask', shortCode: 'MM' },
];

export const WalletModal: React.FC<WalletModalProps> = ({
  lang,
  health,
  session,
  signer,
  balanceCents,
  ledger,
  onClose,
  onAuthenticated,
  onRefreshWallet,
  onDisconnect,
}) => {
  const dict = t(lang);
  const [busyProvider, setBusyProvider] = useState<WalletProviderId | null>(null);
  const [depositAmountUsd, setDepositAmountUsd] = useState('10');
  const [txHashInput, setTxHashInput] = useState('');
  const [withdrawAmountUsd, setWithdrawAmountUsd] = useState('10');
  const [withdrawDest, setWithdrawDest] = useState(session?.walletAddress ?? '');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const previewMode = Boolean(health?.previewMode);
  const chainId: 137 | 80002 = health?.chain.chainId ?? 80002;

  const getProviderLabel = (id: WalletProviderId): string => {
    if (id === 'walletconnect') return dict.connectWalletConnect;
    if (id === 'trust_wallet') return dict.connectTrustWallet;
    return dict.connectMetaMask;
  };

  const handleConnect = async (providerId: WalletProviderId) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyProvider(providerId);
    try {
      const nextSigner = await connectWeb3Signer(providerId, chainId, previewMode);
      const { nonce, message } = await requestWalletNonce(nextSigner.address, providerId);
      const signature = await nextSigner.signMessage(message);
      const auth = await completeWalletAuth({
        walletAddress: nextSigner.address,
        provider: providerId,
        nonce,
        signature,
      });
      setWithdrawDest(auth.user.walletAddress);
      await onAuthenticated(auth.user, nextSigner);
      setStatusMsg(
        lang === 'fa'
          ? 'اتصال کیف پول با امضای رمزنگاری‌شده با موفقیت تایید شد.'
          : 'Wallet connected and cryptographically verified.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CONNECT_FAILED';
      if (msg === 'NO_BROWSER_WALLET_DETECTED' || msg === 'WALLETCONNECT_NO_INJECTED_SESSION') {
        setErrorMsg(
          lang === 'fa'
            ? 'افزونه کیف پول در مرورگر یافت نشد. در موبایل از لینک مستقیم اپلیکیشن کیف پول استفاده کنید.'
            : 'No browser Web3 wallet detected. Open in MetaMask / Trust Wallet browser or connect via WalletConnect.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleOnChainDeposit = async () => {
    if (!session || !signer) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const usd = Number(depositAmountUsd);
    if (!Number.isFinite(usd) || usd < 5) {
      setErrorMsg(lang === 'fa' ? 'حداقل مبلغ شارژ ۵ دلار است.' : 'Minimum deposit is $5.00.');
      return;
    }
    if (!signer.sendUsdcTransfer || !health?.chain.treasuryAddress) {
      setErrorMsg(
        lang === 'fa'
          ? 'آدرس خزانه قرارداد Polygon پیکربندی نشده یا کیف پول مرورگر در دسترس نیست.'
          : 'On-chain treasury address not configured or injected provider unavailable.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const txHash = await signer.sendUsdcTransfer(
        health.chain.usdcContract,
        health.chain.treasuryAddress,
        usd
      );
      setTxHashInput(txHash);
      setStatusMsg(
        lang === 'fa'
          ? 'تراکنش ارسال شد! پس از تایید بلاکچین، دکمه تایید تراکنش را بزنید.'
          : 'Transaction broadcast! Click Verify Deposit TxHash once confirmed.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'DEPOSIT_TX_FAILED');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyTxHash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      await verifyPolygonDeposit(txHashInput.trim(), session.walletAddress);
      await onRefreshWallet();
      setTxHashInput('');
      setStatusMsg(
        lang === 'fa' ? 'واریز روی شبکه پالیگان تایید و به موجودی اضافه شد.' : 'Polygon deposit verified and credited.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'DEPOSIT_VERIFY_FAILED');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewFaucet = async () => {
    if (!session || !previewMode) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      await requestPreviewFaucetCredit(10_000);
      await onRefreshWallet();
      setStatusMsg(
        lang === 'fa'
          ? 'مبلغ $100 تستی در دفتر کل پیش‌نمایش شارژ شد.'
          : 'Credited $100.00 preview balance in append-only ledger.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PREVIEW_CREDIT_FAILED');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setErrorMsg(null);
    setStatusMsg(null);
    const usd = Number(withdrawAmountUsd);
    const amountCents = Math.round(usd * 100);
    if (!Number.isFinite(amountCents) || amountCents < 100 || amountCents > 200_000) {
      setErrorMsg(
        lang === 'fa' ? 'مبلغ برداشت باید بین $1 تا $2,000 باشد.' : 'Withdrawal must be between $1 and $2,000.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestPaidWithdrawal({
        destinationWallet: withdrawDest.trim() || session.walletAddress,
        amountCents,
        idempotencyKey: makeIdempotencyKey('wd'),
      });
      await onRefreshWallet();
      setStatusMsg(
        res.reviewRequired
          ? lang === 'fa'
            ? 'درخواست برداشت با بررسی دستی ۶ ساعته ثبت شد.'
            : 'Withdrawal queued with 6-hour security review.'
          : lang === 'fa'
            ? 'درخواست برداشت با موفقیت ثبت و از موجودی کسر شد.'
            : 'Withdrawal queued successfully.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'WITHDRAWAL_FAILED');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      data-testid="wallet-modal"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] overflow-hidden"
        style={{ borderRadius: '8px' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[#EDE7DA] border-b-2 border-[#24221C]">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#1D4ED8]" />
            <h2 className="text-sm sm:text-base font-extrabold text-[#24221C]">{dict.walletModalTitle}</h2>
          </div>
          <button
            type="button"
            data-testid="close-wallet-modal"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 flex items-center justify-center bg-white hover:bg-[#FEE2E2] border border-[#24221C] cursor-pointer"
            style={{ borderRadius: '6px' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex flex-col gap-4">
          {/* Provider Selector (WalletConnect / Trust Wallet / MetaMask) */}
          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#3E3A30]">
              <span className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                <span>Polygon {chainId === 137 ? 'Mainnet' : 'Amoy Testnet'}</span>
              </span>
              {session && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-bold bg-white hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#24221C]/40 cursor-pointer"
                  style={{ borderRadius: '5px' }}
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{dict.disconnectWalletBtn}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PROVIDERS.map((p) => {
                const active = session?.provider === p.id;
                const deepLink = getWalletDeepLink(p.id);
                return (
                  <div key={p.id} className="flex flex-col gap-1">
                    <button
                      type="button"
                      data-testid={`connect-wallet-${p.id}`}
                      disabled={busyProvider !== null}
                      onClick={() => handleConnect(p.id)}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-xs font-bold border-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#15803D] text-white border-[#24221C]'
                          : 'bg-white hover:bg-[#EDE7DA] text-[#24221C] border-[#24221C]'
                      }`}
                      style={{ borderRadius: '6px' }}
                    >
                      <span>{getProviderLabel(p.id)}</span>
                      <span dir="ltr" className="font-mono-num text-[11px] opacity-80">
                        {busyProvider === p.id ? '…' : p.shortCode}
                      </span>
                    </button>
                    {deepLink && !session && (
                      <a
                        href={deepLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-[#1D4ED8] hover:underline flex items-center justify-end gap-1 px-1"
                      >
                        <span>Mobile DApp</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {errorMsg && (
            <div className="px-3 py-2 text-xs font-bold bg-[#FEE2E2] text-[#991B1B] border border-[#991B1B]" style={{ borderRadius: '6px' }}>
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="px-3 py-2 text-xs font-bold bg-[#DCFCE7] text-[#166534] border border-[#166534]" style={{ borderRadius: '6px' }}>
              {statusMsg}
            </div>
          )}

          {session && (
            <>
              {/* Internal Balance Summary */}
              <section
                className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#EDE7DA] border border-[#24221C]"
                style={{ borderRadius: '6px' }}
              >
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#3E3A30]">{dict.internalBalanceLabel}</span>
                  <span data-testid="wallet-balance-value" dir="ltr" className="text-xl font-mono-num font-extrabold text-[#15803D]">
                    {formatUsdFromCents(balanceCents)}
                  </span>
                  <span dir="ltr" className="text-[11px] font-mono-num text-[#3E3A30] break-all">
                    {session.walletAddress}
                  </span>
                </div>
                {previewMode && (
                  <button
                    type="button"
                    data-testid="preview-faucet-btn"
                    disabled={submitting}
                    onClick={handlePreviewFaucet}
                    className="px-3 py-2 text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap"
                    style={{ borderRadius: '6px' }}
                  >
                    {dict.previewTestnetCreditBtn}
                  </button>
                )}
              </section>

              {/* Deposit ($5 Min) & Withdraw ($1-$2,000/day) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Deposit */}
                <form
                  onSubmit={handleVerifyTxHash}
                  className="p-3 bg-white border border-[#24221C] flex flex-col gap-2"
                  style={{ borderRadius: '6px' }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#24221C]">
                    <ArrowDownLeft className="w-4 h-4 text-[#15803D]" />
                    <span>{dict.depositTitle}</span>
                  </div>
                  <p className="text-[11px] text-[#3E3A30] leading-snug">{dict.depositMinHint}</p>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5}
                      step="1"
                      value={depositAmountUsd}
                      onChange={(e) => setDepositAmountUsd(e.target.value)}
                      className="w-20 px-2 py-1.5 text-xs font-mono-num bg-[#F9F7F2] border border-[#24221C]"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                    <button
                      type="button"
                      disabled={submitting || !signer?.sendUsdcTransfer || !health?.chain.treasuryAddress}
                      onClick={handleOnChainDeposit}
                      className="flex-1 px-2.5 py-1.5 text-[11px] font-bold bg-[#1D4ED8] disabled:bg-[#9CA3AF] text-white border border-[#24221C] cursor-pointer whitespace-nowrap"
                      style={{ borderRadius: '5px' }}
                    >
                      {dict.sendUsdcDepositBtn}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={txHashInput}
                    onChange={(e) => setTxHashInput(e.target.value)}
                    placeholder="0x... Polygon USDC TxHash"
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-[#F9F7F2] border border-[#24221C]/60"
                    style={{ borderRadius: '5px' }}
                    dir="ltr"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !txHashInput.trim()}
                    className="w-full py-1.5 text-xs font-bold bg-[#15803D] disabled:bg-[#9CA3AF] text-white border border-[#24221C] cursor-pointer"
                    style={{ borderRadius: '5px' }}
                  >
                    {dict.verifyDepositBtn}
                  </button>
                </form>

                {/* Withdraw */}
                <form
                  onSubmit={handleWithdraw}
                  className="p-3 bg-white border border-[#24221C] flex flex-col gap-2"
                  style={{ borderRadius: '6px' }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#24221C]">
                    <ArrowUpRight className="w-4 h-4 text-[#B91C1C]" />
                    <span>{dict.withdrawTitle}</span>
                  </div>
                  <input
                    type="text"
                    value={withdrawDest}
                    onChange={(e) => setWithdrawDest(e.target.value)}
                    placeholder="0x... Polygon Destination"
                    className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-[#F9F7F2] border border-[#24221C]/60"
                    style={{ borderRadius: '5px' }}
                    dir="ltr"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      step="1"
                      value={withdrawAmountUsd}
                      onChange={(e) => setWithdrawAmountUsd(e.target.value)}
                      className="w-24 px-2 py-1.5 text-xs font-mono-num bg-[#F9F7F2] border border-[#24221C]"
                      style={{ borderRadius: '5px' }}
                      dir="ltr"
                    />
                    <button
                      type="submit"
                      disabled={submitting || balanceCents < 100}
                      className="flex-1 py-1.5 text-xs font-bold bg-[#24221C] disabled:bg-[#9CA3AF] text-white border border-[#24221C] cursor-pointer whitespace-nowrap"
                      style={{ borderRadius: '5px' }}
                    >
                      {dict.requestWithdrawBtn}
                    </button>
                  </div>
                </form>
              </div>

              {/* Ledger History */}
              <section className="flex flex-col gap-1.5">
                <h3 className="text-xs font-extrabold text-[#24221C]">{dict.ledgerHistoryTitle}</h3>
                {ledger.length === 0 ? (
                  <p className="text-xs text-[#3E3A30] py-2">{lang === 'fa' ? 'تراکنشی ثبت نشده است.' : 'No ledger rows yet.'}</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto border border-[#24221C]/30 bg-white divide-y divide-[#24221C]/10" style={{ borderRadius: '6px' }}>
                    {ledger.slice(0, 10).map((row) => (
                      <div key={row.id} className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                        <span className="font-mono-num font-bold text-[#24221C]">{row.entry_type}</span>
                        <span
                          dir="ltr"
                          className={`font-mono-num font-bold ${
                            row.amount_cents >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {row.amount_cents >= 0 ? '+' : '-'}
                          {formatUsdFromCents(Math.abs(row.amount_cents))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
