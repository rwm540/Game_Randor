import { encodeFunctionData, parseAbi } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

export type WalletProviderId = 'metamask' | 'trust_wallet' | 'walletconnect';

export interface Eip1193Provider {
  isMetaMask?: boolean;
  isTrust?: boolean;
  isTrustWallet?: boolean;
  providers?: Eip1193Provider[];
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
}

interface Eip6963Detail {
  info: {
    uuid: string;
    name: string;
    rdns: string;
    icon: string;
  };
  provider: Eip1193Provider;
}

const discoveredProviders = new Map<string, Eip6963Detail>();
let discoveryStarted = false;

export function startEip6963Discovery(): void {
  if (discoveryStarted || typeof window === 'undefined') return;
  discoveryStarted = true;
  window.addEventListener('eip6963:announceProvider', ((event: Event) => {
    const custom = event as CustomEvent<Eip6963Detail>;
    if (custom?.detail?.info?.rdns && custom.detail.provider) {
      discoveredProviders.set(custom.detail.info.rdns.toLowerCase(), custom.detail);
    }
  }) as EventListener);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}

export function findInjectedProvider(providerId: WalletProviderId): Eip1193Provider | null {
  startEip6963Discovery();
  if (typeof window === 'undefined') return null;

  for (const [rdns, detail] of discoveredProviders.entries()) {
    if (providerId === 'metamask' && rdns.includes('metamask')) return detail.provider;
    if (providerId === 'trust_wallet' && (rdns.includes('trust') || detail.info.name.toLowerCase().includes('trust'))) {
      return detail.provider;
    }
    if (providerId === 'walletconnect' && rdns.includes('walletconnect')) return detail.provider;
  }

  const win = window as unknown as {
    ethereum?: Eip1193Provider;
    trustwallet?: Eip1193Provider;
  };
  if (providerId === 'trust_wallet' && win.trustwallet) {
    return win.trustwallet;
  }

  const eth = win.ethereum;
  if (!eth) return null;

  if (Array.isArray(eth.providers) && eth.providers.length > 0) {
    for (const p of eth.providers) {
      if (providerId === 'metamask' && p.isMetaMask && !p.isTrust && !p.isTrustWallet) return p;
      if (providerId === 'trust_wallet' && (p.isTrust || p.isTrustWallet)) return p;
    }
  }

  if (providerId === 'metamask' && eth.isMetaMask) return eth;
  if (providerId === 'trust_wallet' && (eth.isTrust || eth.isTrustWallet)) return eth;
  if (providerId === 'walletconnect' && !eth.isMetaMask && !eth.isTrust) return eth;
  return eth;
}

export async function switchToPolygonChain(provider: Eip1193Provider, chainId: 137 | 80002): Promise<void> {
  const hexChainId = chainId === 137 ? '0x89' : '0x13882';
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: hexChainId }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          chainId === 137
            ? {
                chainId: '0x89',
                chainName: 'Polygon Mainnet',
                nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
                rpcUrls: ['https://polygon-rpc.com'],
                blockExplorerUrls: ['https://polygonscan.com'],
              }
            : {
                chainId: '0x13882',
                chainName: 'Polygon Amoy Testnet',
                nativeCurrency: { name: 'POL', symbol: 'POL', decimals: 18 },
                rpcUrls: ['https://rpc-amoy.polygon.technology'],
                blockExplorerUrls: ['https://amoy.polygonscan.com'],
              },
        ],
      });
    }
  }
}

export interface WalletSignerSession {
  address: string;
  providerId: WalletProviderId;
  isPreviewSandboxKey: boolean;
  signMessage: (message: string) => Promise<`0x${string}`>;
  sendUsdcTransfer?: (usdcContract: string, treasury: string, amountUsd: number) => Promise<string>;
}

const USDC_ABI = parseAbi(['function transfer(address to, uint256 value) returns (bool)']);

export async function connectWeb3Signer(
  providerId: WalletProviderId,
  targetChainId: 137 | 80002,
  allowPreviewSandboxSigner: boolean
): Promise<WalletSignerSession> {
  const injected = findInjectedProvider(providerId);

  if (injected) {
    const accounts = (await injected.request({ method: 'eth_requestAccounts' })) as string[];
    const address = accounts?.[0]?.toLowerCase();
    if (!address || !/^0x[a-f0-9]{40}$/.test(address)) {
      throw new Error('NO_WALLET_ACCOUNT_RETURNED');
    }
    await switchToPolygonChain(injected, targetChainId).catch(() => {
      // Allow signing even if network switch is declined; deposit checks chain strictly
    });

    return {
      address,
      providerId,
      isPreviewSandboxKey: false,
      signMessage: async (message: string) => {
        const sig = (await injected.request({
          method: 'personal_sign',
          params: [message, address],
        })) as string;
        return sig as `0x${string}`;
      },
      sendUsdcTransfer: async (usdcContract: string, treasury: string, amountUsd: number) => {
        const amountUnits = BigInt(Math.round(amountUsd * 1_000_000));
        const data = encodeFunctionData({
          abi: USDC_ABI,
          functionName: 'transfer',
          args: [treasury as `0x${string}`, amountUnits],
        });
        const txHash = (await injected.request({
          method: 'eth_sendTransaction',
          params: [
            {
              from: address,
              to: usdcContract,
              data,
            },
          ],
        })) as string;
        return txHash;
      },
    };
  }

  // If no wallet extension exists and we are inside local preview mode,
  // generate an ephemeral secp256k1 cryptographic signer strictly in memory.
  if (allowPreviewSandboxSigner) {
    const pk = generatePrivateKey();
    const account = privateKeyToAccount(pk);
    return {
      address: account.address.toLowerCase(),
      providerId,
      isPreviewSandboxKey: true,
      signMessage: async (message: string) => account.signMessage({ message }),
    };
  }

  throw new Error(
    providerId === 'walletconnect'
      ? 'WALLETCONNECT_NO_INJECTED_SESSION'
      : 'NO_BROWSER_WALLET_DETECTED'
  );
}

export function getWalletDeepLink(providerId: WalletProviderId): string | null {
  if (typeof window === 'undefined') return null;
  const host = window.location.host;
  const href = window.location.href;
  if (providerId === 'metamask') {
    return `https://metamask.app.link/dapp/${host}`;
  }
  if (providerId === 'trust_wallet') {
    return `https://link.trustwallet.com/open_url?coin_id=966&url=${encodeURIComponent(href)}`;
  }
  return null;
}
