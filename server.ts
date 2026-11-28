import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const ATTENDANCE_FILE = path.join(DATA_DIR, 'attendance.json');

interface StoredSession {
  id: number;
  session_name: string;
  course: string;
  instructor: string;
  file_name: string;
  created_at: string;
  duration_seconds: number;
  peak_people: number;
  avg_people: number;
  sustained_count?: number;
  avg_movement: number;
  audio_activity: number | null;
  avg_dynamics_index?: number;
  result: Record<string, unknown>;
}

interface StoredAttendance {
  id: number;
  session_label: string;
  created_at: string;
  roster_count: number;
  present_count: number;
  unknown_entries: string[];
  rows: Array<{
    session: string;
    studentId: string;
    status: 'Present' | 'Not marked present';
  }>;
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonArray<T>(filePath: string): T[] {
  ensureDataDir();
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(filePath: string, data: T[]) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function buildStreamlitCoreFiles(): Record<string, string> {
  return {
    '.streamlit/config.toml': `[server]\nheadless = true\nmaxUploadSize = 200\n\n[theme]\nbase = "light"\nprimaryColor = "#1D4ED8"\n`,
    'core/__init__.py': '',
    'core/db.py': `import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "sessions.sqlite3"


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_name TEXT NOT NULL,
                course TEXT NOT NULL,
                instructor TEXT NOT NULL,
                file_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                duration_seconds REAL NOT NULL,
                peak_people INTEGER NOT NULL,
                avg_people REAL NOT NULL,
                avg_movement REAL NOT NULL,
                audio_activity REAL,
                result_json TEXT NOT NULL
            )
            """
        )


def save_session(
    session_name: str,
    course: str,
    instructor: str,
    file_name: str,
    result: Dict[str, Any],
) -> int:
    init_db()
    created_at = datetime.now(timezone.utc).isoformat()
    with _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO sessions (
                session_name, course, instructor, file_name, created_at,
                duration_seconds, peak_people, avg_people, avg_movement,
                audio_activity, result_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_name.strip() or "Untitled Session",
                course.strip() or "General",
                instructor.strip(),
                file_name,
                created_at,
                float(result.get("duration_seconds", 0.0)),
                int(result.get("peak_people", 0)),
                float(result.get("avg_people", 0.0)),
                float(result.get("avg_movement", 0.0)),
                result.get("audio_activity"),
                json.dumps(result),
            ),
        )
        return int(cur.lastrowid)


def get_sessions() -> List[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        rows = conn.execute(
            """
            SELECT id, session_name, course, instructor, file_name, created_at,
                   duration_seconds, peak_people, avg_people, avg_movement, audio_activity
            FROM sessions
            ORDER BY id DESC
            """
        ).fetchall()
    return [dict(r) for r in rows]


def get_session(session_id: int) -> Optional[Dict[str, Any]]:
    init_db()
    with _connect() as conn:
        row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
    if row is None:
        return None
    data = dict(row)
    data["result"] = json.loads(data.pop("result_json"))
    return data
`,
    'core/detector.py': `from typing import List, Tuple
import cv2
import numpy as np


class PersonDetector:
    """OpenCV HOG upright-person detector without face or identity recognition."""

    def __init__(self) -> None:
        self._hog = cv2.HOGDescriptor()
        self._hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())

    def detect(self, frame_bgr: np.ndarray) -> List[Tuple[int, int, int, int]]:
        h, w = frame_bgr.shape[:2]
        scale = 640.0 / max(1, w)
        resized = (
            cv2.resize(frame_bgr, (640, max(1, int(h * scale))))
            if w > 640
            else frame_bgr
        )
        rects, _ = self._hog.detectMultiScale(
            resized, winStride=(8, 8), padding=(8, 8), scale=1.05
        )
        boxes: List[Tuple[int, int, int, int]] = []
        inv_scale = 1.0 / scale if w > 640 else 1.0
        for (x, y, bw, bh) in rects:
            boxes.append(
                (
                    int(x * inv_scale),
                    int(y * inv_scale),
                    int(bw * inv_scale),
                    int(bh * inv_scale),
                )
            )
        return boxes
`,
    'core/tracker.py': `import math
from typing import Dict, List, Tuple


class CentroidTracker:
    """Temporary within-clip anonymous centroid tracker."""

    def __init__(self, max_distance: float = 80.0) -> None:
        self.next_id = 1
        self.objects: Dict[int, Tuple[float, float]] = {}
        self.max_distance = max_distance

    def update(self, boxes: List[Tuple[int, int, int, int]]) -> Dict[int, Tuple[float, float]]:
        centroids = [(x + w / 2.0, y + h / 2.0) for (x, y, w, h) in boxes]
        if not centroids:
            self.objects.clear()
            return {}
        updated: Dict[int, Tuple[float, float]] = {}
        used_ids = set()
        for cx, cy in centroids:
            best_id = None
            best_dist = self.max_distance
            for obj_id, (ox, oy) in self.objects.items():
                if obj_id in used_ids:
                    continue
                dist = math.hypot(cx - ox, cy - oy)
                if dist < best_dist:
                    best_dist = dist
                    best_id = obj_id
            if best_id is None:
                best_id = self.next_id
                self.next_id += 1
            used_ids.add(best_id)
            updated[best_id] = (cx, cy)
        self.objects = updated
        return dict(self.objects)
`,
    'core/audio.py': `import shutil
import subprocess
from typing import Optional
import numpy as np


def estimate_audio_activity(video_path: str, max_seconds: int = 300) -> Optional[float]:
    """Compute aggregate RMS audio energy (0-100) using ffmpeg without transcription."""
    if shutil.which("ffmpeg") is None:
        return None
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-t",
        str(max_seconds),
        "-i",
        video_path,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-f",
        "s16le",
        "pipe:1",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, check=False, timeout=60)
        if proc.returncode != 0 or not proc.stdout:
            return None
        samples = np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float32) / 32768.0
        if samples.size == 0:
            return None
        rms = float(np.sqrt(np.mean(samples ** 2)))
        return round(min(100.0, max(0.0, rms * 360.0)), 1)
    except Exception:
        return None
`,
    'core/video.py': `from typing import Any, Dict, List
import cv2
import numpy as np
from core.audio import estimate_audio_activity
from core.detector import PersonDetector
from core.tracker import CentroidTracker


def analyze_video(video_path: str, include_audio: bool = True) -> Dict[str, Any]:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise ValueError("Unable to open uploaded video file.")

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total_frames / fps if total_frames > 0 else 0.0
    step = max(1, int(round(fps * 2.0)))  # sample ~every 2 seconds

    detector = PersonDetector()
    tracker = CentroidTracker()
    timeline: List[Dict[str, Any]] = []
    prev_gray = None
    frame_idx = 0

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame_idx % step == 0:
                gray = cv2.cvtColor(cv2.resize(frame, (320, 180)), cv2.COLOR_BGR2GRAY)
                if prev_gray is None:
                    movement_index = 0.0
                else:
                    diff = np.abs(gray.astype(np.float32) - prev_gray.astype(np.float32))
                    movement_index = round(min(10.0, float(np.mean(diff)) / 4.5), 2)
                prev_gray = gray

                boxes = detector.detect(frame)
                tracker.update(boxes)
                timeline.append(
                    {
                        "time_seconds": round(frame_idx / fps, 2),
                        "people_detected": len(boxes),
                        "movement_index": movement_index,
                    }
                )
            frame_idx += 1
    finally:
        cap.release()

    if duration == 0.0 and timeline:
        duration = float(timeline[-1]["time_seconds"])

    people = [p["people_detected"] for p in timeline]
    moves = [p["movement_index"] for p in timeline]
    audio_score = estimate_audio_activity(video_path) if include_audio else None

    return {
        "duration_seconds": round(duration, 1),
        "sampled_frames": len(timeline),
        "peak_people": max(people) if people else 0,
        "avg_people": round(sum(people) / len(people), 1) if people else 0.0,
        "avg_movement": round(sum(moves) / len(moves), 2) if moves else 0.0,
        "audio_activity": audio_score,
        "timeline": timeline,
    }
`,
    'core/insights.py': `from typing import Any, Dict, List


def build_recommendations(result: Dict[str, Any]) -> List[str]:
    recs: List[str] = []
    timeline = result.get("timeline") or []
    avg_people = float(result.get("avg_people", 0.0))
    peak_people = int(result.get("peak_people", 0))
    avg_movement = float(result.get("avg_movement", 0.0))
    audio_activity = result.get("audio_activity")

    if len(timeline) >= 6:
        third = max(1, len(timeline) // 3)
        early = sum(p["people_detected"] for p in timeline[:third]) / third
        late = sum(p["people_detected"] for p in timeline[-third:]) / third
        if early > 0 and late < early * 0.78:
            recs.append(
                f"Visible occupancy tapered from {early:.1f} early to {late:.1f} late; consider a closing recap prompt."
            )

    if peak_people == 0:
        recs.append(
            "No visible people were detected; check camera framing, lighting, and occlusion."
        )
    elif avg_movement < 0.25:
        recs.append(
            "Movement remained very low across sampled frames; adding an interactive check-in can vary pacing."
        )

    if audio_activity is None:
        recs.append("Aggregate audio energy was unavailable for this recording.")
    elif audio_activity < 12:
        recs.append(f"Aggregate audio activity was low ({audio_activity}/100); verify microphone placement.")

    if not recs:
        recs.append("Session activity indicators remained balanced across sampled intervals.")
    return recs
`,
    'core/reports.py': `from io import BytesIO
from typing import Any, Dict
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def make_pdf_report(title: str, result: Dict[str, Any]) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    y = 750
    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, f"Classroom Insight Agent — {title}")
    y -= 28
    c.setFont("Helvetica", 11)
    for label, val in [
        ("Duration (sec)", result.get("duration_seconds", 0)),
        ("Sampled frames", result.get("sampled_frames", 0)),
        ("Peak visible count", result.get("peak_people", 0)),
        ("Average visible count", result.get("avg_people", 0)),
        ("Average movement index", result.get("avg_movement", 0)),
        ("Audio activity score", result.get("audio_activity", "Unavailable")),
    ]:
        c.drawString(50, y, f"{label}: {val}")
        y -= 18
    y -= 12
    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, "Rule-based teaching suggestions")
    y -= 18
    c.setFont("Helvetica", 10)
    for item in result.get("recommendations", []):
        c.drawString(58, y, f"- {str(item)[:95]}")
        y -= 15
    c.save()
    return buf.getvalue()
`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Health endpoint for Cloud Run / deployment readiness probes
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'classroom-insight-agent', mode: 'local-first' });
  });

  // List saved sessions
  app.get('/api/sessions', (_req: Request, res: Response) => {
    const sessions = readJsonArray<StoredSession>(SESSIONS_FILE)
      .slice()
      .sort((a, b) => b.id - a.id)
      .map(({ result: _result, ...summary }) => summary);
    res.json(sessions);
  });

  // Get single session by ID
  app.get('/api/sessions/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const sessions = readJsonArray<StoredSession>(SESSIONS_FILE);
    const found = sessions.find((s) => s.id === id);
    if (!found) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json(found);
  });

  // Save a newly analyzed session
  app.post('/api/sessions', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const sessionName = typeof body.session_name === 'string' ? body.session_name.trim() : '';
    const course = typeof body.course === 'string' ? body.course.trim() : 'General';
    const instructor = typeof body.instructor === 'string' ? body.instructor.trim() : '';
    const fileName = typeof body.file_name === 'string' ? body.file_name.trim() : 'recording.mp4';
    const result = body.result;

    if (!sessionName || !result || typeof result !== 'object') {
      res.status(400).json({ error: 'session_name and analysis result are required.' });
      return;
    }

    const sessions = readJsonArray<StoredSession>(SESSIONS_FILE);
    const nextId = sessions.reduce((max, s) => Math.max(max, s.id), 0) + 1;

    const record: StoredSession = {
      id: nextId,
      session_name: sessionName,
      course: course || 'General',
      instructor,
      file_name: fileName,
      created_at: new Date().toISOString(),
      duration_seconds: Number(result.duration_seconds ?? 0),
      peak_people: Number(result.peak_people ?? 0),
      avg_people: Number(result.avg_people ?? 0),
      sustained_count:
        result.sustained_count === undefined
          ? undefined
          : Number(result.sustained_count),
      avg_movement: Number(result.avg_movement ?? 0),
      audio_activity:
        result.audio_activity === null || result.audio_activity === undefined
          ? null
          : Number(result.audio_activity),
      avg_dynamics_index:
        result.avg_dynamics_index === undefined
          ? undefined
          : Number(result.avg_dynamics_index),
      result,
    };

    sessions.push(record);
    writeJsonArray(SESSIONS_FILE, sessions);
    res.status(201).json(record);
  });

  // Delete a session
  app.delete('/api/sessions/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid session ID.' });
      return;
    }
    const sessions = readJsonArray<StoredSession>(SESSIONS_FILE);
    const next = sessions.filter((s) => s.id !== id);
    if (next.length === sessions.length) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    writeJsonArray(SESSIONS_FILE, next);
    res.json({ deleted: id });
  });

  // List saved attendance registers
  app.get('/api/attendance', (_req: Request, res: Response) => {
    const registers = readJsonArray<StoredAttendance>(ATTENDANCE_FILE)
      .slice()
      .sort((a, b) => b.id - a.id);
    res.json(registers);
  });

  // Save an instructor-confirmed attendance register
  app.post('/api/attendance', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const sessionLabel = typeof body.session_label === 'string' ? body.session_label.trim() : '';
    const rows = Array.isArray(body.rows) ? body.rows : [];
    const unknownEntries = Array.isArray(body.unknown_entries) ? body.unknown_entries : [];

    if (!sessionLabel || rows.length === 0) {
      res.status(400).json({ error: 'session_label and non-empty roster rows are required.' });
      return;
    }

    const registers = readJsonArray<StoredAttendance>(ATTENDANCE_FILE);
    const nextId = registers.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    const presentCount = rows.filter((r: { status?: string }) => r.status === 'Present').length;

    const record: StoredAttendance = {
      id: nextId,
      session_label: sessionLabel,
      created_at: new Date().toISOString(),
      roster_count: rows.length,
      present_count: presentCount,
      unknown_entries: unknownEntries.map(String),
      rows,
    };

    registers.push(record);
    writeJsonArray(ATTENDANCE_FILE, registers);
    res.status(201).json(record);
  });

  // Delete an attendance register
  app.delete('/api/attendance/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const registers = readJsonArray<StoredAttendance>(ATTENDANCE_FILE);
    const next = registers.filter((r) => r.id !== id);
    if (next.length === registers.length) {
      res.status(404).json({ error: 'Attendance register not found.' });
      return;
    }
    writeJsonArray(ATTENDANCE_FILE, next);
    res.json({ deleted: id });
  });

  // Provide complete Streamlit Community Cloud deploy-ready bundle (app.py + missing core/* modules)
  app.get('/api/streamlit-bundle', (_req: Request, res: Response) => {
    const files: Record<string, string> = buildStreamlitCoreFiles();
    const assetDir = path.resolve(__dirname, 'public', 'assets', 'aistudio');
    const mappings: Array<[string, string]> = [
      ['app.py', 'app_b2e6cf00.py'],
      ['requirements.txt', 'requirements_56658084.txt'],
      ['packages.txt', 'packages_cfadbc1b.txt'],
      ['.gitignore', '.gitignore_bf8d8ce4'],
      ['README.md', 'README_1919370c.md'],
      ['STREAMLIT_DEPLOYMENT.md', 'STREAMLIT_DEPLOYMENT_5d16f717.md'],
    ];

    for (const [targetName, assetName] of mappings) {
      const fullPath = path.join(assetDir, assetName);
      if (fs.existsSync(fullPath)) {
        files[targetName] = fs.readFileSync(fullPath, 'utf-8');
      }
    }

    res.json({
      generated_at: new Date().toISOString(),
      instructions:
        'Extract these files directly at the root of your GitHub repository (app.py, requirements.txt, packages.txt, .streamlit/config.toml, core/*.py) and deploy via Streamlit Community Cloud with Python 3.11.',
      files,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Classroom Insight Agent running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
