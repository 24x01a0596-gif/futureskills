import { Menu, Video } from 'lucide-react';
import type { NavPage } from '../types/session';

interface TopBarProps {
  activePage: NavPage;
  onOpenMobileMenu: () => void;
  onStartAnalyze: () => void;
}

const PAGE_TITLES: Record<NavPage, string> = {
  overview: 'Overview',
  analyze: 'Analyze session',
  attendance: 'Attendance register',
  history: 'Session history',
  guide: 'How to use',
  about: 'About & safeguards',
};

export function TopBar({
  activePage,
  onOpenMobileMenu,
  onStartAnalyze,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
            Classroom Insight Agent
          </span>
          <span className="hidden sm:inline text-slate-300" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-slate-900 truncate">
            {PAGE_TITLES[activePage]}
          </h1>
        </div>
      </div>

      <div className="shrink-0">
        <button
          type="button"
          onClick={onStartAnalyze}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <Video className="h-4 w-4 shrink-0" />
          <span>Analyze session</span>
        </button>
      </div>
    </header>
  );
}
