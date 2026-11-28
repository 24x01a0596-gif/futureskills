import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Save,
  Trash2,
} from 'lucide-react';
import type { AttendanceRegister, AttendanceRow } from '../types/session';
import { downloadAttendanceCsv } from '../utils/exports';

export function AttendanceRegisterView() {
  const [sessionLabel, setSessionLabel] = useState(
    `CS-204 Lecture · ${new Date().toISOString().slice(0, 10)}`
  );
  const [rosterText, setRosterText] = useState('STU001\nSTU002\nSTU003\nSTU004\nSTU005');
  const [presentText, setPresentText] = useState('STU001\nSTU003\nSTU004');
  const [generatedRows, setGeneratedRows] = useState<AttendanceRow[] | null>(null);
  const [unknownEntries, setUnknownEntries] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'Present' | 'Not marked present'>('all');

  const [savedRegisters, setSavedRegisters] = useState<AttendanceRegister[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/attendance')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setSavedRegisters(data);
      })
      .catch(() => {});
  }, []);

  function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setSaveNotice(null);

    const roster = Array.from(
      new Set(
        rosterText
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter(Boolean)
      )
    );
    const presentSet = new Set(
      presentText
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean)
    );

    const rosterSet = new Set(roster);
    const unknown = Array.from(presentSet).filter((p) => !rosterSet.has(p)).sort();
    const label = sessionLabel.trim() || 'Untitled session';

    const rows: AttendanceRow[] = roster.map((studentId) => ({
      session: label,
      studentId,
      status: presentSet.has(studentId) ? 'Present' : 'Not marked present',
    }));

    setGeneratedRows(rows);
    setUnknownEntries(unknown);
  }

  async function handleSaveRegister() {
    if (!generatedRows || generatedRows.length === 0 || saving) return;
    setSaving(true);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_label: sessionLabel.trim() || 'Untitled session',
          unknown_entries: unknownEntries,
          rows: generatedRows,
        }),
      });
      if (!res.ok) throw new Error('Could not save attendance register.');
      const saved: AttendanceRegister = await res.json();
      setSavedRegisters((prev) => [saved, ...prev]);
      setSaveNotice(`Saved register #${saved.id} to local storage.`);
    } catch {
      setSaveNotice('Failed to save register.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRegister(id: number) {
    const res = await fetch(`/api/attendance/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setSavedRegisters((prev) => prev.filter((r) => r.id !== id));
    }
  }

  const confirmedCount = useMemo(
    () => (generatedRows ? generatedRows.filter((r) => r.status === 'Present').length : 0),
    [generatedRows]
  );

  const visibleRows = useMemo(() => {
    if (!generatedRows) return [];
    if (statusFilter === 'all') return generatedRows;
    return generatedRows.filter((r) => r.status === statusFilter);
  }, [generatedRows, statusFilter]);

  return (
    <div className="space-y-8">
      <div className="max-w-3xl">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Instructor-reviewed attendance register
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
          Uses roster and check-in entries verified by an instructor. Video analytics never identify individual students.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <div>
            <label
              htmlFor="att-session-label"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Session / class label
            </label>
            <input
              id="att-session-label"
              type="text"
              value={sessionLabel}
              onChange={(e) => setSessionLabel(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="att-roster"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Student names or IDs (one per line)
            </label>
            <textarea
              id="att-roster"
              rows={5}
              value={rosterText}
              onChange={(e) => setRosterText(e.target.value)}
              placeholder={'STU001\nSTU002\nSTU003'}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="att-present"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Confirmed present names or IDs (one per line)
            </label>
            <textarea
              id="att-present"
              rows={4}
              value={presentText}
              onChange={(e) => setPresentText(e.target.value)}
              placeholder={'STU001\nSTU003'}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
          >
            Generate register
          </button>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-200">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Register preview
              </h3>
              {generatedRows && (
                <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                  Instructor-confirmed attendance: {confirmedCount}/{generatedRows.length}
                </p>
              )}
            </div>

            {generatedRows && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(['all', 'Present', 'Not marked present'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      statusFilter === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab}
                  </button>
                ))}
              </div>
            )}
          </div>

          {!generatedRows ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              Enter your roster and confirmed check-ins, then click "Generate register" to verify and export.
            </div>
          ) : (
            <div className="p-6 space-y-4">
              {unknownEntries.length > 0 && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium">Entries not found in roster: </span>
                    <span className="font-mono text-xs">
                      {unknownEntries.join(', ')}
                    </span>
                  </div>
                </div>
              )}

              {saveNotice && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{saveNotice}</span>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pl-4 pr-3">Session</th>
                      <th className="py-2.5 px-3">Student ID / Name</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {visibleRows.map((row) => (
                      <tr key={row.studentId} className="hover:bg-slate-50">
                        <td className="py-2.5 pl-4 pr-3 text-slate-600">
                          {row.session}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-900">
                          {row.studentId}
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right text-xs font-medium">
                          <span
                            className={
                              row.status === 'Present'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleSaveRegister}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Save className="h-4 w-4 text-slate-500" />
                  <span>{saving ? 'Saving...' : 'Save register'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadAttendanceCsv(generatedRows)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Download attendance CSV</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {savedRegisters.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Saved attendance registers
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {savedRegisters.map((reg) => (
              <div
                key={reg.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-3.5 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">{reg.session_label}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    {reg.created_at.slice(0, 10)} · Confirmed {reg.present_count}/{reg.roster_count}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      downloadAttendanceCsv(
                        reg.rows,
                        `attendance_${reg.id}.csv`
                      )
                    }
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRegister(reg.id)}
                    aria-label={`Delete register ${reg.session_label}`}
                    className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
