# 🏏 CricStats — Cricket Statistics Tracker

AI-powered cricket stats tracker using **Gemma 4:2b** via **llama.cpp**.
Upload scorecard screenshots and the AI automatically extracts player stats —
stored cumulatively per format (T20 / ODI / Test) with a full statistics dashboard.

---

## 📁 Project Structure

```
cricstats/
├── app.py                  ← Flask backend (API + serve frontend)
├── requirements.txt        ← Python dependencies
├── run.sh                  ← Linux/macOS start script
├── run.bat                 ← Windows start script
├── cricstats_db.json       ← Auto-created: your stats database
├── cricstats_settings.json ← Auto-created: saved settings
└── static/
    ├── index.html          ← Main UI
    ├── style.css           ← Stylesheet
    └── app.js              ← Frontend logic
```

---

## 🖼️ Image Requirements by Format

| Format | Images Required | Slots |
|--------|:--------------:|-------|
| **T20**  | 2 | 1× Batting scorecard · 1× Bowling scorecard |
| **ODI**  | 2 | 1× Batting scorecard · 1× Bowling scorecard |
| **Test** | 4 | 1st innings batting · 2nd innings batting · 1st innings bowling · 2nd innings bowling |

---

## ⚡ Quick Start

### Step 1 — Install Python (if not already)

```bash
# macOS (with Homebrew)
brew install python3

# Ubuntu / Debian
sudo apt install python3 python3-pip python3-venv

# Windows — download from https://python.org
```

### Step 2 — Run the App

**Linux / macOS:**
```bash
cd cricstats
chmod +x run.sh
./run.sh
```

**Windows:**
```
Double-click run.bat
```

**Manual (any OS):**
```bash
cd cricstats
python3 -m venv venv

# Linux/macOS
source venv/bin/activate

# Windows
venv\Scripts\activate

pip install -r requirements.txt
python app.py
```

### Step 3 — Open the App

```
http://localhost:5050
```

---

## 🤖 Setting up llama.cpp with Gemma 4:2b (for AI extraction)

The app works in **demo mode** without llama.cpp.
To enable real AI scorecard reading, follow these steps:

### 1. Install llama.cpp

```bash
# Clone and build
git clone https://github.com/ggerganov/llama.cpp
cd llama.cpp
make -j$(nproc)          # Linux/macOS
# OR for GPU (CUDA):
make -j$(nproc) GGML_CUDA=1
```

### 2. Download Gemma 4:2b GGUF (vision-capable)

```bash
# Install huggingface-cli
pip install huggingface_hub

# Download model and multimodal projector
huggingface-cli download google/gemma-3-4b-it-GGUF \
  gemma-3-4b-it-Q4_K_M.gguf \
  mmproj-gemma-3-4b-it-f16.gguf \
  --local-dir ./models/gemma-4-2b
```

> **Alternative:** Download manually from:
> https://huggingface.co/google/gemma-3-4b-it-GGUF

### 3. Start llama.cpp server

```bash
# From inside the llama.cpp directory:
./llama-server \
  -m ./models/gemma-4-2b/gemma-3-4b-it-Q4_K_M.gguf \
  --mmproj ./models/gemma-4-2b/mmproj-gemma-3-4b-it-f16.gguf \
  -c 4096 \
  --port 8080 \
  -ngl 99 \
  --host 0.0.0.0
```

**Flags explained:**
| Flag | Meaning |
|------|---------|
| `-m` | Path to GGUF model file |
| `--mmproj` | Multimodal projector (required for image reading) |
| `-c 4096` | Context window size |
| `--port 8080` | Port to serve on |
| `-ngl 99` | GPU layers (remove if no GPU) |
| `--host 0.0.0.0` | Listen on all interfaces |

### 4. Verify llama.cpp is running

```bash
curl http://localhost:8080/health
# Should return: {"status":"ok"}
```

### 5. Configure in CricStats

- Open the app → **⚙ Settings**
- Set endpoint to: `http://localhost:8080/v1/chat/completions`
- Click **Test Connection**

---

## 📊 Stats Tracked

### Batting
| Stat | Description |
|------|-------------|
| M | Matches played |
| INN | Innings batted |
| NO | Not outs |
| RUNS | Total runs |
| HS | Highest score |
| AVG | Batting average (runs ÷ dismissals) |
| SR | Strike rate (runs per 100 balls) |
| 4s | Total fours |
| 6s | Total sixes |
| 50s | Half-centuries (50–99) |
| 100s | Centuries (100–199) |
| 200s | Double hundreds (200+) — Test only |

### Bowling
| Stat | Description |
|------|-------------|
| SPELLS | Number of bowling spells |
| OVERS | Total overs bowled |
| MDNS | Maiden overs |
| RUNS | Runs conceded |
| WKTS | Total wickets |
| AVG | Bowling average (runs ÷ wickets) |
| ECON | Economy rate (runs per over) |
| SR | Bowling strike rate (balls per wicket) |
| 5W | Five-wicket hauls |
| 10W | Ten-wicket match hauls — Test only |

---

## 🗄️ Data Storage

All stats are stored in **`cricstats_db.json`** in the project folder.
Formats are completely isolated — T20, ODI, and Test stats never mix.

**Export:** Go to Settings → Export JSON to download a backup.

**Database structure:**
```json
{
  "T20": {
    "batting": {
      "Player Name": {
        "name": "Player Name",
        "matches": 5,
        "innings": [
          { "runs": 45, "balls": 32, "fours": 4, "sixes": 2, "out": 1, "inn": 1 }
        ]
      }
    },
    "bowling": { ... }
  },
  "ODI": { ... },
  "Test": { ... }
}
```

---

## 🛠️ API Reference

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Serve the frontend |
| `/api/db` | GET | Get full database |
| `/api/extract` | POST | Send image to llama.cpp, get parsed stats |
| `/api/save` | POST | Save player entries to database |
| `/api/clear` | POST | Clear stats for a format/type |
| `/api/settings` | GET/POST | Read or update llama.cpp URL |

---

## ❓ Troubleshooting

**App won't start:**
- Make sure Python 3.8+ is installed: `python3 --version`
- Make sure port 5050 is free

**AI extraction not working:**
- Verify llama.cpp is running: `curl http://localhost:8080/health`
- Ensure `--mmproj` flag is set (required for image reading)
- The app falls back to demo data automatically if llama.cpp is unreachable

**Stats not saving:**
- Check Flask console for error messages
- Make sure `cricstats_db.json` is writable in the project folder

**Images not loading in AI:**
- Gemma 4:2b requires the multimodal projector (`--mmproj`)
- Use clear, high-resolution screenshots
- PNG or JPEG both work

---

## 📝 License

MIT — free to use, modify, and distribute.
