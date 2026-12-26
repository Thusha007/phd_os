/* ═══════════════════════════════════════════════════════════════════
   PhD OS — Aerospace Research Operating System
   ---------------------------------------------------------------
   Architecture
     • CONFIG      : constants, research taxonomy, skill catalog
     • StorageAdapter / DataStore : async persistence facade.
         LocalStorageAdapter today → FirestoreAdapter tomorrow.
         Every module talks ONLY to DB.*, never to localStorage.
     • U           : utilities (dom, dates, ids, toast, modal…)
     • Forms       : schema-driven form builder (all CRUD modals)
     • Charts      : Chart.js lifecycle manager (per-page cleanup)
     • Compute     : scoring, readiness, direction analysis
     • Modules     : one render() per route
     • Router      : hash routing + shell wiring
   ═══════════════════════════════════════════════════════════════════ */
"use strict";

/* ═══════════════ 1 · CONFIG ═══════════════ */
const CONFIG = {
  APP_KEY: "phdos.v1",
  DEADLINE: new Date("2027-01-01T00:00:00"),   /* overridden by Settings -> meta "deadline" */

  /* Research taxonomy — auto-categorisation keywords per area */
  AREAS: {
    "Aerodynamics":        ["aerodynamic", "airfoil", "aerofoil", "wing", "lift", "drag", "boundary layer"],
    "CFD":                 ["cfd", "computational fluid", "navier", "rans", "les ", "dns", "turbulence model", "openfoam", "fluent"],
    "Optimization":        ["optimization", "optimisation", "adjoint", "genetic algorithm", "gradient-based", "mdo", "pareto"],
    "AI":                  ["artificial intelligence", " ai ", "intelligent"],
    "Machine Learning":    ["machine learning", " ml ", "regression", "random forest", "surrogate"],
    "Deep Learning":       ["deep learning", "neural network", "cnn", "transformer", "lstm"],
    "Physics-Informed ML": ["physics-informed", "physics informed", "scientific machine learning", "sciml"],
    "PINNs":               ["pinn", "physics-informed neural"],
    "Digital Twins":       ["digital twin"],
    "Reduced Order Models":["reduced order", "rom ", "pod ", "proper orthogonal", "galerkin"],
    "UAV":                 ["uav", "drone", "unmanned"],
    "eVTOL":               ["evtol", "urban air mobility", "uam", "air taxi"],
    "Flight Mechanics":    ["flight mechanic", "flight dynamic", "stability and control", "trim "],
    "Aircraft Design":     ["aircraft design", "conceptual design", "sizing", "configuration design"],
    "Structures":          ["structural", "composite", "aeroelastic", "flutter", "fatigue", "fem "],
    "Control":             ["control", "controller", "mpc", "lqr", "autopilot", "guidance"],
    "Space":               ["spacecraft", "satellite", "orbital", "orbit ", "space "],
    "Hypersonics":         ["hypersonic", "scramjet", "mach 5", "reentry", "re-entry"],
    "Hydrogen Aviation":   ["hydrogen", "fuel cell", "h2 ", "zero-emission aircraft"],
    "Manufacturing":       ["manufacturing", "additive", "3d print", "machining", "production"]
  },

  /* Skill catalog with readiness-engine grouping */
  SKILLS: [
    { name:"Aerodynamics",     group:"research"    },
    { name:"Flight Mechanics", group:"research"    },
    { name:"Aircraft Design",  group:"research"    },
    { name:"CFD",              group:"research"    },
    { name:"MATLAB",           group:"programming" },
    { name:"Python",           group:"programming" },
    { name:"Machine Learning", group:"programming" },
    { name:"Deep Learning",    group:"programming" },
    { name:"PINNs",            group:"programming" },
    { name:"Optimization",     group:"research"    },
    { name:"Numerical Methods",group:"programming" },
    { name:"Statistics",       group:"programming" },
    { name:"Programming",      group:"programming" },
    { name:"Git",              group:"programming" },
    { name:"Research Writing", group:"publication" },
    { name:"Presentation",     group:"networking"  },
    { name:"Communication",    group:"networking"  },
    { name:"English",          group:"application" },
    { name:"Networking",       group:"networking"  },
    { name:"Teaching",         group:"networking"  },
    { name:"Leadership",       group:"networking"  }
  ],

  /* Readiness engine weights (must sum to 1) */
  READINESS_WEIGHTS: {
    research:    .25,
    programming: .20,
    publication: .15,
    networking:  .10,
    application: .15,
    industry:    .15
  },

  /* Default mission milestones (seeded once) */
  MILESTONES: [
    { date:"2026-08-01", title:"Literature base: 40 papers reviewed", desc:"Broad sweep across CFD, ML and aircraft design." },
    { date:"2026-09-01", title:"Shortlist 10 universities & 15 supervisors", desc:"Fit scores assigned, funding routes mapped." },
    { date:"2026-09-15", title:"First supervisor outreach wave", desc:"Personalised emails referencing their recent papers." },
    { date:"2026-10-15", title:"Research statement draft v1", desc:"Anchored in identified research gaps." },
    { date:"2026-11-01", title:"IELTS / GRE completed", desc:"Scores meet all shortlist requirements." },
    { date:"2026-12-01", title:"First application batch submitted", desc:"Early-deadline programmes." },
    { date:"2027-01-01", title:"MISSION TARGET — all applications in", desc:"Fully funded PhD applications complete." }
  ]
};

/* ═══════════════ 2 · STORAGE LAYER ═══════════════
   Swap LocalStorageAdapter for a FirestoreAdapter implementing the
   same 4 methods and nothing else in the app changes.               */

class LocalStorageAdapter {
  constructor(ns){ this.ns = ns; }
  async getCollection(name){
    try { return JSON.parse(localStorage.getItem(`${this.ns}.${name}`)) || []; }
    catch(e){ console.warn("Corrupt collection", name, e); return []; }
  }
  async setCollection(name, data){
    localStorage.setItem(`${this.ns}.${name}`, JSON.stringify(data));
  }
  async getMeta(key, fallback=null){
    const raw = localStorage.getItem(`${this.ns}.meta.${key}`);
    return raw === null ? fallback : JSON.parse(raw);
  }
  async setMeta(key, val){
    localStorage.setItem(`${this.ns}.meta.${key}`, JSON.stringify(val));
  }
}

/* Example future adapter (NOT active) — same contract:
class FirestoreAdapter {
  constructor(db, uid){ this.db = db; this.uid = uid; }
  async getCollection(name){ ...query firestore... }
  async setCollection(name, data){ ...batch write... }
  async getMeta(key, fb){ ... } async setMeta(key, v){ ... }
} */

const DB = (() => {
  const adapter = new LocalStorageAdapter(CONFIG.APP_KEY);
  const cache = {};                       // in-memory mirror for sync reads
  const listeners = new Set();

  async function load(names){
    for (const n of names) cache[n] = await adapter.getCollection(n);
  }
  function all(name){ return cache[name] || []; }
  function get(name, id){ return all(name).find(x => x.id === id) || null; }

  async function save(name, item){
    const list = all(name);
    const i = list.findIndex(x => x.id === item.id);
    if (i >= 0) { item.updatedAt = Date.now(); list[i] = item; }
    else { item.id = item.id || U.uid(); item.createdAt = Date.now(); list.push(item); }
    cache[name] = list;
    await adapter.setCollection(name, list);
    listeners.forEach(fn => fn(name));
    return item;
  }
  async function remove(name, id){
    cache[name] = all(name).filter(x => x.id !== id);
    await adapter.setCollection(name, cache[name]);
    listeners.forEach(fn => fn(name));
  }
  async function replaceAll(name, data){
    cache[name] = data;
    await adapter.setCollection(name, data);
    listeners.forEach(fn => fn(name));
  }
  return {
    load, all, get, save, remove, replaceAll,
    meta: (k, fb) => adapter.getMeta(k, fb),
    setMeta: (k, v) => adapter.setMeta(k, v),
    onChange: fn => listeners.add(fn),
    COLLECTIONS: ["journal","papers","ideas","unis","profs","pubs","tasks","skills","mentor","milestones","opps","courses","links","promises","learningPlan"]
  };
})();

/* ═══════════════ 3 · UTILITIES ═══════════════ */
const U = {
  uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
  $:  (sel, root=document) => root.querySelector(sel),
  $$: (sel, root=document) => [...root.querySelectorAll(sel)],

  esc(s){ return String(s ?? "").replace(/[&<>"']/g,
    c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); },

  todayISO(){ return new Date().toISOString().slice(0,10); },
  fmtDate(iso){
    if (!iso) return "—";
    const d = new Date(iso + (iso.length === 10 ? "T00:00" : ""));
    return isNaN(d) ? iso : d.toLocaleDateString(undefined,{ day:"numeric", month:"short", year:"numeric" });
  },
  daysUntil(iso){
    if (!iso) return null;
    return Math.ceil((new Date(iso+"T00:00") - new Date()) / 86400000);
  },
  weekKey(iso){ // ISO week id e.g. 2026-W28
    const d = new Date(iso+"T00:00");
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(),0,1));
    const wk = Math.ceil(((t - y0) / 86400000 + 1) / 7);
    return `${t.getUTCFullYear()}-W${String(wk).padStart(2,"0")}`;
  },
  monthKey(iso){ return (iso||"").slice(0,7); },
  clamp(n, a, b){ return Math.min(b, Math.max(a, +n || 0)); },
  avg(arr){ return arr.length ? arr.reduce((a,b)=>a+b,0) / arr.length : 0; },
  pct(n){ return Math.round(U.clamp(n, 0, 100)); },

  stars(n){ n = Math.round(+n || 0); return "★".repeat(n) + "☆".repeat(Math.max(0, 5-n)); },
  tags(str){ return String(str||"").split(",").map(t=>t.trim()).filter(Boolean); },
  tagRow(str, cls="badge"){
    return U.tags(str).map(t => `<span class="${cls}">${U.esc(t)}</span>`).join(" ");
  },

  debounce(fn, ms=250){ let t; return (...a) => { clearTimeout(t); t = setTimeout(()=>fn(...a), ms); }; },

  toast(msg, kind="ok", ms=2600){
    const el = document.createElement("div");
    el.className = `toast ${kind}`;
    el.innerHTML = `<span>${kind==="ok"?"✓":kind==="err"?"⚠":"ℹ"}</span><span>${U.esc(msg)}</span>`;
    U.$("#toastRoot").appendChild(el);
    setTimeout(() => { el.classList.add("out"); setTimeout(()=>el.remove(), 320); }, ms);
  },

  modal(html){
    const root = U.$("#modalRoot");
    root.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
    root.hidden = false;
    const close = () => { root.hidden = true; root.innerHTML = ""; };
    root.onclick = e => { if (e.target === root) close(); };
    document.onkeydown = e => { if (e.key === "Escape" && !root.hidden) close(); };
    U.$$(".modal [data-close]", root).forEach(b => b.onclick = close);
    return { root, close };
  },

  confirm(msg, onYes){
    const m = U.modal(`
      <div class="modal-head"><h2>Please confirm</h2><button class="icon-btn" data-close>✕</button></div>
      <p class="muted">${U.esc(msg)}</p>
      <div class="modal-foot">
        <button class="btn" data-close>Cancel</button>
        <button class="btn btn-danger" id="cfYes">Delete</button>
      </div>`);
    U.$("#cfYes", m.root).onclick = () => { m.close(); onYes(); };
  },

  download(filename, text, mime="text/plain"){
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type:mime }));
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },

  csv(rows){ // rows: array of objects
    if (!rows.length) return "";
    const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
    const cell = v => `"${String(v ?? "").replace(/"/g,'""')}"`;
    return [cols.map(cell).join(","), ...rows.map(r => cols.map(c => cell(r[c])).join(","))].join("\n");
  },

  barRow(name, val, target){
    const v = U.pct(val);
    const cls = v >= 75 ? "ok" : v >= 40 ? "" : "warn";
    return `<div class="bar-row">
      <span class="bar-name" title="${U.esc(name)}">${U.esc(name)}</span>
      <div class="bar ${cls}"><span style="width:${v}%"></span></div>
      <span class="bar-val">${v}%${target!=null?` <span class="faint">/ ${U.pct(target)}</span>`:""}</span>
    </div>`;
  },

  empty(icon, title, text, btnLabel, btnAction){
    return `<div class="empty">
      <div class="empty-ico">${icon}</div>
      <h4>${U.esc(title)}</h4><p>${U.esc(text)}</p>
      ${btnLabel ? `<button class="btn btn-primary" onclick="${btnAction}">${U.esc(btnLabel)}</button>` : ""}
    </div>`;
  }
};

/* ═══════════════ 4 · FORM ENGINE ═══════════════
   Schema-driven forms. Field: { k, label, type, opts, full, min, max,
   step, ph, group }. Groups become <fieldset> sections.              */
const Forms = {
  fieldHTML(f, val){
    const v = val ?? f.def ?? "";
    const id = `f_${f.k}`;
    let input;
    switch (f.type) {
      case "textarea":
        input = `<textarea id="${id}" name="${f.k}" placeholder="${U.esc(f.ph||"")}" rows="${f.rows||3}">${U.esc(v)}</textarea>`; break;
      case "select":
        input = `<select id="${id}" name="${f.k}">${
          (f.opts||[]).map(o => `<option value="${U.esc(o)}" ${o===v?"selected":""}>${U.esc(o)}</option>`).join("")
        }</select>`; break;
      case "number":
        input = `<input id="${id}" name="${f.k}" type="number" value="${U.esc(v)}"
          min="${f.min??""}" max="${f.max??""}" step="${f.step??"any"}" placeholder="${U.esc(f.ph||"")}">`; break;
      case "range":
        input = `<div class="row"><input id="${id}" name="${f.k}" type="range" value="${v||0}"
          min="${f.min??0}" max="${f.max??100}" step="${f.step??1}"
          oninput="this.nextElementSibling.textContent=this.value">
          <output class="mono small">${v||0}</output></div>`; break;
      case "date":
        input = `<input id="${id}" name="${f.k}" type="date" value="${U.esc(v)}">`; break;
      case "url":
        input = `<input id="${id}" name="${f.k}" type="url" value="${U.esc(v)}" placeholder="${U.esc(f.ph||"https://…")}">`; break;
      default:
        input = `<input id="${id}" name="${f.k}" type="text" value="${U.esc(v)}" placeholder="${U.esc(f.ph||"")}">`;
    }
    return `<div class="${f.full?"full":""}">
      <label for="${id}">${U.esc(f.label)}</label>${input}
      ${f.hint ? `<div class="hint">${U.esc(f.hint)}</div>` : ""}
    </div>`;
  },

  build(schema, item = {}){
    // group fields into fieldsets when `group` is set
    const groups = [];
    let cur = null;
    schema.forEach(f => {
      const g = f.group || "";
      if (!cur || cur.name !== g) { cur = { name:g, fields:[] }; groups.push(cur); }
      cur.fields.push(f);
    });
    return groups.map(g => {
      const inner = g.fields.map(f => Forms.fieldHTML(f, item[f.k])).join("");
      return g.name
        ? `<fieldset><legend>${U.esc(g.name)}</legend><div class="form-grid">${inner}</div></fieldset>`
        : inner;
    }).join("");
  },

  read(schema, root){
    const out = {};
    schema.forEach(f => {
      const el = root.querySelector(`[name="${f.k}"]`);
      if (!el) return;
      let v = el.value;
      if (f.type === "number" || f.type === "range") v = v === "" ? "" : +v;
      out[f.k] = v;
    });
    return out;
  },

  /* Open a create/edit modal. onSave(values) → truthy = close */
  open({ title, schema, item = {}, onSave, onDelete }){
    const m = U.modal(`
      <div class="modal-head"><h2>${U.esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">✕</button></div>
      <form id="modalForm"><div class="form-grid">${Forms.build(schema, item)}</div></form>
      <div class="modal-foot">
        ${onDelete ? `<button class="btn btn-danger" id="mDel" style="margin-right:auto">Delete</button>` : ""}
        <button class="btn" data-close>Cancel</button>
        <button class="btn btn-primary" id="mSave">Save</button>
      </div>`);
    const doSave = async () => {
      const vals = Forms.read(schema, U.$("#modalForm", m.root));
      if (await onSave({ ...item, ...vals }) !== false) m.close();
    };
    U.$("#mSave", m.root).onclick = doSave;
    U.$("#modalForm", m.root).onsubmit = e => { e.preventDefault(); doSave(); };
    if (onDelete) U.$("#mDel", m.root).onclick = () => U.confirm("Delete this item permanently?", async () => { await onDelete(); m.close(); });
  }
};

/* ═══════════════ 5 · CHART MANAGER ═══════════════ */
const Charts = {
  live: [],
  destroyAll(){ this.live.forEach(c => c.destroy()); this.live = []; },
  palette(){
    return ["#57b9ff","#9f7cff","#3ddc97","#ffb454","#ff6b7a","#4dd0e1",
            "#f48fb1","#aed581","#ffd54f","#7986cb","#80cbc4","#e57373",
            "#64b5f6","#ba68c8","#81c784","#ffb74d","#90a4ae","#a1887f","#dce775","#4db6ac"];
  },
  base(){
    const cs = getComputedStyle(document.documentElement);
    const ink  = cs.getPropertyValue("--ink-soft").trim();
    const grid = cs.getPropertyValue("--chart-grid").trim();
    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.font.size = 11;
    Chart.defaults.color = ink;
    return { ink, grid };
  },
  make(canvasId, cfg){
    const el = document.getElementById(canvasId);
    if (!el || typeof Chart === "undefined") return null;
    const { grid } = this.base();
    // apply themed grid to scales unless explicitly set
    if (cfg.options?.scales){
      Object.values(cfg.options.scales).forEach(s => {
        s.grid = Object.assign({ color: grid }, s.grid);
      });
    }
    cfg.options = Object.assign({ responsive:true, maintainAspectRatio:false }, cfg.options);
    const chart = new Chart(el.getContext("2d"), cfg);
    this.live.push(chart);
    return chart;
  }
};

/* ═══════════════ 6 · COMPUTE ENGINE ═══════════════
   All derived intelligence: categorisation, scores, readiness,
   direction analysis, review aggregation.                          */
const Compute = {

  /* ---- Paper auto-categorisation into research areas ---- */
  areasOf(paper){
    const hay = ` ${[paper.title, paper.keywords, paper.area, paper.category, paper.method]
      .join(" ").toLowerCase()} `;
    const hits = Object.entries(CONFIG.AREAS)
      .filter(([area, kws]) =>
        hay.includes(` ${area.toLowerCase()} `) || kws.some(k => hay.includes(k)))
      .map(([area]) => area);
    return hits.length ? hits : ["Uncategorised"];
  },

  areaCounts(){
    const counts = Object.fromEntries(Object.keys(CONFIG.AREAS).map(a => [a, 0]));
    counts["Uncategorised"] = 0;
    DB.all("papers").forEach(p => this.areasOf(p).forEach(a => counts[a] = (counts[a]||0)+1));
    return counts;
  },

  /* ---- Journal day score (0-100): effort + consistency signals ---- */
  dayScore(e){
    if (!e) return 0;
    let s = 0;
    s += U.clamp(e.hours, 0, 10) * 5;            // up to 50
    s += U.clamp(e.papersRead, 0, 3) * 6;        // up to 18
    s += U.clamp(e.programmingHours, 0, 4) * 3;  // up to 12
    s += e.coding ? 5 : 0;
    s += e.exercise ? 5 : 0;
    s += U.clamp(e.productivity, 0, 10);         // up to 10
    return U.pct(s);
  },

  journalByDate(){
    const map = {};
    DB.all("journal").forEach(e => map[e.date] = e);
    return map;
  },

  todayScore(){ return this.dayScore(this.journalByDate()[U.todayISO()]); },

  rangeScore(days){
    const map = this.journalByDate();
    const scores = [];
    for (let i = 0; i < days; i++){
      const d = new Date(); d.setDate(d.getDate() - i);
      const e = map[d.toISOString().slice(0,10)];
      if (e) scores.push(this.dayScore(e));
    }
    return scores.length ? Math.round(U.avg(scores)) : 0;
  },

  streak(){
    const map = this.journalByDate();
    let n = 0; const d = new Date();
    if (!map[U.todayISO()]) d.setDate(d.getDate()-1);       // today not yet logged ≠ broken
    while (map[d.toISOString().slice(0,10)]) { n++; d.setDate(d.getDate()-1); }
    return n;
  },

  /* ---- Skill helpers ---- */
  skillAvg(group){
    const sk = DB.all("skills").filter(s => !group || s.group === group);
    return sk.length ? U.avg(sk.map(s => +s.current || 0)) : 0;
  },

  /* ---- Readiness engine (weighted) ---- */
  readiness(){
    const papers = DB.all("papers"), pubs = DB.all("pubs"),
          profs  = DB.all("profs"),  unis = DB.all("unis"),
          ideas  = DB.all("ideas");

    const research = U.clamp(
      Math.min(papers.length, 100) * 0.55 +               // volume (100 papers = 55)
      this.skillAvg("research") * 0.35 +                  // domain skills
      Math.min(ideas.length, 20) * 0.5, 0, 100);          // ideation

    const programming = this.skillAvg("programming");

    const pubStage = { "Idea":10, "Writing":35, "Submitted":65, "Revision":80, "Accepted":100, "Published":100 };
    const publication = U.clamp(
      (pubs.length ? U.avg(pubs.map(p => pubStage[p.stage] ?? 20)) : 0) * 0.7 +
      this.skillAvg("publication") * 0.3, 0, 100);

    const contacted = profs.filter(p => p.status && p.status !== "Not contacted").length;
    const replied   = profs.filter(p => p.reply === "Yes").length;
    const networking = U.clamp(
      Math.min(contacted, 15) * 4 + Math.min(replied, 5) * 6 +
      this.skillAvg("networking") * 0.2, 0, 100);

    const uniStage = { "Researching":15, "Shortlisted":35, "Contacted":50, "Preparing":65, "Applied":90, "Interview":95, "Accepted":100, "Rejected":40 };
    const application = U.clamp(
      (unis.length ? U.avg(unis.map(u => uniStage[u.status] ?? 10)) : 0) * 0.8 +
      this.skillAvg("application") * 0.2, 0, 100);

    const indScores = papers.map(p => ({ "Low":25, "Medium":60, "High":90, "Critical":100 }[p.industryRelevance] ?? 0)).filter(Boolean);
    const industry = U.clamp(indScores.length ? U.avg(indScores) : 0, 0, 100);

    const parts = { research, programming, publication, networking, application, industry };
    const overall = Object.entries(CONFIG.READINESS_WEIGHTS)
      .reduce((sum,[k,w]) => sum + parts[k] * w, 0);
    return { ...parts, overall: U.pct(overall) };
  },

  /* Research maturity: depth of engagement with the literature */
  maturity(){
    const papers = DB.all("papers");
    if (!papers.length) return 0;
    const depth = U.avg(papers.map(p =>
      (p.summary ? 30 : 0) + (p.critique ? 30 : 0) + (p.ideasFromPaper ? 20 : 0) +
      (p.status === "Read" || p.status === "Annotated" ? 20 : 5)));
    return U.pct(depth * 0.7 + Math.min(papers.length, 60) * 0.5);
  },

  /* ---- Direction analysis ---- */
  direction(){
    const counts = this.areaCounts();
    const areas = Object.keys(CONFIG.AREAS);
    const covered = areas.filter(a => counts[a] > 0);
    const strong  = areas.filter(a => counts[a] >= 5);
    const weak    = areas.filter(a => counts[a] >= 1 && counts[a] <= 2);
    const missing = areas.filter(a => counts[a] === 0);
    const max = Math.max(1, ...areas.map(a => counts[a]));

    // overlap: papers spanning 2+ areas → interdisciplinary edges
    const overlaps = {};
    DB.all("papers").forEach(p => {
      const as = this.areasOf(p).filter(a => a !== "Uncategorised");
      for (let i = 0; i < as.length; i++)
        for (let j = i+1; j < as.length; j++){
          const key = [as[i], as[j]].sort().join(" × ");
          overlaps[key] = (overlaps[key]||0) + 1;
        }
    });

    // gaps: strong area × missing/weak neighbour = opportunity
    const gaps = [];
    strong.forEach(s => [...missing, ...weak].slice(0, 12).forEach(m => {
      if (s !== m) gaps.push(`${s} + ${m}`);
    }));

    const knowledge = U.pct(U.avg(areas.map(a => Math.min(counts[a], 8) / 8 * 100)));
    const dominant = [...areas].sort((a,b)=>counts[b]-counts[a])[0];

    return {
      counts, coverage: U.pct(covered.length / areas.length * 100),
      knowledge, strong, weak, missing,
      overlaps: Object.entries(overlaps).sort((a,b)=>b[1]-a[1]).slice(0,8),
      gaps: gaps.slice(0,6),
      recommended: missing.slice(0,5),
      dominant: counts[dominant] ? dominant : null,
      max
    };
  },

  /* ---- Review aggregation over a set of journal entries ---- */
  aggregate(entries){
    const n = k => entries.reduce((s,e)=> s + (+e[k]||0), 0);
    return {
      days: entries.length,
      hours: n("hours"), research: n("researchHours"),
      programming: n("programmingHours"), papers: n("papersRead"),
      books: n("booksRead"),
      avgMood: entries.length ? (U.avg(entries.map(e=>+e.mood||0))).toFixed(1) : "—",
      avgProd: entries.length ? (U.avg(entries.map(e=>+e.productivity||0))).toFixed(1) : "—",
      score: entries.length ? Math.round(U.avg(entries.map(e=>Compute.dayScore(e)))) : 0,
      wins: entries.map(e=>e.wins).filter(Boolean),
      difficulties: entries.map(e=>e.difficulties).filter(Boolean),
      lessons: entries.map(e=>e.lessons).filter(Boolean)
    };
  },

  entriesInRange(fromISO, toISO){
    return DB.all("journal").filter(e => e.date >= fromISO && e.date <= toISO)
      .sort((a,b) => a.date.localeCompare(b.date));
  }
};

/* Small helper reused by list pages: search + select filters */
function applyFilters(list, { q, fields, selects = [] }){
  let out = list;
  if (q){
    const needle = q.toLowerCase();
    out = out.filter(item => fields.some(f => String(item[f]||"").toLowerCase().includes(needle)));
  }
  selects.forEach(([key, val]) => {
    if (val && val !== "All") out = out.filter(item => String(item[key]||"") === val);
  });
  return out;
}

/* ═══════════════ 7 · MODULES ═══════════════ */
const Modules = {};
const App = {};   // global action namespace for inline handlers

