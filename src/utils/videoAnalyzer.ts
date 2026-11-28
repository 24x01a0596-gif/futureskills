import type {
  SegmentDynamics,
  SessionAnalysisResult,
  SustainedTrackRecord,
  TimelinePoint,
  TrackBox,
} from '../types/session';
import {
  buildRecommendations,
  buildStructuredRecommendations,
} from './insights';

export interface AnalysisProgress {
  stage: 'loading' | 'video' | 'audio' | 'finalizing';
  percent: number;
  message: string;
  previewDataUrl?: string;
  previewBoxes?: TrackBox[];
  currentTime?: number;
}

interface CentroidTrack {
  id: string;
  cx: number;
  cy: number;
  missed: number;
  firstSeen: number;
  lastSeen: number;
  framesPresent: number;
  aspectRatios: number[];
}

const GRID_W = 160;
const GRID_H = 90;

interface AudioExtractionResult {
  overallScore: number | null;
  intervalScores: Array<number | null>;
}

async function computeMultimodalAudioTimeline(
  file: Blob,
  timestamps: number[],
  duration: number
): Promise<AudioExtractionResult> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return { overallScore: null, intervalScores: timestamps.map(() => null) };
    }

    const arrayBuffer = await file.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const sampleRate = audioBuffer.sampleRate;
      const maxSamples = Math.min(audioBuffer.length, sampleRate * 300);
      if (maxSamples === 0) {
        return { overallScore: null, intervalScores: timestamps.map(() => null) };
      }

      const channelData = audioBuffer.getChannelData(0);
      let sumSquares = 0;
      const stride = Math.max(1, Math.floor(maxSamples / 150000));
      let count = 0;
      for (let i = 0; i < maxSamples; i += stride) {
        const s = channelData[i];
        sumSquares += s * s;
        count++;
      }
      const overallRms = Math.sqrt(sumSquares / Math.max(1, count));
      const overallScore = Math.min(
        100,
        Math.max(0, Math.round(overallRms * 360 * 10) / 10)
      );

      const audioDuration = Math.min(300, audioBuffer.duration || duration);
      const halfWin = Math.max(
        0.35,
        audioDuration / Math.max(2, timestamps.length * 1.5)
      );

      const intervalScores = timestamps.map((t) => {
        if (t > audioDuration) return overallScore;
        const startIdx = Math.max(0, Math.floor((t - halfWin) * sampleRate));
        const endIdx = Math.min(
          maxSamples,
          Math.ceil((t + halfWin) * sampleRate)
        );
        if (endIdx <= startIdx) return 0;
        let sq = 0;
        let n = 0;
        const step = Math.max(1, Math.floor((endIdx - startIdx) / 4000));
        for (let i = startIdx; i < endIdx; i += step) {
          const s = channelData[i];
          sq += s * s;
          n++;
        }
        const rms = Math.sqrt(sq / Math.max(1, n));
        return Math.min(100, Math.max(0, Math.round(rms * 360 * 10) / 10));
      });

      return { overallScore, intervalScores };
    } finally {
      await ctx.close();
    }
  } catch {
    return { overallScore: null, intervalScores: timestamps.map(() => null) };
  }
}

