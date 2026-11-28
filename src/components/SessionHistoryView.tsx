import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileJson,
  Search,
  Trash2,
  Video,
} from 'lucide-react';
import type { NavPage, SessionRecord, SessionSummary } from '../types/session';
import { downloadPdfReport, downloadSessionJson } from '../utils/exports';
import { TimelineChart } from './TimelineChart';

interface SessionHistoryViewProps {
  sessions: SessionSummary[];
  initialSelectedId: number | null;
  onDeleteSession: (id: number) => Promise<void>;
  onNavigate: (page: NavPage) => void;
}

export function SessionHistoryView({
  sessions,
  initialSelectedId,
  onDeleteSession,
  onNavigate,
}: SessionHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(
    initialSelectedId ?? (sessions[0]?.id ?? null)
  );
  const [record, setRecord] = useState<SessionRecord | null>(null);
  const [loadingRecord, setLoadingRecord] = useState(false);

  useEffect(() => {
    if (initialSelectedId !== null) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);

  useEffect(() => {
    if (selectedId === null && sessions.length > 0) {
      setSelectedId(sessions[0].id);
    }
  }, [sessions, selectedId]);

  useEffect(() => {
    if (selectedId === null) {
      setRecord(null);
      return;
    }
    let cancelled = false;
    setLoadingRecord(true);
    fetch(`/api/sessions/${selectedId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setRecord(data);
      })
      .catch(() => {
        if (!cancelled) setRecord(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingRecord(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.session_name.toLowerCase().includes(q) ||
        s.course.toLowerCase().includes(q) ||
        s.instructor.toLowerCase().includes(q)
    );
  }, [sessions, query]);

  if (sessions.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <Video className="mx-auto h-8 w-8 text-slate-400" />
        <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
          No saved sessions
        </h2>
        <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
          Analyzed classroom sessions are saved automatically here for inspection, PDF export, and JSON download.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('analyze')}
          className="mt-5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
        >
          Analyze a session
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Saved session history
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Select a record to inspect sustained-presence logs, multimodal timelines, and exportable reports.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, course, instructor..."
            aria-label="Search session history"
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <th className="py-2.5 pl-6 pr-3">ID</th>
              <th className="py-2.5 px-3">Session title</th>
              <th className="py-2.5 px-3">Course</th>
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3 text-right">Duration</th>
              <th className="py-2.5 px-3 text-right">Sustained</th>
              <th className="py-2.5 px-3 text-right">Peak</th>
              <th className="py-2.5 pl-3 pr-6 text-right">Dynamics</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {filtered.map((s) => {
              const isSelected = s.id === selectedId;
              return (
                <tr
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="py-3 pl-6 pr-3 font-mono text-xs tabular-nums text-slate-500">
                    #{s.id}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-900">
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
                    {s.sustained_count ?? '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {s.peak_people}
                  </td>
                  <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums text-slate-700">
                    {s.avg_dynamics_index !== undefined
                      ? `${s.avg_dynamics_index}/100`
                      : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {loadingRecord ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <div className="h-5 w-48 rounded bg-slate-100 animate-pulse" />
          <div className="h-40 rounded bg-slate-100 animate-pulse" />
        </div>
      ) : (
        record && (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {record.session_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  Session #{record.id} · {record.course} · {record.file_name} ·{' '}
                  {record.created_at.slice(0, 10)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadSessionJson(record.result, `session_${record.id}.json`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileJson className="h-4 w-4 text-slate-500" />
                  <span>Download JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPdfReport(
                      record.session_name,
                      {
                        course: record.course,
                        instructor: record.instructor,
                        createdAt: record.created_at,
                        fileName: record.file_name,
                      },
                      record.result,
                      `session_${record.id}_report.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteSession(record.id);
                    setSelectedId(null);
                  }}
                  aria-label="Delete saved session"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TimelineChart
                data={record.result.timeline}
                metric="people_detected"
                title="Visible-person detections over time"
                unitLabel="visible"
                strokeColor="#1d4ed8"
                fillColor="rgba(29, 78, 216, 0.08)"
              />
              <TimelineChart
                data={record.result.timeline}
                metric="dynamics_index"
                title="Multimodal session dynamics index"
                unitLabel="index"
                strokeColor="#0f766e"
                fillColor="rgba(15, 118, 110, 0.08)"
              />
            </div>

            {record.result.sustained_tracks &&
              record.result.sustained_tracks.length > 0 && (
                <div>
                  <h4 className="font-display text-sm font-semibold text-slate-900 mb-2">
                    Timestamped sustained-presence logs
                  </h4>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                          <th className="py-2 pl-4 pr-3">Track</th>
                          <th className="py-2 px-3">Window</th>
                          <th className="py-2 px-3 text-right">Presence</th>
                          <th className="py-2 pl-3 pr-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {record.result.sustained_tracks.slice(0, 10).map((tr) => (
                          <tr key={tr.trackId}>
                            <td className="py-2 pl-4 pr-3 font-mono font-semibold text-slate-900">
                              {tr.trackId}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                              {tr.first_seen_sec.toFixed(1)}s –{' '}
                              {tr.last_seen_sec.toFixed(1)}s
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                              {tr.presence_pct}%
                            </td>
                            <td className="py-2 pl-3 pr-4 text-right font-medium">
                              <span
                                className={
                                  tr.status === 'Sustained'
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }
                              >
                                {tr.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            <div>
              <h4 className="font-display text-sm font-semibold text-slate-900">
                Teaching suggestions
              </h4>
              <ul className="mt-2.5 space-y-2 text-sm text-slate-700">
                {record.result.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs text-slate-400 mt-1 tabular-nums">
                      0{i + 1}.
                    </span>
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )
      )}
    </div>
  );
}
