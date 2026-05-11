/* ══════════════════════════════════════════════
   CricStats — app.js
   All frontend logic: routing, upload, extract,
   dashboard, manual entry, settings
══════════════════════════════════════════════ */

"use strict";

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const API = "";   // same origin — Flask serves both

const SLOT_DEFS = {
  T20: [
    { key: "bat",   label: "Batting Scorecard",       sub: "Upload batting stats image",           type: "batting",  inn: 1 },
    { key: "bowl",  label: "Bowling Scorecard",        sub: "Upload bowling stats image",           type: "bowling",  inn: 1 },
  ],
  ODI: [
    { key: "bat",   label: "Batting Scorecard",       sub: "Upload batting stats image",           type: "batting",  inn: 1 },
    { key: "bowl",  label: "Bowling Scorecard",        sub: "Upload bowling stats image",           type: "bowling",  inn: 1 },
  ],
  Test: [
    { key: "bat1",  label: "1st Innings — Batting",   sub: "Batting scorecard, first innings",     type: "batting",  inn: 1 },
    { key: "bat2",  label: "2nd Innings — Batting",   sub: "Batting scorecard, second innings",    type: "batting",  inn: 2 },
    { key: "bowl1", label: "1st Innings — Bowling",   sub: "Bowling scorecard, first innings",     type: "bowling",  inn: 1 },
    { key: "bowl2", label: "2nd Innings — Bowling",   sub: "Bowling scorecard, second innings",    type: "bowling",  inn: 2 },
  ],
};

// ─────────────────────────────────────────────
// STATE
// ─────────────────────────────────────────────
let dashFmt      = "T20";
let uploadFmt    = null;
let manualFmt    = null;
let manualTab    = "batting";

// slotImages[key] = { b64, mime }
const slotImages = {};
// allExtracted[key] = { team, innings, type, players[] }
const allExtracted = {};

// ─────────────────────────────────────────────
// PAGE NAVIGATION
// ─────────────────────────────────────────────
function showPage(p) {
  ["dashboard", "upload", "manual", "settings"].forEach(x => {
    document.getElementById("page-" + x).style.display = x === p ? "block" : "none";
    const nb = document.getElementById("nav-" + x);
    if (nb) nb.classList.toggle("active", x === p);
  });
  if (p === "dashboard") loadAndRenderDashboard();
  if (p === "settings")  loadSettings();
}

// ─────────────────────────────────────────────
// DASHBOARD
// ─────────────────────────────────────────────
function switchDashFmt(f, el) {
  dashFmt = f;
  document.querySelectorAll("#dash-fmt-pills .fmt-pill").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  loadAndRenderDashboard();
}

async function loadAndRenderDashboard() {
  const cont = document.getElementById("dash-content");
  cont.innerHTML = `<div class="statusbar show loading"><div class="spin"></div> Loading stats…</div>`;
  try {
    const db = await apiFetch("/api/db");
    renderDashboard(db);
  } catch (e) {
    cont.innerHTML = `<div class="statusbar show error">❌ Could not load database: ${e.message}</div>`;
  }
}