function detectRegionsAndTrack(
  currLuma: Float32Array,
  prevLuma: Float32Array | null,
  bgLuma: Float32Array,
  tracks: CentroidTrack[],
  allTracksMap: Map<string, CentroidTrack>,
  nextTrackNum: { value: number },
  timestamp: number
): { boxes: TrackBox[]; movementIndex: number } {
  const cellW = 16;
  const cellH = 9;
  const cols = Math.floor(GRID_W / cellW);
  const rows = Math.floor(GRID_H / cellH);
  const activeCells = new Uint8Array(cols * rows);

  let totalDiff = 0;
  const totalPixels = GRID_W * GRID_H;

  for (let y = 0; y < GRID_H; y++) {
    const rowIdx = y * GRID_W;
    const gr = Math.min(rows - 1, Math.floor(y / cellH));
    for (let x = 0; x < GRID_W; x++) {
      const idx = rowIdx + x;
      const diffPrev = prevLuma ? Math.abs(currLuma[idx] - prevLuma[idx]) : 0;
      totalDiff += diffPrev;

      const diffBg = Math.abs(currLuma[idx] - bgLuma[idx]);
      if (diffBg > 18 || diffPrev > 15) {
        const gc = Math.min(cols - 1, Math.floor(x / cellW));
        activeCells[gr * cols + gc] += 1;
      }
    }
  }

  const meanPixelDelta = totalDiff / totalPixels;
  const movementIndex = Number(Math.min(10, meanPixelDelta / 4.5).toFixed(2));

  const binaryGrid = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) {
    if (activeCells[i] >= 18) {
      binaryGrid[i] = 1;
    }
  }

  const visited = new Uint8Array(cols * rows);
  const rawBoxes: Array<{
    minC: number;
    maxC: number;
    minR: number;
    maxR: number;
    cx: number;
    cy: number;
  }> = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const startIdx = r * cols + c;
      if (binaryGrid[startIdx] === 1 && visited[startIdx] === 0) {
        const queue: Array<[number, number]> = [[r, c]];
        visited[startIdx] = 1;
        let minR = r,
          maxR = r,
          minC = c,
          maxC = c;
        let cellCount = 0;

        while (queue.length > 0) {
          const [cr, cc] = queue.shift()!;
          cellCount++;
          if (cr < minR) minR = cr;
          if (cr > maxR) maxR = cr;
          if (cc < minC) minC = cc;
          if (cc > maxC) maxC = cc;

          const neighbors: Array<[number, number]> = [
            [cr - 1, cc],
            [cr + 1, cc],
            [cr, cc - 1],
            [cr, cc + 1],
          ];
          for (const [nr, nc] of neighbors) {
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
              const nIdx = nr * cols + nc;
              if (binaryGrid[nIdx] === 1 && visited[nIdx] === 0) {
                visited[nIdx] = 1;
                queue.push([nr, nc]);
              }
            }
          }
        }

        if (cellCount >= 1 && cellCount <= 28) {
          const x0 = minC / cols;
          const y0 = minR / rows;
          const x1 = (maxC + 1) / cols;
          const y1 = (maxR + 1) / rows;
          rawBoxes.push({
            minC,
            maxC,
            minR,
            maxR,
            cx: (x0 + x1) / 2,
            cy: (y0 + y1) / 2,
          });
        }
      }
    }
  }

  const matchedTrackIndices = new Set<number>();
  const assignedBoxes: TrackBox[] = [];

  for (const box of rawBoxes) {
    let bestIdx = -1;
    let bestDist = 0.24;
    for (let i = 0; i < tracks.length; i++) {
      if (matchedTrackIndices.has(i)) continue;
      const dist = Math.hypot(tracks[i].cx - box.cx, tracks[i].cy - box.cy);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }

    const w = (box.maxC - box.minC + 1) / cols;
    const h = (box.maxR - box.minR + 1) / rows;
    const aspectRatio = h / Math.max(0.05, w);

    let trackId: string;
    if (bestIdx >= 0) {
      matchedTrackIndices.add(bestIdx);
      const t = tracks[bestIdx];
      t.cx = box.cx;
      t.cy = box.cy;
      t.missed = 0;
      t.lastSeen = timestamp;
      t.framesPresent += 1;
      t.aspectRatios.push(aspectRatio);
      trackId = t.id;
    } else {
      trackId = `T${nextTrackNum.value++}`;
      const newTrack: CentroidTrack = {
        id: trackId,
        cx: box.cx,
        cy: box.cy,
        missed: 0,
        firstSeen: timestamp,
        lastSeen: timestamp,
        framesPresent: 1,
        aspectRatios: [aspectRatio],
      };
      tracks.push(newTrack);
      allTracksMap.set(trackId, newTrack);
      matchedTrackIndices.add(tracks.length - 1);
    }

    assignedBoxes.push({
      trackId,
      x: box.minC / cols,
      y: box.minR / rows,
      w,
      h,
    });
  }

  for (let i = tracks.length - 1; i >= 0; i--) {
    if (!matchedTrackIndices.has(i)) {
      tracks[i].missed += 1;
      if (tracks[i].missed > 4) {
        tracks.splice(i, 1);
      }
    }
  }

  return { boxes: assignedBoxes, movementIndex };
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    if (Math.abs(video.currentTime - timeSec) < 0.015) {
      resolve();
      return;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', finish);
      video.removeEventListener('error', finish);
      resolve();
    };

    const timer = window.setTimeout(finish, 1200);
    video.addEventListener('seeked', finish);
    video.addEventListener('error', finish);
    try {
      video.currentTime = timeSec;
    } catch {
      finish();
    }
  });
}

