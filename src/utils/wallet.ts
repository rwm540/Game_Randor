import {
  createInitialMarketState,
  calculateNextCoinPrice,
} from '../game/economy';
import {
  CoinMarketState,
  CrestId,
  DifficultyLevel,
  LanguageCode,
  Resources,
  WalletProfile,
  WalletProviderType,
} from '../game/types';
import {
  PolygonConfigInfo,
  encodeErc20TransferCalldata,
  normalizeTxHash,
  usdToUsdcRaw,
} from './polygon';
import { normalizeWalletAddress, sanitizeUsername } from './security';

interface Eip1193Provider {
  isMetaMask?: boolean;
  isTrust?: boolean;
  isTrustWallet?: boolean;
  providers?: Eip1193Provider[];
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

export function shortenAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function generateDeterministicWalletAddress(username: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  const seed = `${username.trim().toLowerCase()}_randor_rts`;
  for (let i = 0; i < seed.length; i++) {
    h1 ^= seed.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= seed.charCodeAt(i) + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const tail = part(h1 ^ 0xdeadbeef) + part(h2 ^ 0xcafebabe) + part(h1 + h2);
  return `0x${part(h1)}${part(h2)}${tail}`.slice(0, 42);
}

function resolveInjectedProvider(preferred: 'metamask' | 'trustwallet'): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    ethereum?: Eip1193Provider;
    trustwallet?: Eip1193Provider;
  };

  if (preferred === 'trustwallet') {
    if (w.trustwallet) return w.trustwallet;
    if (w.ethereum?.providers?.length) {
      const trust = w.ethereum.providers.find((p) => p.isTrust || p.isTrustWallet);
      if (trust) return trust;
    }
    if (w.ethereum && (w.ethereum.isTrust || w.ethereum.isTrustWallet)) return w.ethereum;
    return w.ethereum ?? null;
  }

  if (w.ethereum?.providers?.length) {
    const mm = w.ethereum.providers.find((p) => p.isMetaMask && !p.isTrust && !p.isTrustWallet);
    if (mm) return mm;
  }
  return w.ethereum ?? w.trustwallet ?? null;
}

export async function fetchAuthenticatedWalletSession(): Promise<{
  profile: WalletProfile;
  resources: Resources | null;
} | null> {
  try {
    const res = await fetch('/api/wallet/me', {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated?: boolean;
      profile: WalletProfile | null;
      resources: Resources | null;
    };
    if (!data.profile) return null;
    return { profile: data.profile, resources: data.resources };
  } catch {
    return null;
  }
}

export async function connectAndRegisterWallet(
  username: string,
  preferredWallet: 'metamask' | 'trustwallet' = 'metamask',
  manualAddress?: string,
  selectedCrest?: CrestId,
  preferredLanguage: LanguageCode = 'fa'
): Promise<{ profile: WalletProfile; resources: Resources | null }> {
  const cleanName = sanitizeUsername(username);
  if (cleanName.length < 2) {
    throw new Error('لطفاً یک نام کاربری معتبر (حداقل ۲ کاراکتر بدون کاراکتر غیرمجاز) وارد کنید.');
  }

  let walletAddress = '';
  let providerType: WalletProviderType = 'local-web3';

  const normalizedManual = manualAddress?.trim() ? normalizeWalletAddress(manualAddress) : null;
  if (manualAddress?.trim() && !normalizedManual) {
    throw new Error('آدرس کیف پول Polygon باید با 0x شروع شود و ۴۲ کاراکتر هگز داشته باشد.');
  }

  if (normalizedManual) {
    walletAddress = normalizedManual;
    providerType = preferredWallet;
  } else {
    const provider = resolveInjectedProvider(preferredWallet);
    if (provider) {
      try {
        const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
        if (Array.isArray(accounts) && accounts[0]) {
          walletAddress = accounts[0];
          providerType =
            provider.isTrust || provider.isTrustWallet || preferredWallet === 'trustwallet'
              ? 'trustwallet'
              : 'metamask';
        }
      } catch {
        // User canceled extension; fallback to deterministic Web3 address tied to provider choice
      }
    }
  }

  if (!walletAddress) {
    walletAddress = generateDeterministicWalletAddress(cleanName);
    providerType = preferredWallet;
  }

  const res = await fetch('/api/wallet/register', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: cleanName,
      walletAddress,
      providerType,
      selectedCrest,
      preferredLanguage,
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'خطا در ثبت‌نام سمت سرور');
  }

  return (await res.json()) as { profile: WalletProfile; resources: Resources | null };
}

