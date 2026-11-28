import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  Clock,
  Download,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import type { NavPage } from '../types/session';

interface HowToUseViewProps {
  onNavigate: (page: NavPage) => void;
}

const WALKTHROUGH_STEPS: Array<{
  step: string;
  title: string;
  summary: string;
  details: string[];
  actionLabel: string;
  targetPage: NavPage;
  icon: typeof Video;
}> = [
  {
    step: '01',
    title: 'Choose or record a classroom feed',
    summary:
      'Open Analyze session and select a local MP4/WebM/MOV file, record from your webcam, or generate the built-in staged classroom clip.',
    details: [
      'Click "Load staged demo clip" for an instant 6.5-second multi-person synthetic classroom video with modulated room audio.',
      'Or switch to "Live webcam feed" to capture a real local clip directly in browser memory.',
      'Check the participant notice and consent confirmation box, then click "Analyze locally".',
    ],
    actionLabel: 'Open Analyze session',
    targetPage: 'analyze',
    icon: Video,
  },
  {
    step: '02',
    title: 'Inspect sustained tracks & multimodal dynamics',
    summary:
      'Review the annotated sampling viewport, timestamped presence log, and four synchronized activity timelines.',
    details: [
      'Temporary centroid tracks (T1, T2) separate sustained participants from brief single-frame pass-throughs.',
      'Inspect Early, Middle, and Late third pacing metrics alongside visible counts, movement index, and RMS audio energy.',
      'Read the categorized teaching suggestions (Pacing, Interaction, Room & Framing, Audio & Clarity).',
    ],
    actionLabel: 'Test with demo clip',
    targetPage: 'analyze',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Verify the instructor attendance register',
    summary:
      'Cross-check student roster IDs against confirmed check-ins without relying on automated facial identification.',
    details: [
      'Paste student IDs or names into the roster list and confirmed check-ins into the present list.',
      'Click "Generate register" to flag unlisted entries, filter by status, save to local history, and export CSV.',
    ],
    actionLabel: 'Open Attendance register',
    targetPage: 'attendance',
    icon: ClipboardCheck,
  },
  {
    step: '04',
    title: 'Export reports & prepare mentor submission',
    summary:
      'Revisit any saved session in Session history, download PDF/CSV/JSON artifacts, and copy your Demo URL for review.',
    details: [
      'Download timeline CSVs, structured PDF session reports, or raw session JSON from Session history.',
      'Open About & safeguards to copy your live Demo URL or export the complete GitHub / Streamlit Cloud Python bundle.',
    ],
    actionLabel: 'View Session history',
    targetPage: 'history',
    icon: Clock,
  },
];

export function HowToUseView({ onNavigate }: HowToUseViewProps) {
  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Walkthrough & how to use
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            Follow these four steps to run a privacy-preserving classroom analysis, verify attendance, and export reports for your FutureSkills certification review.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('analyze')}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
        >
          <span>Start walkthrough</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {WALKTHROUGH_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-xs font-semibold tabular-nums text-blue-700">
                    Step {item.step}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.summary}
                </p>
                <ul className="space-y-2 pt-1 text-xs text-slate-600 leading-relaxed">
                  {item.details.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-slate-400 select-none">
                        ·
                      </span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onNavigate(item.targetPage)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline whitespace-nowrap"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            2-minute mentor evaluation script
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Use this quick sequence when demonstrating all three FutureSkills scenarios to a reviewer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-sm">
          <div className="pt-4 md:pt-0 md:pr-6 first:pt-0 space-y-1.5">
            <p className="font-display text-xs font-semibold text-slate-900">
              1. Automated Attendance (Scenario 1)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              In <strong>Analyze session</strong>, click <strong>Load staged demo clip</strong> and run <strong>Analyze locally</strong>. Point out the <strong>Timestamped presence log</strong> distinguishing <em>Sustained</em> tracks from brief <em>Transient</em> tracks, then confirm a roster in <strong>Attendance register</strong>.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:px-6 space-y-1.5">
            <p className="font-display text-xs font-semibold text-slate-900">
              2. Multimodal Dynamics (Scenario 2)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Scroll to the four timeline charts and the <strong>Early / Middle / Late</strong> pacing breakdown. Show how visible counts, pixel movement index, inactivity %, and Web Audio RMS energy fuse into the dynamics index.
            </p>
          </div>
          <div className="pt-4 md:pt-0 md:pl-6 space-y-1.5">
            <p className="font-display text-xs font-semibold text-slate-900">
              3. Teaching Insights & Exports (Scenario 3)
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Review the categorized <strong>AI-assisted teaching suggestions</strong>, click <strong>Download PDF report</strong>, and open <strong>About & safeguards</strong> to copy the live Demo URL or export the GitHub / Streamlit files.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-slate-900">
          Common questions & troubleshooting
        </h3>
        <div className="divide-y divide-slate-200 text-sm">
          <div className="py-3 first:pt-0">
            <div className="flex items-center gap-2 font-medium text-slate-900">
              <Camera className="h-4 w-4 text-slate-400 shrink-0" />
              <span>What if webcam access is blocked or no camera is attached?</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed pl-6">
              Switch to the <strong>Video file / Demo</strong> tab and click <strong>Load staged demo clip</strong>, or upload any local MP4/WebM/MOV file. All computer-vision and audio pipelines run identically on recorded clips.
            </p>
          </div>
          <div className="py-3">
            <div className="flex items-center gap-2 font-medium text-slate-900">
              <Download className="h-4 w-4 text-slate-400 shrink-0" />
              <span>Why does Audio Activity occasionally show "Unavailable"?</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed pl-6">
              Silent recordings or video codecs without a browser-decodable audio track omit audio scoring gracefully. Video occupancy and movement timelines continue to work normally.
            </p>
          </div>
          <div className="py-3 last:pb-0">
            <div className="flex items-center gap-2 font-medium text-slate-900">
              <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0" />
              <span>Are video files or student faces uploaded to a cloud server?</span>
            </div>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed pl-6">
              No. Frame sampling, anonymous centroid tracking, and RMS audio energy run strictly in local browser memory. Only aggregate numeric session summaries are stored when saved.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