async function resolveVideoDuration(
  video: HTMLVideoElement,
  fallbackSeconds?: number
): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration;
  }

  // Chromium WebM blobs often report Infinity duration until sought near EOF
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeEventListener('timeupdate', onUpdate);
      video.removeEventListener('seeked', onUpdate);
      resolve();
    };
    const onUpdate = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        finish();
      }
    };
    const timer = window.setTimeout(finish, 1500);
    video.addEventListener('timeupdate', onUpdate);
    video.addEventListener('seeked', onUpdate);
    try {
      video.currentTime = 1e101;
    } catch {
      finish();
    }
  });

  if (Number.isFinite(video.duration) && video.duration > 0) {
    const resolved = video.duration;
    await seekVideo(video, 0);
    return resolved;
  }

  await seekVideo(video, 0);
  return fallbackSeconds && fallbackSeconds > 0 ? fallbackSeconds : 6.5;
}

function computeDynamicsIndex(
  people: number,
  peakPeople: number,
  movement: number,
  audio: number | null
): number {
  const presenceNorm = peakPeople > 0 ? Math.min(1, people / peakPeople) : 0;
  const movementNorm = Math.min(1, movement / 4.0);
  if (audio === null) {
    return Math.round((presenceNorm * 0.55 + movementNorm * 0.45) * 100);
  }
  const audioNorm = Math.min(1, audio / 70);
  return Math.round(
    (presenceNorm * 0.45 + movementNorm * 0.3 + audioNorm * 0.25) * 100
  );
}

function buildSegments(timeline: TimelinePoint[]): SegmentDynamics[] {
  if (timeline.length === 0) return [];
  const third = Math.max(1, Math.floor(timeline.length / 3));
  const slices: Array<{ label: 'Early' | 'Middle' | 'Late'; rows: TimelinePoint[] }> =
    timeline.length >= 3
      ? [
          { label: 'Early', rows: timeline.slice(0, third) },
          { label: 'Middle', rows: timeline.slice(third, third * 2) },
          { label: 'Late', rows: timeline.slice(third * 2) },
        ]
      : [{ label: 'Early', rows: timeline }];

  return slices.map(({ label, rows }) => {
    const avgPeople =
      rows.reduce((s, r) => s + r.people_detected, 0) / rows.length;
    const avgMove =
      rows.reduce((s, r) => s + r.movement_index, 0) / rows.length;
    const audioVals = rows
      .map((r) => r.audio_energy)
      .filter((v): v is number => v !== null);
    const avgAudio =
      audioVals.length > 0
        ? Number((audioVals.reduce((s, v) => s + v, 0) / audioVals.length).toFixed(1))
        : null;
    const avgDyn =
      rows.reduce((s, r) => s + r.dynamics_index, 0) / rows.length;

    return {
      label,
      avg_people: Number(avgPeople.toFixed(1)),
      avg_movement: Number(avgMove.toFixed(2)),
      avg_audio: avgAudio,
      dynamics_index: Math.round(avgDyn),
    };
  });
}

