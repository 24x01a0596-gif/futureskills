import { useState } from 'react';
import { Check, CheckCircle2, Copy, Download } from 'lucide-react';
import { downloadStreamlitDeploymentBundle } from '../utils/streamlitBundle';

export function AboutSafeguardsView() {
  const [downloading, setDownloading] = useState(false);
  const [bundleMessage, setBundleMessage] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const demoUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  async function handleCopyDemoUrl() {
    if (!demoUrl || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(demoUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  async function handleDownloadBundle() {
    setDownloading(true);
    setBundleMessage(null);
    try {
      await downloadStreamlitDeploymentBundle();
      setBundleMessage(
        'Downloaded streamlit_community_cloud_files.json containing app.py, requirements.txt, packages.txt, .streamlit/config.toml, and all core/*.py modules.'
      );
    } catch (err) {
      setBundleMessage(
        err instanceof Error ? err.message : 'Unable to export Streamlit bundle.'
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          About & safeguards
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
          Multimodal Attendance & Engagement Agent — offline-capable, instructor-supervised classroom intelligence built for ethical deployment and FutureSkills certification review.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              FutureSkills certification & mentor review kit
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Covers all three required evaluation scenarios and provides ready-to-submit Demo and GitHub deployment assets.
            </p>
          </div>
          {demoUrl && (
            <button
              type="button"
              onClick={handleCopyDemoUrl}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span>{copiedUrl ? 'Copied Demo URL' : 'Copy live Demo URL'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-200 pt-4 text-sm">
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-900">
              Scenario 1 · Sustained attendance
            </h4>
            <p className="mt-1 text-slate-600 text-xs leading-relaxed">
              Supports live webcam or uploaded video, filters transient single-frame noise, generates timestamped logs, and verifies against class rosters.
            </p>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-900">
              Scenario 2 · Multimodal dynamics
            </h4>
            <p className="mt-1 text-slate-600 text-xs leading-relaxed">
              Fuses visible occupancy, frame-difference motion, inactivity %, and per-interval RMS audio energy into Early / Middle / Late trends.
            </p>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-900">
              Scenario 3 · Teaching insights
            </h4>
            <p className="mt-1 text-slate-600 text-xs leading-relaxed">
              Produces categorized pacing, interaction, audio, and framing suggestions with CSV, JSON, and PDF report exports.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Privacy by design
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-600 leading-relaxed">
            <li>
              No facial recognition, face embeddings, emotion classification, or student identity inference.
            </li>
            <li>
              Temporary anonymous centroid tracks (T1, T2) exist only within the analyzed recording and are discarded afterward.
            </li>
            <li>
              Raw video frames are sampled locally in browser memory—no cloud media upload is required.
            </li>
            <li>
              Optional audio processing computes aggregate RMS energy only; no speech transcription or speaker recognition occurs.
            </li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Responsible use
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-600 leading-relaxed">
            <li>
              Obtain institutional approval and provide clear participant notice or consent prior to analyzing recordings.
            </li>
            <li>
              Use staged volunteer footage or the built-in synthetic demo clip for demonstrations.
            </li>
            <li>
              Never use movement, visible-count, or audio-energy indicators for grading, discipline, ranking, or high-impact decisions.
            </li>
            <li>
              Human instructors verify attendance registers independently; camera placement and occlusion affect counts.
            </li>
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Deployment & GitHub repository readiness
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Ready for Cloud Run / Node.js web deployment and Streamlit Community Cloud (Python 3.11) repository publishing.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadBundle}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-slate-500" />
            <span>
              {downloading
                ? 'Preparing bundle...'
                : 'Export Streamlit Cloud package'}
            </span>
          </button>
        </div>

        {bundleMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <span>{bundleMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-200 pt-4 text-sm text-slate-600">
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-900">
              Web deployment (Cloud Run / Node.js)
            </h4>
            <p className="mt-1.5 leading-relaxed">
              Built with Vite + React + Express (<code className="font-mono text-xs text-slate-800">server.ts</code>) on port 3000 with <code className="font-mono text-xs text-slate-800">npm run build</code> and <code className="font-mono text-xs text-slate-800">npm start</code>.
            </p>
          </div>
          <div>
            <h4 className="font-display text-xs font-semibold text-slate-900">
              GitHub & Streamlit Cloud (Python 3.11)
            </h4>
            <p className="mt-1.5 leading-relaxed">
              Push <code className="font-mono text-xs text-slate-800">app.py</code>, <code className="font-mono text-xs text-slate-800">requirements.txt</code>, <code className="font-mono text-xs text-slate-800">packages.txt</code>, <code className="font-mono text-xs text-slate-800">.streamlit/config.toml</code>, and <code className="font-mono text-xs text-slate-800">core/*.py</code> to <code className="font-mono text-xs text-slate-800">main</code>, then deploy via Streamlit Community Cloud.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
