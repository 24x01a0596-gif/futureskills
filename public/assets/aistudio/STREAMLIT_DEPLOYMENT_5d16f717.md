# Streamlit Community Cloud deployment

## Repository layout
Keep `app.py`, `requirements.txt`, `packages.txt`, `.streamlit/`, and `core/`
directly at the repository root. Do not put them inside an extra nested folder.

## Deploy
1. Extract this ZIP.
2. Create or open your GitHub repository.
3. Upload the *contents* of this folder (not the ZIP file itself).
4. In Streamlit Community Cloud, create an app using branch `main` and main file `app.py`.
5. In Advanced settings, choose Python 3.11.
6. Deploy and inspect Manage app → Logs if the build reports an error.

## Notes
- `opencv-python-headless` is used for Linux hosting.
- `packages.txt` asks Community Cloud to install `ffmpeg`; audio-energy analysis is optional
  and returns "Unavailable" if ffmpeg/audio is unavailable.
- The first five minutes of audio are used for the aggregate energy estimate.
- Community Cloud's local filesystem is ephemeral. SQLite records and uploaded videos may
  disappear when the app is restarted or redeployed. Do not treat this cloud demo as
  permanent storage.
- Use short, permission-cleared demonstration clips. The app does not identify students.
