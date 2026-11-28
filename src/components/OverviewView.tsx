import { ArrowRight, Search, Video } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NavPage, SessionSummary } from '../types/session';

interface OverviewViewProps {
  sessions: SessionSummary[];
  loading: boolean;
  onNavigate: (page: NavPage) => void;
  onInspectSession: (id: number) => void;
}

export function OverviewView({
  sessions,
  loading,
  onNavigate,
  onInspectSession,
}: OverviewViewProps) {
  const [query, setQuery] = useState('');

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions.slice(0, 8);
    return sessions
      .filter(
        (s) =>
          s.session_name.toLowerCase().includes(q) ||
          s.course.toLowerCase().includes(q) ||
          s.instructor.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [sessions, query]);

  const latestDate = sessions.length > 0 ? sessions[0].created_at.slice(0, 10) : '—';

  return (
    <div className="space-y-8">
      <section>
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Classroom intelligence workspace
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Local-first classroom session analytics, instructor-reviewed attendance registers, and structured PDF or CSV reporting without cloud video uploads.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Sessions analyzed</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : sessions.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Latest session</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {loading ? '—' : latestDate}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Processing mode</p>
            <p className="mt-2 font-display text-2xl font-semibold text-slate-900">
              Local
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="font-display text-base font-semibold text-slate-900">
          What this application provides
        </h3>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          <div className="pt-4 md:pt-0 md:pr-6 first:pt-0">
            <h4 className="font-display text-sm font-semibold text-slate-900">
              01. Video analytics
            </h4>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Approximate visible-person counts, temporary anonymous centroid tracks, and frame-difference movement indicators.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:px-6">
            <h4 className="font-display text-sm font-semibold text-slate-900">
              02. Audio activity
            </h4>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Optional aggregate RMS audio-energy estimate over the opening five minutes with no speech transcription or speaker ID.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-6">
            <h4 className="font-display text-sm font-semibold text-slate-900">
              03. Teaching insights
            </h4>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Explainable rule-based suggestions derived from session-level pacing patterns, always paired with instructor review.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          This is a decision-support workspace. Visible presence, movement, and audio energy are technical indicators—never proof of attendance, attention, understanding, or learning.
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Quick walkthrough
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Four steps to analyze a session, review attendance, and export reports
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('guide')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap shrink-0"
          >
            <span>Open full walkthrough</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          {[
            {
              num: '01',
              title: 'Select source',
              desc: 'Upload a recording, capture webcam, or load the staged demo clip.',
              page: 'analyze' as NavPage,
            },
            {
              num: '02',
              title: 'Analyze locally',
              desc: 'Inspect sustained tracks, movement index, and RMS audio energy.',
              page: 'analyze' as NavPage,
            },
            {
              num: '03',
              title: 'Verify roster',
              desc: 'Confirm student attendance against your official class list.',
              page: 'attendance' as NavPage,
            },
            {
              num: '04',
              title: 'Export & submit',
              desc: 'Download PDF/CSV reports and copy your live Demo URL.',
              page: 'about' as NavPage,
            },
          ].map((step) => (
            <button
              key={step.num}
              type="button"
              onClick={() => onNavigate(step.page)}
              className="text-left pt-3 sm:pt-0 sm:px-4 first:pt-0 first:pl-0 last:pr-0 group"
            >
              <span className="font-mono text-xs text-blue-700 font-semibold tabular-nums">
                {step.num}. {step.title}
              </span>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed group-hover:text-slate-900 transition-colors">
                {step.desc}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Recent sessions
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Saved local session summaries persisted on this server
            </p>
          </div>
          {sessions.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter sessions..."
                aria-label="Filter recent sessions"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-700 focus:outline-none"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-10 rounded-lg bg-slate-100 animate-pulse"
              />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Video className="mx-auto h-8 w-8 text-slate-400" />
            <h4 className="mt-3 font-display text-sm font-semibold text-slate-900">
              No sessions analyzed yet
            </h4>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Upload a classroom recording or run the built-in staged classroom clip to inspect local visible-count timelines and movement indicators.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('analyze')}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <span>Analyze first session</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500">
            No sessions match "{query}".
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3">Session</th>
                  <th className="py-2.5 px-3">Course</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3 text-right">Duration</th>
                  <th className="py-2.5 px-3 text-right">Peak count</th>
                  <th className="py-2.5 px-3 text-right">Avg movement</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredSessions.map((s) => (
                  <tr
                    key={s.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="py-3 pl-6 pr-3 font-medium text-slate-900">
                      {s.session_name}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{s.course}</td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-500">
                      {s.created_at.slice(0, 10)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {s.duration_seconds.toFixed(1)}s
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {s.peak_people}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {s.avg_movement.toFixed(2)}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectSession(s.id)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
