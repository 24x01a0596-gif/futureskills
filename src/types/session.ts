export type NavPage =
  | 'overview'
  | 'analyze'
  | 'attendance'
  | 'history'
  | 'guide'
  | 'about';

export interface TrackBox {
  trackId: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

export interface TimelinePoint {
  time_seconds: number;
  people_detected: number;
  movement_index: number;
  audio_energy: number | null;
  dynamics_index: number;
}

export interface SustainedTrackRecord {
  trackId: string;
  first_seen_sec: number;
  last_seen_sec: number;
  frames_present: number;
  presence_pct: number;
  stability_pct: number;
  status: 'Sustained' | 'Transient';
}

export interface SegmentDynamics {
  label: 'Early' | 'Middle' | 'Late';
  avg_people: number;
  avg_movement: number;
  avg_audio: number | null;
  dynamics_index: number;
}

export interface TeachingSuggestion {
  category: 'Pacing' | 'Interaction' | 'Room & Framing' | 'Audio & Clarity';
  text: string;
}

export interface SessionAnalysisResult {
  duration_seconds: number;
  sampled_frames: number;
  peak_people: number;
  avg_people: number;
  sustained_count: number;
  transient_count: number;
  avg_movement: number;
  inactivity_pct: number;
  audio_activity: number | null;
  avg_dynamics_index: number;
  processing_mode: 'local-browser';
  timeline: TimelinePoint[];
  sustained_tracks: SustainedTrackRecord[];
  segments: SegmentDynamics[];
  recommendations: string[];
  structured_recommendations?: TeachingSuggestion[];
  sample_preview?: {
    frameDataUrl: string;
    boxes: TrackBox[];
    timestamp: number;
  };
}

export interface SessionSummary {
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
}

export interface SessionRecord extends SessionSummary {
  result: SessionAnalysisResult;
}

export interface AttendanceRow {
  session: string;
  studentId: string;
  status: 'Present' | 'Not marked present';
}

export interface AttendanceRegister {
  id: number;
  session_label: string;
  created_at: string;
  roster_count: number;
  present_count: number;
  unknown_entries: string[];
  rows: AttendanceRow[];
}
