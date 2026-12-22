"use strict";
const $ = id => document.getElementById(id);
const native = window.Android || null;
const card = $("card");

let screen = "home", P = newProject(), assets = {}, draftId = "";
let T = 0, playing = false, last = 0, recording = false, sel = "", pps = 60;
let dock = "", tab = "Shape", fxIndex = 0, keyProp = null;
let undoStack = [], redoStack = [], committed = "", saveTimer = 0;
const audio = new Audio(); audio.loop = true;

const layer = () => P.layers.find(l => l.id === sel);
const local = L => +clamp(T - L.start, 0, L.end - L.start).toFixed(2);
let statusTimer = 0;
const status = t => { $("status").textContent = t; clearTimeout(statusTimer); statusTimer = setTimeout(() => $("status").textContent = "", 4000); };
function h(tag, props = {}, ...children){
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
const button = (label, onclick, props = {}) => h("button", {type:"button", textContent:label, onclick, ...props});

/* ---------- drafts and history ---------- */
function thumbnail(){
  const full = document.createElement("canvas"), small = document.createElement("canvas");
  render(full, P, assets, Math.min(P.duration * .75, P.duration));
  const k = 144 / Math.max(full.width, full.height);
  small.width = full.width * k; small.height = full.height * k;
  small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/png");
}
function saveDraft(){
  clearTimeout(saveTimer); saveTimer = 0;
  if (!draftId) return Promise.resolve();
  const d = {id:draftId, updated:Date.now(), project:JSON.parse(JSON.stringify(P)), assets:usedAssets(P, assets), thumb:thumbnail()};
  return putDraft(d).catch(() => status("Could not save the draft. Phone storage may be full."));
}
function changed(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 600); }
function commit(){
  const now = JSON.stringify(P);
  if (now === committed) return;
  undoStack.push(committed); if (undoStack.length > 80) undoStack.shift();
  redoStack = []; committed = now; buttons(); changed();
}
function travel(from, to){
  if (!from.length) return;
  pause(); to.push(committed); committed = from.pop(); P = JSON.parse(committed);
  keyProp = null; refresh(); changed();
}
const act = fn => () => { pause(); fn(); commit(); refresh(); };

/* ---------- screens ---------- */
function show(name){
  pause(); closeSheet();
  screen = name;
  for (const id of ["home","editor","viewer"]) $(id).hidden = id !== name;
}
async function goHome(){
  if (screen === "editor") await saveDraft();
  draftId = ""; dock = ""; sel = ""; show("home");
  const list = $("projects");
  let drafts = [];
  try { drafts = await allDrafts(); } catch (e) { status("Could not read saved projects."); }
  list.replaceChildren(...drafts.map(d => {
    const thumb = h("canvas", {width:144, height:144});
    if (d.thumb) { const im = new Image(); im.onload = () => thumb.getContext("2d").drawImage(im, (144 - im.width) / 2, (144 - im.height) / 2); im.src = d.thumb; }
    const info = h("div", {}, h("b", {textContent:d.project.name}), h("small", {textContent:`${d.project.ratio} · ${d.project.res}p · ${d.project.fps}fps · ${d.project.duration}s`}));
    info.onclick = thumb.onclick = () => edit(d.id, d.project, d.assets);
    return h("div", {className:"project"}, thumb, info,
      button("Delete", () => sheet(h("h3", {textContent:`Delete "${d.project.name}"?`}),
        h("div", {className:"chips"}, button("Delete", async () => { await deleteDraft(d.id); closeSheet(); goHome(); }), button("Cancel", closeSheet)))));
  }));
}
for (const [kind, label] of Object.entries(TEMPLATES)) {
  const p = template(kind), dot = h("i");
  dot.style.background = `linear-gradient(${p.bg1},${p.bg2})`;
  $("templates").append(h("button", {onclick:() => create(template(kind))}, dot, label));
}
function create(p, media = {}){
  const id = uid();
  edit(id, p, media);
  T = p.layers.length ? Math.min(p.duration, 6) : 0; draw();
  return saveDraft();
}
function edit(id, project, media){
  draftId = id; P = JSON.parse(JSON.stringify(project)); assets = {...media};
  sel = ""; dock = ""; T = 0; undoStack = []; redoStack = []; committed = JSON.stringify(P); audio.dataset.id = "?";
  show("editor"); $("title").value = P.name; refresh();
}

function sheet(...content){ $("sheet").replaceChildren(...content); $("shade").hidden = false; }
function closeSheet(){ $("shade").hidden = true; }
$("shade").onclick = e => { if (e.target === $("shade")) closeSheet(); };