function drawPreviewBoxes(
  previewCtx: CanvasRenderingContext2D,
  source: HTMLVideoElement,
  width: number,
  height: number,
  boxes: TrackBox[]
) {
  previewCtx.drawImage(source, 0, 0, width, height);
  previewCtx.lineWidth = 2;
  previewCtx.font = '600 12px "JetBrains Mono", monospace';
  for (const b of boxes) {
    const rx = b.x * width;
    const ry = b.y * height;
    const rw = b.w * width;
    const rh = b.h * height;
    previewCtx.strokeStyle = '#38bdf8';
    previewCtx.strokeRect(rx, ry, rw, rh);
    previewCtx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    previewCtx.fillRect(rx, Math.max(0, ry - 20), 42, 20);
    previewCtx.fillStyle = '#f8fafc';
    previewCtx.fillText(b.trackId, rx + 6, Math.max(14, ry - 6));
  }
}

function finalizeAnalysisResult(params: {
  duration: number;
  rawTimeline: Array<{
    time_seconds: number;
    people_detected: number;
    movement_index: number;
    audio_energy: number | null;
  }>;
  overallAudio: number | null;
  allTracksMap: Map<string, CentroidTrack>;
  sampleCount: number;
  bestPreview?: SessionAnalysisResult['sample_preview'];
}): SessionAnalysisResult {
  const {
    duration,
    rawTimeline,
    overallAudio,
    allTracksMap,
    sampleCount,
    bestPreview,
  } = params;

  const peopleCounts = rawTimeline.map((p) => p.people_detected);
  const movementValues = rawTimeline.map((p) => p.movement_index);
  const peakPeople = peopleCounts.length ? Math.max(...peopleCounts) : 0;
  const avgPeople = peopleCounts.length
    ? Number(
        (
          peopleCounts.reduce((a, b) => a + b, 0) / peopleCounts.length
        ).toFixed(1)
      )
    : 0;
  const avgMovement = movementValues.length
    ? Number(
        (
          movementValues.reduce((a, b) => a + b, 0) / movementValues.length
        ).toFixed(2)
      )
    : 0;

  const inactiveFrames = movementValues.filter((m) => m < 0.35).length;
  const inactivityPct = movementValues.length
    ? Number(((inactiveFrames / movementValues.length) * 100).toFixed(1))
    : 0;

  const timeline: TimelinePoint[] = rawTimeline.map((pt) => ({
    time_seconds: pt.time_seconds,
    people_detected: pt.people_detected,
    movement_index: pt.movement_index,
    audio_energy: pt.audio_energy,
    dynamics_index: computeDynamicsIndex(
      pt.people_detected,
      peakPeople,
      pt.movement_index,
      pt.audio_energy
    ),
  }));

  const avgDynamicsIndex = timeline.length
    ? Math.round(
        timeline.reduce((s, p) => s + p.dynamics_index, 0) / timeline.length
      )
    : 0;

  const minSustainedFrames = Math.max(2, Math.ceil(sampleCount * 0.3));
  const sustainedTracks: SustainedTrackRecord[] = Array.from(
    allTracksMap.values()
  )
    .map((tr) => {
      const presencePct = Math.min(
        100,
        Math.round((tr.framesPresent / Math.max(1, sampleCount)) * 100)
      );
      const meanAr =
        tr.aspectRatios.reduce((s, a) => s + a, 0) /
        Math.max(1, tr.aspectRatios.length);
      const variance =
        tr.aspectRatios.reduce((s, a) => s + (a - meanAr) ** 2, 0) /
        Math.max(1, tr.aspectRatios.length);
      const stabilityPct = Math.max(
        0,
        Math.min(100, Math.round(100 - Math.sqrt(variance) * 45))
      );
      const isSustained = tr.framesPresent >= minSustainedFrames;
      return {
        trackId: tr.id,
        first_seen_sec: Number(tr.firstSeen.toFixed(1)),
        last_seen_sec: Number(tr.lastSeen.toFixed(1)),
        frames_present: tr.framesPresent,
        presence_pct: presencePct,
        stability_pct: stabilityPct,
        status: isSustained ? ('Sustained' as const) : ('Transient' as const),
      };
    })
    .sort((a, b) => b.frames_present - a.frames_present);

  const sustainedCount = sustainedTracks.filter(
    (t) => t.status === 'Sustained'
  ).length;
  const transientCount = sustainedTracks.length - sustainedCount;
  const segments = buildSegments(timeline);

  const baseResult: Omit<
    SessionAnalysisResult,
    'recommendations' | 'structured_recommendations'
  > = {
    duration_seconds: Number(duration.toFixed(1)),
    sampled_frames: timeline.length,
    peak_people: peakPeople,
    avg_people: avgPeople,
    sustained_count: sustainedCount,
    transient_count: transientCount,
    avg_movement: avgMovement,
    inactivity_pct: inactivityPct,
    audio_activity: overallAudio,
    avg_dynamics_index: avgDynamicsIndex,
    processing_mode: 'local-browser',
    timeline,
    sustained_tracks: sustainedTracks,
    segments,
    sample_preview: bestPreview,
  };

  return {
    ...baseResult,
    structured_recommendations: buildStructuredRecommendations(baseResult),
    recommendations: buildRecommendations(baseResult),
  };
}

