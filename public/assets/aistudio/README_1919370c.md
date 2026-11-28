# Multimodal Attendance & Engagement Agent

**FutureSkills certification project | Windows | Python | Local-first**

A classroom session analytics application with video person-count estimation, temporary anonymous tracking, movement activity indicators, optional aggregate audio-energy analysis, instructor-reviewed attendance, AI-assisted rule-based suggestions, session history and PDF/CSV reports.

## Run on Windows
Recommended: Python 3.11 (64-bit).

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
streamlit run app.py
```
Open `http://localhost:8501` in your browser.

If PowerShell blocks activation:
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

## Run tests
```powershell
pytest -q
```

## Main features
- Local video upload and processing.
- OpenCV HOG person detector (works without external model weights).
- Temporary centroid tracking; track IDs do not represent people.
- Sampled visible-person count timeline.
- Frame-difference movement indicator.
- Optional aggregate audio RMS-energy feature using ffmpeg + NumPy (first five minutes).
- Instructor-entered attendance register.
- Explainable teaching suggestions.
- SQLite session history.
- CSV timeline and PDF summary exports.

## Project structure
```text
app.py
core/
  detector.py
  tracker.py
  video.py
  audio.py
  insights.py
  db.py
  reports.py
tests/
docs/PROJECT_DOCUMENTATION.md
models/README.md
data/uploads/
data/reports/
requirements.txt
```

## Privacy and responsible use
This project intentionally does not perform facial recognition, face matching, emotion recognition, speaker identification or automated student identity inference. Attendance is instructor-reviewed. Movement and audio energy are not reliable measures of attention, participation, understanding or learning. Obtain appropriate institutional approval and participant notice/consent before processing recordings. Use staged volunteer footage for demos. Do not use proxy indicators for grading, discipline, ranking or high-impact decisions.

## GitHub publishing
1. Create a new empty GitHub repository.
2. Open this folder in VS Code.
3. Run `git init`
4. Run `git add .`
5. Run `git commit -m "Initial complete project"`
6. Add your repository URL with `git remote add origin YOUR_REPOSITORY_URL`
7. Run `git branch -M main`
8. Run `git push -u origin main`

Do not upload classroom recordings, database files, private participant data or unlicensed model weights.


## Streamlit Community Cloud
See [STREAMLIT_DEPLOYMENT.md](STREAMLIT_DEPLOYMENT.md) for the exact GitHub repository layout and deployment steps.