function field(parent, label, control){
  const row = h("div", {className:"f"}, h("span", {textContent:label}), control);
  parent.append(row);
  return row;
}
function choose(parent, label, options, val, set){
  const el = h("select", {}, ...options.map(o => new Option(o, o)));
  el.value = val;
  el.onchange = () => set(el.value);
  field(parent, label, el);
}

function newProjectSheet(){
  const p = newProject({bg:"solid", bg1:"#000000"});
  const name = h("input", {value:"New Project", maxLength:60});
  const ratios = h("div", {className:"chips"});
  const mark = () => [...ratios.children].forEach(b => b.classList.toggle("on", b.textContent === p.ratio));
  for (const r of Object.keys(RATIOS)) ratios.append(button(r, () => { p.ratio = r; mark(); }));
  mark();
  const form = h("div");
  field(form, "Name", name);
  form.append(ratios);
  choose(form, "Resolution", RESOLUTIONS.map(r => r + "p"), "720p", v => p.res = parseInt(v));
  choose(form, "Frame rate", RATES.map(r => r + " fps"), "30 fps", v => p.fps = parseInt(v));
  const color = h("input", {type:"color", value:p.bg1, oninput:e => p.bg1 = e.target.value});
  choose(form, "Background", ["Color","Gradient","Transparent"], "Color", v => p.bg = {Color:"solid", Gradient:"gradient", Transparent:"none"}[v]);
  field(form, "Color", color);
  form.append(button("CREATE PROJECT", () => { p.name = name.value.trim() || "New Project"; create(p); }, {className:"big"}));
  sheet(form);
}
$("create").onclick = newProjectSheet;

function settingsSheet(){
  pause();
  const form = h("div", {}, h("h3", {textContent:"Project settings"}));
  const done = () => { commit(); refresh(); };
  choose(form, "Ratio", Object.keys(RATIOS), P.ratio, v => { P.ratio = v; done(); });
  choose(form, "Resolution", RESOLUTIONS.map(r => r + "p"), P.res + "p", v => { P.res = parseInt(v); done(); });
  choose(form, "Frame rate", RATES.map(r => r + " fps"), P.fps + " fps", v => { P.fps = parseInt(v); done(); });
  field(form, "Length (s)", h("input", {type:"number", min:1, max:60, value:P.duration, onchange:e => {
    const old = P.duration; P.duration = clamp(+e.target.value || old, 1, 60); e.target.value = P.duration;
    for (const L of P.layers) { if (L.end >= old || L.end > P.duration) L.end = P.duration; L.start = Math.min(L.start, L.end - .1); }
    T = Math.min(T, P.duration); done();
  }}));
  choose(form, "Background", FILLS, P.bg, v => { P.bg = v; done(); });
  for (const [label, key] of [["Color 1","bg1"],["Color 2","bg2"]])
    field(form, label, h("input", {type:"color", value:P[key], oninput:e => { P[key] = e.target.value; draw(); }, onchange:done}));
  choose(form, "Particles", PARTICLES, P.particles, v => { P.particles = v; done(); });
  field(form, "Particle color", h("input", {type:"color", value:P.particleColor, oninput:e => { P.particleColor = e.target.value; draw(); }, onchange:done}));
  form.append(button("Done", closeSheet, {className:"big"}));
  sheet(form);
}

/* ---------- playback ---------- */
function draw(){
  if (screen === "home") return;
  const view = screen === "viewer";
  render(view ? $("viewCard") : card, P, assets, T, view || playing || recording ? null : layer());
  if (!view) positions();
}
redraw = draw;
function setTime(t){ T = clamp(t, 0, P.duration); draw(); }
function loadMusic(){
  const src = assets[P.music] || "";
  if (audio.dataset.id !== P.music) { audio.dataset.id = P.music; if (src) audio.src = src; else audio.removeAttribute("src"); }
}
function pause(){
  if (!playing) return;
  playing = false; audio.pause(); $("play").textContent = $("viewPlay").textContent = "▶"; draw();
  if (screen === "editor") renderDock();
}
function play(){
  if (playing) return pause();
  if (T >= P.duration - .05) T = 0;
  loadMusic();
  playing = true; last = performance.now(); $("play").textContent = $("viewPlay").textContent = "❚❚";
  if (P.music) { audio.currentTime = audio.duration ? T % audio.duration : 0; audio.play().catch(() => {}); }
  requestAnimationFrame(tick);
}
let drawn = 0;
function tick(now){
  if (!playing) return;
  T = Math.min(P.duration, T + Math.max(0, now - last) / 1000); last = now;
  if (now - drawn >= 1000 / P.fps - 4 || T >= P.duration) { drawn = now; draw(); }
  if (T >= P.duration && !recording) return pause();
  requestAnimationFrame(tick);
}

