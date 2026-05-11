"""
CricStats - Cricket Statistics Tracker
Flask backend with llama.cpp / Gemma 4:2b integration
"""

import os
import json
import base64
import requests
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app)

DB_FILE = "cricstats_db.json"
LLAMA_URL = os.environ.get("LLAMA_URL", "http://localhost:8080/v1/chat/completions")

# ─────────────────────────────────────────────
# DATABASE HELPERS
# ─────────────────────────────────────────────
def load_db():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, "r") as f:
            return json.load(f)
    return {
        "T20":  {"batting": {}, "bowling": {}},
        "ODI":  {"batting": {}, "bowling": {}},
        "Test": {"batting": {}, "bowling": {}},
    }

def save_db(db):
    with open(DB_FILE, "w") as f:
        json.dump(db, f, indent=2)

# ─────────────────────────────────────────────
# ROUTES — static files
# ─────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory("static", "index.html")

# ─────────────────────────────────────────────
# ROUTES — AI extraction
# ─────────────────────────────────────────────
@app.route("/api/extract", methods=["POST"])
def extract():
    """
    Receive a base64 image + metadata, send to llama.cpp, return parsed JSON.
    Body: { image_b64, mime_type, innings_type ("batting"|"bowling"), innings_num, llama_url? }
    """
    data = request.json
    if not data or "image_b64" not in data:
        return jsonify({"error": "No image provided"}), 400

    image_b64  = data["image_b64"]
    mime_type  = data.get("mime_type", "image/jpeg")
    inn_type   = data.get("innings_type", "batting")   # "batting" or "bowling"
    inn_num    = data.get("innings_num", 1)
    llama_url  = data.get("llama_url", LLAMA_URL)

    if inn_type == "batting":
        prompt = f"""You are a cricket scorecard reader. Extract batting statistics from this scorecard image.
Return ONLY valid JSON with absolutely no markdown, no extra text, no code fences.

Expected format:
{{"team":"team name","innings":{inn_num},"type":"batting","players":[{{"name":"player name","runs":0,"balls":0,"fours":0,"sixes":0,"out":1}}]}}

Rules:
- out: 1 if dismissed, 0 if not out / still batting
- Include every batsman row visible in the image
- Raw JSON only — no explanation"""
    else:
        prompt = f"""You are a cricket scorecard reader. Extract bowling statistics from this scorecard image.
Return ONLY valid JSON with absolutely no markdown, no extra text, no code fences.

Expected format:
{{"team":"team name","innings":{inn_num},"type":"bowling","players":[{{"name":"player name","overs":0.0,"runs_conceded":0,"wickets":0,"maidens":0}}]}}

Rules:
- Include every bowler row visible in the image
- Raw JSON only — no explanation"""

    payload = {
        "model": "gemma-4",
        "max_tokens": 2000,
        "messages": [{
            "role": "user",
            "content": [
                {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{image_b64}"}},
                {"type": "text", "text": prompt}
            ]
        }]
    }

    try:
        resp = requests.post(llama_url, json=payload, timeout=180)
        resp.raise_for_status()
        raw = resp.json()["choices"][0]["message"]["content"]

        # strip markdown fences if model adds them
        clean = raw.strip()
        if clean.startswith("```"):
            clean = clean.split("```")[1]
            if clean.startswith("json"):
                clean = clean[4:]

        parsed = json.loads(clean.strip())
        return jsonify({"ok": True, "data": parsed})

    except requests.exceptions.ConnectionError:
        return jsonify({"ok": False, "error": "Cannot connect to llama.cpp. Is it running?"}), 503
    except json.JSONDecodeError as e:
        return jsonify({"ok": False, "error": f"AI returned invalid JSON: {str(e)}", "raw": raw[:500]}), 422
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ─────────────────────────────────────────────
# ROUTES — database CRUD
# ─────────────────────────────────────────────
@app.route("/api/db", methods=["GET"])
def get_db():
    return jsonify(load_db())

@app.route("/api/save", methods=["POST"])
def save_entry():
    """
    Save extracted or manual entry.
    Body: { format, type ("batting"|"bowling"), players: [...], innings_num }
    """
    data = request.json
    fmt      = data.get("format")
    typ      = data.get("type")
    players  = data.get("players", [])
    inn_num  = data.get("innings_num", 1)

    if fmt not in ("T20", "ODI", "Test") or typ not in ("batting", "bowling"):
        return jsonify({"error": "Invalid format or type"}), 400

    db = load_db()

    for p in players:
        name = p.get("name", "").strip()
        if not name:
            continue

        if typ == "batting":
            if name not in db[fmt]["batting"]:
                db[fmt]["batting"][name] = {"name": name, "innings": [], "matches": 0}
            db[fmt]["batting"][name]["innings"].append({
                "runs":  p.get("runs", 0),
                "balls": p.get("balls", 0),
                "fours": p.get("fours", 0),
                "sixes": p.get("sixes", 0),
                "out":   p.get("out", 1),
                "inn":   inn_num,
            })
            db[fmt]["batting"][name]["matches"] += 1

        else:  # bowling
            if name not in db[fmt]["bowling"]:
                db[fmt]["bowling"][name] = {"name": name, "spells": [], "matches": 0}
            db[fmt]["bowling"][name]["spells"].append({
                "overs":   p.get("overs", 0),
                "runs":    p.get("runs_conceded", 0),
                "wickets": p.get("wickets", 0),
                "maidens": p.get("maidens", 0),
                "inn":     inn_num,
            })
            db[fmt]["bowling"][name]["matches"] += 1

    save_db(db)
    return jsonify({"ok": True, "saved": len(players)})


@app.route("/api/clear", methods=["POST"])
def clear_stats():
    data = request.json
    fmt = data.get("format")
    typ = data.get("type")

    if fmt not in ("T20", "ODI", "Test") or typ not in ("batting", "bowling", "all"):
        return jsonify({"error": "Invalid params"}), 400

    db = load_db()
    if typ == "all":
        db[fmt] = {"batting": {}, "bowling": {}}
    else:
        db[fmt][typ] = {}
    save_db(db)
    return jsonify({"ok": True})


@app.route("/api/settings", methods=["GET", "POST"])
def settings():
    settings_file = "cricstats_settings.json"
    if request.method == "GET":
        if os.path.exists(settings_file):
            with open(settings_file) as f:
                return jsonify(json.load(f))
        return jsonify({"llama_url": LLAMA_URL})
    else:
        s = request.json
        with open(settings_file, "w") as f:
            json.dump(s, f)
        return jsonify({"ok": True})


if __name__ == "__main__":
    os.makedirs("static", exist_ok=True)
    print("\n🏏  CricStats server starting...")
    print(f"   Open: http://localhost:5050\n")
    app.run(host="0.0.0.0", port=5050, debug=True)