/**
 * Real-time live webcam sampler that processes frames & Web Audio RMS energy
 * while the camera is active—no post-recording seek required.
 */
export class LiveCameraSessionSampler {
  private procCanvas: HTMLCanvasElement;
  private procCtx: CanvasRenderingContext2D;
  private previewCanvas: HTMLCanvasElement;
  private previewCtx: CanvasRenderingContext2D;
  private bgLuma: Float32Array | null = null;
  private prevLuma: Float32Array | null = null;
  private tracks: CentroidTrack[] = [];
  private allTracksMap = new Map<string, CentroidTrack>();
  private nextTrackNum = { value: 1 };
  private rawTimeline: Array<{
    time_seconds: number;
    people_detected: number;
    movement_index: number;
    audio_energy: number | null;
  }> = [];
  private bestPreview: SessionAnalysisResult['sample_preview'] | undefined;
  private maxBoxes = -1;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private timeDomainBuf: Float32Array<ArrayBuffer> | null = null;
  private startMs = performance.now();

  constructor(stream: MediaStream, includeAudio: boolean) {
    this.procCanvas = document.createElement('canvas');
    this.procCanvas.width = GRID_W;
    this.procCanvas.height = GRID_H;
    const pCtx = this.procCanvas.getContext('2d', { willReadFrequently: true });
    if (!pCtx) throw new Error('2D Canvas unavailable.');
    this.procCtx = pCtx;

    this.previewCanvas = document.createElement('canvas');
    this.previewCanvas.width = 640;
    this.previewCanvas.height = 360;
    const pvCtx = this.previewCanvas.getContext('2d');
    if (!pvCtx) throw new Error('2D Canvas unavailable.');
    this.previewCtx = pvCtx;

    if (includeAudio && stream.getAudioTracks().length > 0) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
          const source = this.audioCtx.createMediaStreamSource(stream);
          this.analyser = this.audioCtx.createAnalyser();
          this.analyser.fftSize = 1024;
          source.connect(this.analyser);
          this.timeDomainBuf = new Float32Array(this.analyser.fftSize);
        }
      } catch {
        this.audioCtx = null;
        this.analyser = null;
      }
    }
  }

  sampleFrame(video: HTMLVideoElement): {
    timestamp: number;
    boxes: TrackBox[];
    previewDataUrl: string;
    audioEnergy: number | null;
  } | null {
    if (video.readyState < 2 || video.videoWidth === 0) return null;
    const t = Number(((performance.now() - this.startMs) / 1000).toFixed(2));

    this.procCtx.drawImage(video, 0, 0, GRID_W, GRID_H);
    const pixels = this.procCtx.getImageData(0, 0, GRID_W, GRID_H).data;
    const currLuma = new Float32Array(GRID_W * GRID_H);
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      const p = i * 4;
      currLuma[i] =
        0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
    }

    if (!this.bgLuma) {
      this.bgLuma = new Float32Array(currLuma);
    }

    const { boxes, movementIndex } = detectRegionsAndTrack(
      currLuma,
      this.prevLuma,
      this.bgLuma,
      this.tracks,
      this.allTracksMap,
      this.nextTrackNum,
      t
    );

    for (let i = 0; i < this.bgLuma.length; i++) {
      this.bgLuma[i] = this.bgLuma[i] * 0.92 + currLuma[i] * 0.08;
    }
    this.prevLuma = currLuma;

    let audioEnergy: number | null = null;
    if (this.analyser && this.timeDomainBuf) {
      this.analyser.getFloatTimeDomainData(this.timeDomainBuf);
      let sq = 0;
      for (let i = 0; i < this.timeDomainBuf.length; i++) {
        const s = this.timeDomainBuf[i];
        sq += s * s;
      }
      const rms = Math.sqrt(sq / this.timeDomainBuf.length);
      audioEnergy = Math.min(100, Math.max(0, Math.round(rms * 360 * 10) / 10));
    }

    this.rawTimeline.push({
      time_seconds: t,
      people_detected: boxes.length,
      movement_index: movementIndex,
      audio_energy: audioEnergy,
    });

    drawPreviewBoxes(
      this.previewCtx,
      video,
      this.previewCanvas.width,
      this.previewCanvas.height,
      boxes
    );
    const previewDataUrl = this.previewCanvas.toDataURL('image/jpeg', 0.8);

    if (boxes.length >= this.maxBoxes) {
      this.maxBoxes = boxes.length;
      this.bestPreview = { frameDataUrl: previewDataUrl, boxes, timestamp: t };
    }

    return { timestamp: t, boxes, previewDataUrl, audioEnergy };
  }

  finish(): SessionAnalysisResult {
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
    }
    const duration = Math.max(
      0.5,
      (performance.now() - this.startMs) / 1000
    );
    const audioVals = this.rawTimeline
      .map((r) => r.audio_energy)
      .filter((v): v is number => v !== null);
    const overallAudio =
      audioVals.length > 0
        ? Number(
            (
              audioVals.reduce((s, v) => s + v, 0) / audioVals.length
            ).toFixed(1)
          )
        : null;

    return finalizeAnalysisResult({
      duration,
      rawTimeline: this.rawTimeline,
      overallAudio,
      allTracksMap: this.allTracksMap,
      sampleCount: Math.max(1, this.rawTimeline.length),
      bestPreview: this.bestPreview,
    });
  }
}