/* ---------- timeline with the playhead fixed in the middle ---------- */
const clock = s => [s / 60, s % 60, (s % 1) * P.fps].map(v => String(Math.floor(v)).padStart(2, "0")).join(":");
function positions(){
  const mid = $("timeline").clientWidth / 2;
  $("clock").textContent = clock(T);
  $("line").style.top = $("timeline").offsetTop + "px"; $("line").style.height = $("timeline").offsetHeight + "px";
  for (const clip of $("tracks").querySelectorAll(".clip")) {
    const L = P.layers.find(l => l.id === clip.dataset.id), start = L ? L.start : 0, end = L ? L.end : P.duration;
    clip.style.left = mid + (start - T) * pps + "px";
    clip.style.width = Math.max(6, (end - start) * pps) + "px";
  }
}
function timeline(){
  const rows = [...P.layers].reverse().map(L => {
    const clip = h("div", {className:"clip" + (L.id === sel ? " sel" : "")},
      h("span", {textContent:(L.hidden ? "🚫 " : "") + (L.type === "text" ? L.text : L.name)}), h("i", {className:"l"}), h("i", {className:"r"}));
    clip.dataset.id = L.id;
    const all = [...Object.keys(TRANSFORM).map(n => L[n]), ...L.fx.flatMap(f => Object.values(f.p))];
    for (const t of new Set(all.flatMap(p => p.k.map(k => k.t)))) {
      const m = h("div", {className:"kf"}); m.style.left = t * pps + "px"; clip.append(m);
    }
    return h("div", {className:"row"}, clip);
  });
  if (P.music) { const clip = h("div", {className:"clip audio", textContent:"♪ Music (tap to remove)"}); clip.dataset.id = "music"; rows.push(h("div", {className:"row"}, clip)); }
  $("tracks").replaceChildren(...rows);
  positions();
}
const touches = new Map();
let drag = null;
$("timeline").onpointerdown = e => {
  const clip = e.target.closest(".clip");
  $("timeline").setPointerCapture(e.pointerId);
  touches.set(e.pointerId, e.clientX);
  if (touches.size === 2) { const [a, b] = [...touches.values()]; drag = {mode:"zoom", gap:Math.abs(a - b) || 1, pps}; return; }
  const L = clip && P.layers.find(l => l.id === clip.dataset.id);
  const mode = L && L.id === sel ? e.target.className === "l" || e.target.className === "r" ? e.target.className : "move" : "scrub";
  pause();
  drag = {mode, L, clip:clip?.dataset.id, x:e.clientX, y:e.clientY, T, start:L?.start, end:L?.end, moved:false};
};
$("timeline").onpointermove = e => {
  if (!touches.has(e.pointerId) || !drag) return;
  touches.set(e.pointerId, e.clientX);
  if (drag.mode === "zoom") {
    const [a, b] = [...touches.values()];
    if (b !== undefined) { pps = clamp(drag.pps * Math.abs(a - b) / drag.gap, 15, 300); timeline(); }
    return;
  }
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) < 4 && !drag.moved) return;
  drag.moved = true;
  const dt = dx / pps, {L, start, end} = drag, round = v => Math.round(v * 20) / 20;
  if (drag.mode === "scrub") return setTime(drag.T - dt);
  if (drag.mode === "l") L.start = clamp(round(start + dt), 0, end - .1);
  else if (drag.mode === "r") L.end = clamp(round(end + dt), start + .1, P.duration);
  else { L.start = clamp(round(start + dt), 0, P.duration - (end - start)); L.end = +(L.start + end - start).toFixed(2); }
  draw();
};
$("timeline").onpointerup = $("timeline").onpointercancel = e => {
  touches.delete(e.pointerId);
  const d = drag;
  if (!d || d.mode === "zoom") { if (!touches.size) drag = null; return; }
  drag = null;
  if (d.moved) { if (d.mode !== "scrub") { commit(); refresh(); } else renderDock(); return; }
  if (e.type === "pointercancel") return;
  if (d.clip === "music") return act(() => P.music = "")();
  select(d.clip || "");
};

/* ---------- selection and dock ---------- */
function select(id){
  sel = id; dock = ""; keyProp = null; fxIndex = 0;
  const L = layer();
  if (L && (T < L.start || T > L.end)) T = L.start + Math.min(1, (L.end - L.start) / 2);
  refresh();
}
function open_(name){ dock = name; keyProp = null; renderDock(); }
function buttons(){
  $("undo").disabled = !undoStack.length; $("redo").disabled = !redoStack.length; $("copy").disabled = !layer();
}
function refresh(){ loadMusic(); timeline(); renderDock(); buttons(); draw(); }

