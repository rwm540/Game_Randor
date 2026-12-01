import React, { useState } from 'react';
import { Coins, Package, Shield, Store, Swords, Tag, Users, X } from 'lucide-react';
import { LanguageCode } from '../game/types';
import { t } from '../i18n/translations';
import {
  P2PMarketListingRow,
  PaidItemType,
  PaidUserSession,
  VaultItemRow,
  buyP2PMarketListing,
  cancelP2PMarketListing,
  listVaultItemOnMarket,
} from '../utils/paidApi';
import { formatUsdFromCents } from './PaidTopBar';

interface VaultMarketModalProps {
  lang: LanguageCode;
  initialTab?: 'vault' | 'market';
  session: PaidUserSession | null;
  balanceCents: number;
  items: VaultItemRow[];
  listings: P2PMarketListingRow[];
  onClose: () => void;
  onOpenWallet: () => void;
  onRefreshAll: () => Promise<void>;
}

function getCategoryMeta(itemType: PaidItemType, lang: LanguageCode) {
  const dict = t(lang);
  if (itemType === 'character_unit') {
    return { label: dict.itemTypeCharacter, Icon: Users, color: 'text-[#1D4ED8]' };
  }
  if (itemType === 'tank_unit') {
    return { label: dict.itemTypeTank, Icon: Swords, color: 'text-[#B91C1C]' };
  }
  if (itemType === 'coin_pack') {
    return { label: dict.itemTypeCoins, Icon: Coins, color: 'text-[#B45309]' };
  }
  return { label: dict.itemTypeSkin, Icon: Shield, color: 'text-[#15803D]' };
}

