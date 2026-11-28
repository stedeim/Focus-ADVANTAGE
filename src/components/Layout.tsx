import React from 'react';
import { House, LogOut, Timer, UserRound } from 'lucide-react';
import { Brand } from './Brand';

export type AppTab = 'dashboard' | 'timer' | 'account' | 'premium';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  userLabel?: string;
  isGuest?: boolean;
  onSignOut?: () => void;
}

const navItems = [
  { id: 'dashboard' as const, label: 'Home', icon: House },
  { id: 'timer' as const, label: 'Focus', icon: Timer },
  { id: 'account' as const, label: 'Account', icon: UserRound },
];

export const Layout: React.FC<LayoutProps> = ({
  children,
  activeTab,
  setActiveTab,
  userLabel,
  isGuest = false,
  onSignOut,
}) => (
  <div className="min-h-dvh bg-navy-dark text-white relative">
    <div className="atmosphere" />
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:z-30 focus:top-4 focus:left-4 focus:bg-navy-medium focus:p-3">Skip to content</a>
    <header className="relative z-20 border-b border-white/10 bg-navy-dark/90">
      <div className="mx-auto max-w-6xl flex min-h-16 md:min-h-20 items-center justify-between gap-3 px-5 md:px-8">
        <h1 className="text-lg font-semibold tracking-tight"><Brand /></h1>
        <nav aria-label="Main navigation" className="fixed bottom-0 inset-x-0 z-20 flex justify-around items-center bg-navy-dark/95 border-t border-white/10 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:rounded-xl md:bg-white/5 md:p-1 md:gap-1">
          {navItems.map(({ id, label, icon: Icon }) => {
            const current = id === activeTab || (id === 'dashboard' && activeTab === 'premium');
            return (
            <button
              key={id}
              type="button"
              aria-current={current ? 'page' : undefined}
              onClick={() => setActiveTab(id)}
              className={`flex min-h-14 flex-1 items-center justify-center gap-1 flex-col text-xs font-medium transition-colors md:min-h-10 md:flex-row md:rounded-lg md:gap-2 md:px-4 md:text-sm ${current
                ? 'text-gold md:bg-gold/10'
                : 'text-white/65 hover:text-white'}`}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </button>
            );
          })}
        </nav>
        <div className="flex min-w-0 items-center gap-2">
          <span className="hidden max-w-40 truncate text-sm text-white/65 lg:block">{isGuest ? 'Guest session' : userLabel}</span>
          {onSignOut && <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out"
            className="grid size-11 shrink-0 place-items-center rounded-lg text-white/65 hover:bg-white/5 hover:text-gold">
            <LogOut size={18} aria-hidden="true" />
          </button>}
        </div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="relative mx-auto max-w-6xl px-5 pt-7 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:px-8 md:py-12">
      {children}
    </main>
  </div>
);
