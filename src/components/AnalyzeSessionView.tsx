import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Film,
  Play,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import type { SessionAnalysisResult, SessionRecord } from '../types/session';
import {
  analyzeVideoFile,
  createSampleClassroomClip,
  LiveCameraSessionSampler,
  type AnalysisProgress,
} from '../utils/videoAnalyzer';
import { downloadPdfReport, downloadTimelineCsv } from '../utils/exports';
import { TimelineChart } from './TimelineChart';

interface AnalyzeSessionViewProps {
  onSessionSaved: (record: SessionRecord) => void;
}

type SourceMode = 'upload' | 'webcam';

export function AnalyzeSessionView({ onSessionSaved }: AnalyzeSessionViewProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [sourceMode, setSourceMode] = useState<SourceMode>('upload');
  const [sessionName, setSessionName] = useState(`Class session ${todayStr}`);
  const [course, setCourse] = useState('General');
  const [instructor, setInstructor] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [consent, setConsent] = useState(false);

  const [generatingClip, setGeneratingClip] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSavedId, setLastSavedId] = useState<number | null>(null);
  const [result, setResult] = useState<SessionAnalysisResult | null>(null);

  // Live webcam state
  const [recordingWebcam, setRecordingWebcam] = useState(false);
  const [webcamSeconds, setWebcamSeconds] = useState(0);
  const [liveStats, setLiveStats] = useState<{
    tracks: number;
    audio: number | null;
    previewUrl: string | null;
  }>({ tracks: 0, audio: null, previewUrl: null });

  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveSamplerRef = useRef<LiveCameraSessionSampler | null>(null);
  const webcamTimerRef = useRef<number | null>(null);
  const sampleTimerRef = useRef<number | null>(null);

  const stopWebcamResources = () => {
    if (webcamTimerRef.current) {
      window.clearInterval(webcamTimerRef.current);
      webcamTimerRef.current = null;
    }
    if (sampleTimerRef.current) {
      window.clearInterval(sampleTimerRef.current);
      sampleTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (webcamVideoRef.current) {
      webcamVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopWebcamResources();
    };
  }, []);

  async function saveSessionResult(
    analysis: SessionAnalysisResult,
    fileName: string
  ) {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_name: sessionName.trim() || `Class session ${todayStr}`,
        course: course.trim() || 'General',
        instructor: instructor.trim(),
        file_name: fileName,
        result: analysis,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Failed to save session summary.');
    }

    const saved: SessionRecord = await res.json();
    setResult(analysis);
    setLastSavedId(saved.id);
    onSessionSaved(saved);
  }

  async function handleStartWebcam() {
    setErrorMsg(null);
    setLastSavedId(null);

    if (!consent) {
      setErrorMsg(
        'Please confirm participant notice & permission before starting live camera capture.'
      );
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(
        'Camera capture is unavailable in this browser. Switch to "Video file / Demo" and use "Load staged demo clip".'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: includeAudio,
        });
      } catch {
        // Fallback to video-only if microphone permission or device is missing
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        });
      }

      mediaStreamRef.current = stream;
      const videoEl = webcamVideoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});
      }

      const sampler = new LiveCameraSessionSampler(stream, includeAudio);
      liveSamplerRef.current = sampler;
      setWebcamSeconds(0);
      setLiveStats({ tracks: 0, audio: null, previewUrl: null });
      setRecordingWebcam(true);

      webcamTimerRef.current = window.setInterval(() => {
        setWebcamSeconds((s) => s + 1);
      }, 1000);

      sampleTimerRef.current = window.setInterval(() => {
        if (!webcamVideoRef.current || !liveSamplerRef.current) return;
        const sample = liveSamplerRef.current.sampleFrame(webcamVideoRef.current);
        if (sample) {
          setLiveStats({
            tracks: sample.boxes.length,
            audio: sample.audioEnergy,
            previewUrl: sample.previewDataUrl,
          });
        }
      }, 450);
    } catch {
      stopWebcamResources();
      setRecordingWebcam(false);
      setErrorMsg(
        'Camera permission was denied or no webcam was detected. Use "Load staged demo clip" to test the full pipeline without a physical camera.'
      );
    }
  }

  async function handleStopAndAnalyzeWebcam() {
    const sampler = liveSamplerRef.current;
    if (webcamVideoRef.current && sampler) {
      sampler.sampleFrame(webcamVideoRef.current);
    }
    stopWebcamResources();
    setRecordingWebcam(false);

    if (!sampler) return;
    setAnalyzing(true);
    setProgress({
      stage: 'finalizing',
      percent: 90,
      message: 'Finalizing live webcam session summary...',
    });

    try {
      const analysis = sampler.finish();
      await saveSessionResult(analysis, `live_webcam_${todayStr}.webm`);
      setProgress({
        stage: 'finalizing',
        percent: 100,
        message: 'Live webcam analysis complete.',
        previewDataUrl: analysis.sample_preview?.frameDataUrl,
        previewBoxes: analysis.sample_preview?.boxes,
        currentTime: analysis.sample_preview?.timestamp,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to finalize live webcam session.'
      );
    } finally {
      liveSamplerRef.current = null;
      setAnalyzing(false);
    }
  }

  async function handleGenerateDemoClip() {
    setErrorMsg(null);
    setSourceMode('upload');
    setGeneratingClip(true);
    try {
      const clip = await createSampleClassroomClip();
      setSelectedFile(clip);
      setSessionName(`Staged demonstration ${todayStr}`);
      setCourse('CS-204 Demo');
      setConsent(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to generate staged demo clip.'
      );
    } finally {
      setGeneratingClip(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile || !consent || analyzing || recordingWebcam) return;

    setErrorMsg(null);
    setAnalyzing(true);
    setLastSavedId(null);
    setProgress({
      stage: 'loading',
      percent: 2,
      message: 'Preparing local video pipeline...',
    });

    try {
      const isDemoClip = selectedFile.name === 'staged_classroom_demo.webm';
      const analysis = await analyzeVideoFile(
        selectedFile,
        includeAudio,
        (p) => {
          setProgress(p);
        },
        isDemoClip ? 5.5 : undefined
      );
      await saveSessionResult(analysis, selectedFile.name);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not analyze this video.'
      );
    } finally {
      setAnalyzing(false);
    }
  }

  const activePreviewUrl =
    (recordingWebcam ? liveStats.previewUrl : null) ||
    progress?.previewDataUrl ||
    result?.sample_preview?.frameDataUrl;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Analyze a classroom recording
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Processes live webcam or recorded video feeds locally in browser memory.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              disabled={recordingWebcam || analyzing}
              onClick={() => {
                setSourceMode('upload');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'upload'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Video file / Demo
            </button>
            <button
              type="button"
              disabled={analyzing}
              onClick={() => {
                setSourceMode('webcam');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'webcam'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live webcam feed
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <label
                htmlFor="session-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Session title
              </label>
              <input
                id="session-name"
                type="text"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="course-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Course / subject
                </label>
                <input
                  id="course-input"
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="instructor-input"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Instructor (optional)
                </label>
                <input
                  id="instructor-input"
                  type="text"
                  value={instructor}
                  onChange={(e) => setInstructor(e.target.value)}
                  placeholder="Dr. Patel"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            {sourceMode === 'upload' ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="video-upload"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Classroom video file
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateDemoClip}
                    disabled={generatingClip || analyzing}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {generatingClip
                        ? 'Synthesizing clip...'
                        : 'Load staged demo clip'}
                    </span>
                  </button>
                </div>

                <label
                  htmlFor="video-upload"
                  className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center cursor-pointer hover:border-blue-600 hover:bg-blue-50/40 transition-colors"
                >
                  <Upload className="h-5 w-5 text-slate-400" />
                  <span className="mt-2 text-sm font-medium text-slate-800">
                    {selectedFile
                      ? selectedFile.name
                      : 'Choose MP4, WebM, MOV, or AVI'}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                    {selectedFile
                      ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Ready for local sampling`
                      : 'Processed locally on this device'}
                  </span>
                  <input
                    id="video-upload"
                    type="file"
                    accept="video/*,.mp4,.mov,.avi,.mkv,.webm"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setSelectedFile(file);
                      setErrorMsg(null);
                    }}
                  />
                </label>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">
                    Real-time webcam analyzer
                  </span>
                  {recordingWebcam && (
                    <span className="font-mono text-xs tabular-nums text-red-700 font-medium">
                      Live · {webcamSeconds}s
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Samples frames and room audio energy live while capturing, then generates the complete report when stopped.
                </p>

                {!recordingWebcam ? (
                  <button
                    type="button"
                    onClick={handleStartWebcam}
                    disabled={analyzing}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-3 py-2.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Start live camera & analyze</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopAndAnalyzeWebcam}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-3 py-2.5 text-xs font-medium text-white hover:bg-red-800"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>Stop & finish session report</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAudio}
                  disabled={recordingWebcam}
                  onChange={(e) => setIncludeAudio(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>
                  Analyze aggregate RMS audio energy when available (first 5 minutes)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={recordingWebcam}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    if (e.target.checked) setErrorMsg(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                />
                <span>
                  I confirm I have permission to process this recording and participants have received appropriate notice.
                </span>
              </label>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              {errorMsg}
            </div>
          )}

          {sourceMode === 'upload' && (
            <div className="space-y-2">
              {selectedFile && !consent && (
                <p className="text-xs text-amber-700">
                  Check the participant notice confirmation box above to enable analysis.
                </p>
              )}
              <button
                type="submit"
                disabled={
                  !selectedFile ||
                  !consent ||
                  analyzing ||
                  generatingClip ||
                  recordingWebcam
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
              >
                <Play className="h-4 w-4" />
                <span>
                  {analyzing ? 'Processing locally...' : 'Analyze locally'}
                </span>
              </button>
            </div>
          )}
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Local frame sampling viewport
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Temporary within-clip centroid tracks (T1, T2) for sustained-presence logging without facial identification
              </p>
            </div>
            {recordingWebcam ? (
              <span className="font-mono text-xs tabular-nums text-slate-700">
                {webcamSeconds}s · {liveStats.tracks} tracks
              </span>
            ) : (
              progress && (
                <span className="font-mono text-xs tabular-nums text-slate-600">
                  {progress.percent}%
                </span>
              )
            )}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900 flex items-center justify-center">
            <video
              ref={webcamVideoRef}
              muted
              playsInline
              className={
                recordingWebcam && !liveStats.previewUrl
                  ? 'h-full w-full object-contain'
                  : 'hidden'
              }
            />

            {recordingWebcam && liveStats.previewUrl ? (
              <>
                <img
                  src={liveStats.previewUrl}
                  alt="Live webcam frame with temporary anonymous centroid boxes"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent px-4 py-3 flex items-center justify-between text-xs text-slate-100">
                  <span className="font-mono tabular-nums">
                    Live elapsed: {webcamSeconds}s
                  </span>
                  <span className="font-mono tabular-nums">
                    Tracks: {liveStats.tracks} · Audio:{' '}
                    {liveStats.audio !== null ? `${liveStats.audio}` : '—'}
                  </span>
                </div>
              </>
            ) : !recordingWebcam && activePreviewUrl ? (
              <>
                <img
                  src={activePreviewUrl}
                  alt="Sampled classroom frame with anonymous temporary region boxes"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent px-4 py-3 flex items-center justify-between text-xs text-slate-100">
                  <span className="font-mono tabular-nums">
                    Timestamp:{' '}
                    {(
                      progress?.currentTime ??
                      result?.sample_preview?.timestamp ??
                      0
                    ).toFixed(1)}
                    s
                  </span>
                  <span className="font-mono tabular-nums">
                    Tracks in frame:{' '}
                    {progress?.previewBoxes?.length ??
                      result?.sample_preview?.boxes.length ??
                      0}
                  </span>
                </div>
              </>
            ) : !recordingWebcam ? (
              <div className="text-center px-6">
                <Film className="mx-auto h-8 w-8 text-slate-500" />
                <p className="mt-2 text-sm font-medium text-slate-200">
                  Awaiting local video stream
                </p>
                <p className="mt-1 text-xs text-slate-400 max-w-sm">
                  Upload a file, start live webcam capture, or click "Load staged demo clip" to run local frame sampling and sustained tracking.
                </p>
              </div>
            ) : null}
          </div>

          {progress && !recordingWebcam && (
            <div className="space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-blue-700 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <p className="text-xs text-slate-600">{progress.message}</p>
            </div>
          )}

          {lastSavedId !== null && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>
                Analysis finished and saved to session history. Session ID:{' '}
                <strong className="font-mono tabular-nums">#{lastSavedId}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {result && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-200 pt-6">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Session summary
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {sessionName} · {course} · {result.sampled_frames} sampled frames
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => downloadTimelineCsv(result.timeline)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-slate-500" />
                <span>Download timeline CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadPdfReport(
                    sessionName,
                    {
                      course,
                      instructor,
                      createdAt: new Date().toISOString(),
                      fileName: selectedFile?.name ?? `live_webcam_${todayStr}.webm`,
                    },
                    result
                  )
                }
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF report</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Video duration</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {result.duration_seconds.toFixed(1)} sec
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Sustained tracks</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {result.sustained_count}{' '}
                <span className="text-xs font-normal text-slate-500">
                  / {result.sustained_count + result.transient_count} total
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Peak / avg visible</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {result.peak_people}{' '}
                <span className="text-xs font-normal text-slate-500">
                  · {result.avg_people.toFixed(1)} avg
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Multimodal dynamics</p>
              <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {result.avg_dynamics_index}{' '}
                <span className="text-xs font-normal text-slate-500">/ 100</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <TimelineChart
              data={result.timeline}
              metric="people_detected"
              title="Visible-person detections over time"
              unitLabel="visible"
              strokeColor="#1d4ed8"
              fillColor="rgba(29, 78, 216, 0.08)"
            />
            <TimelineChart
              data={result.timeline}
              metric="dynamics_index"
              title="Multimodal session dynamics index"
              unitLabel="index"
              strokeColor="#0f766e"
              fillColor="rgba(15, 118, 110, 0.08)"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <TimelineChart
              data={result.timeline}
              metric="movement_index"
              title="Movement activity index"
              unitLabel="index"
              strokeColor="#334155"
              fillColor="rgba(51, 65, 85, 0.07)"
            />
            <TimelineChart
              data={result.timeline}
              metric="audio_energy"
              title="Aggregate RMS audio energy"
              unitLabel="/ 100"
              strokeColor="#b45309"
              fillColor="rgba(180, 83, 9, 0.08)"
            />
          </div>

          {result.segments.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-4">
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Interval pacing breakdown (Early / Middle / Late)
                </h4>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  Low-movement intervals: {result.inactivity_pct.toFixed(1)}% · Overall audio:{' '}
                  {result.audio_activity !== null
                    ? `${result.audio_activity.toFixed(1)}/100`
                    : 'Unavailable'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                {result.segments.map((seg) => (
                  <div
                    key={seg.label}
                    className="pt-3 sm:pt-0 sm:px-4 first:pt-0 first:pl-0 last:pr-0"
                  >
                    <p className="font-display text-xs font-semibold text-slate-900">
                      {seg.label} third
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500">Avg visible</span>
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {seg.avg_people.toFixed(1)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Dynamics</span>
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {seg.dynamics_index} / 100
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Movement</span>
                        <p className="font-mono tabular-nums text-slate-700">
                          {seg.avg_movement.toFixed(2)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Audio RMS</span>
                        <p className="font-mono tabular-nums text-slate-700">
                          {seg.avg_audio !== null
                            ? `${seg.avg_audio.toFixed(1)}`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Timestamped presence log (anonymous tracks)
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sustained presence requires continuous appearance across multiple sampled intervals
                </p>
              </div>
              {result.sustained_tracks.length === 0 ? (
                <div className="p-5 text-sm text-slate-500">
                  No moving or foreground tracks met the minimum clustering threshold.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                        <th className="py-2 pl-5 pr-3">Track</th>
                        <th className="py-2 px-3">Window</th>
                        <th className="py-2 px-3 text-right">Presence</th>
                        <th className="py-2 pl-3 pr-5 text-right">Classification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {result.sustained_tracks.slice(0, 12).map((tr) => (
                        <tr key={tr.trackId} className="hover:bg-slate-50">
                          <td className="py-2.5 pl-5 pr-3 font-mono font-semibold text-slate-900">
                            {tr.trackId}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                            {tr.first_seen_sec.toFixed(1)}s – {tr.last_seen_sec.toFixed(1)}s
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {tr.presence_pct}%
                          </td>
                          <td className="py-2.5 pl-3 pr-5 text-right font-medium">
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
              )}
            </div>

            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                AI-assisted teaching suggestions
              </h4>
              <p className="text-xs text-slate-500 mt-0.5 mb-3">
                Context-aware recommendations from multimodal session trends (instructor-reviewed)
              </p>
              <ul className="space-y-3 text-sm text-slate-700 leading-relaxed">
                {(result.structured_recommendations ?? []).map((item, idx) => (
                  <li
                    key={idx}
                    className="border-t border-slate-100 pt-2.5 first:border-t-0 first:pt-0"
                  >
                    <span className="text-xs font-semibold text-blue-800 mr-2">
                      {item.category}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
