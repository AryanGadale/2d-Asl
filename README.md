# 2D Sign Assistant - Real-Time English-to-ASL Translator

A real-time English-to-ASL (American Sign Language) 2D kinematic avatar translator. This project takes English text or speech, processes it through a custom NLP pipeline to convert it into ASL Gloss grammar, and animates a 2D avatar to sign the output.

## Features
- **Speech-to-Text & Text-to-Sign:** Type or use the microphone to input English sentences.
- **ASL Gloss Pipeline:** Custom NLP (`js/nlp.js`) that reorders English sentences into ASL grammar (Time -> Subject -> Verb -> WH-Question).
- **2D Kinematic Avatar:** A custom Canvas 2D rig (`js/puppeteer.js`) that takes 58 MediaPipe landmarks and maps them to a 2D "puppet" character.
- **Fingerspelling Fallback:** If a word is not in the database, the avatar transitions to a fingerspelling UI overlay to spell the word letter-by-letter.
- **Playback Controls:** Replay, Stop, and Speed slider (0.5x to 1.6x).

## Technology Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript (Canvas 2D API).
- **Backend:** Python (Custom HTTP Server).
- **Database:** SQLite (`signs_2d.db`).
- **Data Processing:** Python & NumPy (for parsing MediaPipe landmark data).
- **AI/ML:** MediaPipe Holistic (for extracting the 58 landmarks from video data).

---

## 📂 File Structure & Explanation

### Frontend (Web)
- `index.html` - The main UI layout.
- `style.css` - Styling for the dark-mode UI.
- `js/app.js` - Main frontend logic. Connects the UI, fetches the database, and controls playback.
- `js/nlp.js` - The NLP engine. Strips stop words, lemmatizes words (e.g., "going" -> "go"), and reorders to ASL grammar.
- `js/puppeteer.js` - **CURRENTLY IN PROGRESS.** The 2D Canvas rig that draws the avatar.
- `js/avatar2d.js` - The old (deprecated) version of the avatar drawer.
- `calibrator.html` - A visual tool built to help align the PNG images.

### Backend (Python & Database)
- `server.py` - The Python HTTP server. Serves the frontend files and handles API requests (`/api/vocab`, `/api/sign/<word>`).
- `build_2d_db.py` - The script used to build the SQLite database from raw datasets.
- `signs_2d.db` - **The core database.** Contains thousands of ASL words and their corresponding 58-point landmark coordinate arrays.
- `pythonscript.py` - Helper script for processing the raw video data.

### Image Assets (The 2D Avatar)
These are the individual pieces of the character, drawn with transparent backgrounds.
- `head.png` / `head_blink.png`
- `torso.png`
- `arm_left.png` / `arm_right.png`
- `lower_arm_L.png` / `upper_arm_L.png`
- `hand.png` / `L_palm.png`
- `L_thumb.png`, `L_index.png`, `L_middle.png`, `L_ring.png`, `L_pinky.png`

---

## 📥 Datasets & Model Data (CRITICAL FOR BACKEND)

Because GitHub has a strict file size limit of 100MB, the massive `.npz`, `.json`, and `.db` files are **excluded from this repository** via `.gitignore`. 

To run the Python server and build the database locally, you **must download** the dataset from Kaggle:
🔗 **[MuteMotion Dataset on Kaggle](https://www.kaggle.com/datasets/abd0kamel/mutemotion-output)**

Once downloaded, place these files in the root directory (`2d start`):

1. **`WLASL_parsed_data.json`**: Contains the metadata for the WLASL dataset (gloss, video path, frame start/end, and data split).
2. **`landmarks_V2.npz`**: The NumPy archive containing the MediaPipe landmark data. **We are using V2** because it provides a clean, pre-filtered set of landmarks that aligns perfectly with the 58-point mapping in our frontend code. 
    *(Note: `landmarks_V3.npz` is available on Kaggle and contains all 553 landmarks, but would require modifying `build_2d_db.py` to filter down to the 58 points).*
3. **`signs_2d.db`**: The pre-built SQLite database. If you don't have this, you can generate it by running `python build_2d_db.py` after downloading the JSON and NPZ files.

---

## 🚀 How to Run the Project

1. Make sure you have Python installed.
2. Open a terminal in the root directory (`2d start`).
3. Start the server:
   ```bash
   python server.py
