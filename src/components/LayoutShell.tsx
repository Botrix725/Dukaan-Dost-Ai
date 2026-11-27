import React from 'react';
import {
  NotebookText,
  Mic,
  AudioLines,
  BookOpen,
  BriefcaseBusiness,
  WifiOff,
  LogOut,
} from 'lucide-react';
import type { AppLanguage, NavTab } from '../types/ledger';
import { LANGUAGE_CONFIGS } from '../config/languages';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface LayoutShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  shopName: string;
  ownerName: string;
  language: AppLanguage;
  autoDetectLanguage: boolean;
  pendingSyncCount: number;
  onLogout: () => void;
  onOpenLoginPage: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'notetaker', label: 'Notetaker', icon: NotebookText },
  { id: 'dictation', label: 'Dictation', icon: Mic },
  { id: 'my-voice', label: 'My Voice', icon: AudioLines },
  { id: 'scratchpad', label: 'Scratchpad', icon: BookOpen },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activeTab,
  onTabChange,
  shopName,
  ownerName,
  language,
  autoDetectLanguage,
  pendingSyncCount,
  onLogout,
  onOpenLoginPage,
  children,
}) => {
  const isOnline = useOnlineStatus();
  const langConfig = LANGUAGE_CONFIGS[language];

  return (
    <div className="min-h-screen bg-[var(--dd-bg)] text-[var(--dd-text)] flex flex-col md:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen border-r border-[var(--dd-border)] bg-[var(--dd-surface)] px-4 py-6 justify-between">
        <div>
          <div className="flex items-center gap-3 px-2 mb-7">
            <BrandMark size={38} />
            <div className="min-w-0">
              <div className="font-display text-base font-semibold tracking-tight text-[var(--dd-text)] truncate">
                Dukaan Dost AI
              </div>
              <div className="text-xs text-[var(--dd-text-muted)] truncate">
                {shopName} · {ownerName}
              </div>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="space-y-1.5">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`w-full min-h-[46px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] font-semibold'
                      : 'text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] hover:text-[var(--dd-text)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 pt-5 border-t border-[var(--dd-border)]">
            <p className="px-3.5 text-[11px] font-medium uppercase tracking-wider text-[var(--dd-text-muted)] mb-2">
              Ledger Workspace
            </p>
            <button
              type="button"
              onClick={() => onTabChange('business')}
              className={`w-full min-h-[46px] flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'business'
                  ? 'bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] font-semibold'
                  : 'text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] hover:text-[var(--dd-text)]'
              }`}
            >
              <BriefcaseBusiness className="w-[18px] h-[18px] shrink-0" />
              <span>Business Ledger</span>
            </button>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-[var(--dd-border)]">
          <div className="px-3 text-xs text-[var(--dd-text-muted)] leading-relaxed">
            {autoDetectLanguage ? 'Auto-detect: TA · HI · EN' : `Voice: ${langConfig.nativeName}`}
          </div>
          {!isOnline && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-[var(--dd-warning-soft)] text-[var(--dd-warning)] text-xs font-medium">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>Offline mode</span>
            </div>
          )}
          {pendingSyncCount > 0 && (
            <div className="px-3 py-2 rounded-2xl bg-[var(--dd-surface-subtle)] text-xs text-[var(--dd-text-muted)]">
              {pendingSyncCount} {pendingSyncCount === 1 ? 'entry' : 'entries'} pending sync
            </div>
          )}
          <div className="px-1 flex flex-col gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onOpenLoginPage}
              className="w-full min-h-[40px] px-3 rounded-2xl border border-[var(--dd-border)] text-xs font-medium text-[var(--dd-accent-ink)] bg-[var(--dd-accent-soft)]/60 hover:bg-[var(--dd-accent-soft)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Login / Switch Account</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[42px] px-3 rounded-2xl border border-[var(--dd-border)] text-xs font-medium text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] hover:text-[var(--dd-text)] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header (< md) */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between gap-2 bg-[var(--dd-bg)]/95 backdrop-blur-md border-b border-[var(--dd-border)] pt-safe">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={30} />
          <div className="min-w-0">
            <span className="block text-sm font-semibold tracking-tight text-[var(--dd-text)] truncate">
              {shopName}
            </span>
            <span className="block text-[11px] text-[var(--dd-text-muted)] truncate">
              {ownerName} · {autoDetectLanguage ? 'Auto TA/HI/EN' : langConfig.shortLabel}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onTabChange('business')}
            className={`min-h-[38px] px-3 rounded-2xl text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              activeTab === 'business'
                ? 'bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)]'
                : 'bg-[var(--dd-surface)] border border-[var(--dd-border)] text-[var(--dd-text)]'
            }`}
          >
            <BriefcaseBusiness className="w-3.5 h-3.5 shrink-0" />
            <span>Business</span>
          </button>
          <button
            type="button"
            onClick={onOpenLoginPage}
            title="Login / Switch Account"
            aria-label="Login or Switch Account"
            className="min-h-[38px] min-w-[38px] px-2.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-[var(--dd-text-muted)] hover:text-[var(--dd-text)] inline-flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-28 md:pb-12">
        {!isOnline && (
          <div className="md:hidden mx-4 mt-3 flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--dd-warning-soft)] text-[var(--dd-warning)] text-xs font-medium">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Offline — changes queue locally until internet returns</span>
          </div>
        )}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Rounded Floating Bottom Navigation (4 Main Sections) */}
      <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 pointer-events-none pb-safe flex justify-center">
        <nav
          aria-label="Bottom navigation"
          className="pointer-events-auto w-full max-w-md rounded-3xl bg-[var(--dd-surface)]/95 backdrop-blur-md border border-[var(--dd-border)] shadow-[0_10px_34px_rgba(31,30,36,0.10)] px-2 py-1.5"
        >
          <div className="grid grid-cols-4 items-center gap-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`min-h-[48px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] font-semibold'
                      : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="whitespace-nowrap leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
