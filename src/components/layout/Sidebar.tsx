import React, { useEffect } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  BrainCircuit,
  Compass,
  FileText,
  Globe2,
  Info,
  Layers,
  PieChart,
  ShieldAlert,
  Sliders,
  UserCheck,
  X,
} from 'lucide-react';
import type { NavSectionId } from '../../types/quant';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'executive', label: 'Executive Dashboard', icon: Compass },
  { id: 'market', label: 'Market Intelligence', icon: BarChart3 },
  { id: 'optimization', label: '01 · QUANTIX Optimizer', icon: Sliders },
  { id: 'portfolio', label: '02 · Portfolio Intelligence', icon: PieChart },
  { id: 'risk', label: 'Risk Management (VaR)', icon: ShieldAlert },
  { id: 'stochastic', label: '03 · Stochastic Lab', icon: Activity },
  { id: 'ml', label: '04 · Predictive ML', icon: BrainCircuit },
  { id: 'integrated', label: '05 · Decision Intelligence', icon: Layers },
  { id: 'reports', label: 'Research & Reports', icon: FileText },
  { id: 'methodology', label: 'Methodology & Docs', icon: BookOpen },
  { id: 'about', label: 'About QUANTIX', icon: Info },
  { id: 'workspace', label: 'User Workspace & Profile', icon: UserCheck },
];

interface SidebarProps {
  activeSection: NavSectionId;
  onSelect: (id: NavSectionId) => void;
  onShowHero: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  datasetSourceType: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelect,
  onShowHero,
  mobileOpen,
  onCloseMobile,
  datasetSourceType,
}) => {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  const content = (
    <div className="flex h-full flex-col bg-[#0C1624] border-r border-[#263C52]/90">
      <div className="flex items-center justify-between px-4 xl:px-5 py-4 xl:py-5 border-b border-[#263C52]/80">
        <button
          type="button"
          onClick={() => {
            onShowHero();
            onCloseMobile();
          }}
          className="text-left group min-w-0"
        >
          <div className="font-editorial text-xl font-bold tracking-tight text-[#F3F0E9] group-hover:text-[#C5A66A] transition-colors whitespace-nowrap">
            QUANTIX
          </div>
          <div className="text-[11px] text-[#D8DEE5]/70 whitespace-nowrap truncate">
            Investment Intelligence Platform
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-md p-1.5 text-[#D8DEE5]/70 hover:bg-[#263C52] hover:text-[#F3F0E9]"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main modules">
        <button
          type="button"
          onClick={() => {
            onShowHero();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 px-3 py-2 mb-2 rounded-lg text-left text-xs font-medium text-[#C5A66A] bg-[#C5A66A]/10 border border-[#C5A66A]/30 hover:bg-[#C5A66A]/15 transition-colors whitespace-nowrap"
        >
          <Globe2 className="h-4 w-4 shrink-0" />
          <span>Discover · 3D Overview</span>
        </button>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#263C52]/75 text-[#F3F0E9] border border-[#C5A66A]/45'
                  : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9] hover:bg-[#16263A] border border-transparent'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#C5A66A]' : 'text-[#D8DEE5]/55'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 xl:px-5 py-3.5 border-t border-[#263C52]/80 text-[11px] text-[#D8DEE5]/70 space-y-1">
        <div className="font-medium text-[#F3F0E9]">Data Provenance</div>
        <div className="truncate">
          {datasetSourceType === 'uploaded_user_data'
            ? 'Uploaded User Dataset'
            : 'PSX Sample Demonstration'}
        </div>
        <div className="pt-1 border-t border-[#263C52]/50 text-[10px] text-[#D8DEE5]/50">
          Developed by Muqtasid Khan
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[236px] xl:w-[256px] shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-[2px]" onClick={onCloseMobile} />
          <div className="relative z-10 w-[272px] max-w-[85vw] h-[100dvh]">{content}</div>
        </div>
      )}
    </>
  );
};
