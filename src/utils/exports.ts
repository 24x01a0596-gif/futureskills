import { jsPDF } from 'jspdf';
import type {
  AttendanceRow,
  SessionAnalysisResult,
  TimelinePoint,
} from '../types/session';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadTimelineCsv(
  timeline: TimelinePoint[],
  filename = 'session_timeline.csv'
) {
  const header =
    'time_seconds,people_detected,movement_index,audio_energy,dynamics_index';
  const lines = timeline.map(
    (row) =>
      `${row.time_seconds},${row.people_detected},${row.movement_index},${row.audio_energy ?? ''},${row.dynamics_index ?? ''}`
  );
  const csv = [header, ...lines].join('\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    filename
  );
}

export function downloadAttendanceCsv(
  rows: AttendanceRow[],
  filename = 'attendance_register.csv'
) {
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const header = 'Session,Student ID / Name,Status';
  const lines = rows.map(
    (r) =>
      `${escapeCsv(r.session)},${escapeCsv(r.studentId)},${escapeCsv(r.status)}`
  );
  const csv = [header, ...lines].join('\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    filename
  );
}

export function downloadSessionJson(data: unknown, filename: string) {
  const json = JSON.stringify(data, null, 2);
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    filename
  );
}

export function downloadPdfReport(
  title: string,
  meta: {
    course?: string;
    instructor?: string;
    createdAt?: string;
    fileName?: string;
  },
  result: SessionAnalysisResult,
  filename = 'classroom_session_report.pdf'
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > 760) {
      doc.addPage();
      y = 52;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  doc.text('Multimodal Attendance & Engagement Agent — Report', 48, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(71, 85, 105);
  doc.text(`Session: ${title}`, 48, y);
  y += 16;

  const metaParts = [
    meta.course ? `Course: ${meta.course}` : null,
    meta.instructor ? `Instructor: ${meta.instructor}` : null,
    meta.createdAt ? `Analyzed: ${meta.createdAt.slice(0, 10)}` : null,
    meta.fileName ? `Source: ${meta.fileName}` : null,
  ].filter(Boolean);

  if (metaParts.length > 0) {
    doc.text(metaParts.join('  |  '), 48, y);
    y += 18;
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(48, y, pageWidth - 48, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Session & Multimodal Summary', 48, y);
  y += 18;

  const metrics: Array<[string, string]> = [
    ['Video duration', `${result.duration_seconds.toFixed(1)} sec`],
    ['Sampled frames', `${result.sampled_frames}`],
    [
      'Sustained / transient tracks',
      `${result.sustained_count ?? 0} sustained · ${result.transient_count ?? 0} transient`,
    ],
    ['Peak / avg visible count', `${result.peak_people} peak · ${result.avg_people.toFixed(1)} avg`],
    ['Average movement index', `${result.avg_movement.toFixed(2)}`],
    ['Low-movement intervals', `${(result.inactivity_pct ?? 0).toFixed(1)}%`],
    [
      'Audio activity score',
      result.audio_activity !== null
        ? `${result.audio_activity.toFixed(1)} / 100`
        : 'Unavailable',
    ],
    ['Multimodal dynamics index', `${result.avg_dynamics_index ?? 0} / 100`],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  for (const [label, value] of metrics) {
    ensureSpace(18);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 52, y);
    doc.setTextColor(15, 23, 42);
    doc.text(value, 245, y);
    y += 17;
  }

  if (result.sustained_tracks && result.sustained_tracks.length > 0) {
    y += 10;
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text('Timestamped Presence Logs (Anonymous)', 48, y);
    y += 18;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    for (const tr of result.sustained_tracks.slice(0, 12)) {
      ensureSpace(16);
      doc.setTextColor(30, 41, 59);
      doc.text(
        `${tr.trackId}  |  ${tr.first_seen_sec.toFixed(1)}s – ${tr.last_seen_sec.toFixed(1)}s  |  ${tr.presence_pct}% presence  |  ${tr.status}`,
        52,
        y
      );
      y += 15;
    }
  }

  y += 12;
  ensureSpace(40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('AI-Assisted Teaching Suggestions', 48, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);

  for (const rec of result.recommendations) {
    const wrapped = doc.splitTextToSize(`• ${rec}`, pageWidth - 104);
    ensureSpace(wrapped.length * 14 + 8);
    doc.text(wrapped, 52, y);
    y += wrapped.length * 14 + 6;
  }

  y += 14;
  ensureSpace(50);
  doc.setDrawColor(226, 232, 240);
  doc.line(48, y, pageWidth - 48, y);
  y += 18;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  const disclaimer = doc.splitTextToSize(
    'Responsible use notice: Visible-person counts, temporary anonymous tracks, movement indices, and aggregate audio energy are technical activity indicators only—not proof of attendance, attention, understanding, or learning. No facial recognition or identity inference is performed.',
    pageWidth - 96
  );
  doc.text(disclaimer, 48, y);

  doc.save(filename);
}