function renderDock(){
  const box_ = $("dock"), L = layer(), scroll = box_.scrollTop;
  if (dock !== "add" && !L) dock = "";
  box_.hidden = !dock && !L;
  $("fab").hidden = !!(dock || L);
  box_.replaceChildren();
  if (dock === "add") addPanel(box_);
  else if (L) {
    if (!dock) layerTools(box_, L);
    else {
      box_.append(h("div", {className:"head"}, button("←", () => open_("")), h("b", {textContent:dock})));
      const body = h("div", {className:"body"});
      box_.append(body);
      panels[dock](body, L);
      box_.scrollTop = scroll;
    }
  }
  positions();
}

function layerTools(parent, L){
  const i = P.layers.indexOf(L);
  const head = h("div", {className:"head"}, button("←", () => select("")), h("b", {textContent:L.name}),
    button(L.hidden ? "Show" : "Hide", act(() => L.hidden = !L.hidden)),
    button("↑", act(() => { if (i < P.layers.length - 1) [P.layers[i], P.layers[i+1]] = [P.layers[i+1], P.layers[i]]; })),
    button("↓", act(() => { if (i > 0) [P.layers[i], P.layers[i-1]] = [P.layers[i-1], P.layers[i]]; })),
    button("🗑", act(() => { P.layers.splice(i, 1); sel = ""; })));
  const tool = (icon, label, fn) => h("button", {onclick:fn}, h("span", {textContent:icon}), label);
  const inside = () => T > L.start + .05 && T < L.end - .05;
  const grid = h("div", {className:"tools"},
    tool("⇥|", "Trim start", () => inside() ? act(() => trim(L, T - L.start))() : status("Move the playhead inside the layer.")),
    tool("]|[", "Split", () => inside() ? act(() => split(L))() : status("Move the playhead inside the layer.")),
    tool("|⇤", "Trim end", () => inside() ? act(() => L.end = +T.toFixed(2))() : status("Move the playhead inside the layer.")),
    tool("✎", L.type === "text" ? "Edit Text" : "Size & Shape", () => open_("Edit")),
    tool("🎨", "Color & Fill", () => open_("Color & Fill")),
    tool("▣", "Border & Shadow", () => open_("Border & Shadow")),
    tool("◎", "Blending & Opacity", () => open_("Blending & Opacity")),
    tool("✥", "Move & Transform", () => open_("Move & Transform")),
    tool("★", "Presets", () => open_("Presets")),
    tool("✳", "Effects", () => open_("Effects")));
  parent.append(head, grid);
}
// Removes the first `cut` seconds of a layer and keeps its animation in step.
function trim(L, cut){
  const all = [...Object.keys(TRANSFORM).map(n => L[n]), ...L.fx.flatMap(f => Object.values(f.p))];
  for (const p of all) if (p.k.length) {
    const at = value(p, cut), before = p.k.filter(k => k.t <= cut).pop() || p.k[0];
    p.k = [{t:0, v:at, h:before.h, b:[...before.b]}, ...p.k.filter(k => k.t > cut).map(k => ({...k, t:+(k.t - cut).toFixed(2)}))];
  }
  L.start = +(L.start + cut).toFixed(2);
}
function split(L){
  const second = JSON.parse(JSON.stringify(L));
  second.id = uid(); trim(second, T - L.start);
  L.end = +T.toFixed(2);
  P.layers.splice(P.layers.indexOf(L) + 1, 0, second);
  sel = second.id;
}