export async function analyzeVideoFile(
  file: Blob,
  includeAudio: boolean,
  onProgress?: (progress: AnalysisProgress) => void,
  fallbackDurationSec?: number
): Promise<SessionAnalysisResult> {
  onProgress?.({
    stage: 'loading',
    percent: 5,
    message: 'Loading local media stream in browser memory...',
  });

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      let done = false;
      const cleanup = () => {
        window.clearTimeout(timer);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('error', onError);
      };
      const onReady = () => {
        if (done) return;
        done = true;
        cleanup();
        resolve();
      };
      const onError = () => {
        if (done) return;
        done = true;
        cleanup();
        reject(
          new Error(
            'Browser could not decode this video format. Use MP4 (H.264), WebM, or MOV.'
          )
        );
      };
      const timer = window.setTimeout(() => {
        if (video.readyState >= 1) onReady();
        else onError();
      }, 6000);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('error', onError);
      video.load();
    });

    const duration = await resolveVideoDuration(video, fallbackDurationSec);
    const sampleCount = Math.min(32, Math.max(8, Math.round(duration * 1.6)));

    const procCanvas = document.createElement('canvas');
    procCanvas.width = GRID_W;
    procCanvas.height = GRID_H;
    const procCtx = procCanvas.getContext('2d', { willReadFrequently: true });

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = 640;
    previewCanvas.height = 360;
    const previewCtx = previewCanvas.getContext('2d');

    if (!procCtx || !previewCtx) {
      throw new Error('2D Canvas context unavailable in this browser.');
    }

    await seekVideo(video, Math.min(0.05, duration * 0.03));
    procCtx.drawImage(video, 0, 0, GRID_W, GRID_H);
    const initPixels = procCtx.getImageData(0, 0, GRID_W, GRID_H).data;
    const bgLuma = new Float32Array(GRID_W * GRID_H);
    for (let i = 0; i < GRID_W * GRID_H; i++) {
      const p = i * 4;
      bgLuma[i] =
        0.299 * initPixels[p] +
        0.587 * initPixels[p + 1] +
        0.114 * initPixels[p + 2];
    }

    const rawTimeline: Array<{
      time_seconds: number;
      people_detected: number;
      movement_index: number;
    }> = [];
    const tracks: CentroidTrack[] = [];
    const allTracksMap = new Map<string, CentroidTrack>();
    const nextTrackNum = { value: 1 };
    let prevLuma: Float32Array | null = null;
    let bestPreview: SessionAnalysisResult['sample_preview'] | undefined;
    let maxBoxesInPreview = -1;

    for (let idx = 0; idx < sampleCount; idx++) {
      const t = Number(
        (
          (idx / Math.max(1, sampleCount - 1)) *
          Math.max(0.2, duration - 0.12)
        ).toFixed(2)
      );
      await seekVideo(video, t);

      procCtx.drawImage(video, 0, 0, GRID_W, GRID_H);
      const pixels = procCtx.getImageData(0, 0, GRID_W, GRID_H).data;
      const currLuma = new Float32Array(GRID_W * GRID_H);
      for (let i = 0; i < GRID_W * GRID_H; i++) {
        const p = i * 4;
        currLuma[i] =
          0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
      }

      const { boxes, movementIndex } = detectRegionsAndTrack(
        currLuma,
        prevLuma,
        bgLuma,
        tracks,
        allTracksMap,
        nextTrackNum,
        t
      );

      for (let i = 0; i < bgLuma.length; i++) {
        bgLuma[i] = bgLuma[i] * 0.92 + currLuma[i] * 0.08;
      }

      prevLuma = currLuma;

      rawTimeline.push({
        time_seconds: t,
        people_detected: boxes.length,
        movement_index: movementIndex,
      });

      drawPreviewBoxes(
        previewCtx,
        video,
        previewCanvas.width,
        previewCanvas.height,
        boxes
      );

      const previewDataUrl = previewCanvas.toDataURL('image/jpeg', 0.8);
      if (boxes.length >= maxBoxesInPreview) {
        maxBoxesInPreview = boxes.length;
        bestPreview = {
          frameDataUrl: previewDataUrl,
          boxes,
          timestamp: t,
        };
      }

      onProgress?.({
        stage: 'video',
        percent: 10 + Math.round(((idx + 1) / sampleCount) * 70),
        message: `Sampling frame ${idx + 1} of ${sampleCount} (${t.toFixed(1)}s)...`,
        previewDataUrl,
        previewBoxes: boxes,
        currentTime: t,
      });
    }

    const timestamps = rawTimeline.map((p) => p.time_seconds);
    let audioExtraction: AudioExtractionResult = {
      overallScore: null,
      intervalScores: timestamps.map(() => null),
    };

    if (includeAudio) {
      onProgress?.({
        stage: 'audio',
        percent: 86,
        message:
          'Computing multimodal RMS audio-energy timeline (first 5 minutes)...',
      });
      audioExtraction = await computeMultimodalAudioTimeline(
        file,
        timestamps,
        duration
      );
    }

    onProgress?.({
      stage: 'finalizing',
      percent: 95,
      message: 'Fusing sustained-presence logs and teaching recommendations...',
    });

    const result = finalizeAnalysisResult({
      duration,
      rawTimeline: rawTimeline.map((pt, i) => ({
        ...pt,
        audio_energy: audioExtraction.intervalScores[i] ?? null,
      })),
      overallAudio: audioExtraction.overallScore,
      allTracksMap,
      sampleCount,
      bestPreview,
    });

    onProgress?.({
      stage: 'finalizing',
      percent: 100,
      message: 'Analysis complete.',
      previewDataUrl: bestPreview?.frameDataUrl,
      previewBoxes: bestPreview?.boxes,
      currentTime: bestPreview?.timestamp,
    });

    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createSampleClassroomClip(): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported.');

  const stream = canvas.captureStream(15);

  let audioCtx: AudioContext | null = null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      const dest = audioCtx.createMediaStreamDestination();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 195;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(dest);
      osc.start();

      const now = audioCtx.currentTime;
      for (let i = 0; i < 14; i++) {
        gain.gain.setValueAtTime(
          i % 3 === 0 ? 0.01 : 0.065,
          now + i * 0.45
        );
      }
      const audioTrack = dest.stream.getAudioTracks()[0];
      if (audioTrack) stream.addTrack(audioTrack);
    }
  } catch {
    // Video-only fallback if Web Audio stream routing is unavailable
  }

  let recorder: MediaRecorder;
  const hasAudio = stream.getAudioTracks().length > 0;
  const preferredMime = hasAudio
    ? ['video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp8', 'video/webm'];
  const supported = preferredMime.find((m) => MediaRecorder.isTypeSupported(m));
  try {
    recorder = supported
      ? new MediaRecorder(stream, { mimeType: supported })
      : new MediaRecorder(stream);
  } catch {
    recorder = new MediaRecorder(stream);
  }

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const recordingFinished = new Promise<File>((resolve) => {
    recorder.onstop = () => {
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      const blob = new Blob(chunks, {
        type: recorder.mimeType || 'video/webm',
      });
      resolve(
        new File([blob], 'staged_classroom_demo.webm', {
          type: blob.type || 'video/webm',
        })
      );
    };
  });

  recorder.start(200);

  const durationMs = 5500;
  const start = performance.now();

  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      const elapsed = performance.now() - start;
      const p = Math.min(1, elapsed / durationMs);

      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, 640, 360);

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(90, 26, 460, 110);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(90, 26, 460, 110);

      ctx.fillStyle = '#cbd5e1';
      for (const rowY of [185, 255, 320]) {
        ctx.fillRect(65, rowY, 510, 16);
      }

      const figures = [
        { baseX: 145, baseY: 165, phase: 0.0, enterAt: 0.0 },
        { baseX: 265, baseY: 168, phase: 1.3, enterAt: 0.05 },
        { baseX: 390, baseY: 164, phase: 2.1, enterAt: 0.05 },
        { baseX: 195, baseY: 235, phase: 0.7, enterAt: 0.15 },
        { baseX: 340, baseY: 238, phase: 3.1, enterAt: 0.25 },
        { baseX: 475, baseY: 234, phase: 1.9, enterAt: 0.7 },
      ];

      for (const fig of figures) {
        if (p < fig.enterAt) continue;
        const dx = Math.sin(p * Math.PI * 3 + fig.phase) * 24;
        const dy = Math.cos(p * Math.PI * 2 + fig.phase) * 7;
        const x = fig.baseX + dx;
        const y = fig.baseY + dy;

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(x, y - 18, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 18, y - 4, 36, 36);
      }

      const instX = 160 + Math.sin(p * Math.PI * 2.5) * 140;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(instX, 95, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(instX - 18, 110, 36, 44);

      if (elapsed < durationMs) {
        window.setTimeout(drawFrame, 66);
      } else {
        resolve();
      }
    };
    drawFrame();
  });

  recorder.stop();
  return recordingFinished;
}
