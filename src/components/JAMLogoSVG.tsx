import React from 'react';
import { APP_ICONS } from '../constants/appIcons';

interface JAMLogoSVGProps {
  className?: string;
  variant?: 'merchant' | 'customer';
}

export default function JAMLogoSVG({ className = "w-24 h-24", variant }: JAMLogoSVGProps) {
  const resolvedVariant: 'merchant' | 'customer' = React.useMemo(() => {
    if (variant) return variant;
    if (typeof window !== 'undefined') {
      const path = window.location.pathname || '';
      const search = window.location.search || '';
      const storedVariant = localStorage.getItem('JAM_APP_VARIANT') || (window as any).JAM_APP_VARIANT || '';
      if (
        path.startsWith('/portal') ||
        path.startsWith('/cp') ||
        path.startsWith('/customer') ||
        search.includes('JAM_PORTAL') ||
        search.includes('CUSTOMER') ||
        storedVariant.includes('CUSTOMER') ||
        storedVariant.includes('PORTAL') ||
        storedVariant === 'store_pro'
      ) {
        return 'customer';
      }
    }
    return 'merchant';
  }, [variant]);

  const iconData = resolvedVariant === 'customer' ? APP_ICONS.customerVip : APP_ICONS.merchant;

  return (
    <div className={`relative flex items-center justify-center select-none ${className}`}>
      <img
        src={iconData.dataUri || `${iconData.path}?v=royal104`}
        alt={iconData.title}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain rounded-[22%] filter drop-shadow-[0_14px_32px_rgba(212,175,55,0.42)] transition-all duration-300 hover:scale-105"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = iconData.dataUri;
        }}
      />
    </div>
  );
}