export const VaultMarketModal: React.FC<VaultMarketModalProps> = ({
  lang,
  initialTab = 'vault',
  session,
  balanceCents,
  items,
  listings,
  onClose,
  onOpenWallet,
  onRefreshAll,
}) => {
  const dict = t(lang);
  const [tab, setTab] = useState<'vault' | 'market'>(initialTab);
  const [sellingItemId, setSellingItemId] = useState<string | null>(null);
  const [askingPriceUsd, setAskingPriceUsd] = useState('10');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmitListing = async (itemId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const usd = Number(askingPriceUsd);
    const priceCents = Math.round(usd * 100);
    if (!Number.isFinite(priceCents) || priceCents < 100 || priceCents > 10_000_000) {
      setErrorMsg(lang === 'fa' ? 'قیمت فروش باید حداقل $1 باشد.' : 'Listing price must be at least $1.00.');
      return;
    }
    setBusyId(itemId);
    try {
      await listVaultItemOnMarket(itemId, priceCents);
      setSellingItemId(null);
      await onRefreshAll();
      setStatusMsg(
        lang === 'fa'
          ? 'آیتم با موفقیت برای فروش به سایر بازیکنان در مارکت ثبت شد.'
          : 'Item listed in the Player-to-Player Marketplace.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'LISTING_FAILED');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelListing = async (listingId: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyId(listingId);
    try {
      await cancelP2PMarketListing(listingId);
      await onRefreshAll();
      setStatusMsg(lang === 'fa' ? 'آگهی فروش لغو شد و آیتم به مخزن برگشت.' : 'Listing cancelled.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CANCEL_FAILED');
    } finally {
      setBusyId(null);
    }
  };

  const handleBuyListing = async (listing: P2PMarketListingRow) => {
    if (!session) {
      onOpenWallet();
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    setBusyId(listing.id);
    try {
      await buyP2PMarketListing(listing.id);
      await onRefreshAll();
      setStatusMsg(
        lang === 'fa'
          ? `خرید «${listing.title}» انجام شد و به مخزن شما منتقل گردید.`
          : `Purchased "${listing.title}" — added to your Vault.`
      );
      setTab('vault');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PURCHASE_FAILED');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      data-testid="vault-market-modal"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] overflow-hidden"
        style={{ borderRadius: '8px' }}
      >
        {/* Header + Segmented Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#EDE7DA] border-b-2 border-[#24221C]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="vault-tab-btn"
              onClick={() => setTab('vault')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-bold border border-[#24221C] cursor-pointer whitespace-nowrap ${
                tab === 'vault'
                  ? 'bg-[#24221C] text-white'
                  : 'bg-white hover:bg-[#F9F7F2] text-[#24221C]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              <Package className="w-4 h-4" />
              <span>{dict.vaultTitle}</span>
              <span dir="ltr" className="font-mono-num text-[11px] opacity-85">
                ({items.length})
              </span>
            </button>
            <button
              type="button"
              data-testid="p2p-market-tab-btn"
              onClick={() => setTab('market')}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-bold border border-[#24221C] cursor-pointer whitespace-nowrap ${
                tab === 'market'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-white hover:bg-[#F9F7F2] text-[#24221C]'
              }`}
              style={{ borderRadius: '6px' }}
            >
              <Store className="w-4 h-4" />
              <span>{dict.p2pMarketTab}</span>
              <span dir="ltr" className="font-mono-num text-[11px] opacity-85">
                ({listings.length})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {session && (
              <span dir="ltr" className="text-xs font-mono-num font-bold text-[#15803D]">
                {formatUsdFromCents(balanceCents)}
              </span>
            )}
            <button
              type="button"
              data-testid="close-vault-modal"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 flex items-center justify-center bg-white hover:bg-[#FEE2E2] border border-[#24221C] cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex flex-col gap-3">
          <div className="px-3 py-2 bg-[#EDE7DA] border border-[#24221C]/30 text-[11px] sm:text-xs font-medium text-[#24221C]" style={{ borderRadius: '6px' }}>
            {dict.p2pOnlyNotice}
          </div>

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

          {tab === 'vault' && (
            <>
              {!session ? (
                <div className="p-5 bg-white border border-[#24221C] flex flex-col items-center gap-3 text-center" style={{ borderRadius: '6px' }}>
                  <p className="text-xs sm:text-sm text-[#3E3A30]">{dict.emptyVaultText}</p>
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="px-4 py-2 text-xs sm:text-sm font-bold bg-[#1D4ED8] text-white border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer"
                    style={{ borderRadius: '6px' }}
                  >
                    {dict.walletBtn}
                  </button>
                </div>
              ) : items.length === 0 ? (
                <p className="text-xs text-[#3E3A30] py-4 text-center">{dict.emptyVaultText}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {items.map((item) => {
                    const cat = getCategoryMeta(item.item_type, lang);
                    const CatIcon = cat.Icon;
                    const isListingFormOpen = sellingItemId === item.id;
                    return (
                      <div
                        key={item.id}
                        data-testid={`vault-item-${item.id}`}
                        className="p-3 bg-white border border-[#24221C] flex flex-col justify-between gap-2.5"
                        style={{ borderRadius: '6px' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <div className="w-9 h-9 shrink-0 flex items-center justify-center bg-[#EDE7DA] border border-[#24221C]/40" style={{ borderRadius: '6px' }}>
                              <CatIcon className={`w-5 h-5 ${cat.color}`} />
                            </div>
                            <div className="flex flex-col">
                              <span className="text-xs sm:text-sm font-extrabold text-[#24221C]">{item.title}</span>
                              <span className="text-[11px] font-mono-num text-[#3E3A30]">
                                {cat.label} · {item.rarity.toUpperCase()} · {item.serial_code}
                              </span>
                            </div>
                          </div>
                        </div>

                        {item.status === 'listed' && item.listing_id ? (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#24221C]/15">
                            <span dir="ltr" className="text-xs font-mono-num font-bold text-[#1D4ED8]">
                              {formatUsdFromCents(item.listing_price_cents ?? 0)}
                            </span>
                            <button
                              type="button"
                              disabled={busyId === item.listing_id}
                              onClick={() => handleCancelListing(item.listing_id!)}
                              className="px-2.5 py-1 text-[11px] font-bold bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border border-[#24221C] cursor-pointer"
                              style={{ borderRadius: '5px' }}
                            >
                              {dict.cancelListingBtn}
                            </button>
                          </div>
                        ) : isListingFormOpen ? (
                          <div className="flex items-center gap-1.5 pt-2 border-t border-[#24221C]/15">
                            <input
                              type="number"
                              min={1}
                              step="0.5"
                              data-testid="vault-sell-price-input"
                              value={askingPriceUsd}
                              onChange={(e) => setAskingPriceUsd(e.target.value)}
                              className="w-20 px-2 py-1 text-xs font-mono-num bg-[#F9F7F2] border border-[#24221C]"
                              style={{ borderRadius: '5px' }}
                              dir="ltr"
                            />
                            <button
                              type="button"
                              data-testid="confirm-list-item-btn"
                              disabled={busyId === item.id}
                              onClick={() => handleSubmitListing(item.id)}
                              className="flex-1 py-1 text-[11px] font-bold bg-[#15803D] text-white border border-[#24221C] cursor-pointer whitespace-nowrap"
                              style={{ borderRadius: '5px' }}
                            >
                              {dict.submitListingBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSellingItemId(null)}
                              className="px-2 py-1 text-[11px] font-bold bg-white border border-[#24221C]/40 cursor-pointer"
                              style={{ borderRadius: '5px' }}
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            data-testid={`sell-vault-item-btn-${item.serial_code}`}
                            onClick={() => {
                              setSellingItemId(item.id);
                              setAskingPriceUsd('12');
                            }}
                            className="w-full py-1.5 px-2.5 flex items-center justify-center gap-1.5 text-xs font-bold bg-[#EDE7DA] hover:bg-[#E2D9C5] text-[#24221C] border border-[#24221C] cursor-pointer"
                            style={{ borderRadius: '5px' }}
                          >
                            <Tag className="w-3.5 h-3.5 text-[#1D4ED8]" />
                            <span>{dict.sellInMarketBtn}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'market' && (
            <>
              {listings.length === 0 ? (
                <p className="text-xs text-[#3E3A30] py-4 text-center">{dict.emptyMarketText}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {listings.map((lst) => {
                    const cat = getCategoryMeta(lst.item_type, lang);
                    const CatIcon = cat.Icon;
                    const isOwnListing = Boolean(session && lst.seller_id === session.userId);
                    return (
                      <div
                        key={lst.id}
                        data-testid={`p2p-listing-${lst.serial_code}`}
                        className="p-3 bg-white border border-[#24221C] flex flex-col justify-between gap-2.5"
                        style={{ borderRadius: '6px' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <div className="w-9 h-9 shrink-0 flex items-center justify-center bg-[#EDE7DA] border border-[#24221C]/40" style={{ borderRadius: '6px' }}>
                              <CatIcon className={`w-5 h-5 ${cat.color}`} />
                            </div>
                            <div className="flex flex-col">
                              <span className="text-xs sm:text-sm font-extrabold text-[#24221C]">{lst.title}</span>
                              <span className="text-[11px] font-mono-num text-[#3E3A30]">
                                {cat.label} · {lst.rarity.toUpperCase()} · {lst.serial_code}
                              </span>
                              <span className="text-[11px] text-[#3E3A30]">
                                {dict.sellerLabel}: <strong>{lst.seller_username}</strong>
                              </span>
                            </div>
                          </div>
                          <span dir="ltr" className="text-sm font-mono-num font-extrabold text-[#15803D]">
                            {formatUsdFromCents(lst.price_cents)}
                          </span>
                        </div>

                        {isOwnListing ? (
                          <button
                            type="button"
                            disabled={busyId === lst.id}
                            onClick={() => handleCancelListing(lst.id)}
                            className="w-full py-1.5 text-xs font-bold bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border border-[#24221C] cursor-pointer"
                            style={{ borderRadius: '5px' }}
                          >
                            {dict.cancelListingBtn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === lst.id}
                            onClick={() => handleBuyListing(lst)}
                            className="w-full py-1.5 text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white border border-[#24221C] cursor-pointer"
                            style={{ borderRadius: '5px' }}
                          >
                            {dict.buyFromPlayerBtn} ({formatUsdFromCents(lst.price_cents)})
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