/* ---------- property controls ---------- */
function slider(parent, label, val, min, max, set, done = commit){
  const step = max - min <= 10 ? .01 : 1, out = h("b", {textContent:+(+val).toFixed(2)});
  const el = h("input", {type:"range", min, max, step, value:val});
  el.oninput = () => { pause(); set(+el.value); out.textContent = +(+el.value).toFixed(2); draw(); };
  el.onchange = () => { done(); timeline(); };
  const row = field(parent, label, el);
  row.append(out);
  return row;
}
function colorField(parent, label, val, set){
  field(parent, label, h("input", {type:"color", value:val, oninput:e => { set(e.target.value); draw(); }, onchange:commit}));
}
// A slider that records keyframes once the property is animated.
function animated(parent, L, label, p, min, max){
  const t = local(L), k = keyAt(p, t);
  const row = slider(parent, label, value(p, t), min, max, v => p.k.length ? addKey(p, local(L), v) : p.v = v, () => { commit(); renderDock(); });
  row.append(button(k ? "◆" : "◇", act(() => {
    if (k) { p.v = k.v; p.k.splice(p.k.indexOf(k), 1); keyProp = null; }
    else addKey(p, t, value(p, t));
  }), {className:k ? "on" : "", title:"Keyframe " + label}));
  if (p.k.length > 1) row.append(button("∿", () => { keyProp = keyProp === p ? null : p; renderDock(); }, {className:keyProp === p ? "on" : "", title:"Curve " + label}));
  if (keyProp === p && p.k.length > 1) curveEditor(parent, p, t);
}
// Edits the speed curve between the keyframe before the playhead and the next one.
function curveEditor(parent, p, t){
  let i = p.k.findIndex(k => k.t > t + .06) - 1;
  if (i < 0) i = i === -2 ? p.k.length - 2 : 0;
  const k = p.k[i], NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.id = "curve"; svg.setAttribute("viewBox", "0 -0.5 1 2");
  const shapes = () => {
    const [a, b, c, d] = k.b;
    svg.innerHTML = `<g transform="translate(0,1) scale(1,-1)" fill="none" vector-effect="non-scaling-stroke">
      <rect x="0" y="0" width="1" height="1" stroke="#444a66" stroke-width=".008"/>
      <path d="M0 0L${a} ${b}M1 1L${c} ${d}" stroke="#888" stroke-width=".01"/>
      <path d="M0 0C${a} ${b} ${c} ${d} 1 1" stroke="#31f5ad" stroke-width=".025"/>
      <circle cx="${a}" cy="${b}" r=".06" fill="#ffd479"/><circle cx="${c}" cy="${d}" r=".06" fill="#3db6f2"/></g>`;
  };
  let handle = -1;
  const move = e => {
    const r = svg.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp(1.5 - (e.clientY - r.top) / r.height * 2, -.5, 1.5);
    k.b[handle] = +x.toFixed(2); k.b[handle + 1] = +y.toFixed(2); k.h = false; shapes(); draw();
  };
  svg.onpointerdown = e => {
    const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = 1.5 - (e.clientY - r.top) / r.height * 2;
    handle = Math.hypot(x - k.b[0], y - k.b[1]) < Math.hypot(x - k.b[2], y - k.b[3]) ? 0 : 2;
    svg.setPointerCapture(e.pointerId); move(e); svg.onpointermove = move;
  };
  svg.onpointerup = svg.onpointercancel = () => { svg.onpointermove = null; commit(); };
  shapes();
  const chips = h("div", {className:"chips"}, ...Object.entries(CURVES).map(([name, b]) => button(name, act(() => { k.b = [...b]; k.h = false; }))),
    button("Hold", act(() => k.h = true), {className:k.h ? "on" : ""}));
  parent.append(h("small", {textContent:`Curve from ${k.t}s to ${p.k[i+1].t}s`}), svg, chips);
}
const chips = (parent, list) => parent.append(h("div", {className:"chips"}, ...list));

