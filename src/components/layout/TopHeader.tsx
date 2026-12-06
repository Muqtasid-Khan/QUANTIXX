import React from 'react';
import { LogIn, Menu, MessageSquareText, Play, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { InteractionTier } from '../../services/workspaceService';
import type { NavSectionId } from '../../types/quant';
import { NAV_ITEMS } from './Sidebar';

interface TopHeaderProps {
  activeSection: NavSectionId;
  interactionTier: InteractionTier;
  datasetName: string;
  selectedCount: number;
  capital: number;
  currency: string;
  onSelectTier: (tier: InteractionTier) => void;
  onOpenMobileNav: () => void;
  onRunIntegrated: () => void;
  onOpenAiDrawer: () => void;
  onOpenAuthModal: () => void;
  onOpenWorkspace: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeSection,
  interactionTier,
  datasetName,
  selectedCount,
  capital,
  currency,
  onSelectTier,
  onOpenMobileNav,
  onRunIntegrated,
  onOpenAiDrawer,
  onOpenAuthModal,
  onOpenWorkspace,
}) => {
  const { user, profile } = useAuth();
  const currentTitle =
    interactionTier === 'explore'
      ? 'Explore Guided Workflow'
      : NAV_ITEMS.find((i) => i.id === activeSection)?.label ?? 'Executive Dashboard';

  return (
    <header className="sticky top-0 z-30 border-b border-[#263C52]/90 bg-[#101C2C]/95 backdrop-blur-sm px-3 sm:px-6 py-2.5 sm:py-3 space-y-2">
      <div className="flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        {/* Zone 1: Menu + Active Route Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="lg:hidden rounded-md p-2 text-[#D8DEE5] hover:bg-[#263C52] shrink-0"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>
          <h1 className="font-editorial text-base sm:text-xl font-semibold text-[#F3F0E9] truncate">
            {currentTitle}
          </h1>
        </div>

        {/* Zone 2: Discover / Explore / Research Switcher (md+) & Telemetry (xl+) */}
        <div className="hidden md:flex items-center gap-3 xl:gap-4 shrink-0">
          <div className="flex items-center gap-1 rounded-lg border border-[#263C52] bg-[#0B1523] p-1 text-[11px]">
            {(['discover', 'explore', 'research'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => onSelectTier(tier)}
                className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors ${
                  interactionTier === tier
                    ? 'bg-[#C5A66A] text-[#101C2C] font-semibold'
                    : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>

          <div className="hidden xl:flex items-center gap-2 text-xs text-[#D8DEE5]/75">
            <span className="truncate max-w-[180px] text-[#F3F0E9]">{datasetName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap">{selectedCount} Assets</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums whitespace-nowrap text-[#C5A66A]">
              {currency} {capital.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Zone 3: Auth + AI Interpreter + Run Decision Engine */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-[#D8DEE5] hover:border-[#C5A66A] whitespace-nowrap"
              aria-label="Open Workspace"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#C5A66A]" />
              <span className="hidden sm:inline max-w-[105px] truncate">
                {profile?.displayName ?? user.email?.split('@')[0] ?? 'Workspace'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-[#D8DEE5] hover:border-[#C5A66A] whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5 text-[#C5A66A]" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAiDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-[#F3F0E9] hover:border-[#C5A66A] transition-colors whitespace-nowrap"
            aria-label="Open Meet Q voice assistant"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-[#C5A66A]" />
            <span className="sm:hidden font-semibold">Q</span>
            <span className="hidden sm:inline">Meet Q · AI</span>
          </button>

          <button
            type="button"
            onClick={onRunIntegrated}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A66A] px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span className="sm:hidden">Run</span>
            <span className="hidden sm:inline">Run Decision Engine</span>
          </button>
        </div>
      </div>

      {/* Mobile Tier Switcher & Active Portfolio Strip */}
      <div className="flex md:hidden items-center justify-between gap-2 pt-1 border-t border-[#263C52]/50">
        <div className="flex items-center gap-1 rounded-lg border border-[#263C52] bg-[#0B1523] p-0.5 text-[11px]">
          {(['discover', 'explore', 'research'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => onSelectTier(tier)}
              className={`rounded px-2 py-1 font-medium capitalize transition-colors ${
                interactionTier === tier
                  ? 'bg-[#C5A66A] text-[#101C2C] font-semibold'
                  : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              {tier}
            </button>
          ))}
        </div>
        <div className="text-[11px] font-mono tabular-nums text-[#D8DEE5]/75 truncate">
          {selectedCount} Assets ·{' '}
          <span className="text-[#C5A66A]">
            {currency} {(capital / 1_000_000).toFixed(1)}M
          </span>
        </div>
      </div>
    </header>
  );
};
