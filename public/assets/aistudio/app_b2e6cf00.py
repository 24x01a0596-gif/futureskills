import streamlit as st
import json
import pandas as pd
from pathlib import Path
from datetime import datetime
from core.db import init_db, save_session, get_sessions, get_session
from core.video import analyze_video
from core.insights import build_recommendations
from core.reports import make_pdf_report

st.set_page_config(page_title="Classroom Insight Agent", page_icon="🎓", layout="wide")
init_db()
st.markdown("""
<style>
.block-container {padding-top: 1.5rem; max-width: 1400px;}
[data-testid="stMetric"] {background: rgba(120,120,120,.07); padding: 14px; border-radius: 12px;}
.small-muted {color: #777; font-size: .88rem;}
</style>
""", unsafe_allow_html=True)

st.title("🎓 Multimodal Attendance & Engagement Agent")
st.caption("Offline-first classroom session analytics | Instructor-supervised | Privacy-conscious")

with st.sidebar:
    st.header("Navigation")
    page = st.radio("Open module", ["Overview", "Analyze a session", "Attendance register", "Session history", "About & safeguards"])
    st.divider()
    st.caption("Local data is stored in the project's data/ folder.")
    st.caption("No facial recognition or emotion inference is performed.")

if page == "Overview":
    st.subheader("Classroom intelligence workspace")
    sessions = get_sessions()
    c1,c2,c3 = st.columns(3)
    c1.metric("Sessions analyzed", len(sessions))
    c2.metric("Latest session", sessions[0]["created_at"][:10] if sessions else "—")
    c3.metric("Processing mode", "Local")
    st.markdown("### What this application provides")
    cols = st.columns(3)
    cards = [
        ("📹", "Video analytics", "Approximate visible-person counts, temporary anonymous tracks and movement indicators."),
        ("🎙️", "Audio activity", "Optional aggregate audio-energy estimate; no transcription or speaker identification."),
        ("📊", "Teaching insights", "Rule-based suggestions from session-level patterns, with instructor review.")
    ]
    for col,(ico,title,desc) in zip(cols,cards):
        with col:
            st.markdown(f"#### {ico} {title}")
            st.write(desc)
    st.info("This is a decision-support tool. Presence, movement and audio energy are not proof of attendance, attention, understanding or learning.")
    if sessions:
        st.markdown("### Recent sessions")
        st.dataframe(pd.DataFrame(sessions).head(8), use_container_width=True, hide_index=True)
    else:
        st.write("No sessions yet. Open **Analyze a session** to process a short recording.")

elif page == "Analyze a session":
    st.subheader("Analyze a classroom recording")
    with st.form("session_form"):
        session_name = st.text_input("Session title", f"Class session {datetime.now():%Y-%m-%d}")
        course = st.text_input("Course / subject", "General")
        instructor = st.text_input("Instructor (optional)", "")
        uploaded = st.file_uploader("Choose video", type=["mp4","mov","avi","mkv"])
        include_audio = st.checkbox("Analyze aggregate audio energy when available", value=True)
        consent = st.checkbox("I confirm I have permission to process this recording and participants have received appropriate notice.")
        submitted = st.form_submit_button("Analyze locally", type="primary", disabled=not (uploaded and consent))
    if submitted and uploaded:
        upload_dir = Path(__file__).resolve().parent / "data" / "uploads"
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"{datetime.now():%Y%m%d_%H%M%S}_{Path(uploaded.name).name}"
        video_path = upload_dir / safe_name
        video_path.write_bytes(uploaded.getbuffer())
        with st.spinner("Processing video locally. This may take a few minutes..."):
            try:
                result = analyze_video(str(video_path), include_audio=include_audio)
                result["recommendations"] = build_recommendations(result)
                session_id = save_session(session_name, course, instructor, uploaded.name, result)
                st.session_state["last_result"] = result
                st.session_state["last_session_id"] = session_id
                st.success(f"Analysis finished. Session ID: {session_id}")
            except Exception as exc:
                st.error(f"Could not analyze this video: {exc}")
    result = st.session_state.get("last_result")
    if result:
        st.markdown("### Session summary")
        a,b,c,d = st.columns(4)
        a.metric("Video duration", f'{result["duration_seconds"]:.1f} sec')
        b.metric("Sampled frames", result["sampled_frames"])
        c.metric("Peak visible count", result["peak_people"])
        d.metric("Average visible count", f'{result["avg_people"]:.1f}')
        timeline = pd.DataFrame(result["timeline"])
        if not timeline.empty:
            st.markdown("### Visible-person detections over time")
            st.line_chart(timeline.set_index("time_seconds")["people_detected"])
            st.markdown("### Movement activity index")
            st.line_chart(timeline.set_index("time_seconds")["movement_index"])
            st.download_button("Download timeline CSV", timeline.to_csv(index=False).encode(),
                               "session_timeline.csv", "text/csv")
        x,y = st.columns(2)
        x.metric("Average movement index", f'{result["avg_movement"]:.2f}')
        y.metric("Audio activity score", result["audio_activity"] if result["audio_activity"] is not None else "Unavailable")
        st.caption("Movement and audio values are technical activity indicators, not psychological or learning measurements.")
        st.markdown("### AI-assisted teaching suggestions")
        for item in result["recommendations"]:
            st.markdown(f"- {item}")
        pdf = make_pdf_report("Session analysis", result)
        st.download_button("Download PDF report", pdf, "classroom_session_report.pdf", "application/pdf")