const panels = {
  "Edit"(el, L){
    if (L.type === "text") {
      field(el, "Text", h("textarea", {rows:3, value:L.text, maxLength:300, oninput:e => { L.text = e.target.value; draw(); }, onchange:() => { commit(); timeline(); }}));
      choose(el, "Font", FONTS, L.font, v => act(() => L.font = v)());
      slider(el, "Size", L.size, 10, 300, v => L.size = v);
      chips(el, [button("Bold", act(() => L.bold = !L.bold), {className:L.bold ? "on" : ""}), button("Italic", act(() => L.italic = !L.italic), {className:L.italic ? "on" : ""})]);
    } else {
      if (L.type === "shape") choose(el, "Shape", SHAPES, L.shape, v => act(() => L.shape = v)());
      slider(el, "Width", L.w, 4, 1440, v => L.w = v);
      slider(el, "Height", L.h, 4, 1440, v => L.h = v);
    }
  },
  "Color & Fill"(el, L){
    if (L.type === "image") { el.append(h("p", {textContent:"Use Effects → Color to adjust a photo."})); return; }
    chips(el, FILLS.map(f => button(f, act(() => L.fill = f), {className:L.fill === f ? "on" : ""})));
    colorField(el, "Color", L.color, v => L.color = v);
    if (L.fill === "gradient") { colorField(el, "Color 2", L.color2, v => L.color2 = v); slider(el, "Angle", L.angle, 0, 360, v => L.angle = v); }
    chips(el, ["#ffffff","#000000","#f2c76e","#ff5c8a","#d4f53c","#31f5ad","#3db6f2","#7b52c9"].map(c => {
      const b = button("", act(() => L.color = c), {title:c}); b.style.cssText = `background:${c};width:34px;height:34px;border:1px solid #fff6`; return b;
    }));
  },
  "Border & Shadow"(el, L){
    slider(el, "Border", L.stroke, 0, 40, v => L.stroke = v);
    colorField(el, "Border color", L.strokeColor, v => L.strokeColor = v);
    slider(el, "Shadow", L.shadow, 0, 60, v => L.shadow = v);
  },
  "Blending & Opacity"(el, L){
    animated(el, L, "Opacity", L.opacity, 0, 1);
    choose(el, "Blend", BLENDS, L.blend, v => act(() => L.blend = v)());
  },
  "Move & Transform"(el, L){
    for (const [n, [label, min, max]] of Object.entries(TRANSFORM)) if (n !== "opacity") animated(el, L, label, L[n], min, max);
    chips(el, [button("Center", act(() => { for (const n of ["x","y"]) L[n].k.length ? addKey(L[n], local(L), 0) : L[n].v = 0; }))]);
    el.append(h("small", {textContent:"◇ adds a keyframe at the playhead. Drag the preview to move; two fingers scale and rotate."}));
  },
  "Presets"(el, L){
    el.append(h("p", {textContent:"A preset adds keyframes that you can edit afterwards."}));
    chips(el, PRESETS.filter(n => n !== "Typewriter" || L.type === "text").map(n => button(n, act(() => { applyPreset(L, n); T = L.start; }))));
  },
  "Effects"(el, L){
    el.append(button("＋ Add Effect", () => effectBrowser(L), {className:"big"}));
    L.fx.forEach((f, i) => {
      const def = EFFECTS[f.type];
      el.append(h("div", {className:"head"}, button((i === fxIndex ? "▼ " : "▶ ") + def.name, () => { fxIndex = i; renderDock(); }), h("b"),
        button("🗑", act(() => { L.fx.splice(i, 1); fxIndex = 0; keyProp = null; }))));
      if (i !== fxIndex) return;
      for (const [n, [min, max]] of Object.entries(def.p)) animated(el, L, n[0].toUpperCase() + n.slice(1), f.p[n], min, max);
      if (f.type === "chroma") colorField(el, "Key color", f.color, v => f.color = v);
    });
  }
};
function effectBrowser(L){
  const form = h("div", {}, h("h3", {textContent:"Effect Browser"}));
  const list = Object.entries(EFFECTS).filter(([, d]) => !d.only || d.only === L.type);
  for (const cat of new Set(list.map(([, d]) => d.cat))) {
    form.append(h("p", {textContent:cat}), h("div", {className:"chips"}, ...list.filter(([, d]) => d.cat === cat).map(([type, d]) =>
      button(d.name, () => {
        closeSheet();
        if (L.fx.length >= 12) return status("A layer can have 12 effects.");
        act(() => {
          const fx = newEffect(type);
          if (type === "progress") { addKey(fx.p.end, 0, 0, CURVES.Linear); addKey(fx.p.end, Math.min(2, L.end - L.start), 100); }
          fxIndex = L.fx.push(fx) - 1;
        })();
      }))));
  }
  sheet(form);
}

/* ---------- add menu ---------- */
function add(type, extra){
  pause();
  const start = +Math.min(T, P.duration - .5).toFixed(2);
  const L = newLayer(type, {start:Math.max(0, start), end:P.duration, ...extra});
  P.layers.push(L); commit(); select(L.id);
}
function addPanel(parent){
  const tabs = h("div", {className:"tabs"}, ...["Shape","Media","Audio","Text","Template"].map(n => button(n, () => { tab = n; renderDock(); }, {className:tab === n ? "on" : ""})),
    button("✕", () => open_("")));
  const grid = h("div", {className:"grid"});
  parent.append(tabs, grid);
  if (tab === "Shape") for (const shape of SHAPES) {
    const c = h("canvas", {width:88, height:88}), g = c.getContext("2d");
    g.translate(44, 44); g.fillStyle = "#c3c5d0"; shapePath(g, shape, 72, 72); g.fill();
    grid.append(h("button", {title:shape, onclick:() => add("shape", {shape, name:shape, color:"#d4f53c"})}, c));
  }
  if (tab === "Media") grid.append(button("Choose photo", () => $("imageInput").click()));
  if (tab === "Audio") grid.append(button("Choose music", () => $("musicInput").click()));
  if (tab === "Text") for (const [label, extra] of [["Heading",{size:80,bold:true}], ["Body",{size:36}], ["Script",{size:64,font:"cursive"}]])
    grid.append(button(label, () => { add("text", {name:label, ...extra}); open_("Edit"); }));
  if (tab === "Template") for (const [kind, label] of Object.entries(TEMPLATES))
    grid.append(button(label, act(() => {
      const t = template(kind);
      for (const L of t.layers) { L.end = P.duration; L.start = Math.min(L.start, P.duration - .1); }
      P.layers.push(...t.layers); dock = "";
    })));
}

