import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Clock,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import type { NavPage } from '../types/session';

interface SidebarProps {
  activePage: NavPage;
  onSelectPage: (page: NavPage) => void;
  sessionCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'analyze', label: 'Analyze session', icon: Video },
  { id: 'attendance', label: 'Attendance register', icon: ClipboardCheck },
  { id: 'history', label: 'Session history', icon: Clock },
  { id: 'guide', label: 'How to use', icon: BookOpen },
  { id: 'about', label: 'About & safeguards', icon: ShieldCheck },
];

export function Sidebar({
  activePage,
  onSelectPage,
  sessionCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200 px-4 py-6">
      <div className="space-y-6">
        <div className="px-2">
          <div className="flex items-center justify-between">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Classroom Insight
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation"
              className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Local-first session analytics
          </p>
        </div>

        <nav aria-label="Workspace modules" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectPage(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-700 ${
                  isActive
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-blue-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'history' && (
                  <span className="ml-2 text-xs font-mono tabular-nums text-slate-500">
                    {sessionCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-4 px-2 space-y-2 text-xs text-slate-500 leading-relaxed">
        <p>Video frames are sampled locally in browser memory.</p>
        <p>No facial recognition or emotion inference is performed.</p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[252px] shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[264px] max-w-[80vw] h-full">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