function renderDashboard(db) {
  const fmt     = dashFmt;
  const fmtData = db[fmt] || { batting: {}, bowling: {} };
  const fmtCol  = fmt === "T20" ? "var(--gold)" : fmt === "ODI" ? "var(--accent)" : "var(--blue)";
  const cont    = document.getElementById("dash-content");

  const batters = Object.values(fmtData.batting || {}).map(calcBat).sort((a, b) => b.runs - a.runs);
  const bowlers = Object.values(fmtData.bowling || {}).map(calcBowl).sort((a, b) => b.wickets - a.wickets);

  if (!batters.length && !bowlers.length) {
    cont.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📊</div>
        <p class="empty-title">No ${fmt} stats recorded yet</p>
        <p class="empty-sub">Upload a match scorecard or use manual entry to start building player profiles.</p>
        <br>
        <button class="btn btn-primary" onclick="showPage('upload')" style="margin:0 auto">+ Upload Match</button>
      </div>`;
    return;
  }

  const totRuns = batters.reduce((s, b) => s + b.runs, 0);
  const totWkts = bowlers.reduce((s, b) => s + b.wickets, 0);
  const topBat  = batters[0];
  const topBowl = bowlers[0];

  let html = `<div class="stat-grid">
    <div class="stat-card"><div class="stat-val" style="color:${fmtCol}">${batters.length}</div><div class="stat-lbl">Batters Tracked</div></div>
    <div class="stat-card"><div class="stat-val" style="color:${fmtCol}">${totRuns.toLocaleString()}</div><div class="stat-lbl">Total Runs</div></div>
    <div class="stat-card"><div class="stat-val" style="color:${fmtCol}">${bowlers.length}</div><div class="stat-lbl">Bowlers Tracked</div></div>
    <div class="stat-card"><div class="stat-val" style="color:${fmtCol}">${totWkts}</div><div class="stat-lbl">Total Wickets</div></div>
    ${topBat  ? `<div class="stat-card"><div class="stat-val" style="font-size:20px;color:${fmtCol}">${topBat.name}</div><div class="stat-lbl">Top Scorer</div><div class="stat-sub">${topBat.runs} runs · avg ${topBat.avg}</div></div>` : ""}
    ${topBowl ? `<div class="stat-card"><div class="stat-val" style="font-size:20px;color:${fmtCol}">${topBowl.name}</div><div class="stat-lbl">Top Wicket-taker</div><div class="stat-sub">${topBowl.wickets}W · econ ${topBowl.economy}</div></div>` : ""}
  </div>`;

  // ── BATTING TABLE ──
  if (batters.length) {
    const isTest = fmt === "Test";
    html += `
    <div class="card mb20">
      <div class="card-head">
        <span class="card-title">🏏 Batting — <span style="color:${fmtCol}">${fmt}</span></span>
        <button class="btn btn-sm btn-danger-outline ml-auto" onclick="clearStats('batting')">Clear</button>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr>
          <th>#</th><th>Player</th><th>M</th><th>INN</th><th>NO</th>
          <th>RUNS</th><th>HS</th><th>AVG</th><th>SR</th>
          <th>4s</th><th>6s</th><th>50s</th><th>100s</th>
          ${isTest ? "<th>200s</th>" : ""}
        </tr></thead>
        <tbody>
          ${batters.map((b, i) => `<tr>
            <td class="td-rank ${i === 0 ? "td-rank-1" : i === 1 ? "td-rank-2" : i === 2 ? "td-rank-3" : ""}">${i + 1}</td>
            <td><span class="player-link" onclick="showPlayerCard('${b.name.replace(/'/g,"\\'")}', '${fmt}')">${b.name}</span>${b.hundreds > 0 ? `<span class="badge b-100">💯×${b.hundreds}</span>` : ""}${b.fifties > 0 ? `<span class="badge b-50">50×${b.fifties}</span>` : ""}</td>
            <td class="td-muted">${b.matches}</td>
            <td class="td-muted">${b.inns}</td>
            <td class="td-muted">${b.notOut}</td>
            <td class="td-hi">${b.runs}</td>
            <td class="td-muted">${b.hs}</td>
            <td>${b.avg}</td>
            <td>${b.sr}</td>
            <td>${b.fours}</td>
            <td class="td-gold">${b.sixes}</td>
            <td>${b.fifties}</td>
            <td class="td-gold">${b.hundreds}</td>
            ${isTest ? `<td class="td-gold">${b.dbl}</td>` : ""}
          </tr>`).join("")}
        </tbody>
      </table></div>
    </div>`;
  }

  // ── BOWLING TABLE ──
  if (bowlers.length) {
    const isTest = fmt === "Test";
    html += `
    <div class="card mb20">
      <div class="card-head">
        <span class="card-title">🎳 Bowling — <span style="color:${fmtCol}">${fmt}</span></span>
        <button class="btn btn-sm btn-danger-outline ml-auto" onclick="clearStats('bowling')">Clear</button>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr>
          <th>#</th><th>Player</th><th>SPELLS</th><th>OVERS</th><th>MDNS</th>
          <th>RUNS</th><th>WKTS</th><th>AVG</th><th>ECON</th><th>SR</th>
          <th>5W</th>${isTest ? "<th>10W</th>" : ""}
        </tr></thead>
        <tbody>
          ${bowlers.map((b, i) => `<tr>
            <td class="td-rank ${i === 0 ? "td-rank-1" : i === 1 ? "td-rank-2" : i === 2 ? "td-rank-3" : ""}">${i + 1}</td>
            <td><span class="player-link" onclick="showPlayerCard('${b.name.replace(/'/g,"\\'")}', '${fmt}')">${b.name}</span>${b.fiveW > 0 ? `<span class="badge b-5w">5W×${b.fiveW}</span>` : ""}</td>
            <td class="td-muted">${b.spells}</td>
            <td class="td-muted">${b.overs}</td>
            <td class="td-muted">${b.maidens}</td>
            <td class="td-muted">${b.runs}</td>
            <td class="td-hi">${b.wickets}</td>
            <td>${b.avg}</td>
            <td style="color:${econColor(b.economy)}">${b.economy}</td>
            <td>${b.sr}</td>
            <td class="td-red">${b.fiveW}</td>
            ${isTest ? `<td class="td-gold">${b.tenW}</td>` : ""}
          </tr>`).join("")}
        </tbody>
      </table></div>
    </div>`;
  }

  cont.innerHTML = html;
}

function econColor(e) {
  const v = parseFloat(e);
  if (isNaN(v)) return "var(--text2)";
  if (v < 6)  return "var(--accent)";
  if (v < 9)  return "var(--text)";
  if (v < 12) return "var(--gold)";
  return "var(--red)";
}

async function clearStats(type) {
  if (!confirm(`Clear all ${dashFmt} ${type} stats? This cannot be undone.`)) return;
  try {
    await apiFetch("/api/clear", "POST", { format: dashFmt, type });
    loadAndRenderDashboard();
  } catch (e) {
    alert("Error: " + e.message);
  }
}

// ─────────────────────────────────────────────
// STAT CALCULATIONS
// ─────────────────────────────────────────────
function calcBat(player) {
  const inns    = player.innings || [];
  const runs    = inns.reduce((s, i) => s + i.runs,  0);
  const balls   = inns.reduce((s, i) => s + i.balls, 0);
  const fours   = inns.reduce((s, i) => s + i.fours, 0);
  const sixes   = inns.reduce((s, i) => s + i.sixes, 0);
  const outs    = inns.reduce((s, i) => s + (i.out || 0), 0);
  const notOut  = inns.length - outs;
  const fifties = inns.filter(i => i.runs >= 50 && i.runs < 100).length;
  const hundreds= inns.filter(i => i.runs >= 100 && i.runs < 200).length;
  const dbl     = inns.filter(i => i.runs >= 200).length;
  const hs      = inns.length ? Math.max(...inns.map(i => i.runs)) : 0;
  const avg     = outs > 0 ? (runs / outs).toFixed(2) : (runs > 0 ? runs.toFixed(2) : "-");
  const sr      = balls > 0 ? ((runs / balls) * 100).toFixed(1) : "0.0";
  return { name: player.name, matches: player.matches || inns.length, inns: inns.length, notOut, runs, hs, avg, sr, fours, sixes, fifties, hundreds, dbl };
}

function calcBowl(player) {
  const sp      = player.spells || [];
  const overs   = sp.reduce((s, x) => s + x.overs,   0);
  const runs    = sp.reduce((s, x) => s + x.runs,     0);
  const wickets = sp.reduce((s, x) => s + x.wickets,  0);
  const maidens = sp.reduce((s, x) => s + x.maidens,  0);
  const fiveW   = sp.filter(x => x.wickets >= 5).length;
  const tenW    = sp.filter(x => x.wickets >= 10).length;
  const balls   = Math.round(overs * 6);
  const economy = overs   > 0 ? (runs / overs).toFixed(2)   : "0.00";
  const avg     = wickets > 0 ? (runs / wickets).toFixed(2)  : "-";
  const sr      = wickets > 0 ? (balls / wickets).toFixed(1) : "-";
  return { name: player.name, spells: sp.length, overs: overs.toFixed(1), runs, wickets, maidens, economy, avg, sr, fiveW, tenW };
}

// ─────────────────────────────────────────────
// UPLOAD — FORMAT SELECTION
// ─────────────────────────────────────────────
function selectUploadFmt(f, el) {
  uploadFmt = f;
  document.querySelectorAll("#upload-fmt-pills .fmt-pill").forEach(b => b.classList.remove("active"));
  el.classList.add("active");

  const hints = {
    T20:  "T20 requires <strong>2 images</strong>: one batting scorecard + one bowling scorecard.",
    ODI:  "ODI requires <strong>2 images</strong>: one batting scorecard + one bowling scorecard.",
    Test: "Test match requires <strong>4 images</strong>: 1st &amp; 2nd innings batting + 1st &amp; 2nd innings bowling.",
  };
  document.getElementById("fmt-hint").innerHTML = hints[f];

  // clear state for new format
  Object.keys(slotImages).forEach(k => delete slotImages[k]);
  Object.keys(allExtracted).forEach(k => delete allExtracted[k]);

  renderSlots();
  document.getElementById("process-card").style.display = "block";
  document.getElementById("extracted-results").innerHTML = "";
  document.getElementById("save-btn").style.display = "none";
  setStatus("extract-status", "", "");
}

// ─────────────────────────────────────────────
// UPLOAD — SLOT RENDERING
// ─────────────────────────────────────────────
function renderSlots() {
  if (!uploadFmt) return;
  const defs  = SLOT_DEFS[uploadFmt];
  const done  = defs.filter(d => slotImages[d.key]).length;
  document.getElementById("slots-prog").textContent = `${done} / ${defs.length} images uploaded`;

  const body = document.getElementById("slots-body");
  body.innerHTML = `<div class="slot-grid">${defs.map((def, i) => buildSlotHTML(def, i)).join("")}</div>`;
}

function buildSlotHTML(def, idx) {
  const img    = slotImages[def.key];
  const isReady = !!img;
  const typeBadge = def.type === "batting"
    ? `<span class="inn-badge inn-bat">BAT</span>`
    : `<span class="inn-badge inn-bowl">BOWL</span>`;
  const innLabel = def.inn === 2 ? " · 2nd Inn" : def.inn === 1 && SLOT_DEFS[uploadFmt].length > 2 ? " · 1st Inn" : "";

  return `
    <div class="slot ${isReady ? "ready" : ""}" id="slot-${def.key}">
      <div class="slot-head">
        <div class="slot-num">${idx + 1}</div>
        <div style="flex:1;min-width:0">
          <div class="slot-label">${def.label}</div>
          <div class="slot-sublabel">${def.sub}</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
          ${typeBadge}
          <div class="slot-tick">✓</div>
        </div>
      </div>
      <div class="slot-body">
        ${isReady
          ? `<div class="thumb-wrap">
               <img src="${img.b64}" class="thumb" alt="Scorecard">
               <button class="thumb-remove" onclick="removeSlot('${def.key}')">✕</button>
             </div>`
          : `<div class="drop-zone" id="dz-${def.key}"
                ondragover="dzDrag(event,'${def.key}')"
                ondragleave="dzLeave('${def.key}')"
                ondrop="dzDrop(event,'${def.key}')">
               <input type="file" accept="image/*" onchange="handleSlotFile(this.files[0],'${def.key}')">
               <div class="drop-icon">📷</div>
               <div class="drop-title">Drop image or click to browse</div>
               <div class="drop-sub">PNG / JPG — cricket scorecard screenshot</div>
             </div>`
        }
        <div id="slot-status-${def.key}" class="slot-status"></div>
        <div id="slot-preview-${def.key}"></div>
      </div>
    </div>`;
}

function dzDrag(e, key)  { e.preventDefault(); document.getElementById("dz-" + key)?.classList.add("drag"); }
function dzLeave(key)    { document.getElementById("dz-" + key)?.classList.remove("drag"); }
function dzDrop(e, key)  { e.preventDefault(); handleSlotFile(e.dataTransfer.files[0], key); }

function handleSlotFile(file, key) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const dataUrl = ev.target.result;
    const mime    = dataUrl.split(";")[0].split(":")[1];
    const b64     = dataUrl.split(",")[1];
    slotImages[key] = { b64: dataUrl, mime, raw: b64 };
    renderSlots();
    // re-attach any existing extraction previews
    Object.keys(allExtracted).forEach(k => {
      const def = SLOT_DEFS[uploadFmt]?.find(d => d.key === k);
      if (def) renderSlotPreview(k, allExtracted[k], def);
    });
  };
  reader.readAsDataURL(file);
}

function removeSlot(key) {
  delete slotImages[key];
  delete allExtracted[key];
  renderSlots();
  checkSaveBtn();
}

function resetUpload() {
  Object.keys(slotImages).forEach(k => delete slotImages[k]);
  Object.keys(allExtracted).forEach(k => delete allExtracted[k]);
  uploadFmt = null;
  document.querySelectorAll("#upload-fmt-pills .fmt-pill").forEach(b => b.classList.remove("active"));
  document.getElementById("fmt-hint").textContent = "Select a format to see required image slots.";
  document.getElementById("slots-body").innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">📋</div>
      <p class="empty-title">Choose a format above</p>
      <p class="empty-sub">Image upload slots will appear here.</p>
    </div>`;
  document.getElementById("process-card").style.display = "none";
  document.getElementById("slots-prog").textContent = "Select a format first";
  setStatus("extract-status", "", "");
}

// ─────────────────────────────────────────────
// UPLOAD — AI EXTRACTION
// ─────────────────────────────────────────────
async function extractAll() {
  if (!uploadFmt) return setStatus("extract-status", "Please select a format first.", "error");

  const defs    = SLOT_DEFS[uploadFmt];
  const missing = defs.filter(d => !slotImages[d.key]).map(d => d.label);
  if (missing.length) {
    return setStatus("extract-status", `Please upload all required images first. Missing: ${missing.join(", ")}.`, "error");
  }

  const btn = document.getElementById("extract-btn");
  btn.disabled = true;
  setStatus("extract-status", `Extracting stats from ${defs.length} images via Gemma 4:2b…`, "loading");

  let allOk = true;
  for (const def of defs) {
    const ok = await extractSlot(def);
    if (!ok) allOk = false;
  }

  btn.disabled = false;

  if (allOk) {
    setStatus("extract-status", `All ${defs.length} images extracted successfully! Review below, then save.`, "success");
    document.getElementById("save-btn").style.display = "inline-flex";
  } else {
    setStatus("extract-status", "Some images could not be extracted. Check slot errors below. You can still save successfully extracted ones.", "error");
    checkSaveBtn();
  }
}

async function extractSlot(def) {
  const key = def.key;
  const img = slotImages[key];
  if (!img) return false;

  setSlotStatus(key, "Sending to llama.cpp…", "loading");

  // load llama URL from settings
  const llamaUrl = await getLlamaUrl();

  try {
    const resp = await apiFetch("/api/extract", "POST", {
      image_b64:    img.raw,
      mime_type:    img.mime,
      innings_type: def.type,
      innings_num:  def.inn,
      llama_url:    llamaUrl,
    });

    if (!resp.ok) throw new Error(resp.error || "Extraction failed");

    allExtracted[key] = resp.data;
    const pCount = resp.data.players?.length || 0;
    setSlotStatus(key, `✓ Extracted ${pCount} player${pCount !== 1 ? "s" : ""}`, "success");
    renderSlotPreview(key, resp.data, def);
    return true;

  } catch (e) {
    // if llama not reachable, load demo data so user can still test the app
    if (e.message.includes("Cannot connect") || e.message.includes("503")) {
      const demo = getDemoData(def);
      allExtracted[key] = demo;
      setSlotStatus(key, `⚡ Demo mode (llama.cpp offline) — ${demo.players.length} players loaded`, "success");
      renderSlotPreview(key, demo, def);
      return true;
    }
    setSlotStatus(key, "Error: " + e.message, "error");
    return false;
  }
}

function setSlotStatus(key, msg, type) {
  const el = document.getElementById("slot-status-" + key);
  if (!el) return;
  el.className = "slot-status show " + type;
  const icon = type === "loading" ? '<div class="spin"></div>' : type === "success" ? "✓" : "✗";
  el.innerHTML = `${icon} ${msg}`;
}

function renderSlotPreview(key, data, def) {
  const el = document.getElementById("slot-preview-" + key);
  if (!el || !data?.players?.length) return;
  const isBat = def.type === "batting";

  el.innerHTML = `
    <div class="ext-card" style="margin-top:10px">
      <div class="ext-head">
        <span class="ext-title">${data.team || "Team"}</span>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="fmt-tag ${uploadFmt}">${uploadFmt}</span>
          <span class="inn-badge ${isBat ? "inn-bat" : "inn-bowl"}">${isBat ? "BAT" : "BOWL"} · Inn ${data.innings || def.inn}</span>
        </div>
      </div>
      <div class="tbl-wrap"><table>
        <thead><tr>
          <th style="text-align:left">Player</th>
          ${isBat
            ? "<th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th>"
            : "<th>O</th><th>R</th><th>W</th><th>M</th><th>ECO</th>"}
        </tr></thead>
        <tbody>
          ${(data.players || []).map(p => `<tr>
            <td style="text-align:left;font-size:13px">${p.name}</td>
            ${isBat
              ? `<td style="color:${p.runs >= 50 ? "var(--accent)" : "var(--text)"};font-weight:${p.runs >= 50 ? 700 : 400}">${p.runs}</td>
                 <td class="td-muted">${p.balls}</td>
                 <td>${p.fours}</td>
                 <td class="td-gold">${p.sixes}</td>
                 <td class="td-muted">${p.balls > 0 ? ((p.runs / p.balls) * 100).toFixed(1) : "-"}</td>`
              : `<td class="td-muted">${p.overs}</td>
                 <td class="td-muted">${p.runs_conceded}</td>
                 <td class="td-hi">${p.wickets}</td>
                 <td class="td-muted">${p.maidens}</td>
                 <td class="td-muted">${p.overs > 0 ? (p.runs_conceded / p.overs).toFixed(2) : "-"}</td>`}
          </tr>`).join("")}
        </tbody>
      </table></div>
    </div>`;
}

function checkSaveBtn() {
  if (!uploadFmt) return;
  const any = Object.keys(allExtracted).length > 0;
  document.getElementById("save-btn").style.display = any ? "inline-flex" : "none";
}

async function saveAll() {
  if (!uploadFmt) return;
  const defs = SLOT_DEFS[uploadFmt];
  let total  = 0;
  let errors = [];

  for (const def of defs) {
    const data = allExtracted[def.key];
    if (!data?.players?.length) continue;
    try {
      const resp = await apiFetch("/api/save", "POST", {
        format:      uploadFmt,
        type:        def.type,
        players:     data.players,
        innings_num: data.innings || def.inn,
      });
      total += resp.saved || 0;
    } catch (e) {
      errors.push(def.label + ": " + e.message);
    }
  }

  if (errors.length) {
    setStatus("extract-status", "Partially saved. Errors: " + errors.join("; "), "error");
  } else {
    setStatus("extract-status", `✅ Saved ${total} player entries to ${uploadFmt} database!`, "success");
    document.getElementById("save-btn").style.display = "none";
    // clear for next upload
    Object.keys(slotImages).forEach(k => delete slotImages[k]);
    Object.keys(allExtracted).forEach(k => delete allExtracted[k]);
    setTimeout(() => renderSlots(), 400);
  }
}

// ─────────────────────────────────────────────
// MANUAL ENTRY
// ─────────────────────────────────────────────
function selectManualFmt(f, el) {
  manualFmt = f;
  document.querySelectorAll("#manual-fmt-pills .fmt-pill").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  const isTest = f === "Test";
  document.getElementById("fld-bat-inn").style.display  = isTest ? "block" : "none";
  document.getElementById("fld-bowl-inn").style.display = isTest ? "block" : "none";
}

function switchManualTab(tab, el) {
  manualTab = tab;
  document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
  el.classList.add("active");
  document.getElementById("manual-bat-form").style.display  = tab === "batting" ? "block" : "none";
  document.getElementById("manual-bowl-form").style.display = tab === "bowling" ? "block" : "none";
}

async function addManualBat() {
  if (!manualFmt) return showManualStatus("Please select a format first.", "error");
  const name = document.getElementById("mb-name").value.trim();
  if (!name)   return showManualStatus("Player name is required.", "error");

  const player = {
    name,
    runs:  parseInt(document.getElementById("mb-runs").value)  || 0,
    balls: parseInt(document.getElementById("mb-balls").value) || 0,
    fours: parseInt(document.getElementById("mb-fours").value) || 0,
    sixes: parseInt(document.getElementById("mb-sixes").value) || 0,
    out:   parseInt(document.getElementById("mb-out").value)   || 1,
  };
  const inn = manualFmt === "Test" ? parseInt(document.getElementById("mb-inn").value) || 1 : 1;

  try {
    const resp = await apiFetch("/api/save", "POST", { format: manualFmt, type: "batting", players: [player], innings_num: inn });
    showManualStatus(`✅ Added: ${name} — ${player.runs} runs off ${player.balls} balls (${manualFmt})`, "success");
    ["mb-runs","mb-balls","mb-fours","mb-sixes"].forEach(id => document.getElementById(id).value = "0");
    document.getElementById("mb-name").value = "";
  } catch (e) {
    showManualStatus("Error: " + e.message, "error");
  }
}

async function addManualBowl() {
  if (!manualFmt) return showManualStatus("Please select a format first.", "error");
  const name = document.getElementById("mw-name").value.trim();
  if (!name)   return showManualStatus("Player name is required.", "error");

  const player = {
    name,
    overs:        parseFloat(document.getElementById("mw-overs").value)   || 0,
    runs_conceded: parseInt(document.getElementById("mw-runs").value)     || 0,
    wickets:       parseInt(document.getElementById("mw-wkts").value)     || 0,
    maidens:       parseInt(document.getElementById("mw-maidens").value)  || 0,
  };
  const inn = manualFmt === "Test" ? parseInt(document.getElementById("mw-inn").value) || 1 : 1;

  try {
    await apiFetch("/api/save", "POST", { format: manualFmt, type: "bowling", players: [player], innings_num: inn });
    showManualStatus(`✅ Added: ${name} — ${player.wickets}/${player.runs_conceded} in ${player.overs} overs (${manualFmt})`, "success");
    ["mw-runs","mw-overs","mw-wkts","mw-maidens"].forEach(id => document.getElementById(id).value = "0");
    document.getElementById("mw-name").value = "";
  } catch (e) {
    showManualStatus("Error: " + e.message, "error");
  }
}

function showManualStatus(msg, type) {
  const el = document.getElementById("manual-status");
  el.className = "statusbar show " + type;
  el.innerHTML = msg;
  clearTimeout(window._mstTimer);
  window._mstTimer = setTimeout(() => { el.className = "statusbar"; }, 4500);
}

// ─────────────────────────────────────────────
// SETTINGS
// ─────────────────────────────────────────────
async function loadSettings() {
  try {
    const s = await apiFetch("/api/settings");
    document.getElementById("s-url").value = s.llama_url || "http://localhost:8080/v1/chat/completions";
  } catch {}
}

async function saveSettings() {
  const url = document.getElementById("s-url").value.trim();
  try {
    await apiFetch("/api/settings", "POST", { llama_url: url });
    setStatus("settings-status", "✅ Settings saved!", "success");
    setTimeout(() => setStatus("settings-status", "", ""), 3000);
  } catch (e) {
    setStatus("settings-status", "Error: " + e.message, "error");
  }
}

async function testConnection() {
  const url = document.getElementById("s-url").value.trim();
  setStatus("settings-status", "Testing connection to llama.cpp…", "loading");
  try {
    const resp = await fetch(url.replace("/v1/chat/completions", "/health"), { signal: AbortSignal.timeout(5000) });
    if (resp.ok) {
      setStatus("settings-status", "✅ llama.cpp is reachable and running!", "success");
    } else {
      setStatus("settings-status", `Server responded with HTTP ${resp.status}`, "error");
    }
  } catch {
    setStatus("settings-status", "❌ Cannot reach llama.cpp at that URL. Make sure it's running.", "error");
  }
}

async function exportDB() {
  try {
    const db   = await apiFetch("/api/db");
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a    = document.createElement("a");
    a.href     = URL.createObjectURL(blob);
    a.download = "cricstats_export.json";
    a.click();
  } catch (e) {
    alert("Export failed: " + e.message);
  }
}

async function confirmClearAll() {
  if (!confirm("⚠️ This will permanently delete ALL stats for ALL formats. Are you absolutely sure?")) return;
  try {
    for (const fmt of ["T20", "ODI", "Test"]) {
      await apiFetch("/api/clear", "POST", { format: fmt, type: "all" });
    }
    setStatus("settings-status", "✅ All data cleared.", "success");
  } catch (e) {
    setStatus("settings-status", "Error: " + e.message, "error");
  }
}

// ─────────────────────────────────────────────
// DEMO DATA (when llama.cpp is offline)
// ─────────────────────────────────────────────
function getDemoData(def) {
  const demos = {
    bat: {
      team: "India", innings: 1, type: "batting",
      players: [
        { name: "Yevray Singh",  runs: 45,  balls: 19, fours: 6, sixes: 2,  out: 1 },
        { name: "V.Seway",       runs: 0,   balls: 2,  fours: 0, sixes: 0,  out: 1 },
        { name: "P.Tak",         runs: 111, balls: 41, fours: 5, sixes: 12, out: 0 },
        { name: "S.Tendehar",    runs: 37,  balls: 10, fours: 0, sixes: 5,  out: 1 },
        { name: "J.Krumble",     runs: 0,   balls: 2,  fours: 0, sixes: 0,  out: 1 },
        { name: "S.Gungly",      runs: 13,  balls: 8,  fours: 1, sixes: 1,  out: 1 },
        { name: "M.Kerthick",    runs: 0,   balls: 2,  fours: 0, sixes: 0,  out: 1 },
        { name: "D.Dhenier",     runs: 12,  balls: 6,  fours: 0, sixes: 1,  out: 1 },
        { name: "Hurvaj Singh",  runs: 0,   balls: 4,  fours: 0, sixes: 0,  out: 0 },
        { name: "Z.Kalm",        runs: 0,   balls: 3,  fours: 0, sixes: 0,  out: 0 },
        { name: "A.Naharem",     runs: 0,   balls: 1,  fours: 0, sixes: 0,  out: 0 },
      ],
    },
    bowl: {
      team: "Australia", innings: 1, type: "bowling",
      players: [
        { name: "M.Hazelwood",   overs: 4,  runs_conceded: 38, wickets: 3, maidens: 0 },
        { name: "P.Cummington",  overs: 4,  runs_conceded: 42, wickets: 2, maidens: 0 },
        { name: "N.Lyan",        overs: 4,  runs_conceded: 51, wickets: 1, maidens: 0 },
        { name: "A.Zagger",      overs: 4,  runs_conceded: 29, wickets: 2, maidens: 0 },
        { name: "G.Maxwell",     overs: 4,  runs_conceded: 58, wickets: 1, maidens: 0 },
      ],
    },
    bat1: {
      team: "India", innings: 1, type: "batting",
      players: [
        { name: "R.Sharma",      runs: 83,  balls: 112, fours: 8,  sixes: 2, out: 1 },
        { name: "S.Gill",        runs: 31,  balls: 62,  fours: 3,  sixes: 0, out: 1 },
        { name: "V.Kohli",       runs: 121, balls: 189, fours: 14, sixes: 3, out: 1 },
        { name: "S.Iyer",        runs: 56,  balls: 87,  fours: 5,  sixes: 1, out: 0 },
        { name: "K.Rahul",       runs: 18,  balls: 34,  fours: 2,  sixes: 0, out: 1 },
        { name: "H.Pandya",      runs: 42,  balls: 58,  fours: 4,  sixes: 1, out: 1 },
      ],
    },
    bat2: {
      team: "India", innings: 2, type: "batting",
      players: [
        { name: "R.Sharma",      runs: 11,  balls: 28,  fours: 1,  sixes: 0, out: 1 },
        { name: "S.Gill",        runs: 74,  balls: 130, fours: 7,  sixes: 1, out: 0 },
        { name: "V.Kohli",       runs: 35,  balls: 65,  fours: 4,  sixes: 0, out: 1 },
        { name: "S.Iyer",        runs: 22,  balls: 40,  fours: 2,  sixes: 0, out: 1 },
      ],
    },
    bowl1: {
      team: "England", innings: 1, type: "bowling",
      players: [
        { name: "J.Anderson",    overs: 22, runs_conceded: 64, wickets: 3, maidens: 5 },
        { name: "S.Broad",       overs: 18, runs_conceded: 72, wickets: 2, maidens: 3 },
        { name: "B.Stokes",      overs: 12, runs_conceded: 48, wickets: 1, maidens: 2 },
        { name: "M.Wood",        overs: 16, runs_conceded: 81, wickets: 3, maidens: 1 },
      ],
    },
    bowl2: {
      team: "England", innings: 2, type: "bowling",
      players: [
        { name: "J.Anderson",    overs: 15, runs_conceded: 42, wickets: 2, maidens: 3 },
        { name: "S.Broad",       overs: 12, runs_conceded: 38, wickets: 3, maidens: 2 },
        { name: "M.Wood",        overs: 10, runs_conceded: 44, wickets: 1, maidens: 1 },
      ],
    },
  };
  return demos[def.key] || { team: "Team", innings: def.inn, type: def.type, players: [] };
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
async function apiFetch(path, method = "GET", body = null) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const resp = await fetch(API + path, opts);
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
  return data;
}

function setStatus(id, msg, type) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) { el.className = "statusbar"; return; }
  el.className = "statusbar show " + type;
  const icon = type === "loading" ? '<div class="spin"></div>' : type === "success" ? "✅" : "❌";
  el.innerHTML = `${icon} <span>${msg}</span>`;
}