/* ---------- gestures on the preview ---------- */
const pointers = new Map();
let gesture = null;
function point(e){
  const r = card.getBoundingClientRect(), [W, H] = stageSize(P);
  return [(e.clientX - r.left) / r.width * W - W / 2, (e.clientY - r.top) / r.height * H - H / 2];
}
function hit([px, py]){
  return [...P.layers].reverse().find(L => {
    if (L.hidden || T < L.start || T > L.end) return false;
    const m = pose(L, T), a = -m.r * Math.PI / 180, [w, hh] = box(L), dx = px - m.x, dy = py - m.y;
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(x) > w * m.s / 2 || Math.abs(y) > hh * m.s / 2) return false;
    return L.fill !== "none" || L.type !== "shape" || Math.abs(x) > w * m.s / 2 - 30 || Math.abs(y) > hh * m.s / 2 - 30;
  });
}
function beginGesture(){
  const L = layer(); if (!L || !pointers.size) { gesture = null; return; }
  const [a, b] = [...pointers.values()], t = local(L);
  gesture = {L, a, b, x:value(L.x, t), y:value(L.y, t), s:value(L.scale, t), r:value(L.rot, t), moved:false};
}
function setTransform(L, n, v){
  const [, min, max] = TRANSFORM[n]; v = clamp(v, min, max);
  L[n].k.length ? addKey(L[n], local(L), v) : L[n].v = v;
}
card.onpointerdown = e => {
  pause(); card.setPointerCapture(e.pointerId);
  const p = point(e);
  if (!pointers.size) { const L = hit(p); if (L && L.id !== sel) select(L.id); }
  pointers.set(e.pointerId, p); beginGesture();
};
card.onpointermove = e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, point(e));
  if (!gesture) return;
  const {L, a, b} = gesture, [c, d] = [...pointers.values()];
  if (b && d) {
    const ang = (p, q) => Math.atan2(q[1]-p[1], q[0]-p[0]) * 180 / Math.PI, len = (p, q) => Math.hypot(q[0]-p[0], q[1]-p[1]);
    setTransform(L, "scale", gesture.s * len(c, d) / (len(a, b) || 1));
    setTransform(L, "rot", gesture.r + ang(c, d) - ang(a, b));
  } else {
    if (Math.hypot(c[0]-a[0], c[1]-a[1]) < 8 && !gesture.moved) return;
    gesture.moved = true;
    setTransform(L, "x", gesture.x + c[0] - a[0]); setTransform(L, "y", gesture.y + c[1] - a[1]);
  }
  draw();
};
card.onpointerup = card.onpointercancel = e => {
  pointers.delete(e.pointerId); beginGesture();
  if (!pointers.size) { commit(); timeline(); renderDock(); }
};

/* ---------- media ---------- */
const readFile = (file, how) => new Promise((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r[how](file);
});
$("imageInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || screen !== "editor") return;
  try {
    const url = await readFile(f, "readAsDataURL"), im = new Image();
    await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
    const k = Math.min(1, 1440 / Math.max(im.width, im.height));
    const c = h("canvas", {width:Math.round(im.width * k), height:Math.round(im.height * k)});
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const id = uid(); assets[id] = c.toDataURL(f.type === "image/png" ? "image/png" : "image/jpeg", .88);
    const fit = 500 / Math.max(c.width, c.height);
    add("image", {name:"Photo", asset:id, w:Math.round(c.width * fit), h:Math.round(c.height * fit)});
  } catch (err) { status("Could not read that image."); }
};
$("musicInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || screen !== "editor") return;
  if (f.size > MAX_MUSIC) return status("Music file is larger than 30 MB.");
  const url = await readFile(f, "readAsDataURL");
  if (!url.startsWith("data:audio/")) return status("That is not an audio file.");
  const id = uid(); assets[id] = url;
  act(() => { P.music = id; dock = ""; })();
  status("Music added.");
};

