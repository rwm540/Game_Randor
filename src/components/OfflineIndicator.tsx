import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 left-3 z-50 flex items-center gap-2 px-3 py-1.5 bg-[#B45309] text-white text-xs font-bold border border-[#24221C] shadow-[3px_3px_0px_#24221C]"
      style={{ borderRadius: '6px' }}
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>حالت آفلاین — بخش دمو فعال است</span>
    </div>
  );
};
