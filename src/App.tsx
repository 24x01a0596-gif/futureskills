/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AboutSafeguardsView } from './components/AboutSafeguardsView';
import { AnalyzeSessionView } from './components/AnalyzeSessionView';
import { AttendanceRegisterView } from './components/AttendanceRegisterView';
import { HowToUseView } from './components/HowToUseView';
import { OverviewView } from './components/OverviewView';
import { SessionHistoryView } from './components/SessionHistoryView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import type { NavPage, SessionRecord, SessionSummary } from './types/session';

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [inspectSessionId, setInspectSessionId] = useState<number | null>(null);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await fetch('/api/sessions');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSessions(data);
        }
      }
    } catch {
      // Keep empty list if backend is temporarily unreachable
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  function handleSessionSaved(record: SessionRecord) {
    const { result: _result, ...summary } = record;
    setSessions((prev) => [summary, ...prev.filter((s) => s.id !== summary.id)]);
  }

  async function handleDeleteSession(id: number) {
    const res = await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
    }
  }

  function handleInspectSession(id: number) {
    setInspectSessionId(id);
    setActivePage('history');
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        sessionCount={sessions.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activePage={activePage}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onStartAnalyze={() => setActivePage('analyze')}
        />

        <main className="flex-1 px-4 sm:px-8 py-8 max-w-[1280px] w-full mx-auto">
          {activePage === 'overview' && (
            <OverviewView
              sessions={sessions}
              loading={loadingSessions}
              onNavigate={setActivePage}
              onInspectSession={handleInspectSession}
            />
          )}

          {activePage === 'analyze' && (
            <AnalyzeSessionView onSessionSaved={handleSessionSaved} />
          )}

          {activePage === 'attendance' && <AttendanceRegisterView />}

          {activePage === 'history' && (
            <SessionHistoryView
              sessions={sessions}
              initialSelectedId={inspectSessionId}
              onDeleteSession={handleDeleteSession}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'guide' && <HowToUseView onNavigate={setActivePage} />}

          {activePage === 'about' && <AboutSafeguardsView />}
        </main>
      </div>
    </div>
  );
}