/* ---------- export ---------- */
const fileName = ext => (P.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "invitation") + ext;
// Large files cross to Android in pieces.
async function deliver(blob, name, action){
  if (native) {
    native.beginFile(name);
    const step = 384 * 1024; // a multiple of 3, so each piece is valid base64 by itself
    for (let i = 0; i < blob.size; i += step) {
      const url = await readFile(blob.slice(i, i + step), "readAsDataURL");
      native.appendFile(url.slice(url.lastIndexOf(",") + 1));
    }
    native.finishFile(action, blob.type.split(";")[0]);
  } else {
    const a = h("a", {href:URL.createObjectURL(blob), download:name}); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    status("File downloaded.");
  }
}
function exportFile(ext, action){
  closeSheet();
  const text = ext === ".mrm" ? toMrm(P, assets) : toTmrm(P, assets);
  const blob = new Blob([text], {type:"application/octet-stream"});
  if (blob.size > MAX_FILE) return status("File is larger than 80 MB. Use smaller images or music.");
  return deliver(blob, fileName(ext), action);
}
function exportSheet(){
  pause(); saveDraft();
  const pick = (title, note, fn) => h("button", {className:"big", onclick:fn}, h("b", {textContent:title}), h("small", {textContent:note}));
  const format = ext => sheet(h("h3", {textContent:"Export " + ext}),
    pick("Share", "Send it with WhatsApp or another app", () => exportFile(ext, "share")),
    pick("Save", "Keep a copy on this phone", () => exportFile(ext, "save")));
  sheet(h("h3", {textContent:"Export as"}),
    pick(".mrm  —  Invitation", "Opens in MRM Invite to watch only. Your draft stays editable.", () => format(".mrm")),
    pick(".tmrm  —  Editable template", "XML project file. Anyone who imports it gets their own editable copy.", () => format(".tmrm")),
    pick("Video", "Plays without the app", () => { closeSheet(); exportVideo(); }));
}
async function exportVideo(){
  if (recording) return;
  if (!window.MediaRecorder || !card.captureStream) return status("This phone cannot record video. Update Android System WebView.");
  const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
  if (!type) return status("No supported video format on this phone.");
  pause(); recording = true; document.body.style.pointerEvents = "none";
  status("Recording video. Keep the app open…");
  let ctx;
  try {
    T = 0; draw();
    const stream = card.captureStream(P.fps);
    if (P.music) {
      ctx = new AudioContext(); await ctx.resume();
      const out = ctx.createMediaStreamDestination(), src = ctx.createBufferSource();
      const data = assets[P.music], bytes = Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), c => c.charCodeAt(0));
      src.buffer = await ctx.decodeAudioData(bytes.buffer);
      src.loop = true; src.connect(out); src.start();
      out.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
    const rec = new MediaRecorder(stream, {mimeType:type, videoBitsPerSecond:P.res * 8000}), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(ok => rec.onstop = ok);
    rec.start(500);
    playing = true; last = performance.now(); requestAnimationFrame(tick);
    await new Promise(ok => setTimeout(ok, P.duration * 1000 + 150));
    rec.stop(); await stopped;
    const blob = new Blob(chunks, {type:type.split(";")[0]});
    await deliver(blob, fileName(blob.type.includes("mp4") ? ".mp4" : ".webm"), "video");
    status("Video ready.");
  } catch (e) { status("Video export failed: " + e.message); }
  playing = false; recording = false; document.body.style.pointerEvents = "";
  if (ctx) ctx.close();
  refresh();
}

/* ---------- opening files ---------- */
async function openText(text){
  if (recording) return;
  text = text.replace(/^\uFEFF/, "");
  try {
    if (text.startsWith(MRM_HEAD)) {
      const r = fromMrm(text); // view only: never saved as a draft
      if (screen === "editor") await saveDraft();
      draftId = ""; sel = ""; P = r.project; assets = r.assets; T = 0; audio.dataset.id = "?";
      show("viewer"); $("viewTitle").value = P.name; draw(); play();
    } else {
      const r = fromTmrm(text);
      if (screen === "editor") await saveDraft();
      await create(r.project, r.assets);
      status("Template imported as a new project.");
    }
  } catch (e) { status("This is not a valid MRM Invite file."); }
}
$("openFile").onclick = () => native ? native.pickFile() : $("fileInput").click();
$("fileInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  if (f.size > MAX_FILE) return status("File is too large.");
  openText(await readFile(f, "readAsText"));
};
// Called by the Android app when a file is opened from another app.
function checkIncoming(){
  const text = native && native.takePending();
  if (text) openText(text);
}
// Called by the Android back button. Returns false when the app should close.
function goBack(){
  if (recording) return true;
  if (!$("shade").hidden) closeSheet();
  else if (screen === "home") return false;
  else if (screen === "editor" && dock) open_("");
  else if (screen === "editor" && sel) select("");
  else goHome();
  return true;
}

$("back").onclick = goHome; $("viewBack").onclick = goHome;
$("title").onchange = e => { P.name = e.target.value.trim() || "New Project"; e.target.value = P.name; commit(); };
$("settings").onclick = settingsSheet; $("export").onclick = exportSheet;
$("play").onclick = play; $("viewPlay").onclick = play;
$("viewReplay").onclick = () => { pause(); T = 0; audio.currentTime = 0; play(); };
$("toStart").onclick = () => { pause(); setTime(0); renderDock(); };
$("toEnd").onclick = () => { pause(); setTime(P.duration); renderDock(); };
$("undo").onclick = () => travel(undoStack, redoStack);
$("redo").onclick = () => travel(redoStack, undoStack);
$("copy").onclick = () => { const L = layer(); if (!L) return; act(() => {
  const c = JSON.parse(JSON.stringify(L)); c.id = uid(); P.layers.splice(P.layers.indexOf(L) + 1, 0, c); sel = c.id;
})(); };
$("zoom").onclick = () => { pps = pps >= 120 ? 30 : pps * 2; timeline(); };
$("fab").onclick = () => open_("add");
document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); if (saveTimer) saveDraft(); } });
onresize = draw;
goHome().then(checkIncoming);