/* ───────────────────────── 7.1 DASHBOARD ───────────────────────── */
Modules.dashboard = {
  title: "Dashboard",
  render(view){
    const r = Compute.readiness();
    const dir = Compute.direction();
    const papers = [...DB.all("papers")].sort((a,b)=>b.createdAt-a.createdAt);
    const tasks  = DB.all("tasks");
    const openTasks = tasks.filter(t => t.status !== "Done")
      .sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999"));
    const notes = [...DB.all("journal")].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
    const deadlines = [
      ...DB.all("unis").filter(u=>u.deadline).map(u=>({ d:u.deadline, t:`${u.name} application`, kind:"University" })),
      ...tasks.filter(t=>t.deadline && t.status!=="Done").map(t=>({ d:t.deadline, t:t.title, kind:"Task" })),
      ...DB.all("milestones").map(m=>({ d:m.date, t:m.title, kind:"Milestone" }))
    ].filter(x => U.daysUntil(x.d) >= 0).sort((a,b)=>a.d.localeCompare(b.d)).slice(0,6);
    const nextMs = [...DB.all("milestones")].sort((a,b)=>a.date.localeCompare(b.date))
      .find(m => U.daysUntil(m.date) >= 0);
    const streak = Compute.streak();

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Mission Control</h1>
        <p>Everything that matters for the road to a fully funded aerospace PhD — at a glance.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.quickAdd()">＋ Quick add</button>
          <a class="btn btn-primary" href="#/journal">✎ Log today</a>
        </div>
      </div>

      <!-- Signature: launch countdown telemetry strip -->
      <section class="card countdown mb">
        <div><div class="t-label">T-minus · applications complete</div>
          <div class="count-cells" id="dashCountdown"></div></div>
        <div class="right" style="min-width:220px">
          <div class="t-label">Next milestone</div>
          ${nextMs ? `<div style="font-family:var(--font-display);font-weight:600;margin-top:4px">${U.esc(nextMs.title)}</div>
            <div class="small mono kpi-accent">${U.fmtDate(nextMs.date)} · in ${U.daysUntil(nextMs.date)} d</div>`
            : `<div class="muted small mt">No milestones yet — add them on the Timeline.</div>`}
        </div>
        <div class="count-scan"></div>
      </section>

      <div class="grid cols-4 mb">
        <div class="card hoverable"><div class="kpi"><span class="kpi-label">Overall readiness</span>
          <span class="kpi-value kpi-accent">${r.overall}%</span>
          <div class="bar mt" style="margin-top:8px"><span style="width:${r.overall}%"></span></div></div></div>
        <div class="card hoverable"><div class="kpi"><span class="kpi-label">Research maturity</span>
          <span class="kpi-value kpi-ok">${Compute.maturity()}%</span>
          <span class="kpi-sub">${papers.length} papers · depth-weighted</span></div></div>
        <div class="card hoverable"><div class="kpi"><span class="kpi-label">Today's score</span>
          <span class="kpi-value">${Compute.todayScore()}</span>
          <span class="kpi-sub">streak: ${streak} day${streak===1?"":"s"} 🔥</span></div></div>
        <div class="card hoverable"><div class="kpi"><span class="kpi-label">Week · Month</span>
          <span class="kpi-value">${Compute.rangeScore(7)} <span class="faint" style="font-size:18px">/ ${Compute.rangeScore(30)}</span></span>
          <span class="kpi-sub">average day scores</span></div></div>
      </div>

      ${Modules.promises.dashCard()}

      <div class="grid cols-3 mb">
        <div class="card span-2">
          <div class="card-title"><h3>Research trend — papers logged per month</h3>
            <a class="more" href="#/direction">Direction analysis →</a></div>
          <div class="chart-box short"><canvas id="chTrend"></canvas></div>
        </div>
        <div class="card">
          <div class="card-title"><h3>Skill radar</h3><a class="more" href="#/skills">All skills →</a></div>
          <div class="chart-box short"><canvas id="chRadar"></canvas></div>
        </div>
      </div>

      <div class="grid cols-3 mb">
        <div class="card">
          <div class="card-title"><h3>Current research direction</h3></div>
          ${dir.dominant
            ? `<span class="badge acc" style="font-size:13px">${U.esc(dir.dominant)}</span>
               <p class="small muted mt">Coverage ${dir.coverage}% of the aerospace map · knowledge depth ${dir.knowledge}%.</p>
               <div class="tag-row mt">${dir.strong.slice(0,4).map(a=>`<span class="badge ok">${U.esc(a)}</span>`).join("")}
                 ${dir.weak.slice(0,3).map(a=>`<span class="badge warn">${U.esc(a)}</span>`).join("")}</div>`
            : U.empty("◉","No direction yet","Log papers in the Literature Manager and your research direction will emerge here.","Add a paper","App.addPaper()")}
        </div>
        <div class="card">
          <div class="card-title"><h3>Upcoming deadlines</h3><a class="more" href="#/timeline">Timeline →</a></div>
          ${deadlines.length ? deadlines.map(x => `
            <div class="row" style="padding:7px 0;border-bottom:1px dashed var(--glass-border)">
              <span class="mono small ${U.daysUntil(x.d)<=7?"kpi-danger":"kpi-accent"}">${U.daysUntil(x.d)}d</span>
              <span class="small" style="flex:1">${U.esc(x.t)}</span>
              <span class="badge">${x.kind}</span>
            </div>`).join("")
            : `<p class="muted small">No upcoming deadlines. Clear skies.</p>`}
        </div>
        <div class="card">
          <div class="card-title"><h3>Today's priorities</h3><a class="more" href="#/tasks">Board →</a></div>
          ${openTasks.length ? openTasks.slice(0,5).map(t => `
            <div class="row" style="padding:7px 0;border-bottom:1px dashed var(--glass-border)">
              <span class="badge ${t.priority==="High"?"danger":t.priority==="Medium"?"warn":""}">${U.esc(t.priority||"—")}</span>
              <span class="small" style="flex:1">${U.esc(t.title)}</span>
              <span class="faint small mono">${t.deadline?U.fmtDate(t.deadline):""}</span>
            </div>`).join("")
            : U.empty("☰","No open tasks","Add tasks on the Kanban board to see priorities here.","Add task","App.addTask()")}
        </div>
      </div>

      <div class="grid cols-3">
        <div class="card">
          <div class="card-title"><h3>Recent papers</h3><a class="more" href="#/literature">Library →</a></div>
          ${papers.length ? papers.slice(0,4).map(p => `
            <div style="padding:8px 0;border-bottom:1px dashed var(--glass-border);cursor:pointer" onclick="App.viewPaper('${p.id}')">
              <div class="small" style="font-weight:600">${U.esc(p.title)}</div>
              <div class="faint small">${U.esc(p.authors||"")} ${p.year?`· ${p.year}`:""} <span class="stars">${U.stars(p.rating)}</span></div>
            </div>`).join("")
            : `<p class="muted small">Library is empty — start your literature base.</p>`}
        </div>
        <div class="card">
          <div class="card-title"><h3>Recent notes</h3><a class="more" href="#/journal">Journal →</a></div>
          ${notes.length ? notes.map(e => `
            <div style="padding:8px 0;border-bottom:1px dashed var(--glass-border)">
              <div class="small mono kpi-accent">${U.fmtDate(e.date)}</div>
              <div class="small muted">${U.esc((e.reflection||e.idea||e.tasksDone||"Logged.").slice(0,110))}</div>
            </div>`).join("")
            : `<p class="muted small">No journal entries yet.</p>`}
        </div>
        <div class="card">
          <div class="card-title"><h3>Quick add</h3></div>
          <div class="row" style="gap:8px">
            <button class="btn btn-sm" onclick="App.openJournal()">✎ Journal</button>
            <button class="btn btn-sm" onclick="App.addPaper()">▤ Paper</button>
            <button class="btn btn-sm" onclick="App.addIdea()">✦ Idea</button>
            <button class="btn btn-sm" onclick="App.addTask()">☰ Task</button>
            <button class="btn btn-sm" onclick="App.addUni()">⌂ University</button>
            <button class="btn btn-sm" onclick="App.addProf()">☺ Supervisor</button>
          </div>
          <hr class="sep">
          <div class="kpi"><span class="kpi-label">Progress snapshot</span></div>
          ${U.barRow("Research", r.research)}
          ${U.barRow("Programming", r.programming)}
          ${U.barRow("Applications", r.application)}
        </div>
      </div>`;

    // countdown ticker
    const cd = U.$("#dashCountdown");
    const tick = () => {
      const ms = CONFIG.DEADLINE - new Date();
      const d = Math.max(0, Math.floor(ms/86400000)),
            h = Math.max(0, Math.floor(ms/3600000)%24),
            m = Math.max(0, Math.floor(ms/60000)%60),
            s = Math.max(0, Math.floor(ms/1000)%60);
      cd.innerHTML = [[d,"days"],[h,"hours"],[m,"min"],[s,"sec"]]
        .map(([n,u]) => `<div class="count-cell"><div class="num">${String(n).padStart(2,"0")}</div><div class="unit">${u}</div></div>`).join("");
    };
    tick();
    Router.interval = setInterval(tick, 1000);

    // trend chart: papers per month (last 10 months)
    const months = [];
    for (let i = 9; i >= 0; i--){
      const d = new Date(); d.setMonth(d.getMonth()-i);
      months.push(d.toISOString().slice(0,7));
    }
    const perMonth = months.map(m => papers.filter(p =>
      (p.dateAdded||new Date(p.createdAt).toISOString()).slice(0,7) === m).length);
    Charts.make("chTrend", { type:"line",
      data:{ labels:months, datasets:[{ data:perMonth, borderColor:"#57b9ff", tension:.4, fill:true,
        backgroundColor:"rgba(87,185,255,.12)", pointBackgroundColor:"#57b9ff" }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{beginAtZero:true, ticks:{precision:0}} } }});

    // radar: top skills
    const skills = DB.all("skills");
    const top = [...skills].sort((a,b)=>b.current-a.current).slice(0,8);
    Charts.make("chRadar", { type:"radar",
      data:{ labels: top.map(s=>s.name),
        datasets:[
          { label:"Current", data: top.map(s=>+s.current||0), borderColor:"#57b9ff",
            backgroundColor:"rgba(87,185,255,.18)", pointRadius:2 },
          { label:"Target", data: top.map(s=>+s.target||0), borderColor:"#9f7cff",
            backgroundColor:"rgba(159,124,255,.08)", pointRadius:0, borderDash:[5,4] }]},
      options:{ plugins:{legend:{position:"bottom"}},
        scales:{ r:{ min:0, max:100, ticks:{display:false},
          grid:{color:Charts.base().grid}, angleLines:{color:Charts.base().grid} } } }});
  }
};

/* ───────────────────────── 7.2 DAILY JOURNAL ───────────────────── */
const JOURNAL_SCHEMA = [
  { k:"date", label:"Date", type:"date", group:"Day" },
  { k:"hours", label:"Hours worked", type:"number", min:0, max:24, step:.5, group:"Day" },
  { k:"researchHours", label:"Research hours", type:"number", min:0, max:24, step:.5, group:"Day" },
  { k:"programmingHours", label:"Programming hours", type:"number", min:0, max:24, step:.5, group:"Day" },
  { k:"papersRead", label:"Papers read", type:"number", min:0, group:"Day" },
  { k:"booksRead", label:"Books read (chapters ok)", type:"number", min:0, step:.5, group:"Day" },
  { k:"exercise", label:"Exercise", type:"select", opts:["","Yes","No"], group:"Day" },
  { k:"mood", label:"Mood (0–10)", type:"range", min:0, max:10, group:"Day" },
  { k:"productivity", label:"Productivity (0–10)", type:"range", min:0, max:10, group:"Day" },
  { k:"tasksDone", label:"Tasks completed", type:"textarea", full:true, rows:2, group:"Work log", ph:"What did you finish today?" },
  { k:"coding", label:"Coding completed", type:"textarea", full:true, rows:2, group:"Work log", ph:"Scripts, solvers, notebooks…" },
  { k:"skillsPracticed", label:"Skills practiced today (comma separated — use skill names)", full:true, group:"Work log", ph:"Python, CFD, Research Writing" },
  { k:"reflection", label:"Reflection", type:"textarea", full:true, group:"Thinking" },
  { k:"idea", label:"Today's idea", type:"textarea", full:true, rows:2, group:"Thinking" },
  { k:"difficulties", label:"Difficulties", type:"textarea", full:true, rows:2, group:"Thinking" },
  { k:"questions", label:"Open questions", type:"textarea", full:true, rows:2, group:"Thinking" },
  { k:"lessons", label:"Lessons learned", type:"textarea", full:true, rows:2, group:"Thinking" },
  { k:"wins", label:"Wins 🏆", type:"textarea", full:true, rows:2, group:"Thinking" },
  { k:"tomorrow", label:"Tomorrow's plan", type:"textarea", full:true, rows:2, group:"Thinking" }
];

Modules.journal = {
  title: "Daily Journal",
  state: { q:"", month: new Date() },
  render(view){
    const st = this.state;
    const entries = [...DB.all("journal")].sort((a,b)=>b.date.localeCompare(a.date));
    const filtered = applyFilters(entries, { q: st.q,
      fields:["date","tasksDone","reflection","idea","wins","lessons","difficulties","questions","coding","tomorrow"] });
    const map = Compute.journalByDate();

    // calendar grid for st.month
    const y = st.month.getFullYear(), mo = st.month.getMonth();
    const first = new Date(y, mo, 1), startDow = (first.getDay()+6)%7; // Mon=0
    const daysInMonth = new Date(y, mo+1, 0).getDate();
    let calCells = "<div class='cal-dow'>Mo</div><div class='cal-dow'>Tu</div><div class='cal-dow'>We</div><div class='cal-dow'>Th</div><div class='cal-dow'>Fr</div><div class='cal-dow'>Sa</div><div class='cal-dow'>Su</div>";
    for (let i=0;i<startDow;i++) calCells += `<div class="cal-day blank"></div>`;
    for (let d=1; d<=daysInMonth; d++){
      const iso = `${y}-${String(mo+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      const has = !!map[iso], today = iso === U.todayISO();
      calCells += `<div class="cal-day ${has?"has-entry":""} ${today?"today":""}"
        onclick="App.openJournal('${iso}')" title="${has?"Entry logged — click to edit":"Click to log this day"}">
        <span>${d}</span>${has?`<span class="cal-dot"></span>`:""}</div>`;
    }

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Daily Journal</h1><p>One honest entry a day. The streak is the strategy.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.openJournal()">✎ Log today</button></div>
      </div>

      <div class="grid cols-3 mb">
        <div class="card span-2">
          <div class="toolbar">
            <input type="search" placeholder="Search entries…" value="${U.esc(st.q)}"
              oninput="App.journalSearch(this.value)">
            <span class="badge">${filtered.length} entr${filtered.length===1?"y":"ies"}</span>
            <span class="badge acc">streak ${Compute.streak()}d</span>
          </div>
          <div id="journalList">
            ${filtered.length ? filtered.slice(0,40).map(e => {
              const sc = Compute.dayScore(e);
              return `<div class="card hoverable" style="padding:14px 16px;margin-bottom:10px" onclick="App.openJournal('${e.date}')">
                <div class="row">
                  <strong class="mono kpi-accent">${U.fmtDate(e.date)}</strong>
                  <span class="badge ${sc>=70?"ok":sc>=40?"warn":""}">score ${sc}</span>
                  <span class="badge">${+e.hours||0}h</span>
                  ${+e.papersRead ? `<span class="badge violet">${e.papersRead} paper${e.papersRead>1?"s":""}</span>`:""}
                  ${e.exercise==="Yes" ? `<span class="badge ok">exercise</span>`:""}
                  <span class="right faint small">mood ${e.mood??"—"}/10</span>
                </div>
                ${e.reflection||e.wins ? `<p class="small muted" style="margin:8px 0 0">${U.esc((e.reflection||e.wins).slice(0,180))}</p>`:""}
              </div>`;
            }).join("")
            : U.empty("✎","No entries found", st.q ? "Nothing matches your search." :
              "Log your first day — hours, papers, code, and one honest reflection.","Log today","App.openJournal()")}
          </div>
        </div>

        <div>
          <div class="card mb">
            <div class="cal-head">
              <button class="icon-btn" onclick="App.journalMonth(-1)" aria-label="Previous month">‹</button>
              <h3>${st.month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</h3>
              <button class="icon-btn" onclick="App.journalMonth(1)" aria-label="Next month">›</button>
            </div>
            <div class="cal-grid">${calCells}</div>
          </div>
          <div class="card">
            <div class="card-title"><h3>Last 14 days</h3></div>
            <div class="chart-box short"><canvas id="chJournal"></canvas></div>
          </div>
        </div>
      </div>`;

    const days = [];
    for (let i=13;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i); days.push(d.toISOString().slice(0,10)); }
    Charts.make("chJournal", { type:"bar",
      data:{ labels: days.map(d=>d.slice(5)),
        datasets:[{ label:"Hours", data: days.map(d=>+ (map[d]?.hours||0)),
          backgroundColor:"rgba(87,185,255,.7)", borderRadius:5 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{beginAtZero:true} } }});
  }
};

App.journalSearch = U.debounce(v => { Modules.journal.state.q = v; Router.rerender(); App.refocusSearch(); }, 250);
/* Re-focus the page's search box after a filter-triggered rerender */
App.refocusSearch = () => {
  requestAnimationFrame(() => {
    const el = U.$("#view input[type='search']");
    if (el){ el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch(e){} }
  });
};

App.journalMonth = d => { const m = Modules.journal.state.month; m.setMonth(m.getMonth()+d); Router.rerender(); };
App.openJournal = (dateISO) => {
  const date = dateISO || U.todayISO();
  const existing = DB.all("journal").find(e => e.date === date) || { date };
  Forms.open({
    title: existing.id ? `Edit entry — ${U.fmtDate(date)}` : `New entry — ${U.fmtDate(date)}`,
    schema: JOURNAL_SCHEMA, item: existing,
    onSave: async vals => {
      if (!vals.date) { U.toast("A date is required.","err"); return false; }
      const clash = DB.all("journal").find(e => e.date === vals.date && e.id !== existing.id);
      if (clash) { U.toast("That day already has an entry — edit it from the calendar.","err"); return false; }
      await DB.save("journal", vals);
      U.toast("Journal entry saved."); Router.rerender();
    },
    onDelete: existing.id ? async () => { await DB.remove("journal", existing.id); U.toast("Entry deleted."); Router.rerender(); } : null
  });
};

/* ───────────────────────── 7.3 LITERATURE MANAGER ──────────────── */
const PAPER_SCHEMA = [
  { k:"title", label:"Title", full:true, group:"Identity", ph:"Paper title" },
  { k:"authors", label:"Authors", group:"Identity", ph:"Raissi, Perdikaris, Karniadakis" },
  { k:"year", label:"Year", type:"number", min:1900, max:2100, group:"Identity" },
  { k:"journal", label:"Journal", group:"Identity" },
  { k:"conference", label:"Conference", group:"Identity" },
  { k:"doi", label:"DOI", group:"Identity", ph:"10.1016/…" },
  { k:"url", label:"URL", type:"url", group:"Identity" },
  { k:"pdf", label:"PDF link / path", group:"Identity" },
  { k:"country", label:"Country (first author)", group:"Identity" },

  { k:"area", label:"Research area", group:"Classification", ph:"e.g. CFD, PINNs" },
  { k:"category", label:"Research category", type:"select", group:"Classification",
    opts:["","Theoretical","Numerical","Experimental","Review","Methodology","Application"] },
  { k:"keywords", label:"Keywords (comma separated)", full:true, group:"Classification", ph:"pinn, navier-stokes, surrogate" },
  { k:"industryRelevance", label:"Industry relevance", type:"select", opts:["","Low","Medium","High","Critical"], group:"Classification" },
  { k:"futureImportance", label:"Future importance", type:"select", opts:["","Low","Medium","High","Critical"], group:"Classification" },
  { k:"trl", label:"TRL (1–9)", type:"number", min:1, max:9, group:"Classification" },

  { k:"method", label:"Method", type:"textarea", rows:2, full:true, group:"Technical content" },
  { k:"dataset", label:"Dataset", group:"Technical content" },
  { k:"simulation", label:"Simulation", group:"Technical content", ph:"RANS, LES, wind tunnel…" },
  { k:"software", label:"Software used", group:"Technical content", ph:"OpenFOAM, PyTorch…" },
  { k:"skillsNeeded", label:"Skills needed to replicate this work", group:"Technical content", full:true, ph:"PINNs, CFD, Python" },
  { k:"validation", label:"Validation method", group:"Technical content" },
  { k:"results", label:"Results", type:"textarea", rows:2, full:true, group:"Technical content" },
  { k:"limitations", label:"Limitations", type:"textarea", rows:2, full:true, group:"Technical content" },
  { k:"futureWork", label:"Future work", type:"textarea", rows:2, full:true, group:"Technical content" },

  { k:"novelty", label:"Novelty", type:"textarea", rows:2, full:true, group:"Assessment" },
  { k:"strengths", label:"Strengths", type:"textarea", rows:2, group:"Assessment" },
  { k:"weaknesses", label:"Weaknesses", type:"textarea", rows:2, group:"Assessment" },

  { k:"summary", label:"My summary", type:"textarea", full:true, group:"My analysis" },
  { k:"critique", label:"My critique", type:"textarea", full:true, group:"My analysis" },
  { k:"ideasFromPaper", label:"My ideas from this paper", type:"textarea", full:true, group:"My analysis" },

  { k:"rating", label:"Rating (0–5)", type:"range", min:0, max:5, group:"Meta" },
  { k:"status", label:"Status", type:"select", opts:["To read","Skimmed","Reading","Read","Annotated"], group:"Meta" },
  { k:"difficulty", label:"Difficulty", type:"select", opts:["","Easy","Medium","Hard","Expert"], group:"Meta" },
  { k:"readingTime", label:"Reading time (min)", type:"number", min:0, group:"Meta" },
  { k:"dateAdded", label:"Date added", type:"date", group:"Meta" }
];

Modules.literature = {
  title:"Literature Manager",
  state:{ q:"", status:"All", areaFilter:"All", sort:"newest" },
  render(view){
    const st = this.state;
    let papers = applyFilters(DB.all("papers"), {
      q: st.q, fields:["title","authors","journal","conference","keywords","area","summary","software"],
      selects:[["status", st.status]]
    });
    if (st.areaFilter !== "All")
      papers = papers.filter(p => Compute.areasOf(p).includes(st.areaFilter));
    papers = [...papers].sort((a,b) =>
      st.sort==="rating" ? (b.rating||0)-(a.rating||0) :
      st.sort==="year"   ? (b.year||0)-(a.year||0) :
      st.sort==="title"  ? String(a.title).localeCompare(b.title) :
      (b.createdAt||0)-(a.createdAt||0));

    // automatic statistics
    const all = DB.all("papers");
    const uniq = f => new Set(all.map(x=>x[f]).filter(Boolean)).size;
    const kwCount = new Set(all.flatMap(p => U.tags(p.keywords).map(k=>k.toLowerCase()))).size;
    const areaSet = new Set(all.flatMap(p => Compute.areasOf(p))); areaSet.delete("Uncategorised");

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Literature Manager</h1>
        <p>Your annotated map of the field. Every paper gets a summary, a critique, and an idea.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.exportPapersCSV()">⇓ CSV</button>
          <button class="btn btn-primary" onclick="App.addPaper()">＋ Add paper</button>
        </div>
      </div>

      <div class="grid cols-4 mb">
        ${[["Total papers", all.length],["Research areas", areaSet.size],["Years covered", uniq("year")],
           ["Journals", uniq("journal")],["Countries", uniq("country")],["Unique keywords", kwCount],
           ["Read / annotated", all.filter(p=>["Read","Annotated"].includes(p.status)).length],
           ["Avg rating", all.length ? U.avg(all.map(p=>+p.rating||0)).toFixed(1)+" ★" : "—"]]
          .map(([l,v]) => `<div class="card"><div class="kpi"><span class="kpi-label">${l}</span>
            <span class="kpi-value" style="font-size:22px">${v}</span></div></div>`).join("")}
      </div>

      <div class="toolbar">
        <input type="search" placeholder="Search title, authors, keywords…" value="${U.esc(st.q)}"
          oninput="App.litFilter('q', this.value, true)">
        <select onchange="App.litFilter('status', this.value)">
          ${["All","To read","Skimmed","Reading","Read","Annotated"].map(s=>`<option ${s===st.status?"selected":""}>${s}</option>`).join("")}
        </select>
        <select onchange="App.litFilter('areaFilter', this.value)">
          <option>All</option>
          ${Object.keys(CONFIG.AREAS).map(a=>`<option ${a===st.areaFilter?"selected":""}>${a}</option>`).join("")}
        </select>
        <select onchange="App.litFilter('sort', this.value)">
          ${[["newest","Newest first"],["rating","Highest rated"],["year","Publication year"],["title","Title A–Z"]]
            .map(([v,l])=>`<option value="${v}" ${v===st.sort?"selected":""}>${l}</option>`).join("")}
        </select>
        <span class="badge">${papers.length} shown</span>
      </div>

      ${papers.length ? `<div class="item-grid">${papers.map(p => `
        <div class="card item-card hoverable" onclick="App.viewPaper('${p.id}')">
          <div class="row" style="margin-bottom:8px">
            <span class="badge ${p.status==="Annotated"||p.status==="Read"?"ok":p.status==="Reading"?"warn":""}">${U.esc(p.status||"To read")}</span>
            ${p.industryRelevance==="High"||p.industryRelevance==="Critical" ? `<span class="badge violet">industry ${U.esc(p.industryRelevance)}</span>`:""}
            <span class="right stars">${U.stars(p.rating)}</span>
          </div>
          <h4>${U.esc(p.title||"Untitled")}</h4>
          <div class="meta">${U.esc(p.authors||"Unknown authors")}${p.year?` · ${p.year}`:""}${p.journal?` · ${U.esc(p.journal)}`:""}</div>
          <div class="tag-row">${Compute.areasOf(p).slice(0,3).map(a=>`<span class="badge acc">${U.esc(a)}</span>`).join("")}</div>
          <div class="foot">
            <span class="faint small">${p.difficulty?U.esc(p.difficulty):""} ${p.readingTime?`· ${p.readingTime} min`:""}</span>
            <button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();App.editPaper('${p.id}')">Edit</button>
          </div>
        </div>`).join("")}</div>`
      : U.empty("▤","No papers yet","This is where your research identity is built. Add the first paper — even one counts.","Add first paper","App.addPaper()")}`;
  }
};

App.litFilter = (k, v, deb) => {
  const apply = () => { Modules.literature.state[k] = v; Router.rerender(); if (deb) App.refocusSearch(); };
  deb ? App._litDeb(apply) : apply();
};
App._litDeb = U.debounce(fn => fn(), 250);

App.addPaper = () => App.editPaper(null);
App.editPaper = id => {
  const item = id ? DB.get("papers", id) : { status:"To read", dateAdded:U.todayISO() };
  Forms.open({
    title: id ? "Edit paper" : "Add paper",
    schema: PAPER_SCHEMA, item,
    onSave: async v => {
      if (!v.title){ U.toast("A title is required.","err"); return false; }
      await DB.save("papers", v); U.toast("Paper saved."); Router.rerender();
    },
    onDelete: id ? async () => { await DB.remove("papers", id); U.toast("Paper deleted."); Router.rerender(); } : null
  });
};
App.viewPaper = id => {
  const p = DB.get("papers", id); if (!p) return;
  const field = (k,l) => p[k] ? `<div class="detail-field"><div class="k">${l}</div><div class="v">${U.esc(p[k])}</div></div>` : "";
  U.modal(`
    <div class="modal-head"><h2 style="max-width:85%">${U.esc(p.title)}</h2><button class="icon-btn" data-close>✕</button></div>
    <div class="row mb">
      <span class="badge">${U.esc(p.status||"To read")}</span>
      <span class="stars">${U.stars(p.rating)}</span>
      ${Compute.areasOf(p).map(a=>`<span class="badge acc">${U.esc(a)}</span>`).join("")}
    </div>
    <div class="detail-grid">
      ${field("authors","Authors")}${field("year","Year")}${field("journal","Journal")}
      ${field("conference","Conference")}${field("doi","DOI")}${field("country","Country")}
      ${p.url?`<div class="detail-field"><div class="k">URL</div><div class="v"><a href="${U.esc(p.url)}" target="_blank" rel="noopener">Open link ↗</a></div></div>`:""}
      ${p.pdf?`<div class="detail-field"><div class="k">PDF</div><div class="v"><a href="${U.esc(p.pdf)}" target="_blank" rel="noopener">Open PDF ↗</a></div></div>`:""}
      ${field("category","Category")}${field("industryRelevance","Industry relevance")}
      ${field("futureImportance","Future importance")}${field("trl","TRL")}
      ${field("dataset","Dataset")}${field("simulation","Simulation")}
      ${field("software","Software")}${field("validation","Validation")}
      ${field("difficulty","Difficulty")}${field("readingTime","Reading time (min)")}
    </div>
    ${["method|Method","results|Results","limitations|Limitations","futureWork|Future work","novelty|Novelty",
       "strengths|Strengths","weaknesses|Weaknesses","summary|My summary","critique|My critique","ideasFromPaper|My ideas"]
      .map(s=>{const [k,l]=s.split("|");return p[k]?`<div class="detail-field"><div class="k">${l}</div><div class="v">${U.esc(p[k])}</div></div>`:"";}).join("")}
    <div class="modal-foot">
      <button class="btn" data-close>Close</button>
      <button class="btn btn-primary" onclick="App.editPaper('${p.id}')">Edit paper</button>
    </div>`);
};
App.exportPapersCSV = () => {
  const rows = DB.all("papers");
  if (!rows.length) return U.toast("Nothing to export yet.","err");
  U.download("phdos-papers.csv", U.csv(rows), "text/csv");
  U.toast("Papers exported as CSV.");
};

/* ───────────────────────── 7.4 KNOWLEDGE GRAPH ─────────────────── */
Modules.graph = {
  title:"Research Knowledge Graph",
  render(view){
    const counts = Compute.areaCounts();
    const areas = Object.keys(CONFIG.AREAS);
    const total = DB.all("papers").length;
    const active = areas.filter(a => counts[a] > 0).sort((a,b)=>counts[b]-counts[a]);

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Knowledge Graph</h1>
        <p>Papers are automatically classified into ${areas.length} aerospace research areas from their titles, keywords and methods.</p></div>
      </div>
      ${total === 0 ? U.empty("◉","The map is blank","Add papers in the Literature Manager and this graph will draw itself.","Add a paper","App.addPaper()") : `
      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Papers per research area</h3></div>
          <div class="chart-box tall"><canvas id="chAreas"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Distribution</h3></div>
          <div class="chart-box tall"><canvas id="chPie"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-title"><h3>Area drill-down</h3><span class="badge">${active.length} active areas</span></div>
        <div class="item-grid">
          ${active.map(a => {
            const papers = DB.all("papers").filter(p => Compute.areasOf(p).includes(a));
            return `<div class="card item-card">
              <div class="row"><h4 style="margin:0">${U.esc(a)}</h4><span class="right badge acc">${counts[a]}</span></div>
              <div class="mt small muted">${papers.slice(0,3).map(p=>`• ${U.esc(p.title.slice(0,60))}${p.title.length>60?"…":""}`).join("<br>")}</div>
              <div class="foot"><a class="more" href="#/literature" onclick="Modules.literature.state.areaFilter='${a}'">Open in library →</a></div>
            </div>`;
          }).join("")}
        </div>
      </div>`}`;

    if (total){
      const sorted = areas.filter(a=>counts[a]>0).sort((a,b)=>counts[b]-counts[a]);
      Charts.make("chAreas", { type:"bar",
        data:{ labels: sorted, datasets:[{ data: sorted.map(a=>counts[a]),
          backgroundColor: Charts.palette(), borderRadius:6 }]},
        options:{ indexAxis:"y", plugins:{legend:{display:false}},
          scales:{ x:{beginAtZero:true, ticks:{precision:0}} }}});
      Charts.make("chPie", { type:"doughnut",
        data:{ labels: sorted, datasets:[{ data: sorted.map(a=>counts[a]),
          backgroundColor: Charts.palette(), borderWidth:0 }]},
        options:{ plugins:{legend:{position:"right", labels:{boxWidth:10}}}, cutout:"55%" }});
    }
  }
};

/* ───────────────────────── 7.5 DIRECTION ANALYSIS ──────────────── */
Modules.direction = {
  title:"Research Direction Analysis",
  render(view){
    const d = Compute.direction();
    const papers = DB.all("papers");
    const list = (items, cls, emptyMsg) => items.length
      ? `<div class="tag-row">${items.map(a=>`<span class="badge ${cls}">${U.esc(a)}</span>`).join("")}</div>`
      : `<p class="muted small">${emptyMsg}</p>`;

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Direction Analysis</h1>
        <p>Where your reading is taking you — strengths, blind spots, and the gaps a PhD proposal could live in.</p></div>
      </div>
      ${!papers.length ? U.empty("➤","Nothing to analyse yet","Direction analysis is computed from your literature library.","Add a paper","App.addPaper()") : `
      <div class="grid cols-4 mb">
        <div class="card"><div class="kpi"><span class="kpi-label">Coverage</span>
          <span class="kpi-value kpi-accent">${d.coverage}%</span><span class="kpi-sub">of the aerospace map touched</span></div></div>
        <div class="card"><div class="kpi"><span class="kpi-label">Knowledge depth</span>
          <span class="kpi-value kpi-ok">${d.knowledge}%</span><span class="kpi-sub">saturation across areas</span></div></div>
        <div class="card"><div class="kpi"><span class="kpi-label">Dominant direction</span>
          <span class="kpi-value" style="font-size:17px;line-height:1.3">${U.esc(d.dominant||"—")}</span></div></div>
        <div class="card"><div class="kpi"><span class="kpi-label">Missing areas</span>
          <span class="kpi-value kpi-warn">${d.missing.length}</span><span class="kpi-sub">unexplored territories</span></div></div>
      </div>

      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Strong areas (5+ papers)</h3></div>
          ${list(d.strong,"ok","No strong areas yet — depth comes from 5+ papers in one field.")}
          <hr class="sep"><div class="card-title"><h3>Weak areas (1–2 papers)</h3></div>
          ${list(d.weak,"warn","No shallow areas.")}
          <hr class="sep"><div class="card-title"><h3>Missing areas</h3></div>
          ${list(d.missing,"danger","Full coverage — impressive.")}</div>
        <div class="card"><div class="card-title"><h3>Overlapping topics</h3></div>
          ${d.overlaps.length ? d.overlaps.map(([k,n]) =>
            `<div class="row" style="padding:6px 0;border-bottom:1px dashed var(--glass-border)">
              <span class="small">${U.esc(k)}</span><span class="right badge violet">${n} paper${n>1?"s":""}</span></div>`).join("")
            : `<p class="muted small">No interdisciplinary papers yet. The best PhD topics usually live at intersections.</p>`}
          <hr class="sep"><div class="card-title"><h3>Research gaps to exploit</h3></div>
          ${d.gaps.length ? `<div class="tag-row">${d.gaps.map(g=>`<span class="badge acc">${U.esc(g)}</span>`).join("")}</div>
            <p class="hint mt">Gap = your strong area × an unexplored one. These are natural proposal territories.</p>`
            : `<p class="muted small">Build one strong area first; gaps appear at its borders.</p>`}
          <hr class="sep"><div class="card-title"><h3>Recommended next topics</h3></div>
          ${list(d.recommended,"","All areas covered.")}</div>
      </div>

      <div class="card"><div class="card-title"><h3>Reading trend by area over time</h3></div>
        <div class="chart-box"><canvas id="chDirTrend"></canvas></div></div>`}`;

    if (papers.length){
      const months = [];
      for (let i=8;i>=0;i--){ const dt = new Date(); dt.setMonth(dt.getMonth()-i); months.push(dt.toISOString().slice(0,7)); }
      const topAreas = Object.keys(CONFIG.AREAS).filter(a=>d.counts[a]>0)
        .sort((a,b)=>d.counts[b]-d.counts[a]).slice(0,5);
      const pal = Charts.palette();
      Charts.make("chDirTrend", { type:"line",
        data:{ labels:months, datasets: topAreas.map((a,i)=>({
          label:a, tension:.35, borderColor:pal[i], backgroundColor:pal[i], pointRadius:2,
          data: months.map(m => papers.filter(p =>
            (p.dateAdded||new Date(p.createdAt).toISOString()).slice(0,7) <= m &&
            Compute.areasOf(p).includes(a)).length)
        }))},
        options:{ plugins:{legend:{position:"bottom"}}, scales:{ y:{beginAtZero:true, ticks:{precision:0}} }}});
    }
  }
};

/* ───────────────────────── 7.6 SKILL TRACKER ───────────────────── */
const SKILL_SCHEMA = [
  { k:"current", label:"Current level %", type:"range", min:0, max:100 },
  { k:"target", label:"Target %", type:"range", min:0, max:100 },
  { k:"notes", label:"Notes", type:"textarea", full:true },
  { k:"evidence", label:"Evidence (projects, certificates, results)", type:"textarea", full:true },
  { k:"resources", label:"Learning resources", type:"textarea", full:true, ph:"Courses, books, playlists…" }
];

Modules.skills = {
  title:"Skill Tracker",
  render(view){
    const skills = DB.all("skills");
    const groups = [["research","Research domain"],["programming","Programming & methods"],
                    ["publication","Writing"],["networking","Communication & people"],["application","Applications"]];
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Skill Tracker</h1>
        <p>Honest self-assessment against explicit targets. Green day-badges come from the journal field 'skills practiced'.</p></div>
        <div class="actions"><span class="badge acc">portfolio average ${U.pct(Compute.skillAvg())}%</span>
        <button class="btn btn-primary" onclick="App.addSkill()">＋ Add skill</button></div>
      </div>
      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Skill radar — current vs target</h3></div>
          <div class="chart-box tall"><canvas id="chSkillRadar"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Progress history</h3></div>
          <div class="chart-box tall"><canvas id="chSkillHist"></canvas></div>
          <p class="hint">Each save of a skill's level appends a history point.</p></div>
      </div>
      ${groups.map(([g, label]) => {
        const gs = skills.filter(s=>s.group===g);
        return `<div class="card mb"><div class="card-title"><h3>${label}</h3>
          <span class="badge">${U.pct(Compute.skillAvg(g))}% avg</span></div>
          ${gs.map(s => `
            <div class="bar-row" style="cursor:pointer" onclick="App.editSkill('${s.id}')" title="Click to edit ${U.esc(s.name)}">
              <span class="bar-name">${U.esc(s.name)}${Compute.practiceDays(s.name)?` <span class="badge ok" title="days practiced in the last 30 (from journal)">${Compute.practiceDays(s.name)}d</span>`:""}</span>
              <div class="bar ${s.current>=75?"ok":s.current>=40?"":"warn"}"><span style="width:${U.pct(s.current)}%"></span></div>
              <span class="bar-val">${U.pct(s.current)}% <span class="faint">/ ${U.pct(s.target)}</span></span>
            </div>`).join("")}
        </div>`;
      }).join("")}`;

    const top = [...skills].sort((a,b)=>b.current-a.current).slice(0,10);
    Charts.make("chSkillRadar", { type:"radar",
      data:{ labels: top.map(s=>s.name), datasets:[
        { label:"Current", data: top.map(s=>+s.current||0), borderColor:"#57b9ff", backgroundColor:"rgba(87,185,255,.18)", pointRadius:2 },
        { label:"Target",  data: top.map(s=>+s.target||0), borderColor:"#9f7cff", backgroundColor:"rgba(159,124,255,.06)", borderDash:[5,4], pointRadius:0 }]},
      options:{ plugins:{legend:{position:"bottom"}},
        scales:{ r:{min:0,max:100,ticks:{display:false},grid:{color:Charts.base().grid},angleLines:{color:Charts.base().grid}} }}});

    // history: skills with the most recorded points
    const withHist = skills.filter(s=>(s.history||[]).length>1)
      .sort((a,b)=>b.history.length-a.history.length).slice(0,5);
    const pal = Charts.palette();
    Charts.make("chSkillHist", { type:"line",
      data:{ datasets: withHist.map((s,i)=>({
        label:s.name, tension:.3, borderColor:pal[i], backgroundColor:pal[i], pointRadius:2,
        data: s.history.map(h=>({x:h.date, y:h.value}))
      }))},
      options:{ plugins:{legend:{position:"bottom"}},
        scales:{ x:{type:"category", labels:[...new Set(withHist.flatMap(s=>s.history.map(h=>h.date)))].sort()},
                 y:{min:0,max:100} }}});
  }
};

App.editSkill = id => {
  const s = DB.get("skills", id); if (!s) return;
  Forms.open({
    title:`Skill — ${s.name}`, schema: SKILL_SCHEMA, item: s,
    onSave: async v => {
      const hist = s.history || [];
      if (v.current !== s.current)
        hist.push({ date: U.todayISO(), value: +v.current });
      await DB.save("skills", { ...v, history: hist });
      U.toast(`${s.name} updated.`); Router.rerender();
    },
    onDelete: async () => { await DB.remove("skills", id); U.toast(`${s.name} removed from tracker.`); Router.rerender(); }
  });
};

const NEW_SKILL_SCHEMA = [
  { k:"name", label:"Skill name", full:true, ph:"e.g. JAX, Wind-tunnel testing, German" },
  { k:"group", label:"Category", type:"select",
    opts:["research","programming","publication","networking","application"] },
  ...SKILL_SCHEMA
];
App.addSkill = () => Forms.open({
  title:"Add custom skill", schema: NEW_SKILL_SCHEMA, item:{ group:"research", current:0, target:80 },
  onSave: async v => {
    if (!v.name?.trim()){ U.toast("Skill name required.","err"); return false; }
    if (DB.all("skills").some(s => s.name.toLowerCase() === v.name.trim().toLowerCase())){
      U.toast("That skill already exists.","err"); return false; }
    await DB.save("skills", { ...v, name:v.name.trim(),
      history:[{ date:U.todayISO(), value:+v.current||0 }] });
    U.toast("Skill added."); Router.rerender();
  }
});

/* Days (last N) a skill was logged in journal "skillsPracticed" */
Compute.practiceDays = (name, window = 30) => {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - window);
  const iso = cutoff.toISOString().slice(0,10), n = name.toLowerCase();
  return DB.all("journal").filter(e => e.date >= iso &&
    String(e.skillsPracticed||"").toLowerCase().split(",").map(x=>x.trim()).includes(n)).length;
};

/* ───────────────────────── 7.7 IDEA BANK ───────────────────────── */
const IDEA_SCHEMA = [
  { k:"title", label:"Idea title", full:true },
  { k:"description", label:"Description", type:"textarea", full:true, rows:4 },
  { k:"tags", label:"Tags (comma separated)", full:true, ph:"pinn, transonic, surrogate" },
  { k:"linkedPapers", label:"Connected papers (titles or DOIs, comma separated)", full:true },
  { k:"potential", label:"Potential", type:"select",
    opts:["Idea seed","Possible PhD topic","Possible publication","Possible startup","Possible project"] },
  { k:"rating", label:"Rating (0–5)", type:"range", min:0, max:5 },
  { k:"date", label:"Date", type:"date" }
];

Modules.ideas = {
  title:"Research Idea Bank",
  state:{ q:"", potential:"All" },
  render(view){
    const st = this.state;
    const ideas = applyFilters([...DB.all("ideas")].sort((a,b)=>(b.rating||0)-(a.rating||0)),
      { q:st.q, fields:["title","description","tags","linkedPapers"], selects:[["potential", st.potential]] });
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Idea Bank</h1><p>No idea is too small to store. Connect them to papers; the best ones become the proposal.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.addIdea()">＋ New idea</button></div>
      </div>
      <div class="toolbar">
        <input type="search" placeholder="Search ideas & tags…" value="${U.esc(st.q)}"
          oninput="App.ideaFilter('q', this.value, true)">
        <select onchange="App.ideaFilter('potential', this.value)">
          ${["All","Idea seed","Possible PhD topic","Possible publication","Possible startup","Possible project"]
            .map(o=>`<option ${o===st.potential?"selected":""}>${o}</option>`).join("")}
        </select>
        <span class="badge">${ideas.length} idea${ideas.length===1?"":"s"}</span>
      </div>
      ${ideas.length ? `<div class="item-grid">${ideas.map(i => `
        <div class="card item-card hoverable" onclick="App.editIdea('${i.id}')">
          <div class="row" style="margin-bottom:8px">
            <span class="badge ${i.potential==="Possible PhD topic"?"acc":i.potential==="Possible publication"?"violet":i.potential==="Possible startup"?"ok":""}">${U.esc(i.potential||"Idea seed")}</span>
            <span class="right stars">${U.stars(i.rating)}</span></div>
          <h4>${U.esc(i.title||"Untitled idea")}</h4>
          <p class="small muted">${U.esc((i.description||"").slice(0,160))}</p>
          <div class="tag-row mt">${U.tagRow(i.tags)}</div>
          ${i.linkedPapers?`<div class="hint mt">↳ linked: ${U.esc(i.linkedPapers.slice(0,80))}</div>`:""}
        </div>`).join("")}</div>`
      : U.empty("✦","The bank is empty","Capture the half-formed thought before it evaporates. Rate it later.","Store an idea","App.addIdea()")}`;
  }
};
App.ideaFilter = (k,v,deb) => { const f=()=>{Modules.ideas.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addIdea = () => App.editIdea(null);
App.editIdea = id => {
  const item = id ? DB.get("ideas", id) : { date:U.todayISO(), potential:"Idea seed" };
  Forms.open({ title:id?"Edit idea":"New idea", schema:IDEA_SCHEMA, item,
    onSave: async v => { if(!v.title){U.toast("Give the idea a title.","err");return false;}
      await DB.save("ideas", v); U.toast("Idea stored."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("ideas", id); U.toast("Idea deleted."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.8 UNIVERSITY TRACKER ──────────────── */
const UNI_SCHEMA = [
  { k:"name", label:"University", full:true },
  { k:"country", label:"Country" },
  { k:"ranking", label:"Ranking (QS/THE)", type:"number", min:1 },
  { k:"professor", label:"Target professor(s)" },
  { k:"lab", label:"Lab / group" },
  { k:"funding", label:"Funding route", ph:"DAAD, CSC, university scholarship…" },
  { k:"scholarship", label:"Scholarship" },
  { k:"deadline", label:"Application deadline", type:"date" },
  { k:"status", label:"Status", type:"select",
    opts:["Researching","Shortlisted","Contacted","Preparing","Applied","Interview","Accepted","Rejected"] },
  { k:"priority", label:"Priority", type:"select", opts:["Low","Medium","High","Dream"] },
  { k:"fit", label:"Fit score (0–100)", type:"range", min:0, max:100 },
  { k:"probability", label:"Acceptance probability % (your estimate)", type:"range", min:0, max:100 },
  { k:"website", label:"Website", type:"url" },
  { k:"requirements", label:"Requirements", type:"textarea", full:true, ph:"IELTS 7.0, GRE, 2 references…" },
  { k:"notes", label:"Notes", type:"textarea", full:true }
];

Modules.universities = {
  title:"University Tracker",
  state:{ q:"", status:"All" },
  render(view){
    const st = this.state;
    const unis = applyFilters(
      [...DB.all("unis")].sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999")),
      { q:st.q, fields:["name","country","professor","lab","funding","notes"], selects:[["status",st.status]] });
    view.innerHTML = `
      <div class="page-head">
        <div><h1>University Tracker</h1><p>The application pipeline — from long list to offer letter.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.addUni()">＋ Add university</button></div>
      </div>
      <div class="toolbar">
        <input type="search" placeholder="Search universities…" value="${U.esc(st.q)}" oninput="App.uniFilter('q',this.value,true)">
        <select onchange="App.uniFilter('status',this.value)">
          ${["All","Researching","Shortlisted","Contacted","Preparing","Applied","Interview","Accepted","Rejected"]
            .map(o=>`<option ${o===st.status?"selected":""}>${o}</option>`).join("")}
        </select>
        <span class="badge">${unis.length} shown</span>
      </div>
      ${unis.length ? `<div class="card"><div class="table-wrap"><table>
        <thead><tr><th>University</th><th>Country</th><th>Rank</th><th>Professor</th><th>Funding</th>
        <th>Deadline</th><th>Status</th><th>Priority</th><th>Fit</th><th>P(accept)</th></tr></thead>
        <tbody>${unis.map(u => `
          <tr onclick="App.editUni('${u.id}')">
            <td><strong>${U.esc(u.name)}</strong>${u.lab?`<div class="faint small">${U.esc(u.lab)}</div>`:""}</td>
            <td>${U.esc(u.country||"—")}</td><td class="mono">${u.ranking?"#"+u.ranking:"—"}</td>
            <td>${U.esc(u.professor||"—")}</td><td class="small">${U.esc(u.funding||"—")}</td>
            <td class="mono small ${U.daysUntil(u.deadline)!=null&&U.daysUntil(u.deadline)<=21?"kpi-danger":""}">${u.deadline?U.fmtDate(u.deadline)+(U.daysUntil(u.deadline)>=0?` (${U.daysUntil(u.deadline)}d)`:""):"—"}</td>
            <td><span class="badge ${["Accepted"].includes(u.status)?"ok":["Applied","Interview"].includes(u.status)?"acc":u.status==="Rejected"?"danger":""}">${U.esc(u.status||"—")}</span></td>
            <td><span class="badge ${u.priority==="Dream"?"violet":u.priority==="High"?"warn":""}">${U.esc(u.priority||"—")}</span></td>
            <td class="mono">${u.fit??"—"}</td><td class="mono">${u.probability!=null&&u.probability!==""?u.probability+"%":"—"}</td>
          </tr>`).join("")}</tbody></table></div></div>`
      : U.empty("⌂","No universities tracked","Build the long list first — 15 to 20 realistic options. Then trim by fit and funding.","Add first university","App.addUni()")}`;
  }
};
App.uniFilter = (k,v,deb) => { const f=()=>{Modules.universities.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addUni = () => App.editUni(null);
App.editUni = id => {
  const item = id ? DB.get("unis", id) : { status:"Researching", priority:"Medium" };
  Forms.open({ title:id?"Edit university":"Add university", schema:UNI_SCHEMA, item,
    onSave: async v => { if(!v.name){U.toast("University name required.","err");return false;}
      await DB.save("unis", v); U.toast("University saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("unis", id); U.toast("University removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.9 SUPERVISOR TRACKER ──────────────── */
const PROF_SCHEMA = [
  { k:"name", label:"Professor", full:true },
  { k:"university", label:"University" },
  { k:"lab", label:"Lab / group" },
  { k:"areas", label:"Research areas", full:true, ph:"PINNs, aeroelasticity, ROMs" },
  { k:"recentPapers", label:"Recent papers (read at least 2!)", type:"textarea", full:true },
  { k:"funding", label:"Funding availability", ph:"Advertised project, grant-funded…" },
  { k:"email", label:"Email" },
  { k:"website", label:"Website", type:"url" },
  { k:"status", label:"Status", type:"select",
    opts:["Not contacted","Drafting email","Contacted","Follow-up sent","In conversation","Meeting held","Closed"] },
  { k:"lastContact", label:"Last contact", type:"date" },
  { k:"reply", label:"Replied?", type:"select", opts:["","Yes","No","Auto-reply"] },
  { k:"priority", label:"Priority", type:"select", opts:["Low","Medium","High","Dream"] },
  { k:"compatibility", label:"Compatibility score (0–100)", type:"range", min:0, max:100 },
  { k:"notes", label:"Notes", type:"textarea", full:true }
];

Modules.supervisors = {
  title:"Supervisor Tracker",
  state:{ q:"", status:"All" },
  render(view){
    const st = this.state;
    const profs = applyFilters(
      [...DB.all("profs")].sort((a,b)=>(b.compatibility||0)-(a.compatibility||0)),
      { q:st.q, fields:["name","university","areas","lab","notes"], selects:[["status",st.status]] });
    const contacted = DB.all("profs").filter(p=>p.status&&p.status!=="Not contacted").length;
    const replied = DB.all("profs").filter(p=>p.reply==="Yes").length;
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Supervisor Tracker</h1><p>The right supervisor matters more than the ranking. Track fit, contact, and momentum.</p></div>
        <div class="actions">
          <span class="badge">contacted ${contacted}</span><span class="badge ok">replies ${replied}</span>
          <button class="btn btn-primary" onclick="App.addProf()">＋ Add supervisor</button></div>
      </div>
      <div class="toolbar">
        <input type="search" placeholder="Search professors…" value="${U.esc(st.q)}" oninput="App.profFilter('q',this.value,true)">
        <select onchange="App.profFilter('status',this.value)">
          ${["All","Not contacted","Drafting email","Contacted","Follow-up sent","In conversation","Meeting held","Closed"]
            .map(o=>`<option ${o===st.status?"selected":""}>${o}</option>`).join("")}
        </select>
        <span class="badge">${profs.length} shown</span>
      </div>
      ${profs.length ? `<div class="item-grid">${profs.map(p => `
        <div class="card item-card hoverable" onclick="App.editProf('${p.id}')">
          <div class="row" style="margin-bottom:8px">
            <span class="badge ${p.status==="In conversation"||p.status==="Meeting held"?"ok":p.status==="Contacted"||p.status==="Follow-up sent"?"acc":""}">${U.esc(p.status||"Not contacted")}</span>
            ${p.priority==="Dream"?`<span class="badge violet">dream</span>`:""}
            <span class="right mono small kpi-accent">${p.compatibility!=null&&p.compatibility!==""?p.compatibility+"% fit":""}</span></div>
          <h4>${U.esc(p.name)}</h4>
          <div class="meta">${U.esc(p.university||"")}${p.lab?` · ${U.esc(p.lab)}`:""}</div>
          <div class="tag-row">${U.tagRow(p.areas,"badge acc")}</div>
          <div class="foot">
            <span class="faint small">${p.lastContact?`last contact ${U.fmtDate(p.lastContact)}`:""}</span>
            ${p.reply==="Yes"?`<span class="badge ok">replied</span>`:p.reply==="No"?`<span class="badge">no reply</span>`:""}
          </div>
        </div>`).join("")}</div>`
      : U.empty("☺","No supervisors yet","Find professors whose last 3 papers excite you — those are the ones to track.","Add first supervisor","App.addProf()")}`;
  }
};
App.profFilter = (k,v,deb) => { const f=()=>{Modules.supervisors.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addProf = () => App.editProf(null);
App.editProf = id => {
  const item = id ? DB.get("profs", id) : { status:"Not contacted", priority:"Medium" };
  Forms.open({ title:id?"Edit supervisor":"Add supervisor", schema:PROF_SCHEMA, item,
    onSave: async v => { if(!v.name){U.toast("Professor name required.","err");return false;}
      await DB.save("profs", v); U.toast("Supervisor saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("profs", id); U.toast("Supervisor removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.10 PUBLICATION TRACKER ────────────── */
const PUB_SCHEMA = [
  { k:"title", label:"Paper title", full:true },
  { k:"venueType", label:"Venue type", type:"select", opts:["Journal","Conference","Workshop","Preprint"] },
  { k:"venue", label:"Journal / conference name" },
  { k:"stage", label:"Stage", type:"select", opts:["Idea","Writing","Submitted","Revision","Accepted","Published"] },
  { k:"progress", label:"Writing progress %", type:"range", min:0, max:100 },
  { k:"submissionDate", label:"Submission date", type:"date" },
  { k:"decisionDate", label:"Decision / revision due", type:"date" },
  { k:"coauthors", label:"Co-authors" },
  { k:"reviewerComments", label:"Reviewer comments", type:"textarea", full:true, rows:4 },
  { k:"notes", label:"Notes", type:"textarea", full:true }
];

Modules.publications = {
  title:"Publication Tracker",
  render(view){
    const pubs = [...DB.all("pubs")].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
    const stageCls = { Idea:"", Writing:"warn", Submitted:"acc", Revision:"violet", Accepted:"ok", Published:"ok" };
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Publication Tracker</h1><p>Even one first-author paper transforms an application. Track every manuscript's journey.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.addPub()">＋ New manuscript</button></div>
      </div>
      ${pubs.length ? `<div class="item-grid">${pubs.map(p => `
        <div class="card item-card hoverable" onclick="App.editPub('${p.id}')">
          <div class="row" style="margin-bottom:8px">
            <span class="badge ${stageCls[p.stage]||""}">${U.esc(p.stage||"Idea")}</span>
            <span class="badge">${U.esc(p.venueType||"")}</span></div>
          <h4>${U.esc(p.title||"Untitled manuscript")}</h4>
          <div class="meta">${U.esc(p.venue||"Venue TBD")}${p.coauthors?` · with ${U.esc(p.coauthors)}`:""}</div>
          <div class="bar"><span style="width:${U.pct(p.progress)}%"></span></div>
          <div class="foot"><span class="faint small">writing ${U.pct(p.progress)}%</span>
            <span class="faint small mono">${p.submissionDate?`submitted ${U.fmtDate(p.submissionDate)}`:""}</span></div>
        </div>`).join("")}</div>`
      : U.empty("✉","No manuscripts yet","Start with a conference paper or a preprint — the pipeline begins with one draft.","Start a manuscript","App.addPub()")}`;
  }
};
App.addPub = () => App.editPub(null);
App.editPub = id => {
  const item = id ? DB.get("pubs", id) : { stage:"Idea", venueType:"Journal", progress:0 };
  Forms.open({ title:id?"Edit manuscript":"New manuscript", schema:PUB_SCHEMA, item,
    onSave: async v => { if(!v.title){U.toast("Manuscript title required.","err");return false;}
      await DB.save("pubs", v); U.toast("Manuscript saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("pubs", id); U.toast("Manuscript removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.11 TASK MANAGER (KANBAN) ──────────── */
const TASK_SCHEMA = [
  { k:"title", label:"Task", full:true },
  { k:"category", label:"Category", type:"select",
    opts:["Research","Reading","Coding","Writing","Applications","Networking","Learning","University","Health"] },
  { k:"priority", label:"Priority", type:"select", opts:["Low","Medium","High"] },
  { k:"deadline", label:"Deadline", type:"date" },
  { k:"progress", label:"Progress %", type:"range", min:0, max:100 },
  { k:"recurring", label:"Recurring", type:"select", opts:["No","Daily","Weekly","Monthly"],
    hint:"When a recurring task is moved to Done, a fresh copy is created automatically." },
  { k:"status", label:"Column", type:"select", opts:["To Do","Doing","Done"] },
  { k:"notes", label:"Notes", type:"textarea", full:true }
];

/* All occurrences of tasks on a given ISO date: exact deadlines + projected recurring */
Compute.tasksOn = iso => {
  const day = new Date(iso + "T00:00");
  const out = [];
  DB.all("tasks").forEach(t => {
    const anchorISO = t.deadline || (t.createdAt ? new Date(t.createdAt).toISOString().slice(0,10) : null);
    if (!anchorISO) return;
    const rec = t.recurring && t.recurring !== "No" ? t.recurring : null;
    if (!rec){
      if (t.deadline === iso) out.push({ t, occurrence:false });
      return;
    }
    if (t.status === "Done") return;              // a done recurring task already respawned its successor
    if (iso < anchorISO) return;                  // recurrence starts at its anchor date
    const anchor = new Date(anchorISO + "T00:00");
    const match = rec === "Daily" ? true
      : rec === "Weekly" ? day.getDay() === anchor.getDay()
      : day.getDate() === anchor.getDate();       // Monthly: same day-of-month
    if (match) out.push({ t, occurrence: iso !== anchorISO });
  });
  return out.sort((a,b)=>({High:0,Medium:1,Low:2}[a.t.priority]??1)-({High:0,Medium:1,Low:2}[b.t.priority]??1));
};

Modules.tasks = {
  title:"Task Manager",
  state:{ view:"kanban", moff:0 },
  render(view){
    const tasks = DB.all("tasks");
    const cols = ["To Do","Doing","Done"];
    const st = this.state;

    /* ── shared header with view toggle ── */
    const head = `
      <div class="page-head">
        <div><h1>Task Board</h1><p>${st.view==="kanban"
          ?"Drag cards between columns. Recurring tasks respawn when completed."
          :"Click any date to see and manage that day\u2019s tasks. Weekly/monthly tasks repeat automatically."}</p></div>
        <div class="actions">
          <button class="btn ${st.view==="kanban"?"btn-primary":""}" onclick="App.taskView('kanban')">☰ Kanban</button>
          <button class="btn ${st.view==="calendar"?"btn-primary":""}" onclick="App.taskView('calendar')">▦ Calendar</button>
          <button class="btn btn-primary" onclick="App.addTask()">＋ New task</button></div>
      </div>`;

    if (st.view === "calendar"){
      const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + st.moff);
      const y = base.getFullYear(), mo = base.getMonth();
      const monthName = base.toLocaleString("en", { month:"long", year:"numeric" });
      const daysInMonth = new Date(y, mo+1, 0).getDate();
      const startDow = (new Date(y, mo, 1).getDay() + 6) % 7;   // Monday-first
      const todayISO = U.todayISO();
      let cells = ["Mo","Tu","We","Th","Fr","Sa","Su"].map(d=>`<div class="cal-dow">${d}</div>`).join("");
      for (let i=0;i<startDow;i++) cells += `<div class="cal-day blank"></div>`;
      let monthOpen = 0, monthDone = 0;
      for (let d=1; d<=daysInMonth; d++){
        const iso = `${y}-${String(mo+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
        const occ = Compute.tasksOn(iso);
        const open = occ.filter(o=>o.t.status!=="Done").length;
        const done = occ.length - open;
        monthOpen += open; monthDone += done;
        const overdue = iso < todayISO && open > 0;
        const hot = occ.some(o=>o.t.priority==="High" && o.t.status!=="Done");
        cells += `<div class="cal-day ${occ.length?"has-entry":""} ${iso===todayISO?"today":""}"
          onclick="App.openDay('${iso}')" title="${occ.length} task${occ.length===1?"":"s"}">
          <span>${d}</span>
          ${occ.length?`<span class="cal-count ${overdue?"late":hot?"hot":""}">${open||"✓"}</span>`:""}
        </div>`;
      }
      const weekly = tasks.filter(t=>t.recurring==="Weekly" && t.status!=="Done");
      view.innerHTML = head + `
        <div class="grid cols-3 mb">
          <div class="card span-2">
            <div class="cal-head">
              <button class="btn btn-sm" onclick="App.taskCal(-1)">‹</button>
              <h3 style="font-family:var(--font-display)">${monthName}</h3>
              <div class="row" style="gap:6px">
                ${st.moff!==0?`<button class="btn btn-sm" onclick="App.taskCal(0,true)">Today</button>`:""}
                <button class="btn btn-sm" onclick="App.taskCal(1)">›</button></div>
            </div>
            <div class="cal-grid">${cells}</div>
            <p class="hint">Number = open tasks that day (red when overdue, amber ring when a high-priority task is due). ✓ = all done.</p>
          </div>
          <div class="card">
            <div class="card-title"><h3>Weekly rituals</h3><span class="badge violet">↻ every week</span></div>
            ${weekly.length ? weekly.map(t => {
              const a = new Date((t.deadline||todayISO)+"T00:00");
              return `<div style="padding:8px 0;border-bottom:1px dashed var(--glass-border);cursor:pointer" onclick="App.editTask('${t.id}')">
                <div class="row"><span class="small" style="font-weight:600">${U.esc(t.title)}</span>
                  <span class="right badge">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][a.getDay()]}s</span></div>
                <div class="hint">${U.esc(t.category||"")} · next: ${t.deadline?U.fmtDate(t.deadline):"—"}</div></div>`; }).join("")
              : `<p class="muted small">No weekly tasks yet. Create a task, set Recurring to <strong>Weekly</strong> and give it a deadline — it will appear on that weekday every week.</p>`}
            <hr class="sep">
            <div class="row small"><span class="muted">This month</span>
              <span class="right mono">${monthOpen} open · ${monthDone} done</span></div>
          </div>
        </div>`;
      return;
    }

    view.innerHTML = head + `
      <div class="kanban">
        ${cols.map(col => {
          const list = tasks.filter(t => (t.status||"To Do") === col)
            .sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999"));
          return `<div class="card kan-col">
            <div class="kan-col-head"><h3>${col}</h3><span class="badge">${list.length}</span></div>
            <div class="kan-body" data-col="${col}"
              ondragover="event.preventDefault();this.classList.add('drag-over')"
              ondragleave="this.classList.remove('drag-over')"
              ondrop="App.dropTask(event,'${col}')">
              ${list.map(t => `
                <div class="card kan-card" draggable="true" data-id="${t.id}"
                  ondragstart="App.dragTask(event,'${t.id}')" ondragend="this.classList.remove('dragging')"
                  onclick="App.editTask('${t.id}')">
                  <h4>${U.esc(t.title)}</h4>
                  <div class="meta">
                    <span class="badge ${t.priority==="High"?"danger":t.priority==="Medium"?"warn":""}">${U.esc(t.priority||"Low")}</span>
                    <span class="badge">${U.esc(t.category||"General")}</span>
                    ${t.recurring&&t.recurring!=="No"?`<span class="badge violet">↻ ${U.esc(t.recurring)}</span>`:""}
                    ${t.deadline?`<span class="mono ${U.daysUntil(t.deadline)<0?"kpi-danger":U.daysUntil(t.deadline)<=3?"kpi-warn":"faint"}">${U.fmtDate(t.deadline)}</span>`:""}
                  </div>
                  ${+t.progress>0&&col!=="Done"?`<div class="bar"><span style="width:${U.pct(t.progress)}%"></span></div>`:""}
                </div>`).join("") || `<p class="muted small" style="text-align:center;padding:20px 0">Drop tasks here</p>`}
            </div>
          </div>`;
        }).join("")}
      </div>`;
  }
};
App.taskView = v => { Modules.tasks.state.view = v; Router.rerender(); };
App.taskCal = (step, reset) => { const st = Modules.tasks.state;
  st.moff = reset ? 0 : st.moff + step; Router.rerender(); };

/* ── day planner modal ── */
App.openDay = iso => {
  const occ = Compute.tasksOn(iso);
  const past = iso < U.todayISO();
  const m = U.modal(`
    <div class="modal-head"><h2>${U.fmtDate(iso)}</h2><button class="icon-btn" data-close>✕</button></div>
    ${occ.length ? occ.map(({t, occurrence}) => `
      <div class="row" style="padding:9px 0;border-bottom:1px dashed var(--glass-border);gap:10px;align-items:flex-start">
        <input type="checkbox" ${t.status==="Done"?"checked":""} style="margin-top:3px;accent-color:var(--acc)"
          onchange="App.dayToggle('${t.id}','${iso}')">
        <div style="flex:1;min-width:0">
          <div class="small" style="font-weight:600;${t.status==="Done"?"text-decoration:line-through;opacity:.55":""}">${U.esc(t.title)}</div>
          <div class="row small" style="gap:6px;margin-top:4px;flex-wrap:wrap">
            <span class="badge ${t.priority==="High"?"danger":t.priority==="Medium"?"warn":""}">${U.esc(t.priority||"Low")}</span>
            <span class="badge">${U.esc(t.category||"General")}</span>
            ${t.recurring&&t.recurring!=="No"?`<span class="badge violet">↻ ${U.esc(t.recurring)}${occurrence?" (repeat)":""}</span>`:""}
          </div>
        </div>
        <button class="btn btn-sm" onclick="App.editTask('${t.id}')">Edit</button>
      </div>`).join("")
      : `<p class="muted small" style="padding:10px 0">Nothing scheduled${past?" — and nothing was":""} on this date.</p>`}
    <div class="modal-foot">
      <button class="btn" data-close>Close</button>
      <button class="btn btn-primary" onclick="App.addTaskOn('${iso}')">＋ Add task on this date</button>
    </div>`);
};
App.addTaskOn = iso => {
  Forms.open({ title:`New task — ${U.fmtDate(iso)}`, schema:TASK_SCHEMA,
    item:{ status:"To Do", priority:"Medium", recurring:"No", progress:0, category:"Research", deadline:iso },
    onSave: async v => { if(!v.title){U.toast("Task needs a title.","err");return false;}
      if (v.status==="Done") v.progress = 100;
      await DB.save("tasks", v); U.toast("Task scheduled."); Router.rerender(); } });
};
/* checkbox in day view: complete (with recurring respawn) or reopen, then refresh the modal */
App.dayToggle = async (id, iso) => {
  const t = DB.get("tasks", id); if (!t) return;
  if (t.status !== "Done"){
    t.status = "Done"; t.progress = 100; t.completedAt = Date.now();
    await DB.save("tasks", t);
    if (t.recurring && t.recurring !== "No"){
      const next = { ...t }; delete next.id; delete next.createdAt; delete next.completedAt;
      next.status = "To Do"; next.progress = 0;
      const base = new Date((t.deadline || iso) + "T00:00");
      base.setDate(base.getDate() + (t.recurring==="Daily"?1:t.recurring==="Weekly"?7:30));
      next.deadline = base.toISOString().slice(0,10);
      await DB.save("tasks", next);
      U.toast(`Done — next ${t.recurring.toLowerCase()} occurrence scheduled for ${U.fmtDate(next.deadline)}.`);
    } else U.toast("Task completed.");
  } else {
    t.status = "To Do"; t.progress = 0; delete t.completedAt;
    await DB.save("tasks", t); U.toast("Task reopened.");
  }
  Router.rerender();
  App.openDay(iso);
};

App.dragTask = (e, id) => { e.dataTransfer.setData("text/plain", id); e.target.classList.add("dragging"); };
App.dropTask = async (e, col) => {
  e.preventDefault();
  e.currentTarget.classList.remove("drag-over");
  const id = e.dataTransfer.getData("text/plain");
  const t = DB.get("tasks", id); if (!t) return;
  const wasDone = t.status === "Done";
  t.status = col;
  if (col === "Done"){ t.progress = 100; t.completedAt = Date.now(); }
  await DB.save("tasks", t);
  // recurring respawn
  if (col === "Done" && !wasDone && t.recurring && t.recurring !== "No"){
    const next = { ...t }; delete next.id; delete next.createdAt; delete next.completedAt;
    next.status = "To Do"; next.progress = 0;
    if (t.deadline){
      const d = new Date(t.deadline+"T00:00");
      d.setDate(d.getDate() + (t.recurring==="Daily"?1:t.recurring==="Weekly"?7:30));
      next.deadline = d.toISOString().slice(0,10);
    }
    await DB.save("tasks", next);
    U.toast(`Recurring task rescheduled (${t.recurring.toLowerCase()}).`);
  }
  Router.rerender();
};
App.addTask = () => App.editTask(null);
App.editTask = id => {
  const item = id ? DB.get("tasks", id) : { status:"To Do", priority:"Medium", recurring:"No", progress:0, category:"Research" };
  Forms.open({ title:id?"Edit task":"New task", schema:TASK_SCHEMA, item,
    onSave: async v => { if(!v.title){U.toast("Task needs a title.","err");return false;}
      if (v.status==="Done") v.progress = 100;
      await DB.save("tasks", v); U.toast("Task saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("tasks", id); U.toast("Task deleted."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.12 TIMELINE ───────────────────────── */
const MS_SCHEMA = [
  { k:"title", label:"Milestone", full:true },
  { k:"date", label:"Date", type:"date" },
  { k:"desc", label:"Description", type:"textarea", full:true },
  { k:"done", label:"Completed", type:"select", opts:["No","Yes"] }
];

Modules.timeline = {
  title:"Timeline",
  render(view){
    const ms = [...DB.all("milestones")].sort((a,b)=>a.date.localeCompare(b.date));
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Mission Timeline</h1><p>The route to January 2027, milestone by milestone. Each one has its own countdown.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.addMs()">＋ Add milestone</button></div>
      </div>
      <div class="card countdown mb">
        <div><div class="t-label">Global countdown · 1 January 2027</div>
          <div class="count-cells" id="tlCountdown"></div></div>
        <div class="count-scan"></div>
      </div>
      <div class="card">
        ${ms.length ? `<div class="tl">${ms.map(m => {
          const d = U.daysUntil(m.date);
          const cls = m.done==="Yes" ? "done" : d < 0 ? "past" : "";
          return `<div class="tl-item ${cls}" style="cursor:pointer" onclick="App.editMs('${m.id}')">
            <div class="tl-date">${U.fmtDate(m.date)}</div>
            <h4>${m.done==="Yes"?"✓ ":""}${U.esc(m.title)}</h4>
            <p>${U.esc(m.desc||"")}</p>
            <span class="tl-eta">${m.done==="Yes" ? "completed" : d>=0 ? `T-minus ${d} day${d===1?"":"s"}` : `${-d} days overdue`}</span>
          </div>`; }).join("")}</div>`
        : U.empty("⇢","No milestones","Break the mission into checkpoints — literature base, outreach, drafts, submissions.","Add milestone","App.addMs()")}
      </div>`;

    const cd = U.$("#tlCountdown");
    const tick = () => {
      const msLeft = CONFIG.DEADLINE - new Date();
      const d = Math.max(0,Math.floor(msLeft/86400000)), h = Math.max(0,Math.floor(msLeft/3600000)%24),
            m = Math.max(0,Math.floor(msLeft/60000)%60), s = Math.max(0,Math.floor(msLeft/1000)%60);
      cd.innerHTML = [[d,"days"],[h,"hours"],[m,"min"],[s,"sec"]]
        .map(([n,u])=>`<div class="count-cell"><div class="num">${String(n).padStart(2,"0")}</div><div class="unit">${u}</div></div>`).join("");
    };
    tick(); Router.interval = setInterval(tick, 1000);
  }
};
App.addMs = () => App.editMs(null);
App.editMs = id => {
  const item = id ? DB.get("milestones", id) : { date:U.todayISO(), done:"No" };
  Forms.open({ title:id?"Edit milestone":"Add milestone", schema:MS_SCHEMA, item,
    onSave: async v => { if(!v.title||!v.date){U.toast("Title and date required.","err");return false;}
      await DB.save("milestones", v); U.toast("Milestone saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("milestones", id); U.toast("Milestone removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.13 / 7.14 WEEKLY & MONTHLY REVIEW ─── */
function reviewHTML(kind, offset){
  const now = new Date();
  let from, to, label;
  if (kind === "weekly"){
    const d = new Date(now); d.setDate(d.getDate() + offset*7);
    const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay()+6)%7));
    const sun = new Date(mon); sun.setDate(mon.getDate()+6);
    from = mon.toISOString().slice(0,10); to = sun.toISOString().slice(0,10);
    label = `${U.fmtDate(from)} → ${U.fmtDate(to)} · ${U.weekKey(from)}`;
  } else {
    const d = new Date(now.getFullYear(), now.getMonth()+offset, 1);
    from = d.toISOString().slice(0,10);
    to = new Date(d.getFullYear(), d.getMonth()+1, 0).toISOString().slice(0,10);
    label = d.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  }
  const entries = Compute.entriesInRange(from, to);
  const a = Compute.aggregate(entries);
  const papersInRange = DB.all("papers").filter(p => {
    const dd = p.dateAdded || new Date(p.createdAt).toISOString().slice(0,10);
    return dd >= from && dd <= to;
  });
  const tasksDone = DB.all("tasks").filter(t => t.completedAt &&
    new Date(t.completedAt).toISOString().slice(0,10) >= from &&
    new Date(t.completedAt).toISOString().slice(0,10) <= to);

  // automatic recommendations
  const recs = [];
  const target = kind==="weekly" ? {hours:30, papers:4, days:5} : {hours:120, papers:15, days:20};
  if (a.days < target.days) recs.push(`Consistency gap: only ${a.days} logged day${a.days===1?"":"s"}. Aim for ${target.days}. The streak beats the sprint.`);
  if (a.hours < target.hours) recs.push(`Hours below target (${a.hours}h / ${target.hours}h). Protect two deep-work blocks per day.`);
  if (a.papers < target.papers) recs.push(`Reading pace is low (${a.papers} / ${target.papers} papers). One annotated paper per day compounds fast.`);
  if (a.programming < a.research * .4) recs.push(`Programming hours lag research hours — top candidates ship code, not just notes.`);
  const dir = Compute.direction();
  if (dir.missing.length > 12) recs.push(`Reading is narrow: ${dir.missing.length} areas untouched. Skim one survey paper from a new area.`);
  if (!recs.length) recs.push("On track across all signals — hold the pace and start converting notes into a manuscript draft.");

  return { html: `
    <div class="grid cols-4 mb">
      ${[["Logged days", a.days],["Hours worked", a.hours],["Research h", a.research],["Programming h", a.programming],
         ["Papers read", a.papers],["Papers added", papersInRange.length],["Tasks completed", tasksDone.length],
         ["Avg score", a.score]]
        .map(([l,v])=>`<div class="card"><div class="kpi"><span class="kpi-label">${l}</span>
          <span class="kpi-value" style="font-size:22px">${v}</span></div></div>`).join("")}
    </div>
    <div class="grid cols-2 mb">
      <div class="card"><div class="card-title"><h3>Achievements & wins</h3></div>
        ${a.wins.length ? a.wins.map(w=>`<p class="small" style="margin:6px 0">🏆 ${U.esc(w)}</p>`).join("")
          : `<p class="muted small">No wins recorded in the journal for this period.</p>`}
        <hr class="sep"><div class="card-title"><h3>Lessons learned</h3></div>
        ${a.lessons.length ? a.lessons.map(w=>`<p class="small" style="margin:6px 0">◆ ${U.esc(w)}</p>`).join("")
          : `<p class="muted small">Nothing logged.</p>`}</div>
      <div class="card"><div class="card-title"><h3>Weaknesses & difficulties</h3></div>
        ${a.difficulties.length ? a.difficulties.map(w=>`<p class="small" style="margin:6px 0">▽ ${U.esc(w)}</p>`).join("")
          : `<p class="muted small">No difficulties recorded — either a great period or an honest-logging gap.</p>`}
        <hr class="sep"><div class="card-title"><h3>Recommendations</h3></div>
        ${recs.map(r=>`<p class="small" style="margin:6px 0">→ ${U.esc(r)}</p>`).join("")}</div>
    </div>`, label, from, to, agg:a };
}

Modules.weekly = {
  title:"Weekly Review", state:{ offset:0 },
  render(view){
    const { html, label } = reviewHTML("weekly", this.state.offset);
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Weekly Review</h1><p>Auto-summarised from your journal, library and task board.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.reviewNav('weekly',-1)">‹ Previous</button>
          <span class="badge acc" style="align-self:center">${label}</span>
          <button class="btn" onclick="App.reviewNav('weekly',1)" ${this.state.offset>=0?"disabled":""}>Next ›</button>
        </div>
      </div>${html}
      ${Modules.promises.reviewCard(this.state.offset)}
      <div class="card"><div class="card-title"><h3>Hours this week</h3></div>
        <div class="chart-box short"><canvas id="chWeek"></canvas></div></div>`;
    const { from } = reviewHTML("weekly", this.state.offset);
    const map = Compute.journalByDate();
    const days = []; const start = new Date(from+"T00:00");
    for (let i=0;i<7;i++){ const d=new Date(start); d.setDate(start.getDate()+i); days.push(d.toISOString().slice(0,10)); }
    Charts.make("chWeek", { type:"bar",
      data:{ labels: days.map(d=>new Date(d+"T00:00").toLocaleDateString(undefined,{weekday:"short"})),
        datasets:[
          { label:"Research", data:days.map(d=>+(map[d]?.researchHours||0)), backgroundColor:"rgba(87,185,255,.75)", borderRadius:5, stack:"h" },
          { label:"Programming", data:days.map(d=>+(map[d]?.programmingHours||0)), backgroundColor:"rgba(159,124,255,.75)", borderRadius:5, stack:"h" }]},
      options:{ plugins:{legend:{position:"bottom"}}, scales:{ x:{stacked:true}, y:{stacked:true, beginAtZero:true} }}});
  }
};
Modules.monthly = {
  title:"Monthly Review", state:{ offset:0 },
  render(view){
    const { html, label, from, to } = reviewHTML("monthly", this.state.offset);
    const dir = Compute.direction();
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Monthly Review</h1><p>The month in numbers: growth, direction, and skill movement.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.reviewNav('monthly',-1)">‹ Previous</button>
          <span class="badge acc" style="align-self:center">${label}</span>
          <button class="btn" onclick="App.reviewNav('monthly',1)" ${this.state.offset>=0?"disabled":""}>Next ›</button>
        </div>
      </div>${html}
      <div class="grid cols-2">
        <div class="card"><div class="card-title"><h3>Daily hours across the month</h3></div>
          <div class="chart-box"><canvas id="chMonth"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Research direction snapshot</h3></div>
          <p class="small muted">Dominant: <strong>${U.esc(dir.dominant||"—")}</strong> · coverage ${dir.coverage}% · depth ${dir.knowledge}%</p>
          <div class="tag-row mt">${dir.strong.map(a=>`<span class="badge ok">${U.esc(a)}</span>`).join("")}</div>
          <hr class="sep">
          <div class="card-title"><h3>Skill snapshot (top groups)</h3></div>
          ${U.barRow("Research domain", Compute.skillAvg("research"))}
          ${U.barRow("Programming", Compute.skillAvg("programming"))}
          ${U.barRow("Writing", Compute.skillAvg("publication"))}
          ${U.barRow("Communication", Compute.skillAvg("networking"))}
        </div>
      </div>`;
    const map = Compute.journalByDate();
    const days = []; const d0 = new Date(from+"T00:00"), d1 = new Date(to+"T00:00");
    for (let d = new Date(d0); d <= d1; d.setDate(d.getDate()+1)) days.push(d.toISOString().slice(0,10));
    Charts.make("chMonth", { type:"line",
      data:{ labels: days.map(d=>d.slice(8)), datasets:[{ label:"Hours",
        data: days.map(d=>+(map[d]?.hours||0)), borderColor:"#57b9ff", tension:.35,
        fill:true, backgroundColor:"rgba(87,185,255,.1)", pointRadius:2 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{beginAtZero:true} }}});
  }
};
App.reviewNav = (kind, d) => { Modules[kind].state.offset = Math.min(0, Modules[kind].state.offset + d); Router.rerender(); };

/* ───────────────────────── 7.15 AI MENTOR ──────────────────────── */
const MENTOR_SCHEMA = [
  { k:"date", label:"Date", type:"date", group:"Session" },
  { k:"scope", label:"Scope", type:"select", opts:["Daily","Weekly advice","Monthly advice"], group:"Session" },
  { k:"feedback", label:"Pasted AI feedback (ChatGPT / Claude / mentor)", type:"textarea", full:true, rows:6, group:"Session",
    ph:"Paste the full feedback here…" },
  { k:"grade", label:"Today's grade (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"researchQuality", label:"Research quality (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"programming", label:"Programming (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"criticalThinking", label:"Critical thinking (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"consistency", label:"Consistency (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"industryRelevance", label:"Industry relevance (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"researchDirection", label:"Research direction (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"overallReadiness", label:"Overall readiness (0–10)", type:"range", min:0, max:10, group:"Scores" },
  { k:"recommendations", label:"Recommendations extracted", type:"textarea", full:true, rows:3, group:"Actions" }
];

Modules.mentor = {
  title:"AI Mentor",
  render(view){
    const sessions = [...DB.all("mentor")].sort((a,b)=>b.date.localeCompare(a.date));
    const latest = sessions[0];
    const dims = [["grade","Grade"],["researchQuality","Research quality"],["programming","Programming"],
      ["criticalThinking","Critical thinking"],["consistency","Consistency"],
      ["industryRelevance","Industry relevance"],["researchDirection","Research direction"],
      ["overallReadiness","Overall readiness"]];
    view.innerHTML = `
      <div class="page-head">
        <div><h1>AI Mentor Log</h1>
        <p>Paste external AI feedback here, grade yourself on eight dimensions, and watch the trend — the mentor's memory outlives the chat.</p></div>
        <div class="actions"><button class="btn btn-primary" onclick="App.addMentor()">＋ Log session</button></div>
      </div>
      ${latest ? `
      <div class="grid cols-3 mb">
        <div class="card span-2"><div class="card-title"><h3>Latest assessment — ${U.fmtDate(latest.date)}</h3>
          <span class="badge">${U.esc(latest.scope||"Daily")}</span></div>
          <div class="row" style="gap:14px;align-items:flex-start">
            <div class="grade-pill">${latest.grade??"—"}</div>
            <div style="flex:1">
              ${dims.slice(1).map(([k,l]) => U.barRow(l, (latest[k]??0)*10)).join("")}
            </div>
          </div>
          ${latest.recommendations?`<hr class="sep"><div class="small"><strong>Recommendations:</strong> ${U.esc(latest.recommendations)}</div>`:""}
        </div>
        <div class="card"><div class="card-title"><h3>Score trend</h3></div>
          <div class="chart-box short"><canvas id="chMentor"></canvas></div></div>
      </div>` : ""}

      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Weekly advice</h3></div>
          ${sessions.filter(s=>s.scope==="Weekly advice").slice(0,3).map(s =>
            `<div style="padding:8px 0;border-bottom:1px dashed var(--glass-border)">
              <div class="small mono kpi-accent">${U.fmtDate(s.date)}</div>
              <p class="small muted" style="margin:4px 0 0">${U.esc((s.feedback||s.recommendations||"").slice(0,240))}</p></div>`).join("")
            || `<p class="muted small">No weekly advice logged. Ask your AI mentor for a weekly assessment and store it here.</p>`}</div>
        <div class="card"><div class="card-title"><h3>Monthly advice</h3></div>
          ${sessions.filter(s=>s.scope==="Monthly advice").slice(0,3).map(s =>
            `<div style="padding:8px 0;border-bottom:1px dashed var(--glass-border)">
              <div class="small mono kpi-accent">${U.fmtDate(s.date)}</div>
              <p class="small muted" style="margin:4px 0 0">${U.esc((s.feedback||s.recommendations||"").slice(0,240))}</p></div>`).join("")
            || `<p class="muted small">No monthly advice yet.</p>`}</div>
      </div>

      <div class="card"><div class="card-title"><h3>All sessions</h3><span class="badge">${sessions.length}</span></div>
        ${sessions.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Scope</th><th>Grade</th><th>Research</th><th>Programming</th><th>Consistency</th><th>Readiness</th></tr></thead>
          <tbody>${sessions.map(s=>`<tr onclick="App.editMentor('${s.id}')">
            <td class="mono">${U.fmtDate(s.date)}</td><td>${U.esc(s.scope||"Daily")}</td>
            <td class="mono">${s.grade??"—"}</td><td class="mono">${s.researchQuality??"—"}</td>
            <td class="mono">${s.programming??"—"}</td><td class="mono">${s.consistency??"—"}</td>
            <td class="mono">${s.overallReadiness??"—"}</td></tr>`).join("")}</tbody></table></div>`
        : U.empty("☉","No mentor sessions","After each AI review of your progress, log the scores and advice here to build a longitudinal record.","Log first session","App.addMentor()")}
      </div>`;

    if (sessions.length){
      const asc = [...sessions].reverse();
      Charts.make("chMentor", { type:"line",
        data:{ labels: asc.map(s=>s.date.slice(5)), datasets:[
          { label:"Grade", data: asc.map(s=>+s.grade||0), borderColor:"#57b9ff", tension:.3, pointRadius:2 },
          { label:"Readiness", data: asc.map(s=>+s.overallReadiness||0), borderColor:"#3ddc97", tension:.3, pointRadius:2 }]},
        options:{ plugins:{legend:{position:"bottom"}}, scales:{ y:{min:0,max:10} }}});
    }
  }
};
App.addMentor = () => App.editMentor(null);
App.editMentor = id => {
  const item = id ? DB.get("mentor", id) : { date:U.todayISO(), scope:"Daily" };
  Forms.open({ title:id?"Edit session":"Log mentor session", schema:MENTOR_SCHEMA, item,
    onSave: async v => { if(!v.date){U.toast("Date required.","err");return false;}
      await DB.save("mentor", v); U.toast("Session logged."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("mentor", id); U.toast("Session removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.16 READINESS ENGINE ───────────────── */
Modules.readiness = {
  title:"PhD Readiness Engine",
  render(view){
    const r = Compute.readiness();
    const W = CONFIG.READINESS_WEIGHTS;
    const rows = [
      ["research","Research readiness","Paper volume, domain skills, ideation"],
      ["programming","Programming readiness","Average of programming & methods skills"],
      ["publication","Publication readiness","Manuscript pipeline stage + writing skill"],
      ["networking","Networking readiness","Supervisor outreach, replies, people skills"],
      ["application","Application readiness","University pipeline stage + English"],
      ["industry","Industry readiness","Industry relevance of the papers you read"]
    ];
    const verdict = r.overall>=80 ? ["Flight ready","ok","You are competitive for top programmes. Convert readiness into submitted applications."]
      : r.overall>=55 ? ["On trajectory","acc","Solid base. Push the weakest dimension below and keep the streak alive."]
      : r.overall>=30 ? ["Climbing","warn","Foundations are forming. Prioritise literature volume and one programming project."]
      : ["Pre-flight","danger","Early stage — everything you log from here moves this number."];
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Readiness Engine</h1>
        <p>A weighted composite of six dimensions, recomputed live from every module in the system.</p></div>
      </div>
      <div class="grid cols-3 mb">
        <div class="card countdown span-2">
          <div><div class="t-label">Overall PhD readiness</div>
            <div style="font-family:var(--font-mono);font-size:56px;font-weight:700;text-shadow:0 0 26px rgba(87,185,255,.5)">${r.overall}%</div>
            <span class="badge ${verdict[1]}" style="font-size:12px">${verdict[0]}</span>
            <p class="small muted" style="max-width:420px">${verdict[2]}</p></div>
          <div class="count-scan"></div>
        </div>
        <div class="card"><div class="card-title"><h3>Dimension radar</h3></div>
          <div class="chart-box short"><canvas id="chReady"></canvas></div></div>
      </div>
      <div class="card">
        <div class="card-title"><h3>Weighted breakdown</h3><span class="badge">weights sum to 100%</span></div>
        ${rows.map(([k, label, desc]) => `
          <div style="padding:10px 0;border-bottom:1px dashed var(--glass-border)">
            <div class="row"><strong class="small">${label}</strong>
              <span class="badge">${Math.round(W[k]*100)}% weight</span>
              <span class="right mono ${r[k]>=70?"kpi-ok":r[k]>=40?"kpi-accent":"kpi-warn"}">${U.pct(r[k])}%</span></div>
            <div class="bar mt" style="margin-top:8px"><span style="width:${U.pct(r[k])}%"></span></div>
            <div class="hint">${desc} · contributes ${(r[k]*W[k]).toFixed(1)} pts to overall</div>
          </div>`).join("")}
      </div>`;
    Charts.make("chReady", { type:"radar",
      data:{ labels: rows.map(r=>r[1].replace(" readiness","")),
        datasets:[{ label:"Readiness", data: rows.map(([k])=>U.pct(r[k])),
          borderColor:"#57b9ff", backgroundColor:"rgba(87,185,255,.2)", pointRadius:3 }]},
      options:{ plugins:{legend:{display:false}},
        scales:{ r:{min:0,max:100,ticks:{display:false},grid:{color:Charts.base().grid},angleLines:{color:Charts.base().grid}} }}});
  }
};

/* ───────────────────────── 7.17 ANALYTICS ──────────────────────── */
Modules.analytics = {
  title:"Analytics",
  render(view){
    const journal = DB.all("journal");
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Analytics</h1><p>Every trend in one place — effort, reading, skills, direction, and pipeline.</p></div>
      </div>
      <div class="card mb"><div class="card-title"><h3>Consistency heatmap — last 26 weeks</h3>
        <span class="badge acc">streak ${Compute.streak()}d</span></div>
        <div class="heatmap" id="heatmap"></div>
        <div class="hint">Colour = day score (journal-derived). Darker is better.</div></div>
      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Hours worked — 30 days</h3></div>
          <div class="chart-box"><canvas id="anHours"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Reading progress (cumulative papers)</h3></div>
          <div class="chart-box"><canvas id="anReading"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Weekly productivity score</h3></div>
          <div class="chart-box"><canvas id="anWeekly"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Monthly productivity score</h3></div>
          <div class="chart-box"><canvas id="anMonthly"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Research areas</h3></div>
          <div class="chart-box"><canvas id="anAreas"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Skill portfolio radar</h3></div>
          <div class="chart-box"><canvas id="anRadar"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Paper timeline (by publication year)</h3></div>
          <div class="chart-box"><canvas id="anYears"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Application pipeline</h3></div>
          <div class="chart-box"><canvas id="anApps"></canvas></div></div>
      </div>`;

    /* heatmap */
    const map = Compute.journalByDate();
    const hm = U.$("#heatmap");
    const cells = [];
    const start = new Date(); start.setDate(start.getDate() - (26*7 - 1));
    start.setDate(start.getDate() - ((start.getDay()+6)%7)); // align Monday
    for (let d = new Date(start); d <= new Date(); d.setDate(d.getDate()+1)){
      const iso = d.toISOString().slice(0,10);
      const sc = Compute.dayScore(map[iso]);
      const lvl = sc===0?0 : sc<30?1 : sc<55?2 : sc<80?3 : 4;
      cells.push(`<div class="hm-cell ${lvl?`hm-${lvl}`:""}" title="${U.fmtDate(iso)} — score ${sc}"></div>`);
    }
    hm.innerHTML = cells.join("");

    /* hours 30d */
    const d30 = []; for (let i=29;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i); d30.push(d.toISOString().slice(0,10)); }
    Charts.make("anHours", { type:"bar",
      data:{ labels:d30.map(d=>d.slice(5)), datasets:[
        { label:"Research", data:d30.map(d=>+(map[d]?.researchHours||0)), backgroundColor:"rgba(87,185,255,.75)", stack:"a" },
        { label:"Programming", data:d30.map(d=>+(map[d]?.programmingHours||0)), backgroundColor:"rgba(159,124,255,.75)", stack:"a" },
        { label:"Other", data:d30.map(d=>Math.max(0,(+(map[d]?.hours||0))-(+(map[d]?.researchHours||0))-(+(map[d]?.programmingHours||0)))), backgroundColor:"rgba(61,220,151,.55)", stack:"a" }]},
      options:{ plugins:{legend:{position:"bottom"}}, scales:{ x:{stacked:true,ticks:{maxTicksLimit:10}}, y:{stacked:true,beginAtZero:true} }}});

    /* cumulative reading */
    const papers = [...DB.all("papers")].sort((a,b)=>
      (a.dateAdded||new Date(a.createdAt).toISOString()).localeCompare(b.dateAdded||new Date(b.createdAt).toISOString()));
    let cum = 0;
    Charts.make("anReading", { type:"line",
      data:{ labels: papers.map(p=>(p.dateAdded||new Date(p.createdAt).toISOString().slice(0,10)).slice(0,10)),
        datasets:[{ data: papers.map(()=>++cum), borderColor:"#3ddc97", tension:.25, fill:true,
          backgroundColor:"rgba(61,220,151,.1)", pointRadius:0 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ x:{ticks:{maxTicksLimit:8}}, y:{beginAtZero:true,ticks:{precision:0}} }}});

    /* weekly + monthly productivity */
    const byWeek = {}, byMonth = {};
    journal.forEach(e => {
      const wk = U.weekKey(e.date), mo = U.monthKey(e.date);
      (byWeek[wk] = byWeek[wk]||[]).push(Compute.dayScore(e));
      (byMonth[mo] = byMonth[mo]||[]).push(Compute.dayScore(e));
    });
    const wks = Object.keys(byWeek).sort().slice(-12);
    Charts.make("anWeekly", { type:"bar",
      data:{ labels:wks, datasets:[{ data:wks.map(w=>Math.round(U.avg(byWeek[w]))),
        backgroundColor:"rgba(87,185,255,.75)", borderRadius:5 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{min:0,max:100} }}});
    const mos = Object.keys(byMonth).sort().slice(-12);
    Charts.make("anMonthly", { type:"line",
      data:{ labels:mos, datasets:[{ data:mos.map(m=>Math.round(U.avg(byMonth[m]))),
        borderColor:"#ffb454", tension:.3, pointRadius:3 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{min:0,max:100} }}});

    /* areas pie */
    const counts = Compute.areaCounts();
    const areas = Object.keys(CONFIG.AREAS).filter(a=>counts[a]>0);
    Charts.make("anAreas", { type:"pie",
      data:{ labels:areas, datasets:[{ data:areas.map(a=>counts[a]), backgroundColor:Charts.palette(), borderWidth:0 }]},
      options:{ plugins:{legend:{position:"right", labels:{boxWidth:10}}} }});

    /* skills radar */
    const skills = [...DB.all("skills")].sort((a,b)=>b.current-a.current).slice(0,12);
    Charts.make("anRadar", { type:"radar",
      data:{ labels:skills.map(s=>s.name), datasets:[
        { label:"Current", data:skills.map(s=>+s.current||0), borderColor:"#57b9ff", backgroundColor:"rgba(87,185,255,.18)", pointRadius:2 }]},
      options:{ plugins:{legend:{display:false}},
        scales:{ r:{min:0,max:100,ticks:{display:false},grid:{color:Charts.base().grid},angleLines:{color:Charts.base().grid}} }}});

    /* years histogram */
    const yc = {};
    DB.all("papers").forEach(p=>{ if(p.year) yc[p.year]=(yc[p.year]||0)+1; });
    const yrs = Object.keys(yc).sort();
    Charts.make("anYears", { type:"bar",
      data:{ labels:yrs, datasets:[{ data:yrs.map(y=>yc[y]), backgroundColor:"rgba(159,124,255,.75)", borderRadius:5 }]},
      options:{ plugins:{legend:{display:false}}, scales:{ y:{beginAtZero:true,ticks:{precision:0}} }}});

    /* application funnel */
    const stages = ["Researching","Shortlisted","Contacted","Preparing","Applied","Interview","Accepted"];
    Charts.make("anApps", { type:"bar",
      data:{ labels:stages, datasets:[{ data:stages.map(s=>DB.all("unis").filter(u=>u.status===s).length),
        backgroundColor:Charts.palette(), borderRadius:5 }]},
      options:{ indexAxis:"y", plugins:{legend:{display:false}}, scales:{ x:{beginAtZero:true,ticks:{precision:0}} }}});
  }
};

/* ───────────────────────── 7.18 GLOBAL SEARCH ──────────────────── */
Modules.search = {
  title:"Global Search",
  state:{ q:"" },
  render(view, params){
    if (params?.q != null) this.state.q = params.q;
    const q = this.state.q.trim();
    const sources = [
      { name:"Papers", coll:"papers", icon:"▤", fields:["title","authors","keywords","summary","journal","software"],
        line:p=>[p.title, `${p.authors||""} ${p.year||""}`], open:p=>`App.viewPaper('${p.id}')` },
      { name:"Ideas", coll:"ideas", icon:"✦", fields:["title","description","tags"],
        line:i=>[i.title, i.description], open:i=>`App.editIdea('${i.id}')` },
      { name:"Journal", coll:"journal", icon:"✎", fields:["date","reflection","tasksDone","wins","lessons","idea","questions"],
        line:e=>[U.fmtDate(e.date), e.reflection||e.tasksDone], open:e=>`App.openJournal('${e.date}')` },
      { name:"Universities", coll:"unis", icon:"⌂", fields:["name","country","professor","lab","notes","funding"],
        line:u=>[u.name, `${u.country||""} · ${u.status||""}`], open:u=>`App.editUni('${u.id}')` },
      { name:"Supervisors", coll:"profs", icon:"☺", fields:["name","university","areas","notes"],
        line:p=>[p.name, `${p.university||""} · ${p.areas||""}`], open:p=>`App.editProf('${p.id}')` },
      { name:"Tasks", coll:"tasks", icon:"☰", fields:["title","category","notes"],
        line:t=>[t.title, `${t.status||""} · ${t.category||""}`], open:t=>`App.editTask('${t.id}')` },
      { name:"Opportunities", coll:"opps", icon:"⚑", fields:["title","university","supervisor","country","requiredSkills","notes"],
        line:o=>[o.title, `${o.university||""} · ${o.country||""} · ${o.status||""}`], open:o=>`App.editOpp('${o.id}')` },
      { name:"Courses", coll:"courses", icon:"✱", fields:["title","platform","instructor","topics","linkedSkills","notes"],
        line:c=>[c.title, `${c.platform||""} · ${c.status||""} · ${c.progress||0}%`], open:c=>`App.editCourse('${c.id}')` },
      { name:"Links", coll:"links", icon:"⛓", fields:["title","url","tags","notes","category"],
        line:l=>[l.title, l.url], open:l=>`App.editLink('${l.id}')` },
      { name:"Web links", coll:"links", icon:"❐", fields:["title","url","category","tags","notes"],
        line:l=>[l.title||l.url, `${linkHost(l.url)} · ${l.category||l.type||""}`], open:l=>`App.editLink('${l.id}')` },
      { name:"Publications", coll:"pubs", icon:"✉", fields:["title","venue","reviewerComments","notes"],
        line:p=>[p.title, `${p.stage||""} · ${p.venue||""}`], open:p=>`App.editPub('${p.id}')` },
      { name:"Mentor sessions", coll:"mentor", icon:"☉", fields:["feedback","recommendations","date"],
        line:m=>[`Session ${U.fmtDate(m.date)}`, m.recommendations||m.feedback], open:m=>`App.editMentor('${m.id}')` },
      { name:"Promise reviews", coll:"promises", icon:"✓", fields:["review"],
        line:w=>[/^w\d{4}-\d{2}-\d{2}$/.test(w.id) ? `Week of ${PD.range(w.id.slice(1))}` : "Weekly review", w.review],
        open:w=>/^w\d{4}-\d{2}-\d{2}$/.test(w.id) ? `App.pmGoWeek('${w.id.slice(1)}')` : "" }
    ];
    let total = 0, blocks = "";
    if (q){
      const needle = q.toLowerCase();
      sources.forEach(src => {
        const hits = DB.all(src.coll).filter(item =>
          src.fields.some(f => String(item[f]||"").toLowerCase().includes(needle)));
        if (!hits.length) return;
        total += hits.length;
        blocks += `<div class="card mb"><div class="card-title"><h3>${src.icon} ${src.name}</h3>
          <span class="badge">${hits.length}</span></div>
          ${hits.slice(0,12).map(h => { const [a,b] = src.line(h); return `
            <div style="padding:9px 0;border-bottom:1px dashed var(--glass-border);cursor:pointer" onclick="${src.open(h)}">
              <div class="small" style="font-weight:600">${U.esc(a||"—")}</div>
              ${b?`<div class="faint small">${U.esc(String(b).slice(0,130))}</div>`:""}
            </div>`; }).join("")}</div>`;
      });
    }
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Global Search</h1><p>One query across the entire system — papers, ideas, journal, people, and pipeline.</p></div>
      </div>
      <div class="card mb"><div class="top-search" style="width:100%">
        <span class="top-search-ico">⌕</span>
        <input id="gsInput" type="search" placeholder="Search everything…" value="${U.esc(this.state.q)}"
          oninput="App.globalSearch(this.value)" autofocus></div>
        ${q?`<p class="hint mt">${total} result${total===1?"":"s"} for "${U.esc(q)}"</p>`:""}
      </div>
      ${q ? (total ? blocks : U.empty("⌕","No matches",`Nothing in the system matches "${q}". Try a broader term.`))
          : U.empty("⌕","Search the whole system","Type above to search papers, ideas, journal entries, universities, supervisors, tasks and more.")}`;
    U.$("#gsInput")?.focus();
  }
};
App.globalSearch = U.debounce(v => { Modules.search.state.q = v; Router.rerender(); App.refocusSearch(); }, 280);

/* ───────────────────────── 7.19 EXPORT / IMPORT ────────────────── */
Modules.data = {
  title:"Export / Import",
  render(view){
    const sizes = DB.COLLECTIONS.map(c => [c, DB.all(c).length]);
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Export / Import</h1>
        <p>Your data belongs to you. Back it up weekly — Local Storage is per-browser and can be cleared by the OS.</p></div>
      </div>
      <div class="grid cols-2">
        <div class="card">
          <div class="card-title"><h3>Export</h3></div>
          <p class="small muted">Full backup, spreadsheet-ready tables, a human-readable digest, or print to PDF.</p>
          <div class="row mt" style="gap:8px">
            <button class="btn btn-primary" onclick="App.exportJSON()">⇓ Full backup (JSON)</button>
            <button class="btn" onclick="App.exportMarkdown()">⇓ Markdown digest</button>
            <button class="btn" onclick="window.print()">⇓ PDF (print)</button>
          </div>
          <hr class="sep">
          <label>CSV per collection</label>
          <div class="row" style="gap:8px">
            ${["papers","journal","promises","unis","profs","opps","courses","links","tasks","ideas","pubs","skills"].map(c =>
              `<button class="btn btn-sm" onclick="App.exportCSV('${c}')">${c}.csv</button>`).join("")}
          </div>
        </div>
        <div class="card">
          <div class="card-title"><h3>Import</h3></div>
          <p class="small muted">Restore a JSON backup. This <strong>replaces</strong> all current data — export first if unsure.</p>
          <input type="file" id="importFile" accept=".json,application/json" class="mt">
          <button class="btn btn-primary mt" onclick="App.importJSON()">⇡ Import backup</button>
          <hr class="sep">
          <div class="card-title"><h3>Stored data</h3></div>
          ${sizes.map(([c,n])=>`<div class="row" style="padding:5px 0"><span class="small mono">${c}</span>
            <span class="right badge">${n} item${n===1?"":"s"}</span></div>`).join("")}
          <hr class="sep">
          <button class="btn btn-danger btn-sm" onclick="App.wipe()">Erase all data</button>
        </div>
      </div>
      <div class="card mt">
        <div class="card-title"><h3>Settings — mission deadline</h3></div>
        <p class="small muted">The T-minus countdown everywhere in the app counts down to this date. Change it if your target intake moves.</p>
        <div class="row mt" style="gap:10px;align-items:center">
          <input type="date" id="deadlineInput" value="${CONFIG.DEADLINE.toISOString().slice(0,10)}" style="max-width:200px">
          <button class="btn btn-primary" onclick="App.saveDeadline()">Save deadline</button>
        </div>
      </div>
      <div class="card mt">
        <div class="card-title"><h3>Firebase-ready architecture</h3></div>
        <p class="small muted">Persistence flows through a single <span class="mono">StorageAdapter</span> contract
        (<span class="mono">getCollection · setCollection · getMeta · setMeta</span>). To go cloud-first, implement a
        <span class="mono">FirestoreAdapter</span> with those four methods and pass it to <span class="mono">DB</span> —
        no module code changes required.</p>
      </div>`;
  }
};

App.exportJSON = async () => {
  const dump = { app:"PhD OS", version:1, exportedAt:new Date().toISOString(), data:{} };
  DB.COLLECTIONS.forEach(c => dump.data[c] = DB.all(c));
  U.download(`phdos-backup-${U.todayISO()}.json`, JSON.stringify(dump, null, 2), "application/json");
  U.toast("Full backup downloaded.");
};
App.exportCSV = c => {
  const rows = c === "promises" ? Modules.promises.csvRows() : DB.all(c);
  if (!rows.length) return U.toast(`No data in "${c}" yet.`,"err");
  U.download(`phdos-${c}.csv`, U.csv(rows), "text/csv");
  U.toast(`${c}.csv downloaded.`);
};
App.exportMarkdown = () => {
  const r = Compute.readiness(), dir = Compute.direction();
  let md = `# PhD OS — Digest (${U.todayISO()})\n\n`;
  md += `## Readiness\n- Overall: **${r.overall}%**\n`;
  ["research","programming","publication","networking","application","industry"]
    .forEach(k => md += `- ${k[0].toUpperCase()+k.slice(1)}: ${U.pct(r[k])}%\n`);
  { const pmMon = PD.monday(PD.today()), pmSc = Modules.promises.score(pmMon);
    md += `\n## Daily promises\n- This week (${PD.range(pmMon)}): ${pmSc == null ? "nothing logged yet" : pmSc + "% kept"}\n`; }
  md += `\n## Research direction\n- Dominant: ${dir.dominant||"—"}\n- Coverage: ${dir.coverage}% · Depth: ${dir.knowledge}%\n`;
  md += `- Strong: ${dir.strong.join(", ")||"—"}\n- Missing: ${dir.missing.join(", ")||"—"}\n`;
  md += `\n## Library (${DB.all("papers").length} papers)\n`;
  DB.all("papers").forEach(p => {
    md += `\n### ${p.title}\n- ${p.authors||""} (${p.year||"n.d."}) · ${p.journal||p.conference||""}\n`;
    if (p.summary) md += `- **Summary:** ${p.summary}\n`;
    if (p.critique) md += `- **Critique:** ${p.critique}\n`;
    if (p.ideasFromPaper) md += `- **Ideas:** ${p.ideasFromPaper}\n`;
  });
  md += `\n## Ideas (${DB.all("ideas").length})\n`;
  DB.all("ideas").forEach(i => md += `- **${i.title}** [${i.potential||""}] — ${i.description||""}\n`);
  md += `\n## Universities\n`;
  DB.all("unis").forEach(u => md += `- ${u.name} (${u.country||""}) — ${u.status||""}, deadline ${u.deadline||"—"}\n`);
  U.download(`phdos-digest-${U.todayISO()}.md`, md, "text/markdown");
  U.toast("Markdown digest downloaded.");
};
App.importJSON = () => {
  const file = U.$("#importFile")?.files?.[0];
  if (!file) return U.toast("Choose a backup file first.","err");
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const dump = JSON.parse(reader.result);
      if (!dump.data) throw new Error("Not a PhD OS backup");
      U.confirm("Import will replace ALL current data. Continue?", async () => {
        for (const c of DB.COLLECTIONS)
          if (Array.isArray(dump.data[c])) await DB.replaceAll(c, dump.data[c]);
        U.toast("Backup imported successfully.");
        Router.rerender();
      });
    } catch(e){ U.toast("Invalid backup file: " + e.message, "err", 4000); }
  };
  reader.readAsText(file);
};
App.saveDeadline = async () => {
  const v = U.$("#deadlineInput")?.value;
  if (!v) return U.toast("Pick a date first.","err");
  if (v <= U.todayISO()) return U.toast("Deadline must be in the future.","err");
  await DB.setMeta("deadline", v);
  CONFIG.DEADLINE = new Date(v + "T00:00:00");
  U.toast("Mission deadline updated — all countdowns now target " + U.fmtDate(v) + ".");
  Router.rerender();
};

App.wipe = () => U.confirm("Permanently erase everything stored in this browser?", async () => {
  for (const c of DB.COLLECTIONS) await DB.replaceAll(c, []);
  await Boot.seed(true);
  U.toast("All data erased.");
  Router.rerender();
});


/* ───────────────────────── 7.20 OPPORTUNITIES (PhD/MSc programs) ─ */
const OPP_STATUSES = ["Found","Shortlisted","Preparing","Contacted supervisor","Applied","Interview","Offer","Rejected"];
const OPP_SCHEMA = [
  { k:"title", label:"Program / project topic", full:true, group:"Program", ph:"e.g. PINN-based surrogate models for transonic aeroelasticity" },
  { k:"degree", label:"Degree", type:"select", opts:["PhD","MSc","MSc→PhD track","Postdoc"], group:"Program" },
  { k:"university", label:"University", group:"Program" },
  { k:"country", label:"Country", group:"Program", ph:"Netherlands, Germany, USA…" },
  { k:"supervisor", label:"Supervisor / PI", group:"Program" },
  { k:"lab", label:"Lab / group", group:"Program" },
  { k:"funding", label:"Funding", type:"select", opts:["Fully funded","Partially funded","Scholarship needed","Unknown"], group:"Program" },
  { k:"deadline", label:"Application deadline", type:"date", group:"Application" },
  { k:"status", label:"Status", type:"select", opts:OPP_STATUSES, group:"Application" },
  { k:"url", label:"Listing URL", type:"url", full:true, group:"Application", ph:"findaphd.com / euraxess / university page…" },
  { k:"requiredSkills", label:"Required skills (comma separated — exactly as the ad states)", full:true, group:"Requirements", ph:"CFD, Python, Machine Learning, MSc in aerospace" },
  { k:"requirements", label:"Other requirements (degree class, IELTS, GPA…)", type:"textarea", full:true, rows:2, group:"Requirements" },
  { k:"fit", label:"Fit with my direction (0–100)", type:"range", min:0, max:100, group:"Assessment" },
  { k:"notes", label:"Notes", type:"textarea", full:true, rows:3, group:"Assessment" }
];

Modules.opportunities = {
  title:"Opportunities",
  state:{ q:"", degree:"All", country:"All", status:"All" },
  render(view){
    const st = this.state;
    const all = DB.all("opps");
    const countries = [...new Set(all.map(o=>(o.country||"").trim()).filter(Boolean))].sort();
    let list = applyFilters([...all].sort((a,b)=>(a.deadline||"9999").localeCompare(b.deadline||"9999")),
      { q:st.q, fields:["title","university","supervisor","country","requiredSkills","notes","lab"],
        selects:[["degree",st.degree],["status",st.status]] });
    if (st.country !== "All") list = list.filter(o => (o.country||"").trim() === st.country);
    const open = all.filter(o => o.deadline && o.deadline >= U.todayISO() && !["Offer","Rejected"].includes(o.status));
    const byCountry = {};
    all.forEach(o => { const c=(o.country||"Unknown").trim()||"Unknown"; byCountry[c]=(byCountry[c]||0)+1; });
    const cSorted = Object.entries(byCountry).sort((a,b)=>b[1]-a[1]);

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Opportunity Tracker</h1>
        <p>Every PhD/MSc listing you find — with country, supervisor and the exact skills the ad demands. This feeds the Skill Gap engine.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.exportCSV('opps')">⇓ CSV</button>
          <button class="btn btn-primary" onclick="App.addOpp()">＋ Add opportunity</button></div>
      </div>
      <div class="grid cols-4 mb">
        <div class="card kpi"><div class="kpi-label">Tracked</div><div class="kpi-value">${all.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Deadlines still open</div><div class="kpi-value kpi-ok">${open.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Countries covered</div><div class="kpi-value kpi-accent">${countries.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Fully funded</div><div class="kpi-value">${all.filter(o=>o.funding==="Fully funded").length}</div></div>
      </div>
      ${all.length ? `
      <div class="grid cols-3 mb">
        <div class="card span-2"><div class="card-title"><h3>Where the opportunities are</h3>
          <span class="badge">${countries.length} countr${countries.length===1?"y":"ies"}</span></div>
          <div class="chart-box short"><canvas id="chOppCountry"></canvas></div></div>
        <div class="card"><div class="card-title"><h3>Country board</h3></div>
          ${cSorted.slice(0,8).map(([c,n]) => U.barRow(c, Math.round(n/all.length*100), `${n}`)).join("")}
          <p class="hint">Share of tracked listings per country.</p></div>
      </div>` : ""}
      <div class="toolbar">
        <input type="search" placeholder="Search topic, university, supervisor, skills…" value="${U.esc(st.q)}"
          oninput="App.oppFilter('q', this.value, true)">
        <select onchange="App.oppFilter('degree', this.value)">
          ${["All","PhD","MSc","MSc→PhD track","Postdoc"].map(d=>`<option ${st.degree===d?"selected":""}>${d}</option>`).join("")}</select>
        <select onchange="App.oppFilter('country', this.value)">
          <option ${st.country==="All"?"selected":""}>All</option>
          ${countries.map(c=>`<option ${st.country===c?"selected":""}>${U.esc(c)}</option>`).join("")}</select>
        <select onchange="App.oppFilter('status', this.value)">
          <option ${st.status==="All"?"selected":""}>All</option>
          ${OPP_STATUSES.map(x=>`<option ${st.status===x?"selected":""}>${x}</option>`).join("")}</select>
      </div>
      ${list.length ? `<div class="card"><div class="table-wrap"><table>
        <thead><tr><th>Topic</th><th>Degree</th><th>University</th><th>Country</th><th>Supervisor</th><th>Funding</th><th>Deadline</th><th>Status</th><th>Fit</th></tr></thead>
        <tbody>${list.map(o => {
          const soon = o.deadline && o.deadline >= U.todayISO() &&
            (new Date(o.deadline) - new Date()) < 30*86400000;
          return `<tr onclick="App.editOpp('${o.id}')">
            <td style="max-width:280px">${U.esc(o.title||"—")}${o.url?` <a href="${U.esc(o.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Open listing">↗</a>`:""}</td>
            <td>${U.esc(o.degree||"—")}</td><td>${U.esc(o.university||"—")}</td>
            <td><span class="badge acc">${U.esc(o.country||"—")}</span></td>
            <td>${U.esc(o.supervisor||"—")}</td><td class="small">${U.esc(o.funding||"—")}</td>
            <td class="mono ${soon?"kpi-warn":""}">${o.deadline?U.fmtDate(o.deadline):"—"}</td>
            <td><span class="badge ${o.status==="Offer"?"ok":o.status==="Rejected"?"danger":""}">${U.esc(o.status||"Found")}</span></td>
            <td class="mono">${o.fit??"—"}</td></tr>`; }).join("")}</tbody></table></div></div>`
        : U.empty("⚑","No opportunities yet","When you find a PhD/MSc listing on findaphd, EURAXESS or a university site, log its topic, country, supervisor and required skills here.","Add first opportunity","App.addOpp()")}`;

    if (all.length){
      Charts.make("chOppCountry", { type:"bar",
        data:{ labels:cSorted.map(([c])=>c), datasets:[{ data:cSorted.map(([,n])=>n),
          backgroundColor:Charts.palette(), borderRadius:5 }]},
        options:{ plugins:{legend:{display:false}}, scales:{ y:{beginAtZero:true,ticks:{precision:0}} }}});
    }
  }
};
App.oppFilter = (k,v,deb) => { const f=()=>{Modules.opportunities.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addOpp = () => App.editOpp(null);
App.editOpp = id => {
  const item = id ? DB.get("opps", id) : { degree:"PhD", status:"Found", funding:"Fully funded", fit:50 };
  Forms.open({ title:id?"Edit opportunity":"Add opportunity", schema:OPP_SCHEMA, item,
    onSave: async v => { if(!v.title?.trim()){U.toast("Topic/title required.","err");return false;}
      await DB.save("opps", v); U.toast("Opportunity saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("opps", id); U.toast("Opportunity removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.22 COURSE TRACKER ─────────────────── */
const COURSE_PLATFORMS = ["Coursera","edX","Udemy","Alison","LinkedIn Learning","OpenFOAM (wiki/tutorials)","W3Schools","YouTube","University MOOC","Other"];
const COURSE_SCHEMA = [
  { k:"title", label:"Course title", full:true, group:"Course", ph:"e.g. Machine Learning Specialization" },
  { k:"platform", label:"Platform", type:"select", opts:COURSE_PLATFORMS, group:"Course" },
  { k:"instructor", label:"Instructor / provider", group:"Course", ph:"Andrew Ng, DeepLearning.AI…" },
  { k:"url", label:"Course URL", type:"url", full:true, group:"Course" },
  { k:"status", label:"Status", type:"select", opts:["Planned","In progress","Completed","Certified"], group:"Progress" },
  { k:"progress", label:"Progress %", type:"range", min:0, max:100, group:"Progress" },
  { k:"hours", label:"Hours spent so far", type:"number", min:0, step:.5, group:"Progress" },
  { k:"startDate", label:"Started", type:"date", group:"Progress" },
  { k:"completeDate", label:"Completed", type:"date", group:"Progress" },
  { k:"certificateUrl", label:"Certificate link (if any)", type:"url", full:true, group:"Progress" },
  { k:"linkedSkills", label:"Skills this course builds (comma separated — use skill-tracker names)", full:true, group:"Learning", ph:"Python, Machine Learning, CFD" },
  { k:"topics", label:"Topics learnt (comma separated — grows as you progress)", type:"textarea", full:true, rows:3, group:"Learning",
    ph:"gradient descent, regularization, turbulence models, snappyHexMesh…" },
  { k:"rating", label:"Course rating (0–5)", type:"range", min:0, max:5, group:"Learning" },
  { k:"notes", label:"Notes", type:"textarea", full:true, rows:2, group:"Learning" }
];

/* skills currently backed by a course (In progress → training, Completed/Certified → evidence) */
Compute.courseSkills = () => {
  const map = {};
  DB.all("courses").forEach(c => String(c.linkedSkills||"").split(",").map(t=>t.trim().toLowerCase()).filter(Boolean)
    .forEach(sk => { (map[sk] = map[sk] || { active:0, done:0, titles:[] });
      c.status === "In progress" ? map[sk].active++ : (["Completed","Certified"].includes(c.status) && map[sk].done++);
      map[sk].titles.push(c.title); }));
  return map;
};

Modules.courses = {
  title:"Courses",
  state:{ q:"", platform:"All", status:"All" },
  render(view){
    const st = this.state;
    const all = DB.all("courses");
    let list = applyFilters([...all].sort((a,b)=>(b.status==="In progress")-(a.status==="In progress") || (b.progress||0)-(a.progress||0)),
      { q:st.q, fields:["title","platform","instructor","topics","linkedSkills","notes"],
        selects:[["platform",st.platform],["status",st.status]] });
    const hours = all.reduce((t,c)=>t+(+c.hours||0),0);
    const done = all.filter(c=>["Completed","Certified"].includes(c.status));
    const certs = all.filter(c=>c.status==="Certified"||c.certificateUrl);
    /* topic cloud across all courses */
    const topics = {};
    all.forEach(c => String(c.topics||"").split(",").map(t=>t.trim()).filter(Boolean)
      .forEach(t => topics[t.toLowerCase()] = { label:t, n:(topics[t.toLowerCase()]?.n||0)+1 }));
    const topicList = Object.values(topics).sort((a,b)=>b.n-a.n);
    const byPlat = {};
    all.forEach(c => { const p=c.platform||"Other"; byPlat[p]=(byPlat[p]||0)+1; });

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Course Tracker</h1>
        <p>Every MOOC, tutorial series and platform course — with the topics you actually learnt. Linked skills feed the Skill Gap engine as live training.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.exportCSV('courses')">⇓ CSV</button>
          <button class="btn btn-primary" onclick="App.addCourse()">＋ Add course</button></div>
      </div>
      <div class="grid cols-4 mb">
        <div class="card kpi"><div class="kpi-label">Courses</div><div class="kpi-value">${all.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Completed</div><div class="kpi-value kpi-ok">${done.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Certificates</div><div class="kpi-value kpi-accent">${certs.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Hours invested</div><div class="kpi-value">${hours}</div></div>
      </div>
      ${all.length ? `
      <div class="grid cols-3 mb">
        <div class="card"><div class="card-title"><h3>By platform</h3></div>
          <div class="chart-box short"><canvas id="chCoursePlat"></canvas></div></div>
        <div class="card span-2"><div class="card-title"><h3>Topics learnt</h3>
          <span class="badge">${topicList.length} topics</span></div>
          ${topicList.length ? `<div class="row" style="flex-wrap:wrap;gap:7px">
            ${topicList.slice(0,40).map(t=>`<span class="badge" title="appears in ${t.n} course(s)"
              style="cursor:pointer" onclick="App.courseFilter('q','${U.esc(t.label).replace(/'/g,"\\'")}',false)">${U.esc(t.label)}${t.n>1?` <span class="faint">×${t.n}</span>`:""}</span>`).join("")}
          </div><p class="hint">Click a topic to filter courses. Fill "topics learnt" as you go — this becomes your syllabus map.</p>`
          : `<p class="muted small">Add comma-separated topics to each course and your full learning map appears here.</p>`}</div>
      </div>` : ""}
      <div class="toolbar">
        <input type="search" placeholder="Search courses & topics…" value="${U.esc(st.q)}" oninput="App.courseFilter('q', this.value, true)">
        <select onchange="App.courseFilter('platform', this.value)">
          <option ${st.platform==="All"?"selected":""}>All</option>
          ${COURSE_PLATFORMS.map(p=>`<option ${st.platform===p?"selected":""}>${p}</option>`).join("")}</select>
        <select onchange="App.courseFilter('status', this.value)">
          ${["All","Planned","In progress","Completed","Certified"].map(x=>`<option ${st.status===x?"selected":""}>${x}</option>`).join("")}</select>
      </div>
      ${list.length ? `<div class="item-grid">
        ${list.map(c => `
          <div class="card item-card" onclick="App.editCourse('${c.id}')">
            <div class="row"><span class="badge acc">${U.esc(c.platform||"—")}</span>
              <span class="right badge ${c.status==="Certified"?"ok":c.status==="Completed"?"ok":c.status==="In progress"?"warn":""}">${U.esc(c.status||"Planned")}</span></div>
            <h3 class="small" style="margin:9px 0 4px">${U.esc(c.title)}</h3>
            ${c.instructor?`<div class="faint small">${U.esc(c.instructor)}</div>`:""}
            <div class="bar mt"><span style="width:${U.pct(c.progress)}%"></span></div>
            <div class="row small mt" style="margin-top:8px">
              <span class="mono muted">${U.pct(c.progress)}%${c.hours?` · ${c.hours}h`:""}</span>
              ${c.url?`<a class="right" href="${U.esc(c.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">open ↗</a>`:""}
            </div>
            ${c.linkedSkills?`<div class="hint" style="margin-top:6px">builds: ${U.esc(c.linkedSkills)}</div>`:""}
          </div>`).join("")}
      </div>` : U.empty("✱","No courses yet","Track your Coursera, edX, Udemy, Alison, LinkedIn Learning, OpenFOAM and W3Schools studies here — with the topics learnt in each.","Add first course","App.addCourse()")}`;

    if (all.length){
      const plats = Object.entries(byPlat).sort((a,b)=>b[1]-a[1]);
      Charts.make("chCoursePlat", { type:"doughnut",
        data:{ labels:plats.map(([p])=>p), datasets:[{ data:plats.map(([,n])=>n), backgroundColor:Charts.palette(), borderWidth:0 }]},
        options:{ plugins:{legend:{position:"bottom", labels:{boxWidth:10}}}, cutout:"62%" }});
    }
  }
};
App.courseFilter = (k,v,deb) => { const f=()=>{Modules.courses.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addCourse = () => App.editCourse(null);
App.editCourse = id => {
  const item = id ? DB.get("courses", id) : { platform:"Coursera", status:"In progress", progress:0, startDate:U.todayISO() };
  Forms.open({ title:id?"Edit course":"Add course", schema:COURSE_SCHEMA, item,
    onSave: async v => {
      if (!v.title?.trim()){ U.toast("Course title required.","err"); return false; }
      if ((v.status==="Completed"||v.status==="Certified") && !v.completeDate) v.completeDate = U.todayISO();
      if (v.status==="Completed"||v.status==="Certified") v.progress = 100;
      await DB.save("courses", v); U.toast("Course saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("courses", id); U.toast("Course removed."); Router.rerender(); } : null });
};

/* ───────────────────────── 7.23 SIX-WEEK UPSKILLING PLAN ────────── */
const SIX_WEEK_TEMPLATE = [
  { title:"Python foundations for engineering", focus:"Python, NumPy, Pandas and Matplotlib", targetHours:9,
    outcomes:["Complete Python fundamentals: variables, loops, functions and data structures.","Practise NumPy arrays and numerical operations.","Load and inspect a small engineering dataset with Pandas.","Plot aerodynamic data with Matplotlib (e.g. CL and CD against angle of attack).","Record a short note on what you can now do independently."],
    deliverable:"A Python notebook that loads a dataset and produces labelled aerodynamic plots.", course:"Independent Python practice" },
  { title:"Supervised machine learning", focus:"Regression, classification, cost functions and gradient descent", targetHours:9,
    outcomes:["Start Supervised Machine Learning: Regression and Classification on Coursera.","Understand features, targets, training/validation/test sets and model evaluation.","Study linear and multiple-variable regression.","Understand cost functions and gradient descent conceptually.","Work through one regression exercise and explain its errors."],
    deliverable:"A small regression notebook with a train/test split and an error metric.", course:"Supervised Machine Learning: Regression and Classification" },
  { title:"Advanced learning algorithms", focus:"Neural networks, backpropagation and model comparison", targetHours:9,
    outcomes:["Study the Advanced Learning Algorithms Coursera course.","Understand neurons, layers, activation functions and forward propagation.","Explain backpropagation at a conceptual level.","Learn the purpose of decision trees and ensemble methods.","Compare a neural network with a simpler regression baseline."],
    deliverable:"A short comparison of two models, including a plot and limitations.", course:"Advanced Learning Algorithms" },
  { title:"Connect machine learning with CFD", focus:"CFD datasets, turbulence modelling and surrogate models", targetHours:9,
    outcomes:["Review continuity, momentum and Navier–Stokes equations.","Review the role and limitations of RANS turbulence models and SST k-ω.","Learn what LES and DNS resolve and why they are computationally demanding.","Understand how CFD or experimental data become ML training data.","Study surrogate modelling and reduced-order modelling at an introductory level."],
    deliverable:"A one-page workflow showing CFD data → preprocessing → ML model → validation.", course:"CFD / fluid mechanics study" },
  { title:"Physics-informed machine learning", focus:"Governing equations, PINNs and physical constraints", targetHours:9,
    outcomes:["Study the idea behind Physics-Informed Neural Networks (PINNs).","Identify continuity and momentum residuals in a PINN loss function.","Understand boundary conditions and initial conditions in the learning process.","Compare purely data-driven and physics-informed approaches.","Read and annotate one introductory paper on scientific machine learning for fluids."],
    deliverable:"A one-page explanation of how physical laws can constrain a neural network.", course:"Introductory PINNs / scientific ML reading" },
  { title:"Mini research demonstration and review", focus:"Build, validate, document and reflect", targetHours:9,
    outcomes:["Choose a small, accessible aerodynamic dataset (do not claim it is new CFD data unless you generated it).","Train a baseline regression model and a neural-network model if appropriate.","Evaluate performance on held-out data and inspect residuals/errors.","Document assumptions, data limitations, generalisation risks and next steps.","Prepare a concise technical report and a short PhD-research progress summary."],
    deliverable:"A reproducible notebook plus a 2–4 page technical note and next-step research questions.", course:"Independent mini-project" }
];

const SixWeekPlan = {
  get(){
    let plan = DB.all("learningPlan")[0];
    if (!plan){
      const start = U.todayISO();
      plan = { id:"six-week-ai-cfd-plan", title:"AI + CFD Research Upskilling", startDate:start,
        weeklyTargetHours:9, weeks:SIX_WEEK_TEMPLATE.map((w,i)=>({ ...w, number:i+1, hours:0, reflection:"", tasks:w.outcomes.map((label,j)=>({ id:`w${i+1}t${j+1}`, label, done:false })) })),
        createdAt:Date.now(), updatedAt:Date.now() };
      DB.save("learningPlan", plan);
    }
    // Safely extend an older saved plan if new template tasks are added in a future version.
    plan.weeks = (plan.weeks||[]).map((w,i)=>({ ...SIX_WEEK_TEMPLATE[i], ...w,
      number:i+1, tasks:(w.tasks||SIX_WEEK_TEMPLATE[i].outcomes.map((label,j)=>({id:`w${i+1}t${j+1}`,label,done:false}))) }));
    return plan;
  },
  async save(plan){ plan.updatedAt=Date.now(); await DB.save("learningPlan",plan); }
};

Modules.plan = {
  title:"6-Week Upskilling Plan",
  render(view){
    const plan = SixWeekPlan.get();
    const tasks = plan.weeks.flatMap(w=>w.tasks||[]);
    const total = tasks.length, done = tasks.filter(t=>t.done).length;
    const pct = total ? Math.round(done/total*100) : 0;
    const hours = plan.weeks.reduce((n,w)=>n+(+w.hours||0),0);
    const targetHours = (+plan.weeklyTargetHours||9) * 6;
    const currentWeek = Math.min(6, Math.max(1, Math.floor((new Date(U.todayISO()+"T00:00:00")-new Date((plan.startDate||U.todayISO())+"T00:00:00"))/604800000)+1));
    const courseNames = [
      "Supervised Machine Learning: Regression and Classification",
      "Advanced Learning Algorithms",
      "Unsupervised Learning, Recommenders, Reinforcement Learning",
      "Flight Mechanics - The basis",
      "Flight Mechanics - Anemobarometry"
    ];
    const linkedCourses = DB.all("courses").filter(c=>courseNames.some(n=>c.title.toLowerCase()===n.toLowerCase()));
    view.innerHTML = `
      <div class="page-head"><div><h1>6-Week Upskilling Plan</h1>
        <p>A structured learning sprint to build the Python, machine-learning and scientific-ML foundations for AI-enhanced CFD research.</p></div>
        <div class="actions"><button class="btn" onclick="App.planResetConfirm()">↺ Reset checklist</button><button class="btn btn-primary" onclick="App.planExport()">⇓ Export progress</button></div>
      </div>
      <div class="card mb"><div class="row" style="align-items:center;gap:14px;flex-wrap:wrap">
        <div style="flex:1;min-width:220px"><label for="planStartDate">Sprint start date</label><input id="planStartDate" type="date" value="${U.esc(plan.startDate||U.todayISO())}" onchange="App.planStart(this.value)" style="max-width:220px"></div>
        <div style="flex:1;min-width:180px"><label for="planWeeklyHours">Weekly study target (hours)</label><input id="planWeeklyHours" type="number" min="1" max="40" value="${U.esc(plan.weeklyTargetHours||9)}" onchange="App.planWeeklyTarget(this.value)" style="max-width:130px"></div>
        <div class="right small muted">Current sprint week: <strong>${currentWeek}</strong> of 6</div>
      </div><p class="hint">Suggested workload: about 8–10 hours per week. Change the start date if you want to begin later. Your existing PhD OS records are not overwritten.</p></div>
      <div class="grid cols-4 mb">
        <div class="card kpi"><div class="kpi-label">Checklist completion</div><div class="kpi-value kpi-accent">${pct}%</div><div class="bar mt"><span style="width:${pct}%"></span></div></div>
        <div class="card kpi"><div class="kpi-label">Tasks completed</div><div class="kpi-value">${done}<span class="faint"> / ${total}</span></div></div>
        <div class="card kpi"><div class="kpi-label">Study hours logged</div><div class="kpi-value">${hours}<span class="faint"> / ${targetHours}h</span></div></div>
        <div class="card kpi"><div class="kpi-label">Weeks completed</div><div class="kpi-value">${plan.weeks.filter(w=>w.tasks.every(t=>t.done)).length}<span class="faint"> / 6</span></div></div>
      </div>
      <div class="card mb"><div class="card-title"><h3>Learning sequence</h3><span class="badge acc">AI + CFD pathway</span></div>
        <div class="row" style="gap:7px;flex-wrap:wrap">${plan.weeks.map((w,i)=>`<a class="badge ${w.tasks.every(t=>t.done)?'ok':i+1===currentWeek?'acc':''}" href="#plan-week-${i+1}">W${i+1} · ${w.tasks.filter(t=>t.done).length}/${w.tasks.length}</a>`).join("")}</div>
      </div>
      ${plan.weeks.map((w,i)=>{
        const wd=w.tasks.filter(t=>t.done).length, wp=Math.round(wd/w.tasks.length*100);
        const start=new Date((plan.startDate||U.todayISO())+"T00:00:00"); start.setDate(start.getDate()+i*7);
        const end=new Date(start); end.setDate(end.getDate()+6);
        const ds=d=>d.toLocaleDateString(undefined,{day:"numeric",month:"short"});
        return `<section class="card mb" id="plan-week-${i+1}">
          <div class="card-title"><div><div class="eyebrow">WEEK ${i+1} · ${ds(start)} – ${ds(end)}</div><h3>${U.esc(w.title)}</h3><p class="small muted">${U.esc(w.focus)}</p></div><span class="badge ${wp===100?'ok':i+1===currentWeek?'acc':''}">${wp}%</span></div>
          <div class="bar mb"><span style="width:${wp}%"></span></div>
          <div class="small muted mb"><strong>Learning outcomes</strong> · Tick each item when you have genuinely completed it.</div>
          <div class="plan-checklist">${w.tasks.map((t,j)=>`<label class="plan-check"><input type="checkbox" ${t.done?'checked':''} onchange="App.planToggle(${i},${j},this.checked)"><span class="${t.done?'plan-done':''}">${U.esc(t.label)}</span></label>`).join("")}</div>
          <div class="grid cols-2 mt"><div><label>Study hours logged this week</label><input type="number" min="0" max="100" step="0.5" value="${U.esc(w.hours||0)}" onchange="App.planHours(${i},this.value)" style="max-width:160px"><p class="hint">Suggested: ${w.targetHours||9} hours.</p></div>
            <div><label>Weekly reflection / evidence</label><textarea rows="3" placeholder="What did you learn? What was difficult? Add notebook, GitHub or report filename…" onchange="App.planReflection(${i},this.value)">${U.esc(w.reflection||"")}</textarea></div></div>
          <div class="card mt" style="background:var(--glass)"><div class="small"><strong>Expected deliverable:</strong> ${U.esc(w.deliverable)}</div>${w.course?`<div class="hint mt">Course / resource focus: ${U.esc(w.course)}</div>`:""}</div>
        </section>`;
      }).join("")}
      <div class="card mb"><div class="card-title"><h3>Coursera courses to connect</h3><a class="more" href="#/courses">Open course tracker ↗</a></div>
        <p class="small muted">These are the courses visible in your screenshot. Add or update them in the existing Courses module; the plan does not mark them complete automatically.</p>
        <div class="item-grid">${courseNames.map(n=>{const c=DB.all("courses").find(x=>x.title.toLowerCase()===n.toLowerCase());return `<div class="card item-card"><div class="small" style="font-weight:600">${U.esc(n)}</div><div class="row mt"><span class="badge ${c&&['Completed','Certified'].includes(c.status)?'ok':c&&c.status==='In progress'?'warn':''}">${c?U.esc(c.status||'Planned'):'Not yet added'}</span><span class="right mono small">${c?U.pct(c.progress||0):0}%</span></div><div class="bar mt"><span style="width:${c?U.pct(c.progress||0):0}%"></span></div></div>`;}).join("")}</div>
        <p class="hint mt">Prioritise the first two Machine Learning courses during this six-week sprint. Flight Mechanics can continue alongside them at a lighter pace; the third ML course is useful but not essential to finish before the mini-project.</p>
      </div>
      <div class="card"><div class="card-title"><h3>End-of-sprint success criteria</h3></div><ul class="small"><li>Python notebook for importing, processing and plotting aerodynamic data.</li><li>One supervised-learning regression model with a train/test split and error evaluation.</li><li>Basic understanding of neural networks and backpropagation.</li><li>A clear explanation of how CFD data can train surrogate models.</li><li>A conceptual understanding of PINNs and physics-based loss functions.</li><li>A documented mini-project with limitations and sensible next research steps.</li></ul><p class="hint">The goal is foundational competence and a credible demonstration—not mastery of turbulence modelling or PINNs in six weeks.</p></div>`;
  }
};

App.planUpdate = async mutate => { const p=SixWeekPlan.get(); mutate(p); await SixWeekPlan.save(p); Router.rerender(); };
App.planToggle = (wi,ti,checked) => App.planUpdate(p=>{p.weeks[wi].tasks[ti].done=!!checked;});
App.planHours = (wi,value) => App.planUpdate(p=>{p.weeks[wi].hours=U.clamp(value,0,100);});
App.planReflection = (wi,value) => App.planUpdate(p=>{p.weeks[wi].reflection=String(value||"").slice(0,5000);});
App.planStart = value => { if(!value)return; App.planUpdate(p=>{p.startDate=value;}); };
App.planWeeklyTarget = value => App.planUpdate(p=>{p.weeklyTargetHours=U.clamp(value,1,40);});
App.planResetConfirm = () => U.confirm("Reset all six-week checklist ticks, hours and reflections? Your course records will not be changed.",()=>App.planUpdate(p=>{p.weeks=SIX_WEEK_TEMPLATE.map((w,i)=>({...w,number:i+1,hours:0,reflection:"",tasks:w.outcomes.map((label,j)=>({id:`w${i+1}t${j+1}`,label,done:false}))}));}));
App.planExport = () => { const p=SixWeekPlan.get(); const blob={app:"PhD OS — Six-Week Upskilling Plan",exportedAt:new Date().toISOString(),plan:p}; U.download(`phdos-six-week-plan-${U.todayISO()}.json`,JSON.stringify(blob,null,2),"application/json"); U.toast("Six-week plan progress exported."); };

/* ───────────────────────── 7.23 WEB LINK VAULT ─────────────────── */
const LINK_TYPES = ["PhD/Job listing","University","Journal/Publisher","Dataset","Software/Tool",
  "Documentation","Course/Tutorial","Funding/Scholarship","Blog/News","Video","Community/Forum","Other"];
const LINK_SCHEMA = [
  { k:"url", label:"URL", type:"url", full:true, group:"Link", ph:"https://…" },
  { k:"title", label:"Title", full:true, group:"Link", ph:"Leave blank to use the site name" },
  { k:"type", label:"Type", type:"select", opts:LINK_TYPES, group:"Link" },
  { k:"category", label:"Category / folder", group:"Link", ph:"PhD portals, CFD resources, Journals…" },
  { k:"pinned", label:"Pinned", type:"select", opts:["No","Yes"], group:"Link" },
  { k:"tags", label:"Tags (comma separated)", full:true, group:"Details", ph:"scholarship, deadline-nov, openfoam" },
  { k:"notes", label:"Why this matters", type:"textarea", full:true, rows:2, group:"Details" }
];
const linkHost = u => { try { return new URL(u).hostname.replace(/^www\./,""); } catch(e){ return ""; } };

Modules.links = {
  title:"Web Links",
  state:{ q:"", category:"All", type:"All" },
  render(view){
    const st = this.state;
    const all = DB.all("links");
    const cats = [...new Set(all.map(l=>(l.category||"").trim()).filter(Boolean))].sort();
    let list = applyFilters([...all], { q:st.q, fields:["title","url","category","tags","notes"],
      selects:[["type",st.type]] });
    if (st.category !== "All") list = list.filter(l => (l.category||"").trim() === st.category);
    list.sort((a,b) => (b.pinned==="Yes")-(a.pinned==="Yes") || (b.clicks||0)-(a.clicks||0) || (b.createdAt||0)-(a.createdAt||0));
    const byType = {};
    all.forEach(l => { const t=l.type||"Other"; byType[t]=(byType[t]||0)+1; });

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Web Link Vault</h1>
        <p>Every important site — PhD portals, journals, datasets, tools — saved, categorised and one click away. Import your whole Chrome bookmarks file below.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.exportCSV('links')">⇓ CSV</button>
          <button class="btn btn-primary" onclick="App.addLink()">＋ Save link</button></div>
      </div>
      <div class="grid cols-4 mb">
        <div class="card kpi"><div class="kpi-label">Saved links</div><div class="kpi-value">${all.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Categories</div><div class="kpi-value kpi-accent">${cats.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Pinned</div><div class="kpi-value kpi-ok">${all.filter(l=>l.pinned==="Yes").length}</div></div>
        <div class="card kpi"><div class="kpi-label">Total opens</div><div class="kpi-value">${all.reduce((t,l)=>t+(l.clicks||0),0)}</div></div>
      </div>
      <div class="grid cols-3 mb">
        <div class="card span-2"><div class="card-title"><h3>Import from Chrome</h3><span class="badge">bookmarks.html</span></div>
          <p class="small muted">In Chrome: <span class="mono">⋮ → Bookmarks → Bookmark manager → ⋮ → Export bookmarks</span>.
          Pick the saved HTML file here — folders become categories, duplicates are skipped automatically. Works for Edge, Brave and Firefox exports too.</p>
          <div class="row mt" style="gap:10px;flex-wrap:wrap">
            <input type="file" id="bmFile" accept=".html,text/html" style="max-width:320px">
            <button class="btn btn-primary" onclick="App.importBookmarks()">⇡ Import bookmarks</button>
          </div></div>
        <div class="card"><div class="card-title"><h3>By type</h3></div>
          ${all.length?`<div class="chart-box short"><canvas id="chLinkType"></canvas></div>`
            :`<p class="muted small">Types appear here once you save links.</p>`}</div>
      </div>
      <div class="toolbar">
        <input type="search" placeholder="Search title, URL, tags, notes…" value="${U.esc(st.q)}"
          oninput="App.linkFilter('q', this.value, true)">
        <select onchange="App.linkFilter('category', this.value)">
          <option ${st.category==="All"?"selected":""}>All</option>
          ${cats.map(c=>`<option ${st.category===c?"selected":""}>${U.esc(c)}</option>`).join("")}</select>
        <select onchange="App.linkFilter('type', this.value)">
          <option ${st.type==="All"?"selected":""}>All</option>
          ${LINK_TYPES.map(t=>`<option ${st.type===t?"selected":""}>${t}</option>`).join("")}</select>
      </div>
      ${list.length ? `<div class="item-grid">
        ${list.map(l => { const host = linkHost(l.url); return `
          <div class="card item-card">
            <div class="row" style="gap:9px;align-items:center">
              <img class="favicon" alt="" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64"
                onerror="this.style.display='none'">
              <div style="min-width:0;flex:1">
                <div class="small" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                  title="${U.esc(l.title||host)}">${U.esc(l.title||host||l.url)}</div>
                <div class="faint small mono" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${U.esc(host)}</div>
              </div>
              <button class="icon-btn" title="${l.pinned==="Yes"?"Unpin":"Pin"}" onclick="App.togglePin('${l.id}')">${l.pinned==="Yes"?"★":"☆"}</button>
            </div>
            <div class="row small" style="margin-top:9px;gap:6px;flex-wrap:wrap">
              ${l.type?`<span class="badge acc">${U.esc(l.type)}</span>`:""}
              ${l.category?`<span class="badge">${U.esc(l.category)}</span>`:""}
              ${l.clicks?`<span class="badge faint">${l.clicks}×</span>`:""}
            </div>
            ${l.notes?`<p class="small muted" style="margin:8px 0 0">${U.esc(l.notes.slice(0,110))}</p>`:""}
            <div class="row mt" style="gap:8px">
              <button class="btn btn-sm btn-primary" onclick="App.openLink('${l.id}')">Open ↗</button>
              <button class="btn btn-sm" onclick="App.editLink('${l.id}')">Edit</button>
              ${l.type==="PhD/Job listing"?`<button class="btn btn-sm right" title="Create an Opportunity entry from this link"
                onclick="App.linkToOpp('${l.id}')">→ Opportunity</button>`:""}
            </div>
          </div>`; }).join("")}
      </div>` : U.empty("❐","No links saved","Save PhD portals, journal pages, dataset repositories and tool docs here — or import your entire Chrome bookmarks file above.","Save first link","App.addLink()")}`;

    if (all.length){
      const types = Object.entries(byType).sort((a,b)=>b[1]-a[1]);
      Charts.make("chLinkType", { type:"bar",
        data:{ labels:types.map(([t])=>t), datasets:[{ data:types.map(([,n])=>n),
          backgroundColor:Charts.palette(), borderRadius:5 }]},
        options:{ indexAxis:"y", plugins:{legend:{display:false}},
          scales:{ x:{beginAtZero:true,ticks:{precision:0}} }}});
    }
  }
};
App.linkFilter = (k,v,deb) => { const f=()=>{Modules.links.state[k]=v;Router.rerender(); if(deb)App.refocusSearch();}; deb?App._litDeb(f):f(); };
App.addLink = () => App.editLink(null);
App.editLink = id => {
  const item = id ? DB.get("links", id) : { type:"Other", pinned:"No" };
  Forms.open({ title:id?"Edit link":"Save link", schema:LINK_SCHEMA, item,
    onSave: async v => {
      if (!/^https?:\/\//i.test(v.url||"")){ U.toast("A valid http(s) URL is required.","err"); return false; }
      if (!id && DB.all("links").some(l=>l.url===v.url)){ U.toast("That URL is already saved.","err"); return false; }
      if (!v.title?.trim()) v.title = linkHost(v.url);
      await DB.save("links", v); U.toast("Link saved."); Router.rerender(); },
    onDelete: id ? async()=>{ await DB.remove("links", id); U.toast("Link removed."); Router.rerender(); } : null });
};
App.openLink = async id => {
  const l = DB.get("links", id); if (!l) return;
  l.clicks = (l.clicks||0) + 1; l.lastVisited = U.todayISO();
  await DB.save("links", l);
  window.open(l.url, "_blank", "noopener");
  Router.rerender();
};
App.togglePin = async id => {
  const l = DB.get("links", id); if (!l) return;
  l.pinned = l.pinned === "Yes" ? "No" : "Yes";
  await DB.save("links", l); Router.rerender();
};
App.linkToOpp = id => {
  const l = DB.get("links", id); if (!l) return;
  Forms.open({ title:"Add opportunity from link", schema:OPP_SCHEMA,
    item:{ title:l.title, url:l.url, degree:"PhD", status:"Found", funding:"Unknown", fit:50, notes:l.notes||"" },
    onSave: async v => { if(!v.title?.trim()){U.toast("Topic/title required.","err");return false;}
      await DB.save("opps", v); U.toast("Opportunity created from link."); Router.rerender(); } });
};

/* Parse a Netscape-format bookmarks export (Chrome/Edge/Brave/Firefox). Pure function → testable. */
App.parseBookmarksHTML = text => {
  const decode = s => { const t = document.createElement("textarea");
    t.innerHTML = String(s).replace(/<[^>]+>/g,""); return t.value.trim(); };
  const stack = [], out = [];
  const reH3 = /<H3[^>]*>([\s\S]*?)<\/H3>/i, reA = /<A\s+[^>]*HREF="([^"]+)"[^>]*>([\s\S]*?)<\/A>/i,
        reEnd = /<\/DL>/i, reTags = /TAGS="([^"]*)"/i;
  for (const line of String(text).split(/\r?\n/)){
    const mh = line.match(reH3);
    if (mh){ stack.push(decode(mh[1])); continue; }
    if (reEnd.test(line)){ stack.pop(); continue; }
    const ma = line.match(reA);
    if (ma && /^https?:\/\//i.test(ma[1])){
      const mt = line.match(reTags);
      const category = stack.filter(Boolean).join(" / ")
        .replace(/^(Bookmarks bar|Bookmarks|Other bookmarks)( \/ )?/i, "");
      out.push({ url: ma[1], title: decode(ma[2]) || linkHost(ma[1]),
        category, tags: mt ? decode(mt[1]) : "" });
    }
  }
  return out;
};
App.importBookmarks = () => {
  const file = U.$("#bmFile")?.files?.[0];
  if (!file) return U.toast("Choose your exported bookmarks HTML file first.","err");
  const reader = new FileReader();
  reader.onload = () => {
    const parsed = App.parseBookmarksHTML(reader.result);
    if (!parsed.length) return U.toast("No links found — is this a bookmarks export file?","err",4000);
    const have = new Set(DB.all("links").map(l=>l.url));
    const fresh = parsed.filter(p => !have.has(p.url));
    const dup = parsed.length - fresh.length;
    if (!fresh.length) return U.toast(`All ${parsed.length} bookmarks are already saved.`,"err",4000);
    U.confirm(`Import ${fresh.length} new link${fresh.length===1?"":"s"}${dup?` (${dup} duplicate${dup===1?"":"s"} skipped)`:""}?`, async () => {
      for (const p of fresh)
        await DB.save("links", { ...p, type:"Other", pinned:"No", notes:"", clicks:0 });
      U.toast(`${fresh.length} bookmarks imported.`); Router.rerender();
    });
  };
  reader.readAsText(file);
};

/* ───────────────────────── 7.21 SKILL GAP ANALYSIS ─────────────── */
/* keyword hints that map free text (papers, program ads) onto catalog skills */
const SKILL_HINTS = {
  "Aerodynamics":      ["aerodynam","airfoil","aerofoil","wing","lift","drag","transonic","subsonic"],
  "Flight Mechanics":  ["flight mechanic","flight dynamic","stability and control","trim","handling qualit"],
  "Aircraft Design":   ["aircraft design","conceptual design","aircraft sizing","preliminary design"],
  "CFD":               ["cfd","openfoam","fluent","su2","star-ccm","rans","les","dns","navier","turbulen","mesh","computational fluid"],
  "MATLAB":            ["matlab","simulink"],
  "Python":            ["python","pytorch","tensorflow","numpy","scipy","jax","keras"],
  "Machine Learning":  ["machine learning","surrogate model","regression","random forest","gaussian process","data-driven","data driven"],
  "Deep Learning":     ["deep learning","neural network","cnn","lstm","transformer","autoencoder","gan"],
  "PINNs":             ["pinn","physics-informed","physics informed","physics-based learning"],
  "Optimization":      ["optimi","adjoint","genetic algorithm","gradient-based","mdo","design exploration"],
  "Numerical Methods": ["numerical method","finite element","finite volume","fem","fvm","discretiz","spectral method","time integration"],
  "Statistics":        ["statistic","uncertainty quantification","bayesian","monte carlo","probabilist"],
  "Programming":       ["c++","fortran","julia","solver development","software development","hpc","parallel comput"],
  "Git":               ["git","version control"],
  "Research Writing":  ["scientific writing","manuscript","latex","publication record","academic writing"],
  "Presentation":      ["presentation","conference talk"],
  "Communication":     ["communication skill"],
  "English":           ["ielts","toefl","english proficiency","english language"],
  "Networking":        ["collaborat","interdisciplinary team"],
  "Teaching":          ["teaching","tutoring","teaching assistant"],
  "Leadership":        ["leadership","project management","supervis"]
};

Compute.skillDemand = () => {
  const skills = DB.all("skills");
  const hintsFor = s => (SKILL_HINTS[s.name] || []).concat([s.name.toLowerCase()]);
  const paperText = p => [p.title,p.keywords,p.software,p.methodType,p.summary,p.skillsNeeded,p.area]
    .map(x=>String(x||"").toLowerCase()).join(" · ");
  const oppText = o => [o.title,o.requiredSkills,o.requirements,o.notes]
    .map(x=>String(x||"").toLowerCase()).join(" · ");
  const papers = DB.all("papers").map(paperText);
  const opps = DB.all("opps").map(oppText);
  const courseMap = Compute.courseSkills();

  const rows = skills.map(s => {
    const hints = hintsFor(s);
    const hit = t => hints.some(h => t.includes(h));
    const paperHits = papers.filter(hit).length;
    const oppHits = opps.filter(hit).length;
    const paperPct = papers.length ? paperHits/papers.length : 0;
    const oppPct = opps.length ? oppHits/opps.length : 0;
    /* demand 0–100: what your literature uses + what the market asks for (market weighted higher) */
    const demand = Math.round((paperPct*40 + oppPct*60) * 100) / 1;
    const practice = Compute.practiceDays(s.name);
    const cs = courseMap[s.name.toLowerCase()] || { active:0, done:0, titles:[] };
    const training = practice > 0 || cs.active > 0;
    const gap = Math.round(Math.max(0, demand - (+s.current||0)));
    let verdict, cls;
    if (demand >= 40 && (+s.current||0) < 45 && !training){ verdict = "Critical gap"; cls = "danger"; }
    else if (demand >= 40 && (+s.current||0) < 60){ verdict = training ? "Closing — keep practicing" : "Gap — start practicing"; cls = "warn"; }
    else if ((+s.current||0) >= 70 && demand >= 25){ verdict = "Strength — showcase it"; cls = "ok"; }
    else if (training && demand < 15){ verdict = "Practicing, low demand"; cls = ""; }
    else if (demand < 15){ verdict = "Low priority now"; cls = ""; }
    else { verdict = "Maintain"; cls = "acc"; }
    return { s, paperHits, oppHits, demand: Math.min(100, demand), practice, course: cs, gap, verdict, cls };
  });

  /* program-ad skill terms that match nothing in the catalog */
  const known = skills.flatMap(hintsFor);
  const unmatched = {};
  DB.all("opps").forEach(o => String(o.requiredSkills||"").split(",").map(t=>t.trim()).filter(Boolean)
    .forEach(term => {
      const tl = term.toLowerCase();
      if (!known.some(h => tl.includes(h) || h.includes(tl)))
        unmatched[term] = (unmatched[term]||0) + 1;
    }));
  return { rows, unmatched: Object.entries(unmatched).sort((a,b)=>b[1]-a[1]) };
};

Modules.gap = {
  title:"Skill Gap Analysis",
  render(view){
    const nPapers = DB.all("papers").length, nOpps = DB.all("opps").length;
    const { rows, unmatched } = Compute.skillDemand();
    const ranked = [...rows].sort((a,b)=>b.gap-a.gap || b.demand-a.demand);
    const critical = ranked.filter(r=>r.cls==="danger");
    const closing = ranked.filter(r=>r.cls==="warn");
    const strengths = rows.filter(r=>r.cls==="ok");
    const practicing = rows.filter(r=>r.practice>0 || r.course.active>0 || r.course.done>0);

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Skill Gap Analysis</h1>
        <p>Two demand signals — the ${nPapers} paper${nPapers===1?"":"s"} you read and the ${nOpps} program${nOpps===1?"":"s"} you track — crossed with your current levels and what you are training in parallel (journal practice + active courses).</p></div>
      </div>
      ${(!nPapers && !nOpps) ? U.empty("⚖","No demand signal yet","Add papers in Literature and program listings in Opportunities (with their required skills) — this page will then rank exactly what to learn next.") : `
      <div class="grid cols-4 mb">
        <div class="card kpi"><div class="kpi-label">Critical gaps</div><div class="kpi-value ${critical.length?"kpi-warn":"kpi-ok"}">${critical.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Gaps closing</div><div class="kpi-value kpi-accent">${closing.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Marketable strengths</div><div class="kpi-value kpi-ok">${strengths.length}</div></div>
        <div class="card kpi"><div class="kpi-label">Skills in training (30d)</div><div class="kpi-value">${practicing.length}</div></div>
      </div>

      <div class="card mb"><div class="card-title"><h3>Demand vs your level</h3>
        <span class="badge">demand = 40% literature + 60% program ads</span></div>
        <div class="chart-box tall"><canvas id="chGap"></canvas></div></div>

      <div class="grid cols-2 mb">
        <div class="card"><div class="card-title"><h3>Learn next — ranked by gap</h3></div>
          ${ranked.filter(r=>r.gap>0 && r.demand>=15).slice(0,8).map(r => `
            <div style="padding:10px 0;border-bottom:1px dashed var(--glass-border);cursor:pointer" onclick="App.editSkill('${r.s.id}')">
              <div class="row"><strong class="small">${U.esc(r.s.name)}</strong>
                <span class="badge ${r.cls}">${r.verdict}</span>
                <span class="right mono small">gap ${r.gap}</span></div>
              <div class="hint">demand ${r.demand}% (papers ${r.paperHits}/${nPapers||0}, programs ${r.oppHits}/${nOpps||0}) · level ${U.pct(r.s.current)}% · practiced ${r.practice}d/30${r.course.active?` · ${r.course.active} course${r.course.active>1?"s":""} in progress`:""}</div>
            </div>`).join("") || `<p class="muted small">No open gaps against current demand — raise your targets or track more programs.</p>`}
        </div>
        <div class="card"><div class="card-title"><h3>Parallel learning check</h3>
          <span class="badge">from journal</span></div>
          ${practicing.length ? practicing.sort((a,b)=>b.practice-a.practice).map(r => `
            <div style="padding:8px 0;border-bottom:1px dashed var(--glass-border)">
              <div class="row"><span class="small">${U.esc(r.s.name)}</span>
                ${r.practice?`<span class="badge ok">${r.practice}d/30</span>`:""}
                ${r.course.active?`<span class="badge acc" title="${U.esc(r.course.titles.join(", "))}">✱ ${r.course.active} active course${r.course.active>1?"s":""}</span>`:""}
                ${r.course.done?`<span class="badge" title="${U.esc(r.course.titles.join(", "))}">✓ ${r.course.done} completed</span>`:""}
                <span class="right small ${r.demand>=30?"kpi-ok":"muted"}">${r.demand>=30?"aligned with demand ✓":"low demand — deliberate choice?"}</span></div>
            </div>`).join("")
            : `<p class="muted small">Nothing logged yet. Add a "skills practiced" line to journal entries, or link skills to your courses — this panel then verifies that what you train matches what the market wants.</p>`}
          ${critical.length?`<hr class="sep"><p class="small"><strong class="kpi-warn">No practice, no course:</strong> ${critical.map(r=>U.esc(r.s.name)).join(", ")} — high demand, low level, and neither journal practice nor an active course covers them.</p>`:""}
        </div>
      </div>

      ${unmatched.length ? `<div class="card"><div class="card-title"><h3>Required by programs, missing from your tracker</h3>
        <span class="badge warn">${unmatched.length}</span></div>
        <p class="small muted">These skill terms appear in program listings but match nothing you track. Add the real skills; ignore degree/visa boilerplate.</p>
        <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">
          ${unmatched.slice(0,20).map(([t,n])=>`<button class="btn btn-sm" title="asked by ${n} program(s) — click to add as a skill"
            onclick="App.addSkillNamed('${U.esc(t).replace(/'/g,"\\'")}')">＋ ${U.esc(t)} <span class="faint">×${n}</span></button>`).join("")}
        </div></div>` : ""}`}`;

    if (nPapers || nOpps){
      const top = [...rows].sort((a,b)=>b.demand-a.demand).slice(0,12);
      Charts.make("chGap", { type:"bar",
        data:{ labels: top.map(r=>r.s.name), datasets:[
          { label:"Demand", data: top.map(r=>r.demand), backgroundColor:"rgba(255,180,84,.8)", borderRadius:4 },
          { label:"Your level", data: top.map(r=>+r.s.current||0), backgroundColor:"rgba(87,185,255,.8)", borderRadius:4 }]},
        options:{ indexAxis:"y", plugins:{legend:{position:"bottom"}},
          scales:{ x:{min:0,max:100} }}});
    }
  }
};
App.addSkillNamed = name => Forms.open({
  title:"Add custom skill", schema: NEW_SKILL_SCHEMA,
  item:{ name, group:"research", current:0, target:80 },
  onSave: async v => {
    if (!v.name?.trim()){ U.toast("Skill name required.","err"); return false; }
    if (DB.all("skills").some(s => s.name.toLowerCase() === v.name.trim().toLowerCase())){
      U.toast("That skill already exists.","err"); return false; }
    await DB.save("skills", { ...v, name:v.name.trim(), history:[{ date:U.todayISO(), value:+v.current||0 }] });
    U.toast("Skill added."); Router.rerender();
  }
});

/* ───────────────────────── 7.23 DAILY PROMISES ─────────────────── */
/* Personal commitments, logged per day and scored per week.
   Storage: collection "promises":
     { id:"w<Monday ISO>", kind:"week", days:{ "<ISO date>":{ key:value } },
       weekly:{ key:number }, review:"" }   — one document per week
     (a { id:"settings" } record from the old push-up plan may still be
      there; nothing reads it any more)
   Day values: true for ticks, numbers for counts, whole minutes for
   durations ("napMin", "screenMin", …), "HH:MM" for clock times
   ("bedAt", "wakeAt", "breakfastAt", …), true for a meal you didn't eat
   ("breakfastSkip", "lunchSkip", "dinnerSkip") and a list of
   { name, min } for skill sessions ("skillLog"). Entries saved before
   times were recorded used decimal hours ("screen": 3.03) or plain ticks
   ("nap", "sleep", "papers", "skills", "noshort": true); those are still
   read as they are and only replaced when that field is edited.
   Dates here are LOCAL calendar dates (not UTC), so a 4:30 a.m. log
   lands on the right day.                                            */
/* Part marks. On time (or within the limit) earns full marks. After that the
   marks fall evenly, minute by minute, until "over" minutes, and stay at "low"
   from there on (.2 = 20%). Change the numbers here and the scores, the notes
   under each box and the "How marks work" card all follow.                  */
const PROMISE_MARKS = {
  sleep:  { over:180, low:.2 },   // bedtime and wake-up, each worth half of the sleep score
  meals:  { over:60,  low:.2 },   // breakfast, lunch and dinner
  screen: { over:60,  low:0 }     // phone time above its daily limit
};
const PROMISE_GROUPS = [
  { name:"Sleep and daily routine", items:[
    { k:"sleep", t:"sleep", label:"Sleep and wake-up", short:"Sleep and wake" },
    { k:"read",  t:"dur", min:30, legacy:"bool", label:"Reading a book (9:30–10:30 p.m.)", short:"Reading 30 min" },
    { k:"nap",   t:"dur", max:60, legacy:"bool", none:"No nap", label:"Afternoon nap", short:"Nap 1 h max" },
    { k:"meals", t:"meals", label:"Meal times", short:"Meals on time" }
  ]},
  { name:"Study and career", items:[
    { k:"ielts",  t:"dur", min:180, legacy:"hours", label:"IELTS preparation", short:"IELTS 3 h" },
    { k:"papers", t:"dur", min:1, legacy:"bool", rule:"Ticks once you log any time", label:"Reading research papers", short:"Research papers" },
    { k:"skills", t:"skills", goal:180, label:"Learning new skills", short:"New skills 3 h" },
    { k:"phd",    t:"weekly", label:"PhD applications this week", step:1, goal:1, short:"PhD applications" },
    { k:"github", t:"weeklyDur", goal:180, legacy:"hours", label:"GitHub project time this week", short:"GitHub project" }
  ]},
  { name:"Health and fitness", items:[
    { k:"run",       t:"freq",    label:"Went running or walking", target:3, short:"Run or walk" },
    { k:"pushups",   t:"num", min:15, label:"Push-ups done", step:1, short:"Push-ups 15+" },
    { k:"meditate",  t:"dur", min:10, label:"Meditation", short:"Meditation 10 min" },
    { k:"badminton", t:"daily",   label:"No badminton after 7 p.m.", short:"No late badminton" }
  ]},
  { name:"Food", items:[
    { k:"nosoda",   t:"daily", label:"No soda or ice cream", short:"No soda or ice cream" },
    { k:"fastfood", t:"limit", label:"Had fast food (kottu, fried rice)", max:1, short:"Fast food 1 max" }
  ]},
  { name:"Screen time and entertainment", items:[
    { k:"screen",  t:"dur", max:180, marks:PROMISE_MARKS.screen, legacy:"hours", label:"Phone screen time", short:"Phone 3 h max" },
    { k:"shorts",  t:"num",    label:"Short videos watched", step:1, max:0, legacyTick:"noshort", rule:"Ticks when the count is 0", short:"No short videos" },
    { k:"chess",   t:"num",    label:"Chess games played", step:1, max:3, zeroDefault:true, rule:"Ticks at 3 games or fewer", short:"Chess 3 max" },
    { k:"movies",  t:"movies", label:"Films this week", short:"Films 3 max" }
  ]},
  { name:"Money", items:[
    { k:"spend", t:"spend", label:"Money spent", limit:7000, short:"Spending" }
  ]},
  { name:"Personal care and home", items:[
    { k:"brush", t:"daily", label:"Brushed teeth twice", short:"Brush twice" },
    { k:"oil",   t:"freq",  label:"Applied hair oil", target:2, short:"Hair oil" },
    { k:"clean", t:"freq",  label:"Swept and mopped the room, cleaned the fan", target:1, short:"Room and fan" }
  ]}
];
/* "from": a time earlier than this means after midnight (or an a.m./p.m. slip), so it is late, not early */
const PROMISE_MEALS = [
  { k:"breakfast", label:"Breakfast", by:"08:00" },
  { k:"lunch",     label:"Lunch",     by:"13:00", from:"06:00" },
  { k:"dinner",    label:"Dinner",    by:"20:00", from:"12:00" }
];
const PROMISE_SLEEP = { bedBy:"22:30", bedFrom:"12:00", wakeBy:"04:30" };
const PROMISE_ITEMS = PROMISE_GROUPS.flatMap(g => g.items);
const PROMISE_DAILY = PROMISE_ITEMS.filter(i => ["daily","dur","num","sleep","meals"].includes(i.t));
const PROMISE_COUNT = PROMISE_ITEMS.filter(i => i.t !== "count").length;
const PROMISE_TOGGLE_KEYS = new Set(PROMISE_ITEMS.filter(i => ["daily","freq","limit","flex"].includes(i.t)).map(i => i.k));
const PROMISE_DAY_NUM_KEYS = new Set(["pushups","chess","spend","shorts"]);
const PROMISE_DAY_DUR_KEYS = new Set(PROMISE_ITEMS.filter(i => i.t === "dur").map(i => i.k));
const PROMISE_WEEK_NUM_KEYS = new Set(["phd","movTheater","movLaptop"]);
const PROMISE_WEEK_DUR_KEYS = new Set(["github"]);
const PROMISE_STEPS = { chess:1, pushups:1, shorts:1, phd:1, movTheater:1, movLaptop:1 };
const PROMISE_TRENDS = [
  { id:"shorts",   label:"Short videos watched", kind:"count" },
  { id:"screen",   label:"Phone screen time",    kind:"min" },
  { id:"sleepDur", label:"Night sleep",          kind:"min" },
  { id:"read",     label:"Book reading",         kind:"min" },
  { id:"papers",   label:"Research paper reading", kind:"min" },
  { id:"skills",   label:"Skill learning (all skills)", kind:"min" },
  { id:"meditate", label:"Meditation",           kind:"min" },
  { id:"nap",      label:"Afternoon nap",        kind:"min" },
  { id:"ielts",    label:"IELTS preparation",    kind:"min" },
  { id:"pushups",  label:"Push-ups",             kind:"count" },
  { id:"chess",    label:"Chess games",          kind:"count" },
  { id:"spend",    label:"Money spent",          kind:"money" }
];

/* Local-date helpers (the rest of the app's dates are left as they were) */
const PD = {
  WD:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],
  WDL:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
  MO:["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  MOL:["January","February","March","April","May","June","July","August","September","October","November","December"],
  iso(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; },
  parse(s){ const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); },
  add(s, n){ const d = PD.parse(s); d.setDate(d.getDate() + n); return PD.iso(d); },
  wd(s){ return (PD.parse(s).getDay() + 6) % 7; },
  monday(s){ return PD.add(s, -PD.wd(s)); },
  today(){ return PD.iso(new Date()); },
  days(mon){ return Array.from({ length:7 }, (_, i) => PD.add(mon, i)); },
  diff(a, b){ return Math.round((PD.parse(b) - PD.parse(a)) / 86400000); },
  isISO(s){ return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); },
  long(s){ const d = PD.parse(s); return `${PD.WDL[PD.wd(s)]} ${d.getDate()} ${PD.MOL[d.getMonth()]}`; },
  short(s){ const d = PD.parse(s); return `${PD.WD[PD.wd(s)]} ${d.getDate()} ${PD.MO[d.getMonth()]}`; },
  dm(s){ const d = PD.parse(s); return `${d.getDate()} ${PD.MO[d.getMonth()]}`; },
  range(mon, withYear = true){
    const a = PD.parse(mon), b = PD.parse(PD.add(mon, 6));
    const yr = withYear ? ` ${b.getFullYear()}` : "";
    if (a.getMonth() === b.getMonth()) return `${a.getDate()}–${b.getDate()} ${PD.MO[b.getMonth()]}${yr}`;
    if (a.getFullYear() === b.getFullYear()) return `${a.getDate()} ${PD.MO[a.getMonth()]} – ${b.getDate()} ${PD.MO[b.getMonth()]}${yr}`;
    return `${a.getDate()} ${PD.MO[a.getMonth()]}${withYear ? " " + a.getFullYear() : ""} – ${b.getDate()} ${PD.MO[b.getMonth()]}${yr}`;
  }
};
const pmFmt = v => (Math.round((+v || 0) * 100) / 100).toLocaleString("en-US", { maximumFractionDigits:2 });

/* Time helpers: durations are whole minutes, clock times are "HH:MM" */
const PMT = {
  split(min){ const m = Math.max(0, Math.round(+min || 0)); return [Math.floor(m / 60), m % 60]; },
  long(min){
    if (min == null) return "–";
    const [h, m] = PMT.split(min);
    return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
  },
  short(min){
    if (min == null) return "–";
    const [h, m] = PMT.split(min);
    return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
  },
  toMin(hhmm){
    if (typeof hhmm !== "string" || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
    const [h, m] = hhmm.split(":").map(Number);
    return h < 24 && m < 60 ? h * 60 + m : null;
  },
  clock(hhmm){
    const t = PMT.toMin(hhmm);
    if (t == null) return "";
    const h = Math.floor(t / 60), m = t % 60;
    return `${(h % 12) || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "a.m." : "p.m."}`;
  },
  plus(hhmm, min){
    const t = (PMT.toMin(hhmm) + min) % (24 * 60);
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  }
};
/* minutes after a target time, 0 when on time or early, null when there is no time */
const pmLate = (at, by, from = "00:00") => {
  const t = PMT.toMin(at);
  return t == null ? null : Math.max(0, (t < PMT.toMin(from) ? t + 24 * 60 : t) - PMT.toMin(by));
};
/* marks from 0 to 1 for a number of extra minutes, following one of the PROMISE_MARKS rules */
const pmGrade = (extra, rule) => extra <= 0 ? 1 : Math.max(rule.low, 1 - (1 - rule.low) * extra / rule.over);
/* marks as a whole percentage; only full marks may read 100 */
const pmPct = mark => mark >= 1 ? 100 : Math.min(99, Math.round(mark * 100));
/* "200 + 150 - 50" → 300. Only numbers joined by + and − are accepted. */
const pmCalc = raw => {
  const s = String(raw ?? "").replace(/[−–—]/g, "-").replace(/[,\s]/g, "");
  if (s === "") return { empty:true };
  if (/[-+]$/.test(s)) return { incomplete:true };
  if (!/^[-+]?\d*\.?\d+([-+]\d*\.?\d+)*$/.test(s)) return { error:"Use numbers with + or −, like 200 + 150" };
  const nums = s.match(/[-+]?\d*\.?\d+/g);
  const total = Math.round(nums.reduce((a, n) => a + Number(n), 0) * 100) / 100;
  if (total < 0) return { error:"The total can’t be below 0" };
  return { total, parts: nums.length };
};

Modules.promises = {
  title:"Daily Promises",
  state:{ week:null, day:null, stamp:0, trend:{ metric:"shorts", range:"90" }, trendLoaded:false },
  _chart:null, _chartWeeks:[], _trend:null,

  /* ---- data access ---- */
  list(){ const l = DB.all("promises"); return Array.isArray(l) ? l.filter(x => x && typeof x === "object") : []; },
  weekDoc(mon){ return this.list().find(x => x.id === "w" + mon) || null; },
  view(mon){
    const w = this.weekDoc(mon);
    return {
      days:   (w && w.days && typeof w.days === "object") ? w.days : {},
      weekly: (w && w.weekly && typeof w.weekly === "object") ? w.weekly : {},
      review: (w && typeof w.review === "string") ? w.review : ""
    };
  },
  ensureWeek(mon){
    let w = this.weekDoc(mon);
    if (!w) w = { id:"w" + mon, kind:"week", days:{}, weekly:{}, review:"" };
    if (!w.days || typeof w.days !== "object") w.days = {};
    if (!w.weekly || typeof w.weekly !== "object") w.weekly = {};
    return w;
  },
  persist(doc){
    DB.save("promises", doc).catch(() => U.toast("Couldn’t save — browser storage is full or blocked.", "err", 4000));
  },
  putDay(w, d, day){
    if (Object.keys(day).length) w.days[d] = day; else delete w.days[d];
    this.persist(w);
  },
  setDay(d, k, v){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    if (v === null || v === false || v === undefined || (typeof v === "number" && !isFinite(v))) delete day[k];
    else day[k] = v;
    this.putDay(w, d, day);
  },
  setDayDur(d, k, minutes){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    delete day[k];                                  // older tick or decimal-hours value
    if (minutes == null) delete day[k + "Min"]; else day[k + "Min"] = minutes;
    this.putDay(w, d, day);
  },
  setMealTime(d, meal, hhmm){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    delete day.meals;                               // older single "meals on time" tick
    if (PMT.toMin(hhmm) == null) delete day[meal + "At"];
    else { day[meal + "At"] = hhmm; delete day[meal + "Skip"]; }
    this.putDay(w, d, day);
  },
  /* a meal has either a time or a "didn't eat" mark, never both */
  setMealSkip(d, meal, on){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    delete day.meals;                               // older single "meals on time" tick
    if (on){ day[meal + "Skip"] = true; delete day[meal + "At"]; } else delete day[meal + "Skip"];
    this.putDay(w, d, day);
  },
  setSleepTime(d, which, hhmm){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    delete day.sleep;                               // older single tick
    if (PMT.toMin(hhmm) == null) delete day[which + "At"]; else day[which + "At"] = hhmm;
    this.putDay(w, d, day);
  },
  setSkillLog(d, entries){
    const w = this.ensureWeek(PD.monday(d));
    const day = Object.assign({}, w.days[d]);
    delete day.skills;                              // older single tick
    if (entries.length) day.skillLog = entries; else delete day.skillLog;
    this.putDay(w, d, day);
  },
  setWeekly(mon, k, v){
    const w = this.ensureWeek(mon);
    if (v === null || v === undefined || !isFinite(v)) delete w.weekly[k]; else w.weekly[k] = v;
    this.persist(w);
  },
  setWeeklyDur(mon, k, minutes){
    const w = this.ensureWeek(mon);
    delete w.weekly[k];                             // older decimal-hours value
    if (minutes == null) delete w.weekly[k + "Min"]; else w.weekly[k + "Min"] = minutes;
    this.persist(w);
  },
  setReview(mon, text){
    const w = this.ensureWeek(mon);
    w.review = String(text ?? "").slice(0, 20000);
    this.persist(w);
  },
  hasContent(w){
    return !!w && ((w.days && Object.keys(w.days).length > 0) ||
      (w.weekly && Object.values(w.weekly).some(v => v)) ||
      (typeof w.review === "string" && w.review.trim().length > 0));
  },

  /* minutes recorded for a duration item, reading older decimal-hours entries too */
  durOf(src, k){
    if (!src || typeof src !== "object") return null;
    const v = src[k + "Min"];
    if (typeof v === "number" && isFinite(v)) return Math.max(0, v);
    const it = PROMISE_ITEMS.find(i => i.k === k);
    if (it && it.legacy === "hours" && typeof src[k] === "number" && isFinite(src[k])) return Math.round(src[k] * 60);
    return null;
  },
  /* meals: each one you ate earns marks for its time, and the day's score is their average.
     A meal marked "didn't eat" is accepted and left out of the average. A blank one is left
     out too, but the box only ticks once all three have a time or that mark. */
  meals(dd){
    const rows = PROMISE_MEALS.map(m => {
      const skip = dd[m.k + "Skip"] === true;
      const late = skip ? null : pmLate(dd[m.k + "At"], m.by, m.from);
      return { ...m, skip, late, at: late == null ? null : dd[m.k + "At"],
        mark: late == null ? null : pmGrade(late, PROMISE_MARKS.meals) };
    });
    const eaten = rows.filter(r => r.at), blank = rows.filter(r => !r.at && !r.skip);
    const logged = rows.length - blank.length, legacy = !logged && dd.meals === true;
    return { rows, logged, legacy, blank, eaten: eaten.length,
      score: legacy ? 1 : eaten.length ? U.avg(eaten.map(r => r.mark)) : null,
      onTime: legacy || (!blank.length && eaten.every(r => r.late === 0)) };
  },

  /* sleep: last night's bedtime and this morning's wake-up each earn marks for how late
     they were, and the score (0–1) is the average. A time left blank earns nothing. */
  sleepScore(dd){
    const S = PROMISE_SLEEP, bed = PMT.toMin(dd.bedAt), wake = PMT.toMin(dd.wakeAt);
    if (bed == null && wake == null) return dd.sleep === true ? { score:1, legacy:true, bedLate:null, wakeLate:null, bedMark:null, wakeMark:null, dur:null } : null;
    const grade = late => late == null ? null : pmGrade(late, PROMISE_MARKS.sleep);
    const bedLate = pmLate(dd.bedAt, S.bedBy, S.bedFrom), wakeLate = pmLate(dd.wakeAt, S.wakeBy);
    const bedMark = grade(bedLate), wakeMark = grade(wakeLate);
    let dur = bed != null && wake != null ? wake + 24 * 60 - (bed < 12 * 60 ? bed + 24 * 60 : bed) : null;
    if (dur != null && (dur <= 0 || dur > 16 * 60)) dur = null;
    return { score: ((bedMark ?? 0) + (wakeMark ?? 0)) / 2, legacy:false, bedLate, wakeLate, bedMark, wakeMark, dur };
  },
  skillLog(dd){
    return Array.isArray(dd && dd.skillLog) ? dd.skillLog.filter(e => e && typeof e.name === "string" && e.name.trim()
      && typeof e.min === "number" && isFinite(e.min) && e.min >= 0) : [];
  },
  skillMinutes(dd){ const l = this.skillLog(dd); return l.length ? l.reduce((a, e) => a + e.min, 0) : null; },
  /* skill names to suggest: ones you have logged (latest first), then the Skill Tracker list */
  skillNames(){
    const seen = new Map();
    this.list().filter(w => /^w\d{4}-\d{2}-\d{2}$/.test(w.id) && w.days && typeof w.days === "object")
      .sort((a, b) => b.id.localeCompare(a.id))
      .forEach(w => Object.keys(w.days).sort().reverse().forEach(d => this.skillLog(w.days[d] || {}).forEach(e => {
        const key = e.name.trim().toLowerCase();
        if (!seen.has(key)) seen.set(key, e.name.trim());
      })));
    const logged = [...seen.values()];
    const tracker = DB.all("skills");
    (Array.isArray(tracker) ? tracker : []).forEach(sk => {
      const n = sk && typeof sk.name === "string" ? sk.name.trim() : "";
      if (n && !seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n);
    });
    return { all:[...seen.values()], logged };
  },

  /* ---- scoring ---- */
  /* is this item fully kept on this day? (this is what ticks the box) */
  metOn(it, dd){
    const v = dd[it.k], any = Object.keys(dd).length > 0;
    switch (it.t){
      case "daily": return v === true;
      case "dur": {
        const m = this.durOf(dd, it.k);
        if (m == null) return it.legacy === "bool" ? v === true : false;
        return it.min != null ? m >= it.min : m <= it.max;
      }
      case "num": {
        if (typeof v !== "number") return (!!it.legacyTick && dd[it.legacyTick] === true) || !!(it.zeroDefault && any);
        return it.min != null ? v >= it.min : v <= it.max;
      }
      case "sleep": { const s = this.sleepScore(dd); return !!s && s.score >= 1; }
      case "meals": return this.meals(dd).onTime;
    }
    return false;
  },
  /* marks from 0 to 1 for this item on this day. Most items are all or nothing; sleep, meals
     and phone time can earn part marks. null leaves the day out (no meals were eaten). */
  markOn(it, dd){
    if (it.t === "sleep"){ const s = this.sleepScore(dd); return s ? s.score : 0; }
    if (it.t === "meals"){ const ms = this.meals(dd); return ms.logged || ms.legacy ? ms.score : 0; }
    if (it.marks){ const m = this.durOf(dd, it.k); return m == null ? 0 : pmGrade(m - it.max, it.marks); }
    return this.metOn(it, dd) ? 1 : 0;
  },
  /* has anything been entered for this item on this day? */
  logged(it, dd){
    switch (it.t){
      case "dur": return this.durOf(dd, it.k) != null || (it.legacy === "bool" && dd[it.k] === true);
      case "num": return typeof dd[it.k] === "number" || (!!it.legacyTick && dd[it.legacyTick] === true);
      case "count": return typeof dd[it.k] === "number";
      case "meals": { const ms = this.meals(dd); return ms.logged > 0 || ms.legacy; }
      case "sleep": return this.sleepScore(dd) != null;
      case "skills": return this.skillMinutes(dd) != null || dd.skills === true;
    }
    return dd[it.k] === true;
  },
  dayMet(wv, d){ const dd = wv.days[d] || {}; return PROMISE_DAILY.filter(it => this.metOn(it, dd)).length; },
  elapsed(mon, wv){
    const t = PD.today();
    return PD.days(mon).filter(d => d < t || (d === t && wv.days[d] && Object.keys(wv.days[d]).length > 0));
  },
  evalItem(it, mon, wv = this.view(mon)){
    const days = PD.days(mon), el = this.elapsed(mon, wv), complete = days[6] < PD.today();
    const dv = d => (wv.days[d] || {})[it.k];
    switch (it.t){
      case "daily": case "num": case "dur": {
        const met = el.filter(d => this.metOn(it, wv.days[d] || {})).length;
        const durDays = it.t === "dur" ? days.map(d => this.durOf(wv.days[d], it.k)).filter(m => m != null) : [];
        const sum = durDays.reduce((a, b) => a + b, 0);
        const total = it.t === "num" ? days.map(dv).filter(x => typeof x === "number").reduce((a, b) => a + b, 0) : 0;
        if (!el.length) return { frac:null, tone:"", met:0, n:0, sum, total, durDays:durDays.length };
        const frac = it.marks ? U.avg(el.map(d => this.markOn(it, wv.days[d] || {}))) : met / el.length;
        return { frac, tone: frac === 1 ? "ok" : frac < .5 ? "miss" : "", met, n:el.length, sum, total, durDays:durDays.length };
      }
      case "sleep": {
        const scores = el.map(d => this.markOn(it, wv.days[d] || {}));
        const durs = days.map(d => { const s = this.sleepScore(wv.days[d] || {}); return s && s.dur != null ? s.dur : null; }).filter(x => x != null);
        const avgDur = durs.length ? Math.round(U.avg(durs)) : null;
        if (!el.length) return { frac:null, tone:"", met:0, n:0, avgDur };
        const frac = U.avg(scores);
        return { frac, tone: frac >= 1 ? "ok" : frac < .5 ? "miss" : "", met: scores.filter(x => x >= 1).length, n:el.length, avgDur };
      }
      case "skills": {
        const per = new Map();
        let total = 0, count = 0;
        days.forEach(d => {
          const dd = wv.days[d] || {}, log = this.skillLog(dd);
          if (log.some(e => e.min > 0) || dd.skills === true) count++;
          log.forEach(e => {
            total += e.min;
            const key = e.name.toLowerCase(), cur = per.get(key) || { name:e.name, min:0 };
            cur.min += e.min; per.set(key, cur);
          });
        });
        const done = total >= it.goal;
        return { frac: done ? 1 : complete ? total / it.goal : null, tone: done ? "ok" : complete ? "miss" : "",
          count, total, per:[...per.values()].sort((a, b) => b.min - a.min) };
      }
      case "freq": {
        const c = days.filter(d => dv(d) === true).length, done = c >= it.target;
        return { frac: done ? 1 : complete ? c / it.target : null, tone: done ? "ok" : complete ? "miss" : "", count:c };
      }
      case "limit": {
        const c = days.filter(d => dv(d) === true).length, over = c > it.max;
        return { frac: over ? 0 : (el.length || complete) ? 1 : null, tone: over ? "miss" : "", count:c };
      }
      case "flex": {
        return { frac:null, tone:"", count: days.filter(d => dv(d) === true).length };
      }
      case "meals": {
        const marks = el.map(d => this.markOn(it, wv.days[d] || {})).filter(m => m != null);
        if (!marks.length) return { frac:null, tone:"", met:0, n:0 };
        const frac = U.avg(marks);
        return { frac, tone: frac >= 1 ? "ok" : frac < .5 ? "miss" : "", met: el.filter(d => this.metOn(it, wv.days[d] || {})).length, n:marks.length };
      }
      case "count": {
        const vals = days.map(dv).filter(x => typeof x === "number");
        return { frac:null, tone:"", total: vals.reduce((a, b) => a + b, 0), n: vals.length };
      }
      case "weekly": {
        const v = +wv.weekly[it.k] || 0, done = v >= it.goal;
        return { frac: done ? 1 : complete ? v / it.goal : null, tone: done ? "ok" : complete ? "miss" : "", v };
      }
      case "weeklyDur": {
        const v = this.durOf(wv.weekly, it.k) || 0, done = v >= it.goal;
        return { frac: done ? 1 : complete ? v / it.goal : null, tone: done ? "ok" : complete ? "miss" : "", v };
      }
      case "movies": {
        const th = +wv.weekly.movTheater || 0, lp = +wv.weekly.movLaptop || 0, tot = th + lp, bad = th > 1 || tot > 3;
        return { frac: bad ? 0 : (el.length || complete || tot) ? 1 : null, tone: bad ? "miss" : "", th, lp, tot };
      }
      case "spend": {
        const vals = days.map(dv).filter(x => typeof x === "number"), tot = vals.reduce((a, b) => a + b, 0), over = tot > it.limit;
        return { frac: over ? 0 : vals.length ? 1 : null, tone: over ? "miss" : vals.length ? "ok" : "", tot };
      }
    }
    return { frac:null, tone:"" };
  },
  score(mon, wv = this.view(mon)){
    const fr = PROMISE_ITEMS.map(it => this.evalItem(it, mon, wv).frac).filter(f => f != null);
    return fr.length ? Math.round(U.avg(fr) * 100) : null;
  },

  /* ---- page ---- */
  render(view){
    const st = this.state, t = PD.today(), cur = PD.monday(t);
    // open on today unless the person moved around here in the last few hours
    if (!st.week || !PD.isISO(st.week) || Date.now() - st.stamp > 6 * 3600000){ st.week = cur; st.day = t; }
    if (!PD.isISO(st.day) || PD.monday(st.day) !== st.week) st.day = st.week === cur ? t : st.week;
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Daily Promises</h1>
        <p>My ${PROMISE_COUNT} commitments, logged day by day and scored week by week.</p></div>
        <div class="actions">
          <button class="btn" onclick="App.pmWeek(-1)">‹ Previous</button>
          <span class="badge acc" style="align-self:center">${PD.range(st.week)}</span>
          <button class="btn" onclick="App.pmWeek(1)">Next ›</button>
          ${st.week !== cur ? `<button class="btn btn-primary" onclick="App.pmGoWeek('${cur}')">This week</button>` : ""}
        </div>
      </div>

      <div class="grid cols-4 mb" id="pmKpis"></div>

      <div class="card mb">
        <div class="card-title"><h3>Days</h3><span class="small faint">Each bar fills as you keep the ${PROMISE_DAILY.length} daily promises</span></div>
        <div class="pm-strip" id="pmStrip" role="group" aria-label="Days of the week"></div>
      </div>

      <div class="grid cols-3 mb">
        <div class="card span-2">
          <div class="card-title"><h3 id="pmDayTitle"></h3><span class="small faint" id="pmDayNote"></span></div>
          <p class="small muted pm-howto">Tap a box to tick it. Boxes with a dashed border tick themselves from the time or number you enter. A half-filled box means part marks.</p>
          <div id="pmLog"></div>
        </div>
        <div class="pm-side">
          <div class="card pm-targets"><div class="card-title"><h3>Weekly targets</h3></div><div id="pmTargets"></div></div>
          ${this.marksCard()}
        </div>
      </div>

      <div class="card mb">
        <div class="card-title"><h3>Week at a glance</h3></div>
        <div class="table-wrap"><table class="pm-glance" id="pmGlance"></table></div>
        <div class="pm-legend" aria-hidden="true">
          <span><i class="pm-dot ok"></i>Kept or done</span><span><i class="pm-dot part"></i>Partly kept</span><span><i class="pm-dot miss"></i>Missed</span>
          <span><i class="pm-dot had"></i>Fast food</span><span><i class="pm-dot info"></i>Spending logged</span>
        </div>
      </div>

      <div class="grid cols-2 mb">
        <div class="card">
          <div class="card-title"><h3>Weekly review</h3></div>
          <label for="pmReview">What worked, what got in the way, what changes next week</label>
          <textarea id="pmReview" rows="7" oninput="App.pmReview(this.value)">${U.esc(this.view(st.week).review)}</textarea>
        </div>
        <div class="card">
          <div class="card-title"><h3>Score history</h3><span class="small faint">Tap a bar to open that week</span></div>
          <div class="chart-box short"><canvas id="pmChart"></canvas></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><h3>Trends</h3>
          <div class="pm-trend-ctl">
            <label class="pm-vh" for="pmTrendMetric">What to show</label>
            <select id="pmTrendMetric" onchange="App.pmTrend('metric', this.value)">
              ${this.trendMetrics().map(m => `<option value="${U.esc(m.id)}"${m.id === st.trend.metric ? " selected" : ""}>${U.esc(m.label)}</option>`).join("")}
            </select>
            <label class="pm-vh" for="pmTrendRange">Period</label>
            <select id="pmTrendRange" onchange="App.pmTrend('range', this.value)">
              ${[["30","Last 30 days"],["90","Last 90 days"],["365","Last 12 months"],["all","All time"]].map(([v, l]) =>
                `<option value="${v}"${v === st.trend.range ? " selected" : ""}>${l}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="chart-box"><canvas id="pmTrendChart"></canvas></div>
        <p class="small muted" id="pmTrendNote" style="margin:10px 0 0"></p>
      </div>`;
    this._chart = null;
    this._trend = null;
    this.renderLog();
    this.refresh();
    this.loadTrendPref();
  },

  /* how part marks fall, read from the rules at the top of this section */
  marksCard(){
    const at = (name, by, rule) => [name, PMT.clock(by), rule.low, PMT.clock(PMT.plus(by, rule.over))];
    const phone = PROMISE_ITEMS.find(i => i.k === "screen");
    const rows = [
      at("Bedtime", PROMISE_SLEEP.bedBy, PROMISE_MARKS.sleep),
      at("Wake-up", PROMISE_SLEEP.wakeBy, PROMISE_MARKS.sleep),
      ...PROMISE_MEALS.map(m => at(m.label, m.by, PROMISE_MARKS.meals)),
      ["Phone", PMT.long(phone.max), phone.marks.low, PMT.long(phone.max + phone.marks.over)]
    ];
    return `<div class="card">
      <div class="card-title"><h3>How marks work</h3></div>
      <p class="small muted" style="margin:0 0 8px">Full marks up to the first time, then a little less for every extra minute until the second. A meal you didn’t eat isn’t counted.</p>
      <table class="pm-marks">
        <thead><tr><th scope="col"><span class="pm-vh">Promise</span></th><th scope="col">Full marks</th><th scope="col">Lowest</th></tr></thead>
        <tbody>${rows.map(([name, full, low, end]) =>
          `<tr><th scope="row">${name}</th><td>${full}</td><td>${pmPct(low)}% at ${end}</td></tr>`).join("")}</tbody>
      </table></div>`;
  },

  refresh(){
    if (!U.$("#pmKpis")) return;
    this.renderKpis(); this.renderStrip(); this.updateMetas();
    this.renderTargets(); this.renderGlance(); this.renderChart(); this.renderTrend();
  },

  renderKpis(){
    const st = this.state, mon = st.week, wv = this.view(mon), t = PD.today(), cur = PD.monday(t);
    const sc = this.score(mon, wv), met = this.dayMet(wv, st.day);
    const push = PROMISE_ITEMS.find(i => i.k === "pushups"), done = (wv.days[st.day] || {}).pushups;
    const spend = this.evalItem(PROMISE_ITEMS.find(i => i.k === "spend"), mon, wv).tot;
    const spendPct = Math.min(100, spend / 7000 * 100);
    U.$("#pmKpis").innerHTML = `
      <div class="card"><div class="kpi"><span class="kpi-label">Week score</span>
        <span class="kpi-value kpi-accent">${sc == null ? "—" : sc + "%"}</span>
        <span class="kpi-sub">${mon > cur ? "week not started" : sc == null ? "nothing logged yet" : mon === cur ? "kept so far this week" : "kept this week"}</span></div></div>
      <div class="card"><div class="kpi"><span class="kpi-label">${st.day === t ? "Today" : PD.short(st.day)}</span>
        <span class="kpi-value ${met === PROMISE_DAILY.length ? "kpi-ok" : ""}">${met} <span class="faint" style="font-size:18px">/ ${PROMISE_DAILY.length}</span></span>
        <span class="kpi-sub">daily promises kept</span></div></div>
      <div class="card"><div class="kpi"><span class="kpi-label">Push-ups ${st.day === t ? "today" : PD.short(st.day)}</span>
        <span class="kpi-value ${done >= push.min ? "kpi-ok" : ""}">${typeof done === "number" ? done : "—"} <span class="faint" style="font-size:18px">/ ${push.min}</span></span>
        <span class="kpi-sub">${this.evalItem(push, mon, wv).total} this week</span></div></div>
      <div class="card"><div class="kpi"><span class="kpi-label">Spending this week</span>
        <span class="kpi-value ${spend > 7000 ? "kpi-danger" : ""}">${pmFmt(spend)} <span class="faint" style="font-size:18px">/ 7,000</span></span>
        <div class="bar ${spend > 7000 ? "over" : spendPct >= 80 ? "warn" : "ok"}" style="margin-top:8px"><span style="width:${spendPct}%"></span></div></div></div>`;
  },

  renderStrip(){
    const st = this.state, mon = st.week, wv = this.view(mon), t = PD.today();
    const strip = U.$("#pmStrip");
    const hadFocus = strip.contains(document.activeElement);
    strip.innerHTML = PD.days(mon).map((d, i) => {
      const met = this.dayMet(wv, d), sel = d === st.day;
      const segs = PROMISE_DAILY.map((_, j) => `<i class="${j < met ? "on" : ""}"></i>`).join("");
      return `<button type="button" class="pm-day${sel ? " sel" : ""}${d === t ? " today" : ""}${d > t ? " future" : ""}"
        aria-pressed="${sel}" ${d === t ? 'aria-current="date"' : ""}
        aria-label="${PD.long(d)}${d === t ? ", today" : ""}: ${met} of ${PROMISE_DAILY.length} daily promises kept"
        onclick="App.pmDay('${d}')">
        <span class="pm-dn">${PD.WD[i]}</span><span class="pm-dd">${PD.parse(d).getDate()}</span>
        <span class="pm-ladder${met === PROMISE_DAILY.length ? " full" : ""}" aria-hidden="true">${segs}</span></button>`;
    }).join("");
    if (hadFocus) strip.querySelector(".pm-day.sel")?.focus();
  },

  renderLog(){
    const st = this.state, d = st.day, mon = st.week, t = PD.today(), wv = this.view(mon), dd = wv.days[d] || {};
    U.$("#pmDayTitle").textContent = PD.long(d) + (d === t ? " (today)" : "");
    U.$("#pmDayNote").textContent = d > t ? "This day hasn’t happened yet" : "";
    const check = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.6l3 3L12.8 4.8"/></svg>`;
    const val = v => typeof v === "number" ? String(v) : "";
    const autoBox = k => `<span class="pm-box auto" id="pmBox-${k}" role="img" aria-label="Not logged yet" title="Not logged yet">${check}</span>`;
    const txt = (id, label, forId) => `<span class="pm-txt">${forId
      ? `<label class="pm-lbl" for="${forId}">${U.esc(label)}</label>`
      : `<span class="pm-lbl">${U.esc(label)}</span>`}<span class="pm-meta" id="pmMeta-${id}"></span></span>`;
    const stepper = (key, label, value, step) => `
      <span class="pm-step">
        <button type="button" class="icon-btn" aria-label="Decrease ${U.esc(label.toLowerCase())}" onclick="App.pmStep('${key}',-1)">−</button>
        <input id="pmIn-${key}" type="number" min="0" step="${step}" inputmode="numeric" placeholder="0" value="${val(value)}" oninput="App.pmNum('${key}', this.value)">
        <button type="button" class="icon-btn" aria-label="Increase ${U.esc(label.toLowerCase())}" onclick="App.pmStep('${key}',1)">+</button>
      </span>`;
    const durInputs = (key, label, minutes, noneLabel, handler = `App.pmDur('${key}')`) => {
      const [h, m] = minutes == null ? ["", ""] : PMT.split(minutes);
      return `<span class="pm-dur">
        <input id="pmH-${key}" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${h}" aria-label="${U.esc(label)}: hours" ${handler ? `oninput="${handler}"` : ""} onchange="App.pmDurTidy('${key}')">
        <span class="pm-unit" aria-hidden="true">h</span>
        <input id="pmM-${key}" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${m}" aria-label="${U.esc(label)}: minutes" ${handler ? `oninput="${handler}"` : ""} onchange="App.pmDurTidy('${key}')">
        <span class="pm-unit" aria-hidden="true">min</span>
        ${noneLabel ? `<button type="button" class="btn btn-sm" onclick="App.pmDurSet('${key}', 0)">${noneLabel}</button>` : ""}
      </span>`;
    };
    U.$("#pmLog").innerHTML = PROMISE_GROUPS.map(g => `
      <div class="pm-group"><div class="pm-group-name">${U.esc(g.name)}</div>
        ${g.items.map(it => {
          const k = it.k;
          switch (it.t){
            case "daily": case "freq": case "limit": case "flex":
              return `<button type="button" class="pm-row pm-tog${it.t === "limit" ? " warn" : ""}" aria-pressed="${dd[k] === true}" onclick="App.pmToggle('${k}', this)">
                <span class="pm-box">${check}</span>
                <span class="pm-txt"><span class="pm-lbl">${U.esc(it.label)}</span><span class="pm-meta" id="pmMeta-${k}"></span></span></button>`;
            case "dur":
              return `<div class="pm-row pm-auto">${autoBox(k)}${txt(k, it.label, "pmH-" + k)}
                <span class="pm-ctl">${durInputs(k, it.label, this.durOf(dd, k), it.none)}</span></div>`;
            case "num":
              return `<div class="pm-row pm-auto">${autoBox(k)}${txt(k, it.label, "pmIn-" + k)}
                <span class="pm-ctl">${stepper(k, it.label, dd[k], it.step)}</span></div>`;
            case "sleep":
              return `<div class="pm-row pm-auto pm-wide">${autoBox(k)}${txt(k, it.label)}
                <div class="pm-times">${[["bed", "Bedtime (last night)", dd.bedAt], ["wake", "Wake-up (this morning)", dd.wakeAt]].map(([w, lab, v]) => `
                  <label class="pm-time" for="pmT-${w}"><span>${lab}</span>
                    <input id="pmT-${w}" type="time" value="${PMT.toMin(v) != null ? v : ""}" onchange="App.pmSleep('${w}', this.value)">
                    <small id="pmTN-${w}"></small></label>`).join("")}
                  <span class="pm-sleep-dur" id="pmSleepDur"></span>
                </div></div>`;
            case "skills": {
              const log = this.skillLog(dd);
              return `<div class="pm-row pm-auto pm-wide">${autoBox(k)}${txt(k, it.label)}
                <div class="pm-skills">
                  ${log.map((e, i) => `<div class="pm-skill">
                    <span class="pm-skill-name">${U.esc(e.name)}</span>
                    ${durInputs("sk" + i, e.name + " time", e.min, null, `App.pmSkillTime(${i})`)}
                    <button type="button" class="icon-btn pm-skill-x" aria-label="Remove ${U.esc(e.name)}" title="Remove" onclick="App.pmSkillRemove(${i})">✕</button>
                  </div>`).join("")}
                  <form class="pm-skill-add" onsubmit="App.pmSkillAdd(event)">
                    <input id="pmSkillName" list="pmSkillList" maxlength="60" autocomplete="off" placeholder="Pick or type a skill, e.g. OpenFOAM" aria-label="Skill">
                    <datalist id="pmSkillList">${this.skillNames().all.map(n => `<option value="${U.esc(n)}"></option>`).join("")}</datalist>
                    ${durInputs("skNew", "Time on this skill", null, null, "")}
                    <button type="submit" class="btn btn-sm">Add</button>
                  </form>
                </div></div>`;
            }
            case "meals":
              return `<div class="pm-row pm-auto pm-wide">${autoBox(k)}${txt(k, it.label)}
                <div class="pm-times">${this.meals(dd).rows.map(m => `
                  <div class="pm-meal"><label class="pm-time" for="pmT-${m.k}"><span>${m.label}</span>
                    <input id="pmT-${m.k}" type="time" value="${m.at || ""}" onchange="App.pmTime('${m.k}', this.value)">
                    <small id="pmTN-${m.k}"></small></label>
                    <button type="button" class="btn btn-sm pm-skip" id="pmSkip-${m.k}" aria-pressed="${m.skip}" aria-label="Didn’t eat ${m.label.toLowerCase()}" onclick="App.pmMealSkip('${m.k}')">Didn’t eat</button></div>`).join("")}
                </div></div>`;
            case "count":
              return `<div class="pm-row pm-num">${txt(k, it.label, "pmIn-" + k)}${stepper(k, it.label, dd[k], it.step)}</div>`;
            case "weekly":
              return `<div class="pm-row pm-num">${txt(k, it.label, "pmIn-" + k)}${stepper(k, it.label, wv.weekly[k], it.step)}</div>`;
            case "weeklyDur":
              return `<div class="pm-row pm-num">${txt(k, it.label, "pmH-" + k)}${durInputs(k, it.label, this.durOf(wv.weekly, k))}</div>`;
            case "movies":
              return `<div class="pm-row pm-num">${txt("movTheater", "Films at a theater this week", "pmIn-movTheater")}${stepper("movTheater", "Films at a theater this week", wv.weekly.movTheater, 1)}</div>
                <div class="pm-row pm-num">${txt("movLaptop", "Films on laptop this week", "pmIn-movLaptop")}${stepper("movLaptop", "Films on laptop this week", wv.weekly.movLaptop, 1)}</div>`;
            case "spend":
              return `<div class="pm-row pm-num">${txt("spend", it.label, "pmIn-spend")}
                <span class="pm-calc">
                  <input id="pmIn-spend" type="text" autocomplete="off" spellcheck="false" placeholder="e.g. 200 + 150" value="${val(dd.spend)}"
                    oninput="App.pmSpend(this.value)" onchange="App.pmSpendTidy()" onkeydown="if (event.key === 'Enter') this.blur()">
                  <small id="pmSpendCalc" aria-live="polite"></small>
                </span></div>`;
          }
          return "";
        }).join("")}
      </div>`).join("");
  },

  updateMetas(){
    const st = this.state, d = st.day, mon = st.week, t = PD.today(), wv = this.view(mon), dd = wv.days[d] || {};
    const set = (id, text, tone = "") => {
      const el = U.$("#pmMeta-" + id);
      if (!el) return;
      el.textContent = text;
      el.className = "pm-meta" + (tone ? " " + tone : "");
    };
    const box = (id, state, label) => {
      const el = U.$("#pmBox-" + id);
      if (!el) return;
      el.className = "pm-box auto" + (state ? " " + state : "");
      el.setAttribute("aria-label", label);
      el.title = label;
    };
    /* line under a clock-time box: how late it was and the marks that earns */
    const note = (id, late, by, rule) => {
      const el = U.$("#pmTN-" + id);
      if (!el) return;
      const mark = late == null ? null : pmGrade(late, rule);
      el.textContent = late == null ? `By ${PMT.clock(by)}` : `${late ? `${PMT.long(late)} late` : "On time"}, ${pmPct(mark)}%`;
      el.className = late == null ? "" : !late ? "ok" : mark > rule.low ? "warn" : "miss";
    };
    PROMISE_ITEMS.forEach(it => {
      const ev = this.evalItem(it, mon, wv);
      if (["dur","num"].includes(it.t)){
        const kept = this.metOn(it, dd), logged = this.logged(it, dd), mark = this.markOn(it, dd);
        box(it.k, kept ? "ok" : mark > 0 ? "part" : logged ? "over" : "",
          kept ? "Kept" : mark > 0 ? `${pmPct(mark)}% of the marks` : logged ? "Not kept" : "Not logged yet");
      }
      switch (it.t){
        case "daily": set(it.k, ev.n ? `This week: ${ev.met} of ${ev.n} ${ev.n === 1 ? "day" : "days"}` : ""); break;
        case "freq": set(it.k, `This week: ${ev.count} of ${it.target}`, ev.count >= it.target ? "ok" : ""); break;
        case "limit": set(it.k, `This week: ${ev.count} (limit ${it.max})`, ev.count > it.max ? "miss" : ""); break;
        case "flex": set(it.k, "Flexible, not scored"); break;
        case "dur": {
          const m = this.durOf(dd, it.k), kept = this.metOn(it, dd), mark = this.markOn(it, dd);
          let text = it.rule || (it.min != null ? `Ticks at ${PMT.long(it.min)} or more` : `Ticks at ${PMT.long(it.max)} or less`);
          if (it.k === "nap") text += ". Press No nap on days you don’t sleep";
          else if (it.k === "screen"){
            text = `Full marks up to ${PMT.long(it.max)}, then down to ${pmPct(it.marks.low)}% at ${PMT.long(it.max + it.marks.over)}`;
            if (m != null) text += `. Score: ${pmPct(mark)}%`;
            if (ev.durDays) text += `. Average this week: ${PMT.long(Math.round(ev.sum / ev.durDays))} a day`;
          }
          else text += `. This week: ${PMT.long(ev.sum)}`;
          if (m == null && it.legacy === "bool" && dd[it.k] === true) text = "Ticked before times were recorded. Add the time if you like";
          set(it.k, text, kept ? "ok" : mark > 0 ? "warn" : m != null ? "miss" : "");
          break;
        }
        case "num": {
          const v = dd[it.k], has = typeof v === "number";
          let text = it.rule || (it.min != null ? `Ticks at ${it.min} or more` : "");
          if (it.k === "shorts") text += `. Enter 0 on days you watch none. This week: ${ev.total}`;
          else if (it.k === "pushups") text += `. This week: ${ev.total}`;
          if (!has && it.legacyTick && dd[it.legacyTick] === true) text = "Ticked before counts were recorded. Add the count if you like";
          set(it.k, text, has ? (this.metOn(it, dd) ? "ok" : "miss") : "");
          break;
        }
        case "sleep": {
          const S = PROMISE_SLEEP, s = this.sleepScore(dd);
          note("bed", s && s.bedLate, S.bedBy, PROMISE_MARKS.sleep);
          note("wake", s && s.wakeLate, S.wakeBy, PROMISE_MARKS.sleep);
          const durEl = U.$("#pmSleepDur");
          if (durEl) durEl.textContent = s && s.dur != null ? `${PMT.long(s.dur)} of sleep` : "";
          const pct = s ? pmPct(s.score) : null, part = mark => mark == null ? "not logged" : pmPct(mark) + "%";
          box(it.k, !s ? "" : s.score >= 1 ? "ok" : "part",
            !s ? "Not logged yet" : s.score >= 1 ? "Full marks" : `${pct}% of the marks`);
          set(it.k, `Full marks for bed by ${PMT.clock(S.bedBy)} and up by ${PMT.clock(S.wakeBy)}`
            + (!s ? "" : s.legacy ? " Ticked before times were recorded"
              : ` Score: ${pct}% (bedtime ${part(s.bedMark)}, wake-up ${part(s.wakeMark)})`),
            !s ? "" : s.score >= 1 ? "ok" : "warn");
          break;
        }
        case "skills": {
          const reached = ev.total >= it.goal;
          box(it.k, reached ? "ok" : "", reached ? "Weekly goal reached" : `${PMT.long(ev.total)} of ${PMT.long(it.goal)} so far this week`);
          const week = ev.per.slice(0, 4).map(x => `${x.name} ${PMT.long(x.min)}`).join(", ");
          set(it.k, `Ticks at ${PMT.long(it.goal)} this week, across all skills. So far: ${PMT.long(ev.total)}${week ? ` (${week})` : ""}`,
            reached ? "ok" : "");
          break;
        }
        case "meals": {
          const ms = this.meals(dd), pct = ms.score == null ? null : pmPct(ms.score);
          ms.rows.forEach(r => {
            note(r.k, r.late, r.by, PROMISE_MARKS.meals);
            const el = U.$("#pmTN-" + r.k), btn = U.$("#pmSkip-" + r.k);
            if (el && r.skip) el.textContent = "Not counted";
            if (btn) btn.setAttribute("aria-pressed", String(r.skip));
          });
          let text = "Full marks when each meal is on time";
          if (ms.legacy) text = "Ticked before times were recorded. Add the times if you like";
          else if (!ms.logged) text += ". Press Didn’t eat for a meal you skip";
          else {
            if (pct != null) text += `. Score${ms.blank.length ? " so far" : ""}: ${pct}%`;
            if (ms.blank.length) text += `. Add a time or press Didn’t eat for ${ms.blank.map(r => r.label.toLowerCase()).join(" and ")}`;
            else if (pct == null) text += ". No meals eaten, so the day isn’t scored";
          }
          box(it.k, ms.onTime ? "ok" : ms.eaten ? "part" : "",
            ms.onTime ? (ms.eaten || ms.legacy ? "All meals on time" : "No meals eaten")
              : !ms.eaten ? "Not all meals logged yet" : ms.blank.length ? `${pct}% so far, not all meals logged yet` : `${pct}% of the marks`);
          set(it.k, text, ms.onTime ? "ok" : ms.eaten && !ms.blank.length ? "warn" : "");
          break;
        }
        case "count": set(it.k, `This week: ${ev.total}`); break;
        case "weekly": set(it.k, "Goal: at least 1 this week", ev.v >= it.goal ? "ok" : ""); break;
        case "weeklyDur": set(it.k, `Goal: at least ${PMT.long(it.goal)} this week`, ev.v >= it.goal ? "ok" : ""); break;
        case "movies":
          set("movTheater", "Limit 1 a week", ev.th > 1 ? "miss" : "");
          set("movLaptop", `Total this week: ${ev.tot} of 3`, ev.tot > 3 ? "miss" : "");
          break;
        case "spend": set("spend", `This week: ${pmFmt(ev.tot)} of 7,000`, ev.tot > it.limit ? "miss" : ""); break;
      }
    });
  },

  renderTargets(){
    const mon = this.state.week, wv = this.view(mon);
    const ev = k => this.evalItem(PROMISE_ITEMS.find(i => i.k === k), mon, wv);
    const rows = [
      ["IELTS", ev("ielts").sum, 21 * 60, "time", "goal"],
      ["Run or walk", ev("run").count, 3, "", "goal"],
      ["PhD applications", ev("phd").v, 1, "", "goal"],
      ["GitHub project", ev("github").v, 180, "time", "goal"],
      ["New skills", ev("skills").total, 180, "time", "goal"],
      ["Hair oil", ev("oil").count, 2, "", "goal"],
      ["Room and fan", ev("clean").count, 1, "", "goal"],
      ["Films", ev("movies").tot, 3, "", "limit"],
      ["Fast food", ev("fastfood").count, 1, "", "limit"]
    ];
    U.$("#pmTargets").innerHTML = rows.map(([name, v, target, unit, kind]) => {
      const pct = Math.min(100, (v / target) * 100);
      const cls = kind === "goal" ? (v >= target ? "ok" : "") : (v > target ? "over" : "");
      const shown = unit === "time" ? `${PMT.short(v)} <span class="faint">/ ${PMT.short(target)}</span>`
                                    : `${pmFmt(v)} <span class="faint">/ ${target}</span>`;
      return `<div class="bar-row"><span class="bar-name" title="${name}">${name}${kind === "limit" ? " (max)" : ""}</span>
        <div class="bar ${cls}"><span style="width:${pct}%"></span></div>
        <span class="bar-val">${shown}</span></div>`;
    }).join("");
  },

  statusText(it, ev){
    switch (it.t){
      case "daily": case "num": case "dur":
        if (it.marks) return ev.n ? `${pmPct(ev.frac)}%` : "–";
        if (it.t === "dur" && ["ielts","read","papers","meditate"].includes(it.k)) return ev.n ? `${ev.met}/${ev.n}, ${PMT.short(ev.sum)}` : PMT.short(ev.sum);
        if (it.k === "shorts") return ev.n ? `${ev.met}/${ev.n}, ${ev.total} watched` : `${ev.total} watched`;
        if (it.k === "pushups") return ev.n ? `${ev.met}/${ev.n}, ${ev.total} done` : `${ev.total} done`;
        return ev.n ? `${ev.met}/${ev.n}` : "–";
      case "sleep": case "meals": return ev.n ? `${pmPct(ev.frac)}%` : "–";
      case "skills": return `${PMT.short(ev.total)}/${PMT.short(it.goal)}`;
      case "freq": return `${ev.count}/${it.target}`;
      case "limit": return `${ev.count}/${it.max}`;
      case "flex": return `${ev.count} ${ev.count === 1 ? "day" : "days"}`;
      case "count": return `${ev.total} total`;
      case "weekly": return `${pmFmt(ev.v)}/${it.goal}`;
      case "weeklyDur": return `${PMT.short(ev.v)}/${PMT.short(it.goal)}`;
      case "movies": return `${ev.tot}/3`;
      case "spend": return `${pmFmt(ev.tot)} / 7,000`;
    }
    return "";
  },

  renderGlance(){
    const mon = this.state.week, wv = this.view(mon), days = PD.days(mon), t = PD.today();
    const head = `<thead><tr><th scope="col">Promise</th>${days.map((d, i) =>
      `<th scope="col" class="${d === t ? "today" : ""}" title="${PD.long(d)}" aria-label="${PD.long(d)}">${PD.WD[i].slice(0, 2)}</th>`).join("")}
      <th scope="col">Week</th></tr></thead>`;
    const body = PROMISE_ITEMS.map(it => {
      const ev = this.evalItem(it, mon, wv);
      const tone = ev.tone === "ok" ? "kpi-ok" : ev.tone === "miss" ? "kpi-danger" : "";
      let cells;
      if (it.t === "weekly" || it.t === "weeklyDur" || it.t === "movies"){
        cells = `<td class="pm-span" colspan="7">${it.t === "movies" ? `${ev.th} at a theater, ${ev.lp} on laptop` : "Logged for the whole week"}</td>`;
      } else {
        let fastSoFar = 0;
        cells = days.map(d => {
          const dd = wv.days[d] || {}, any = Object.keys(dd).length > 0, notYet = d > t || (d === t && !any);
          let cls = "", label = "not logged";
          switch (it.t){
            case "daily": case "num": case "dur":
              if (notYet){ cls = "future"; label = "not yet"; }
              else if (this.metOn(it, dd)){ cls = "ok"; label = "kept"; }
              else if (this.markOn(it, dd) > 0){ cls = "part"; label = `${pmPct(this.markOn(it, dd))}% of the marks`; }
              else { cls = "miss"; label = "missed"; }
              break;
            case "freq": case "flex":
              if (dd[it.k] === true){ cls = "ok"; label = "done"; } else { cls = d > t ? "future" : ""; label = "not done"; }
              break;
            case "sleep": {
              const s = this.sleepScore(dd);
              if (!s && notYet){ cls = "future"; label = "not yet"; }
              else if (s && s.score >= 1){ cls = "ok"; label = "full marks"; }
              else if (s){ cls = "part"; label = `${pmPct(s.score)}% of the marks`; }
              else { cls = "miss"; label = "missed"; }
              break;
            }
            case "skills": {
              const m = this.skillMinutes(dd);
              if ((m != null && m > 0) || dd.skills === true){ cls = "ok"; label = m ? PMT.long(m) : "done"; }
              else { cls = d > t ? "future" : ""; label = "not logged"; }
              break;
            }
            case "meals": {
              const ms = this.meals(dd);
              const left = ms.blank.length ? `${ms.blank.map(r => r.label.toLowerCase()).join(" and ")} not logged` : "";
              if (ms.onTime){ cls = "ok"; label = ms.eaten || ms.legacy ? "on time" : "no meals eaten"; }
              else if (ms.eaten){ cls = "part"; label = `${pmPct(ms.score)}% of the marks${left ? ", " + left : ""}`; }
              else if (ms.logged){ label = left; }
              else if (notYet){ cls = "future"; label = "not yet"; }
              else { cls = "miss"; label = "missed"; }
              break;
            }
            case "limit":
              if (dd[it.k] === true){ fastSoFar++; cls = fastSoFar > it.max ? "miss-fill" : "had"; label = "had fast food"; }
              else { cls = d > t ? "future" : ""; label = "none"; }
              break;
            case "spend":
              if (typeof dd.spend === "number"){ cls = "info"; label = "spent " + pmFmt(dd.spend); }
              else { cls = d > t ? "future" : ""; label = "not logged"; }
              break;
            case "count": {
              const n = dd[it.k];
              return `<td><span class="pm-cnt">${typeof n === "number" ? n : d > t ? "" : "–"}</span></td>`;
            }
          }
          return `<td><span class="pm-dot ${cls}" title="${label}"></span><span class="pm-vh">${label}</span></td>`;
        }).join("");
      }
      return `<tr><th scope="row">${U.esc(it.short)}</th>${cells}<td class="pm-st ${tone}">${this.statusText(it, ev)}</td></tr>`;
    }).join("");
    U.$("#pmGlance").innerHTML = head + `<tbody>${body}</tbody>`;
  },

  historyWeeks(){
    const cur = PD.monday(PD.today()), st = this.state;
    const ids = new Set(this.list().filter(x => /^w\d{4}-\d{2}-\d{2}$/.test(x.id) && this.hasContent(x)).map(x => x.id.slice(1)));
    ids.add(cur); if (st.week) ids.add(st.week);
    return [...ids].sort().slice(-8);
  },

  renderChart(){
    const weeks = this.historyWeeks(), view = this.state.week;
    const data = weeks.map(m => this.score(m));
    const colors = weeks.map(m => m === view ? "#9f7cff" : "rgba(87,185,255,.75)");
    const labels = weeks.map(m => PD.range(m, false));
    this._chartWeeks = weeks;
    if (this._chart && Charts.live.includes(this._chart)){
      this._chart.data.labels = labels;
      this._chart.data.datasets[0].data = data;
      this._chart.data.datasets[0].backgroundColor = colors;
      this._chart.update("none");
      return;
    }
    this._chart = Charts.make("pmChart", { type:"bar",
      data:{ labels, datasets:[{ label:"Kept", data, backgroundColor:colors, borderRadius:6, maxBarThickness:46 }] },
      options:{
        plugins:{ legend:{ display:false },
          tooltip:{ callbacks:{ label: c => c.raw == null ? "Nothing logged" : `${c.raw}% kept` } } },
        scales:{ y:{ min:0, max:100, ticks:{ callback: v => v + "%" } } },
        onClick: (evt, els) => { if (els.length) App.pmGoWeek(this._chartWeeks[els[0].index]); }
      }});
  },

  /* ---- long-term trends ---- */
  trendMetrics(){
    return PROMISE_TRENDS.concat(this.skillNames().logged.map(n => ({ id:"skill:" + n, label:"Skill: " + n, kind:"min" })));
  },
  trendValue(id, dd){
    if (!dd) return null;
    if (id === "sleepDur"){ const s = this.sleepScore(dd); return s && s.dur != null ? s.dur : null; }
    if (id === "skills") return this.skillMinutes(dd);
    if (id.startsWith("skill:")){
      const log = this.skillLog(dd), name = id.slice(6).toLowerCase();
      return log.length ? log.filter(e => e.name.toLowerCase() === name).reduce((a, e) => a + e.min, 0) : null;
    }
    if (PROMISE_DAY_DUR_KEYS.has(id)) return this.durOf(dd, id);
    return typeof dd[id] === "number" && isFinite(dd[id]) ? dd[id] : null;
  },
  firstLoggedDay(){
    let first = null;
    this.list().forEach(w => {
      if (!/^w\d{4}-\d{2}-\d{2}$/.test(w.id) || !w.days || typeof w.days !== "object") return;
      Object.keys(w.days).forEach(d => {
        if (PD.isISO(d) && w.days[d] && Object.keys(w.days[d]).length && (!first || d < first)) first = d;
      });
    });
    return first;
  },
  trendData(metricId, range){
    const t = PD.today();
    const start = range === "all" ? (this.firstLoggedDay() || t) : PD.add(t, -(Number(range) - 1));
    const views = new Map(), dates = [], vals = [];
    for (let d = start <= t ? start : t; d <= t; d = PD.add(d, 1)){
      const mon = PD.monday(d);
      if (!views.has(mon)) views.set(mon, this.view(mon));
      const dd = views.get(mon).days[d];
      dates.push(d);
      vals.push(dd && Object.keys(dd).length ? this.trendValue(metricId, dd) : null);
    }
    const avg = vals.map((_, i) => {
      const win = vals.slice(Math.max(0, i - 6), i + 1).filter(v => v != null);
      return win.length ? Math.round(U.avg(win) * 10) / 10 : null;
    });
    return { dates, vals, avg };
  },
  async loadTrendPref(){
    if (this.state.trendLoaded) return;
    this.state.trendLoaded = true;
    try {
      const p = await DB.meta("promiseTrend", null);
      if (p && this.trendMetrics().some(m => m.id === p.metric)) this.state.trend.metric = p.metric;
      if (p && ["30","90","365","all"].includes(String(p.range))) this.state.trend.range = String(p.range);
    } catch(e){ /* keep defaults */ }
    const mSel = U.$("#pmTrendMetric"), rSel = U.$("#pmTrendRange");
    if (mSel) mSel.value = this.state.trend.metric;
    if (rSel) rSel.value = this.state.trend.range;
    this.renderTrend(true);
  },
  /* keep the "what to show" list in step with skills logged since the page opened */
  syncTrendOptions(){
    const sel = U.$("#pmTrendMetric");
    if (!sel) return;
    const metrics = this.trendMetrics();
    if ([...sel.options].map(o => o.value).join("\n") === metrics.map(m => m.id).join("\n")) return;
    sel.innerHTML = metrics.map(m => `<option value="${U.esc(m.id)}">${U.esc(m.label)}</option>`).join("");
    sel.value = metrics.some(m => m.id === this.state.trend.metric) ? this.state.trend.metric : metrics[0].id;
  },
  renderTrend(rebuild = false){
    if (!U.$("#pmTrendChart")) return;
    this.syncTrendOptions();
    const pref = this.state.trend;
    const metrics = this.trendMetrics();
    const metric = metrics.find(m => m.id === pref.metric) || metrics[0];
    const { dates, vals, avg } = this.trendData(metric.id, pref.range);
    const fmt = v => v == null ? "not logged" : metric.kind === "min" ? PMT.long(Math.round(v)) : pmFmt(v);
    const logged = vals.filter(v => v != null), total = logged.reduce((a, b) => a + b, 0);
    const mean = logged.length ? total / logged.length : 0;
    const meanText = metric.kind === "min" ? PMT.long(Math.round(mean)) : metric.kind === "money" ? pmFmt(Math.round(mean)) : (Math.round(mean * 10) / 10).toLocaleString("en-US");
    U.$("#pmTrendNote").textContent = logged.length
      ? `Logged on ${logged.length} of ${vals.length} days. Average ${meanText} per logged day, ${fmt(total)} in total.`
      : "Nothing logged for this in the selected period yet.";
    const labels = dates.map(d => PD.dm(d));
    const peak = Math.max(0, ...logged);
    const yTicks = metric.kind === "min"
      ? { stepSize: peak > 300 ? 60 : peak > 90 ? 30 : 10, callback: v => PMT.short(v) }
      : { precision: 0, callback: v => pmFmt(v) };
    if (this._trend && Charts.live.includes(this._trend) && !rebuild){
      this._trend.data.labels = labels;
      this._trend.data.datasets[0].data = vals;
      this._trend.data.datasets[1].data = avg;
      this._trend.update("none");
      return;
    }
    if (this._trend && Charts.live.includes(this._trend)){
      this._trend.destroy();
      Charts.live = Charts.live.filter(c => c !== this._trend);
    }
    this._trend = null;
    this._trend = Charts.make("pmTrendChart", { type:"bar",
      data:{ labels, datasets:[
        { type:"bar", label:metric.label, data:vals, backgroundColor:"rgba(87,185,255,.6)", borderRadius:3, maxBarThickness:18, order:2 },
        { type:"line", label:"7-day average", data:avg, borderColor:"#9f7cff", backgroundColor:"#9f7cff",
          borderWidth:2, pointRadius:0, tension:.3, spanGaps:true, order:1 }
      ]},
      options:{
        interaction:{ mode:"index", intersect:false },
        plugins:{
          legend:{ display:true, labels:{ boxWidth:10, boxHeight:10 } },
          tooltip:{ callbacks:{
            title: items => items.length ? PD.long(dates[items[0].dataIndex]) + " " + PD.parse(dates[items[0].dataIndex]).getFullYear() : "",
            label: c => `${c.dataset.label}: ${fmt(c.raw)}` } }
        },
        scales:{
          x:{ ticks:{ autoSkip:true, maxTicksLimit:10, maxRotation:0 } },
          y:{ beginAtZero:true, ticks:yTicks }
        }
      }});
  },

  /* ---- summaries for other pages ---- */
  dashCard(){
    const t = PD.today(), mon = PD.monday(t), wv = this.view(mon), sc = this.score(mon, wv), met = this.dayMet(wv, t);
    const mini = PD.days(mon).map((d, i) => {
      const m = this.dayMet(wv, d);
      const segs = PROMISE_DAILY.map((_, j) => `<i class="${j < m ? "on" : ""}"></i>`).join("");
      return `<div class="pm-mini${d === t ? " today" : ""}${d > t ? " future" : ""}" title="${PD.long(d)}: ${m} of ${PROMISE_DAILY.length}">
        <span class="pm-dn">${PD.WD[i].slice(0, 2)}</span><span class="pm-ladder${m === PROMISE_DAILY.length ? " full" : ""}">${segs}</span></div>`;
    }).join("");
    return `<div class="card mb">
      <div class="card-title"><h3>Daily promises</h3><a class="more" href="#/promises" onclick="App.pmOpenToday();return false;">Log today →</a></div>
      <div class="row" style="gap:28px;align-items:flex-end">
        <div class="kpi"><span class="kpi-label">This week</span><span class="kpi-value kpi-accent">${sc == null ? "—" : sc + "%"}</span></div>
        <div class="kpi"><span class="kpi-label">Today</span><span class="kpi-value">${met} <span class="faint" style="font-size:18px">/ ${PROMISE_DAILY.length}</span></span></div>
        <div class="pm-mini-strip right" aria-hidden="true">${mini}</div>
      </div></div>`;
  },

  reviewCard(offset){
    const mon = PD.add(PD.monday(PD.today()), (offset || 0) * 7), wv = this.view(mon), sc = this.score(mon, wv);
    const evs = PROMISE_ITEMS.map(it => [it, this.evalItem(it, mon, wv)]);
    const scored = evs.filter(([, e]) => e.frac != null);
    const kept = scored.filter(([, e]) => e.frac === 1).length;
    const slipped = scored.filter(([, e]) => e.frac < 1).map(([it]) => it.short);
    return `<div class="card mb">
      <div class="card-title"><h3>Daily promises · ${PD.range(mon)}</h3>
        <a class="more" href="#/promises" onclick="App.pmGoWeek('${mon}');return false;">Open this week →</a></div>
      <div class="row" style="gap:28px;align-items:flex-start">
        <div class="kpi"><span class="kpi-label">Kept</span><span class="kpi-value kpi-accent">${sc == null ? "—" : sc + "%"}</span>
          <span class="kpi-sub">${scored.length ? `${kept} of ${scored.length} promises fully kept` : "nothing logged"}</span></div>
        <div style="flex:1;min-width:220px">
          <div class="kpi"><span class="kpi-label">Slipped</span></div>
          <div class="tag-row" style="margin-top:6px">${slipped.length ? slipped.map(x => `<span class="badge warn">${U.esc(x)}</span>`).join("")
            : `<span class="small muted">${scored.length ? "Nothing slipped." : "—"}</span>`}</div>
          ${wv.review.trim() ? `<hr class="sep"><p class="small" style="white-space:pre-wrap;margin:0">${U.esc(wv.review)}</p>` : ""}
        </div>
      </div></div>`;
  },

  csvRows(){
    const rows = [];
    this.list().filter(x => /^w\d{4}-\d{2}-\d{2}$/.test(x.id)).sort((a, b) => a.id.localeCompare(b.id)).forEach(w => {
      const mon = w.id.slice(1), wv = this.view(mon);
      const gh = this.durOf(wv.weekly, "github");
      rows.push({ type:"week", date:mon, score:this.score(mon, wv) ?? "", phd:wv.weekly.phd ?? "", github_min: gh ?? "",
        skills_min: this.evalItem(PROMISE_ITEMS.find(i => i.k === "skills"), mon, wv).total,
        films_theater:wv.weekly.movTheater ?? "", films_laptop:wv.weekly.movLaptop ?? "", review:wv.review });
      Object.keys(wv.days).filter(PD.isISO).sort().forEach(d => {
        const dd = wv.days[d] || {}, row = { type:"day", date:d };
        PROMISE_ITEMS.forEach(it => {
          if (it.t === "sleep"){
            const sl = this.sleepScore(dd);
            row.bedtime = PMT.toMin(dd.bedAt) != null ? dd.bedAt : "";
            row.wake_up = PMT.toMin(dd.wakeAt) != null ? dd.wakeAt : "";
            row.sleep_min = sl && sl.dur != null ? sl.dur : "";
            row.sleep_score = sl ? pmPct(sl.score) : "";
          }
          else if (it.t === "skills"){
            const log = this.skillLog(dd);
            row.skills_log = log.map(e => `${e.name}: ${e.min} min`).join("; ");
            row.skills_min = log.length ? log.reduce((a, e) => a + e.min, 0) : "";
          }
          else if (PROMISE_TOGGLE_KEYS.has(it.k)) row[it.k] = dd[it.k] === true ? "yes" : "";
          else if (it.t === "dur"){
            const m = this.durOf(dd, it.k);
            row[it.k + "_min"] = m ?? "";
            row[it.k + "_kept"] = this.logged(it, dd) ? (this.metOn(it, dd) ? "yes" : "no") : "";
            if (it.marks) row[it.k + "_score"] = m == null ? "" : pmPct(this.markOn(it, dd));
          }
          else if (it.t === "meals"){
            const ms = this.meals(dd);
            ms.rows.forEach(r => { row[r.k] = r.at || (r.skip ? "not eaten" : ""); });
            row.meals_on_time = ms.logged || ms.legacy ? (ms.onTime ? "yes" : "no") : "";
            row.meals_score = ms.score == null ? "" : pmPct(ms.score);
          }
          else if (PROMISE_DAY_NUM_KEYS.has(it.k)) row[it.k] = typeof dd[it.k] === "number" ? dd[it.k] : "";
        });
        rows.push(row);
      });
    });
    return rows;
  }
};

/* actions */
App.pmMark = () => { Modules.promises.state.stamp = Date.now(); };
App.pmToggle = (k, btn) => {
  if (!PROMISE_TOGGLE_KEYS.has(k)) return;
  const M = Modules.promises, d = M.state.day;
  const on = (M.view(PD.monday(d)).days[d] || {})[k] === true;
  M.setDay(d, k, !on);
  if (btn) btn.setAttribute("aria-pressed", String(!on));
  App.pmMark(); M.refresh();
};
App.pmNum = (k, raw) => {
  const M = Modules.promises, st = M.state;
  if (!PROMISE_DAY_NUM_KEYS.has(k) && !PROMISE_WEEK_NUM_KEYS.has(k)) return;
  const s = String(raw ?? "").trim();
  let v = null;
  if (s !== ""){ const n = Number(s); if (!isFinite(n) || n < 0) return; v = Math.round(n * 100) / 100; }
  if (PROMISE_WEEK_NUM_KEYS.has(k)) M.setWeekly(st.week, k, v); else M.setDay(st.day, k, v);
  App.pmMark(); M.refresh();
};
App.pmStep = (k, dir) => {
  const inp = U.$("#pmIn-" + k), step = PROMISE_STEPS[k];
  if (!inp || !step) return;
  const n = Math.max(0, Math.round(((+inp.value || 0) + dir * step) * 100) / 100);
  inp.value = String(n);
  App.pmNum(k, String(n));
};
/* reads a pair of hours + minutes boxes as whole minutes (null when both are empty) */
App.pmReadDur = k => {
  const hEl = U.$("#pmH-" + k), mEl = U.$("#pmM-" + k);
  if (!hEl || !mEl) return { ok:false };
  const hs = hEl.value.trim(), ms = mEl.value.trim();
  if (hs === "" && ms === "") return { ok:true, min:null };
  const h = hs === "" ? 0 : Number(hs), m = ms === "" ? 0 : Number(ms);
  if (!isFinite(h) || !isFinite(m) || h < 0 || m < 0) return { ok:false };
  return { ok:true, min: Math.round(h * 60 + m) };
};
App.pmDur = k => {
  const M = Modules.promises, st = M.state;
  if (!PROMISE_DAY_DUR_KEYS.has(k) && !PROMISE_WEEK_DUR_KEYS.has(k)) return;
  const r = App.pmReadDur(k);
  if (!r.ok) return;
  if (PROMISE_WEEK_DUR_KEYS.has(k)) M.setWeeklyDur(st.week, k, r.min); else M.setDayDur(st.day, k, r.min);
  App.pmMark(); M.refresh();
};
/* after leaving a box, tidy entries like "0 h 90 min" into "1 h 30 min" */
App.pmDurTidy = k => {
  const hEl = U.$("#pmH-" + k), mEl = U.$("#pmM-" + k);
  if (!hEl || !mEl) return;
  const hs = hEl.value.trim(), ms = mEl.value.trim();
  const messy = (hs !== "" && !/^\d+$/.test(hs)) || (ms !== "" && (!/^\d+$/.test(ms) || Number(ms) >= 60));
  if (!messy) return;
  const r = App.pmReadDur(k);
  if (!r.ok || r.min == null) return;
  const [h, m] = PMT.split(r.min);
  hEl.value = String(h); mEl.value = String(m);
};
App.pmSleep = (which, value) => {
  if (which !== "bed" && which !== "wake") return;
  const M = Modules.promises;
  M.setSleepTime(M.state.day, which, String(value || ""));
  App.pmMark(); M.refresh();
};
App.pmSkillAdd = e => {
  if (e) e.preventDefault();
  const M = Modules.promises, st = M.state;
  let name = (U.$("#pmSkillName")?.value || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const r = App.pmReadDur("skNew");
  if (!name) return U.toast("Pick or type a skill first.", "err");
  if (!r.ok || !r.min) return U.toast("Enter the time you spent on it, in hours and minutes.", "err");
  const known = M.skillNames().all.find(n => n.toLowerCase() === name.toLowerCase());
  if (known) name = known;                         // keep one spelling per skill
  const log = M.skillLog(M.view(st.week).days[st.day] || {}).map(x => ({ name:x.name, min:x.min }));
  const hit = log.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (hit) hit.min += r.min; else log.push({ name, min:r.min });
  M.setSkillLog(st.day, log);
  App.pmMark(); M.renderLog(); M.refresh();
  U.toast(hit ? `Added ${PMT.long(r.min)} to ${name}.` : `Logged ${PMT.long(r.min)} of ${name}.`);
  U.$("#pmSkillName")?.focus();
};
App.pmSkillTime = i => {
  const M = Modules.promises, st = M.state;
  const r = App.pmReadDur("sk" + i);
  if (!r.ok) return;
  const log = M.skillLog(M.view(st.week).days[st.day] || {}).map(x => ({ name:x.name, min:x.min }));
  if (!log[i]) return;
  log[i].min = r.min ?? 0;
  M.setSkillLog(st.day, log);
  App.pmMark(); M.refresh();
};
App.pmSkillRemove = i => {
  const M = Modules.promises, st = M.state;
  const log = M.skillLog(M.view(st.week).days[st.day] || {}).map(x => ({ name:x.name, min:x.min }));
  if (!log[i]) return;
  const gone = log.splice(i, 1)[0];
  M.setSkillLog(st.day, log);
  App.pmMark(); M.renderLog(); M.refresh();
  U.toast(`Removed ${gone.name}.`);
};
/* money box: plain numbers or sums like "200 + 150 - 50" */
App.pmSpend = raw => {
  const M = Modules.promises, st = M.state, out = U.$("#pmSpendCalc");
  const r = pmCalc(raw);
  const say = (text, cls = "") => { if (out){ out.textContent = text; out.className = cls; } };
  if (r.incomplete) return say("");
  if (r.error) return say(r.error, "miss");
  M.setDay(st.day, "spend", r.empty ? null : r.total);
  say(!r.empty && r.parts > 1 ? `= ${pmFmt(r.total)}` : "");
  App.pmMark(); M.refresh();
};
App.pmSpendTidy = () => {
  const inp = U.$("#pmIn-spend");
  if (!inp) return;
  const r = pmCalc(inp.value.replace(/[-+−–—\s]+$/, ""));
  if (r.error || r.empty || r.incomplete) return;
  if (r.parts > 1 || inp.value.trim() !== String(r.total)){
    inp.value = String(r.total);
    App.pmSpend(inp.value);
  }
};
App.pmDurSet = (k, minutes) => {
  const hEl = U.$("#pmH-" + k), mEl = U.$("#pmM-" + k);
  if (!hEl || !mEl) return;
  const [h, m] = PMT.split(minutes);
  hEl.value = String(h); mEl.value = String(m);
  App.pmDur(k);
};
App.pmTime = (meal, value) => {
  if (!PROMISE_MEALS.some(m => m.k === meal)) return;
  const M = Modules.promises;
  M.setMealTime(M.state.day, meal, String(value || ""));
  App.pmMark(); M.refresh();
};
App.pmMealSkip = meal => {
  if (!PROMISE_MEALS.some(m => m.k === meal)) return;
  const M = Modules.promises, d = M.state.day, inp = U.$("#pmT-" + meal);
  const on = (M.view(PD.monday(d)).days[d] || {})[meal + "Skip"] === true;
  M.setMealSkip(d, meal, !on);
  if (inp && !on) inp.value = "";
  App.pmMark(); M.refresh();
};
App.pmTrend = (field, value) => {
  const M = Modules.promises, pref = M.state.trend;
  if (field === "metric" && M.trendMetrics().some(m => m.id === value)) pref.metric = value;
  else if (field === "range" && ["30","90","365","all"].includes(value)) pref.range = value;
  else return;
  DB.setMeta("promiseTrend", { metric:pref.metric, range:pref.range }).catch(() => {});
  M.renderTrend(true);
};
App.pmReview = v => { const M = Modules.promises; M.setReview(M.state.week, v); App.pmMark(); };
App.pmDay = d => {
  if (!PD.isISO(d)) return;
  const M = Modules.promises;
  M.state.day = d; App.pmMark();
  M.renderLog(); M.refresh();
};
App.pmWeek = dir => {
  const M = Modules.promises, t = PD.today();
  M.state.week = PD.add(M.state.week || PD.monday(t), 7 * dir);
  M.state.day = M.state.week === PD.monday(t) ? t : M.state.week;
  App.pmMark(); Router.rerender();
};
App.pmGoWeek = mon => {
  if (!PD.isISO(mon)) return;
  const M = Modules.promises, t = PD.today();
  M.state.week = PD.monday(mon);
  M.state.day = M.state.week === PD.monday(t) ? t : M.state.week;
  App.pmMark();
  if (Router.current === "promises" && location.hash.startsWith("#/promises")) Router.rerender();
  else location.hash = "#/promises";
};
App.pmOpenToday = () => {
  const root = U.$("#modalRoot");
  root.hidden = true; root.innerHTML = "";
  App.pmGoWeek(PD.today());
};

/* ═══════════════ 8 · QUICK ADD + SHELL ═══════════════ */
App.quickAdd = () => {
  const m = U.modal(`
    <div class="modal-head"><h2>Quick add</h2><button class="icon-btn" data-close>✕</button></div>
    <div class="grid cols-2">
      ${[["✎ Journal entry","App.openJournal()"],["✓ Daily promises","App.pmOpenToday()"],["▤ Paper","App.addPaper()"],
         ["✦ Idea","App.addIdea()"],["☰ Task","App.addTask()"],
         ["⌂ University","App.addUni()"],["☺ Supervisor","App.addProf()"],
         ["⚑ Opportunity","App.addOpp()"],["✱ Course","App.addCourse()"],["❐ Web link","App.addLink()"],
         ["✉ Manuscript","App.addPub()"],["☉ Mentor session","App.addMentor()"]]
        .map(([l,fn])=>`<button class="btn" style="justify-content:flex-start;text-align:left" onclick="(${fn.replace("()","")})()">${l}</button>`).join("")}
    </div>`);
  // close quick-add before the target modal opens
  U.$$(".btn", m.root).forEach(b => b.addEventListener("click", () => {}, { once:true }));
};

/* ═══════════════ 9 · ROUTER ═══════════════ */
const Router = {
  current: "dashboard",
  interval: null,
  routes: {
    dashboard:"Dashboard", journal:"Daily Journal", promises:"Daily Promises", literature:"Literature", graph:"Knowledge Graph", plan:"6-Week Upskilling Plan",
    direction:"Direction Analysis", skills:"Skill Tracker", ideas:"Idea Bank", universities:"Universities",
    supervisors:"Supervisors", opportunities:"Opportunities", gap:"Skill Gap", courses:"Courses", links:"Web Links", publications:"Publications", tasks:"Tasks", timeline:"Timeline",
    weekly:"Weekly Review", monthly:"Monthly Review", mentor:"AI Mentor", readiness:"Readiness Engine",
    analytics:"Analytics", search:"Global Search", data:"Export / Import"
  },
  go(){
    U.$("#modalRoot").hidden = true;   /* a route change always dismisses any overlay */
    const hash = location.hash.replace(/^#\//,"") || "dashboard";
    const [route, query] = hash.split("?");
    const params = Object.fromEntries(new URLSearchParams(query||""));
    this.current = Modules[route] ? route : "dashboard";
    this.params = params;
    this.rerender();
    U.$("#view").focus({ preventScroll:true });
    window.scrollTo({ top:0 });
  },
  rerender(){
    clearInterval(this.interval);
    Charts.destroyAll();
    const view = U.$("#view");
    view.classList.remove("content"); void view.offsetWidth; view.classList.add("content"); // retrigger page-in
    Modules[this.current].render(view, this.params);
    // nav highlight + breadcrumbs
    U.$$(".nav-item").forEach(a => a.classList.toggle("active", a.dataset.route === this.current));
    U.$("#crumbs").innerHTML = `<a href="#/dashboard">PhD OS</a><span class="sep">›</span>
      <span class="here">${this.routes[this.current]}</span>`;
    // close mobile sidebar
    U.$("#sidebar").classList.remove("open");
    U.$("#scrim").classList.remove("show");
  }
};

/* ═══════════════ 10 · BOOT ═══════════════ */
const Boot = {
  async seed(force = false){
    // seed skill catalog
    if (force || !DB.all("skills").length){
      const skills = CONFIG.SKILLS.map(s => ({
        id:U.uid(), name:s.name, group:s.group, current:0, target:80,
        notes:"", evidence:"", resources:"", history:[], createdAt:Date.now()
      }));
      await DB.replaceAll("skills", skills);
    }
    // Seed the courses visible in the user's Coursera screenshot; preserve any existing matching records.
    const visibleCourses = [
      {title:"Supervised Machine Learning: Regression and Classification",platform:"Coursera",instructor:"DeepLearning.AI / Andrew Ng",status:"Planned",progress:0,linkedSkills:"Machine Learning, Statistics, Python",topics:"Regression, classification, cost function, gradient descent"},
      {title:"Advanced Learning Algorithms",platform:"Coursera",instructor:"DeepLearning.AI / Andrew Ng",status:"Planned",progress:0,linkedSkills:"Machine Learning, Deep Learning, Python",topics:"Neural networks, backpropagation, decision trees"},
      {title:"Unsupervised Learning, Recommenders, Reinforcement Learning",platform:"Coursera",instructor:"DeepLearning.AI / Andrew Ng",status:"Planned",progress:0,linkedSkills:"Machine Learning, Deep Learning",topics:"Unsupervised learning, recommender systems, reinforcement learning"},
      {title:"Flight Mechanics - The basis",platform:"Coursera",status:"Planned",progress:0,linkedSkills:"Flight Mechanics, Aerodynamics",topics:"Flight mechanics fundamentals"},
      {title:"Flight Mechanics - Anemobarometry",platform:"Coursera",status:"Planned",progress:0,linkedSkills:"Flight Mechanics",topics:"Air data and anemobarometry"}
    ];
    for (const c of visibleCourses) {
      if (!DB.all("courses").some(x => String(x.title||"").toLowerCase() === c.title.toLowerCase()))
        await DB.save("courses", {...c, hours:0, notes:"Added from the user's existing Coursera course list. Update progress as you study."});
    }
    // Create the six-week learning plan once; never reset progress on later launches.
    if (!DB.all("learningPlan").length) SixWeekPlan.get();

    // seed mission milestones once
    const seeded = await DB.meta("milestonesSeeded", false);
    if (force || (!seeded && !DB.all("milestones").length)){
      await DB.replaceAll("milestones", CONFIG.MILESTONES.map(m => ({ id:U.uid(), done:"No", ...m, createdAt:Date.now() })));
      await DB.setMeta("milestonesSeeded", true);
    }
  },

  wireShell(){
    // theme
    const setTheme = t => {
      document.documentElement.dataset.theme = t;
      DB.setMeta("theme", t);
      if (Router.current) Router.rerender();     // re-theme charts
    };
    U.$("#themeToggle").onclick = () =>
      setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

    // mobile sidebar
    const sb = U.$("#sidebar"), scrim = U.$("#scrim");
    U.$("#burger").onclick = () => { sb.classList.add("open"); scrim.classList.add("show"); };
    U.$("#sidebarClose").onclick = () => { sb.classList.remove("open"); scrim.classList.remove("show"); };
    scrim.onclick = () => { sb.classList.remove("open"); scrim.classList.remove("show"); };

    // quick add
    U.$("#quickAddBtn").onclick = App.quickAdd;

    // topbar search → global search page
    U.$("#topSearch").addEventListener("keydown", e => {
      if (e.key === "Enter"){
        Modules.search.state.q = e.target.value;
        location.hash = "#/search";
        Router.rerender();
      }
    });

    // keyboard shortcuts
    document.addEventListener("keydown", e => {
      const typing = ["INPUT","TEXTAREA","SELECT"].includes(document.activeElement?.tagName);
      if (typing || !U.$("#modalRoot").hidden) return;
      if (e.key === "/"){ e.preventDefault(); (U.$("#topSearch") || U.$("#gsInput"))?.focus(); }
      if (e.key.toLowerCase() === "n"){ e.preventDefault(); App.quickAdd(); }
      if (e.key.toLowerCase() === "j"){ e.preventDefault(); App.openJournal(); }
      if (e.key.toLowerCase() === "p" && !e.ctrlKey && !e.metaKey && !e.altKey){ e.preventDefault(); App.pmOpenToday(); }
    });

    // sidebar mini countdown
    const mini = U.$("#sideCountdown");
    setInterval(() => {
      const ms = CONFIG.DEADLINE - new Date();
      const d = Math.max(0, Math.floor(ms/86400000)),
            h = String(Math.max(0, Math.floor(ms/3600000)%24)).padStart(2,"0"),
            m = String(Math.max(0, Math.floor(ms/60000)%60)).padStart(2,"0");
      mini.textContent = `T-${d}d ${h}:${m}`;
    }, 1000);
  },

  async start(){
    await DB.load(DB.COLLECTIONS);
    await this.seed();
    const theme = await DB.meta("theme", "dark");
    document.documentElement.dataset.theme = theme;
    const dl = await DB.meta("deadline", null);
    if (dl) CONFIG.DEADLINE = new Date(dl + "T00:00:00");
    U.$("#modalRoot").hidden = true;   /* safety: never boot with the blur overlay showing */
    this.wireShell();
    window.addEventListener("hashchange", () => Router.go());
    Router.go();
  }
};

Boot.start();