elif page == "Attendance register":
    st.subheader("Instructor-reviewed attendance register")
    st.write("This register uses roster/check-in data entered or imported by an instructor. Video analytics do not identify students.")
    with st.form("attendance_form"):
        session_label = st.text_input("Session / class label")
        roster_text = st.text_area("Student names or IDs (one per line)", placeholder="STU001\nSTU002\nSTU003")
        present_text = st.text_area("Confirmed present names or IDs (one per line)", placeholder="STU001\nSTU003")
        submitted = st.form_submit_button("Generate register")
    if submitted:
        roster = [x.strip() for x in roster_text.splitlines() if x.strip()]
        present = set(x.strip() for x in present_text.splitlines() if x.strip())
        unknown = present - set(roster)
        rows = [{"Session":session_label, "Student ID / Name":s, "Status":"Present" if s in present else "Not marked present"} for s in roster]
        df = pd.DataFrame(rows)
        st.dataframe(df, use_container_width=True, hide_index=True)
        st.metric("Instructor-confirmed attendance", f"{len(present & set(roster))}/{len(roster)}")
        if unknown:
            st.warning("Entries not found in roster: " + ", ".join(sorted(unknown)))
        st.download_button("Download attendance CSV", df.to_csv(index=False).encode(), "attendance_register.csv", "text/csv")

elif page == "Session history":
    st.subheader("Saved session history")
    sessions = get_sessions()
    if not sessions:
        st.info("No saved sessions.")
    else:
        st.dataframe(pd.DataFrame(sessions), use_container_width=True, hide_index=True)
        ids = [s["id"] for s in sessions]
        selected = st.selectbox("View session ID", ids)
        record = get_session(selected)
        if record:
            st.json(record["result"], expanded=False)
            st.download_button("Download saved session JSON", json.dumps(record["result"], indent=2),
                               f"session_{selected}.json", "application/json")

else:
    st.subheader("About this project")
    st.markdown("""
**Purpose:** provide instructors with local, approximate classroom-session activity summaries.

**Privacy by design**
- No face recognition, face embeddings, emotion recognition or identity inference.
- Temporary anonymous object tracks are used only within the analyzed clip.
- No cloud upload is required by the application.
- Audio processing is optional and limited to aggregate energy; no speech transcription or speaker recognition.
- Uploaded media and database records remain in local project folders until the user deletes them.

**Responsible use**
- Obtain institutional approval and informed participant notice/consent where required.
- Use staged volunteer footage for demonstrations.
- Do not use proxy indicators for grading, discipline, ranking, or high-impact decisions.
- Human instructors must verify attendance independently.
- Camera placement, occlusion, lighting and detector limitations can affect counts.
""")
    st.markdown("### System requirements")
    st.write("Windows 10/11, Python 3.10–3.12, 8 GB RAM minimum (16 GB recommended), webcam/video file, and local storage.")
