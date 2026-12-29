import React from 'react';
import { Link } from 'react-router-dom';
import { preloadRoute } from '../services/routePreloader';

export const sidebarLuxuryStyles = {
  panelBg: '#090d16',
  borderColor: 'rgba(255, 255, 255, 0.05)',
  activeItemBg: 'rgba(212, 175, 55, 0.10)',
  goldGradientText: {
    color: '#ffd700',
    fontWeight: '800' as const
  }
};

interface JamSidebarItemProps {
  icon: React.ReactNode;
  label: string;
  sectionLabel?: string;
  isActive: boolean;
  hasNotification?: boolean;
  notifCount?: number;
  currentFontSize: number;
  iconColor?: string;
  onClick?: () => void;
  to?: string;
}

export const JamSidebarItemRender: React.FC<JamSidebarItemProps> = ({
  icon,
  label,
  sectionLabel,
  isActive,
  hasNotification,
  notifCount,
  currentFontSize,
  iconColor = 'text-amber-400',
  onClick,
  to
}) => {
  const handlePreload = () => {
    if (to) {
      preloadRoute(to);
    }
  };

  const content = (
    <div
      onClick={to ? undefined : onClick}
      onMouseEnter={handlePreload}
      onTouchStart={handlePreload}
      onFocus={handlePreload}
      className={`group/item relative flex items-center justify-start py-2 px-3 rounded-lg transition-colors duration-150 ease-out select-none cursor-pointer ${
        isActive
          ? 'bg-amber-400/[0.11] text-amber-200 font-black'
          : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.045]'
      }`}
    >
      {/* Thin refined gold right-edge accent bar for active page */}
      <span
        aria-hidden="true"
        className={`absolute right-0 top-1/2 -translate-y-1/2 w-[3px] rounded-l-full transition-all duration-150 ${
          isActive
            ? 'h-5 bg-amber-400'
            : 'h-0 bg-amber-400/50 group-hover/item:h-3'
        }`}
      />

      {/* Icon */}
      <div
        className={`relative z-10 flex items-center justify-center ml-2.5 shrink-0 transition-opacity duration-150 ${
          isActive
            ? 'text-amber-300 opacity-100'
            : `${iconColor} opacity-75 group-hover/item:opacity-100`
        }`}
      >
        {React.cloneElement(icon as React.ReactElement, {
          size: Math.min(18, Math.max(15, currentFontSize + 2))
        })}
      </div>

      {/* Concise Page Name + optional quiet Section Label (used in Search results) */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <span
          className={`font-sans tracking-tight text-[13px] leading-snug truncate ${
            isActive
              ? 'font-black text-amber-200'
              : 'font-semibold text-slate-300 group-hover/item:text-white'
          }`}
        >
          {label}
        </span>
        {sectionLabel && (
          <span className="text-[10px] font-medium text-slate-500 truncate leading-tight mt-0.5">
            {sectionLabel}
          </span>
        )}
      </div>

      {/* Real-time numeric notification count only when > 0 */}
      {hasNotification && notifCount !== undefined && notifCount > 0 && (
        <span className="relative z-10 mr-auto flex items-center justify-center min-w-[18px] h-[18px] bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums px-1.5 rounded-full shrink-0">
          {notifCount > 99 ? '99+' : notifCount}
        </span>
      )}
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        onClick={onClick}
        onMouseEnter={handlePreload}
        onTouchStart={handlePreload}
        onFocus={handlePreload}
        style={{ textDecoration: 'none', display: 'block' }}
      >
        {content}
      </Link>
    );
  }

  return content;
};