export async function updateWalletCrest(crestId: CrestId): Promise<WalletProfile | null> {
  try {
    const res = await fetch('/api/wallet/crest', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selectedCrest: crestId }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: WalletProfile };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function updateWalletLanguage(language: LanguageCode): Promise<WalletProfile | null> {
  try {
    const res = await fetch('/api/wallet/language', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: WalletProfile };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function fetchPolygonLiveConfig(): Promise<PolygonConfigInfo> {
  const res = await fetch('/api/live/config');
  if (!res.ok) {
    return {
      polygonChainId: 137,
      polygonChainHex: '0x89',
      networkName: 'Polygon Mainnet',
      treasuryAddress: '',
      usdcContract: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
      entryFeeUsd: 5.0,
      minDepositUsd: 1,
      maxDepositUsd: 1000,
    };
  }
  return (await res.json()) as PolygonConfigInfo;
}

export async function verifyPolygonLiveDepositTx(
  txHash: string,
  depositUsd: number
): Promise<{
  profile: WalletProfile;
  gameDollarsCredited?: number;
  method?: 'usdc' | 'pol';
}> {
  const cleanHash = normalizeTxHash(txHash);
  if (!cleanHash) {
    throw new Error('هش تراکنش باید ۶۶ کاراکتر و با 0x شروع شود.');
  }

  const res = await fetch('/api/live/deposit', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ txHash: cleanHash, depositUsd }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'تراکنش واریز در شبکه Polygon تایید نشد.');
  }

  return (await res.json()) as {
    profile: WalletProfile;
    gameDollarsCredited?: number;
    method?: 'usdc' | 'pol';
  };
}

export async function payPolygonLiveDepositWithWallet(
  wallet: WalletProfile,
  config: PolygonConfigInfo,
  depositUsd: number
): Promise<{ profile: WalletProfile; txHash: string; gameDollarsCredited?: number }> {
  const cleanUsd = Math.max(1, Math.min(1000, Number(depositUsd) || 5));
  const preferred = wallet.providerType === 'trustwallet' ? 'trustwallet' : 'metamask';
  const provider = resolveInjectedProvider(preferred);
  if (!provider) {
    throw new Error(
      `افزونه MetaMask یا Trust Wallet روی مرورگر نصب نیست. مبلغ ${cleanUsd} USDC روی شبکه Polygon واریز و هش تراکنش (TxHash) را ثبت کنید.`
    );
  }
  if (!config.treasuryAddress) {
    throw new Error('آدرس دریافتی شبکه Polygon روی سرور تنظیم نشده است.');
  }

  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: config.polygonChainHex }],
    });
  } catch {
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [
        {
          chainId: config.polygonChainHex,
          chainName: 'Polygon Mainnet',
          nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
          rpcUrls: ['https://polygon-rpc.com'],
          blockExplorerUrls: ['https://polygonscan.com'],
        },
      ],
    });
  }

  const amountRaw = usdToUsdcRaw(cleanUsd);
  const data = encodeErc20TransferCalldata(config.treasuryAddress, amountRaw);
  const txHash = (await provider.request({
    method: 'eth_sendTransaction',
    params: [
      {
        from: wallet.walletAddress,
        to: config.usdcContract,
        value: '0x0',
        data,
      },
    ],
  })) as string;

  const verified = await verifyPolygonLiveDepositTx(txHash, cleanUsd);
  return {
    profile: verified.profile,
    txHash,
    gameDollarsCredited: verified.gameDollarsCredited,
  };
}

export async function verifyPolygonLiveEntryTx(txHash: string): Promise<{
  profile: WalletProfile;
  method?: 'usdc' | 'pol';
}> {
  return verifyPolygonLiveDepositTx(txHash, 5);
}

export async function payPolygonLiveEntryWithWallet(
  wallet: WalletProfile,
  config: PolygonConfigInfo
): Promise<{ profile: WalletProfile; txHash: string }> {
  return payPolygonLiveDepositWithWallet(wallet, config, config.entryFeeUsd || 5);
}

export async function logoutWalletSession(): Promise<void> {
  await fetch('/api/wallet/logout', {
    method: 'POST',
    credentials: 'include',
  }).catch(() => {});
}

export async function purchaseWalletCoins(
  coinsToBuy: number,
  pricePerCoinUsd: number
): Promise<WalletProfile> {
  const cleanCoins = Math.floor(coinsToBuy);
  if (!Number.isFinite(cleanCoins) || cleanCoins <= 0) {
    throw new Error('تعداد کوین باید عددی مثبت باشد.');
  }

  const res = await fetch('/api/wallet/buy', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      coinsToBuy: cleanCoins,
      pricePerCoinUsd,
    }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'خرید کوین انجام نشد.');
  }

  const data = (await res.json()) as { profile: WalletProfile };
  return data.profile;
}

export async function spendCoinsForSupply(
  coinCost: number
): Promise<{ ok: boolean; profile?: WalletProfile; error?: string }> {
  const res = await fetch('/api/wallet/spend', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ coinCost }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: err.error || 'موجودی کوین کافی نیست.' };
  }

  const data = (await res.json()) as { profile: WalletProfile };
  return { ok: true, profile: data.profile };
}

export async function creditLiveBattleEarnings(
  coinsEarned: number
): Promise<WalletProfile | null> {
  const cleanCoins = Math.floor(coinsEarned);
  if (!Number.isFinite(cleanCoins) || cleanCoins <= 0) return null;
  try {
    const res = await fetch('/api/live/earn', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coinsEarned: cleanCoins }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: WalletProfile };
    return data.profile ?? null;
  } catch {
    return null;
  }
}

export async function syncPlayerResourcesToServer(payload: {
  water: number;
  wheat: number;
  wood: number;
  stone: number;
  popCap: number;
  elapsedSeconds: number;
  unitsTrained: number;
  enemyUnitsDefeated: number;
  buildingsConstructed: number;
  outcome: 'none' | 'victory' | 'defeat';
  mapSeed?: number;
  difficulty?: DifficultyLevel;
  enemyCount?: number;
}): Promise<void> {
  await fetch('/api/resources/sync', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export async function fetchCoinMarket(prev: CoinMarketState, tickCount: number): Promise<CoinMarketState> {
  try {
    const res = await fetch('/api/market');
    if (res.ok) {
      return (await res.json()) as CoinMarketState;
    }
  } catch {
    // Fallback ticker if offline
  }

  const next = calculateNextCoinPrice(prev.currentPriceUsd, tickCount);
  return {
    ...prev,
    currentPriceUsd: next.nextPrice,
    discountPct: next.discountPct,
    trend: next.trend,
    history: [...prev.history.slice(-14), next.nextPrice],
    updatedAt: Date.now(),
  };
}

export { createInitialMarketState };
