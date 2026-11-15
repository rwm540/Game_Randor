import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        data-testid="pwa-install-btn"
        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap"
        style={{ borderRadius: '6px' }}
      >
        <Download className="w-3.5 h-3.5" />
        <span>نصب اپ اندروید / وب</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        data-testid="pwa-guide-btn"
        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#EDE7DA] hover:bg-white text-[#24221C] text-xs font-bold border border-[#24221C] shadow-[2px_2px_0px_#24221C] cursor-pointer whitespace-nowrap"
        style={{ borderRadius: '6px' }}
      >
        <Smartphone className="w-3.5 h-3.5 text-[#1D4ED8]" />
        <span>نصب روی اندروید / موبایل</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#24221C]/60 p-4">
          <div
            className="w-full max-w-sm p-5 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-3"
            style={{ borderRadius: '8px' }}
          >
            <div className="flex items-center justify-between border-b border-[#24221C]/15 pb-2">
              <div className="flex items-center gap-2 font-bold text-sm text-[#24221C]">
                <Smartphone className="w-4 h-4 text-[#1D4ED8]" />
                <span>نصب نسخه موبایل (Android / iOS)</span>
              </div>
              <button
                type="button"
                aria-label="بستن راهنما"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#57534E] hover:text-[#24221C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <p className="text-xs text-[#3E3A30] leading-relaxed">
                ۱. در مرورگر Safari دکمه <strong>Share</strong> را بزنید.
                <br />
                ۲. گزینه <strong>Add to Home Screen</strong> را انتخاب کنید تا بازی به‌صورت تمام‌صفحه روی گوشی نصب شود.
              </p>
            ) : (
              <p className="text-xs text-[#3E3A30] leading-relaxed">
                ۱. در مرورگر Chrome اندروید منوی سه‌نقطه بالا را باز کنید.
                <br />
                ۲. گزینه <strong>Install App</strong> یا <strong>Add to Home screen</strong> را بزنید تا بازی مثل اپلیکیشن اندروید (با آیکون اختصاصی و پشتیبانی آفلاین حالت دمو) نصب شود.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2 bg-[#24221C] text-white text-xs font-bold cursor-pointer"
              style={{ borderRadius: '6px' }}
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};