async function getLlamaUrl() {
  try {
    const s = await apiFetch("/api/settings");
    return s.llama_url || "http://localhost:8080/v1/chat/completions";
  } catch {
    return "http://localhost:8080/v1/chat/completions";
  }
}

// ─────────────────────────────────────────────
// PLAYER PROFILE CARD
// ─────────────────────────────────────────────
async function showPlayerCard(playerName, currentFmt) {
  // Fetch full DB to get all-format data
  let db;
  try { db = await apiFetch("/api/db"); } catch (e) { alert("Could not load player data."); return; }

  const fmts = ["T20", "ODI", "Test"];
  const fmtColor = { T20: "var(--gold)", ODI: "var(--accent)", Test: "var(--blue)" };

  // Build sections for each format
  let sectionsHtml = "";

  for (const fmt of fmts) {
    const fmtData = db[fmt] || {};
    const batRaw  = fmtData.batting  && fmtData.batting[playerName]  ? fmtData.batting[playerName]  : null;
    const bowlRaw = fmtData.bowling  && fmtData.bowling[playerName]  ? fmtData.bowling[playerName]  : null;

    // Also try case-insensitive match
    if (!batRaw && fmtData.batting) {
      const key = Object.keys(fmtData.batting).find(k => k.toLowerCase() === playerName.toLowerCase());
      if (key) { /* use key */ }
    }

    if (!batRaw && !bowlRaw) continue;

    const col = fmtColor[fmt];
    sectionsHtml += `<div class="pc-fmt-section">
      <div class="pc-fmt-label" style="color:${col}">${fmt}</div>`;

    if (batRaw) {
      const b = calcBat(batRaw);
      sectionsHtml += `
      <div class="pc-stat-group">
        <div class="pc-group-title">🏏 Batting</div>
        <div class="pc-stats-grid">
          <div class="pc-stat"><div class="pc-val">${b.matches}</div><div class="pc-key">M</div></div>
          <div class="pc-stat"><div class="pc-val">${b.inns}</div><div class="pc-key">INN</div></div>
          <div class="pc-stat"><div class="pc-val">${b.notOut}</div><div class="pc-key">NO</div></div>
          <div class="pc-stat"><div class="pc-val td-hi" style="color:var(--gold)">${b.runs}</div><div class="pc-key">RUNS</div></div>
          <div class="pc-stat"><div class="pc-val">${b.hs}</div><div class="pc-key">HS</div></div>
          <div class="pc-stat"><div class="pc-val">${b.avg}</div><div class="pc-key">AVG</div></div>
          <div class="pc-stat"><div class="pc-val">${b.sr}</div><div class="pc-key">SR</div></div>
          <div class="pc-stat"><div class="pc-val">${b.fours}</div><div class="pc-key">4s</div></div>
          <div class="pc-stat"><div class="pc-val" style="color:var(--gold)">${b.sixes}</div><div class="pc-key">6s</div></div>
          <div class="pc-stat"><div class="pc-val">${b.fifties}</div><div class="pc-key">50s</div></div>
          <div class="pc-stat"><div class="pc-val" style="color:var(--gold)">${b.hundreds}</div><div class="pc-key">100s</div></div>
          ${fmt === "Test" ? `<div class="pc-stat"><div class="pc-val">${b.dbl}</div><div class="pc-key">200s</div></div>` : ""}
        </div>
      </div>`;
    }

    if (bowlRaw) {
      const bw = calcBowl(bowlRaw);
      sectionsHtml += `
      <div class="pc-stat-group">
        <div class="pc-group-title">🎳 Bowling</div>
        <div class="pc-stats-grid">
          <div class="pc-stat"><div class="pc-val">${bw.spells}</div><div class="pc-key">SPELLS</div></div>
          <div class="pc-stat"><div class="pc-val">${bw.overs}</div><div class="pc-key">OVERS</div></div>
          <div class="pc-stat"><div class="pc-val">${bw.maidens}</div><div class="pc-key">MDNS</div></div>
          <div class="pc-stat"><div class="pc-val">${bw.runs}</div><div class="pc-key">RUNS</div></div>
          <div class="pc-stat"><div class="pc-val td-hi" style="color:var(--accent)">${bw.wickets}</div><div class="pc-key">WKTS</div></div>
          <div class="pc-stat"><div class="pc-val">${bw.avg}</div><div class="pc-key">AVG</div></div>
          <div class="pc-stat"><div class="pc-val" style="color:${econColor(bw.economy)}">${bw.economy}</div><div class="pc-key">ECON</div></div>
          <div class="pc-stat"><div class="pc-val">${bw.sr}</div><div class="pc-key">SR</div></div>
          <div class="pc-stat"><div class="pc-val" style="color:var(--red)">${bw.fiveW}</div><div class="pc-key">5W</div></div>
          ${fmt === "Test" ? `<div class="pc-stat"><div class="pc-val">${bw.tenW}</div><div class="pc-key">10W</div></div>` : ""}
        </div>
      </div>`;
    }

    sectionsHtml += `</div>`;
  }

  if (!sectionsHtml) {
    sectionsHtml = `<div style="color:var(--text2);text-align:center;padding:24px">No stats recorded for this player.</div>`;
  }

  const modal = document.getElementById("player-modal");
  document.getElementById("pc-player-name").textContent = playerName;
  document.getElementById("pc-body").innerHTML = sectionsHtml;
  modal.classList.add("open");
}

function closePlayerCard() {
  document.getElementById("player-modal").classList.remove("open");
}

// Close on backdrop click
document.addEventListener("click", e => {
  if (e.target.id === "player-modal") closePlayerCard();
});

// ─────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────
loadAndRenderDashboard();
