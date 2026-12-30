"use strict";
const $ = id => document.getElementById(id);
const native = window.Android || null;
const card = $("card");

let screen = "home", P = newProject(), assets = {}, draftId = "";
let T = 0, playing = false, last = 0, recording = false, sel = "", pps = 60;
let dock = "", tab = "Shape", fxIndex = 0, active = "", curveOpen = false, moveTab = "Position", linkSize = true, sizeAxis = "sx", curveClip = null, borderTab = "Stroke", layerClip = null, multi = null; // multi: ids of the layers picked together
let root = null, path = [], pen = null, penStroke = null; // path: ids of the groups being edited
let props = []; // animatable controls in the open panel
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

/* ---------- icons (our own, drawn as SVG paths) ---------- */
const ICONS = {
  link2:"M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.700-5.700l-1.500 1.500M14 10a4 4 0 00-5.700 0l-3 3a4 4 0 005.700 5.700l1.500-1.500",
  mark:"M6 3h12v18l-6-4-6 4z",
  align:"M4 3v18M8 7h12v3H8zM8 14h8v3H8z",
  group:"M4 4h7v7H4zM13 13h7v7h-7zM15 4h5v5M9 20H4v-5", ungroup:"M3 3h8v8H3zM13 13h8v8h-8zM14 10l6-6M10 14l-6 6",
  back:"M19 12H5M11 6l-6 6 6 6", close:"M6 6l12 12M18 6L6 18", plus:"M12 5v14M5 12h14", more:"M5 12h.01M12 12h.01M19 12h.01",
  trash:"M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13", gear:"M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2",
  share:"M19 13v6H5V5h6M14 4h6v6M20 4l-9 9", undo:"M9 7L4 12l5 5M4 12h10a6 6 0 016 6", redo:"M15 7l5 5-5 5M20 12H10a6 6 0 00-6 6",
  start:"M5 5v14M20 12H9M14 7l-5 5 5 5", end:"M19 5v14M4 12h11M10 7l5 5-5 5", play:"M8 5l11 7-11 7z", pause:"M8 5v14M16 5v14",
  copy:"M9 9h11v11H9zM15 5H5v10M4 17v4M2 19h4", zoom:"M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h8v8H8z",
  eye:"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z", eyeoff:"M3 3l18 18M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z",
  key:"M12 3l7 9-7 9-7-9zM12 9v6M9 12h6", curve:"M4 20C14 20 10 4 20 4M4 4v.01M20 20v.01",
  trimStart:"M14 5h-3v14h3M18 5v14M3 8v.01M3 12v.01M3 16v.01M7 12v.01", split:"M12 3v18M4 6h4v12H4M20 6h-4v12h4", trimEnd:"M10 5h3v14h-3M6 5v14M21 8v.01M21 12v.01M21 16v.01M17 12v.01",
  edit:"M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3", fill:"M5 11l7-7 7 7-7 7zM5 11h14M20 16c2 3 2 4 0 4s-2-1 0-4",
  border:"M4 4h16v16H4zM8 8h8v8H8z", blend:"M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5", move:"M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3",
  star:"M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.8 6.4 20l1.3-6.2L3 9.5l6.3-.7z", fx:"M12 3v6M12 15v6M3 12h6M15 12h6M6 6l4 4M14 14l4 4M6 18l4-4M14 10l4-4",
  up:"M12 19V5M6 11l6-6 6 6", noFill:"M12 3a9 9 0 100 18 9 9 0 000-18zM6 18L18 6", gradient:"M4 6h16v12H4zM8 6v12M11 6v12M15 6v12", mediaFill:"M4 5h16v14H4zM12 8l1.3 2.7 3 .4-2.2 2 .6 3L12 14.700l-2.700 1.400.600-3-2.200-2 3-.400z",
  linear:"M4 6h16v12H4zM4 10h16M4 13h16M4 15.500h16", radial:"M4 6h16v12H4zM12 9a3 3 0 100 6 3 3 0 000-6z", sweep:"M4 6h16v12H4zM12 12h8M12 12l-6 6",
  dropper:"M4 20l1-4 9-9 3 3-9 9zM13 5l6 6M16 8l2-4a2 2 0 013 3l-4 2", picker:"M4 5h16v14H4zM16 9v.01", palette:"M12 3a9 9 0 100 18c2 0 1-2 2-3s7 1 7-6a9 9 0 00-9-9zM8 9v.01M12 7v.01M16 9v.01M7 14v.01", shapes:"M7 3a4 4 0 100 8 4 4 0 000-8zM17 3l4 8h-8zM3 14h8v7H3zM17 14l4 3.5-4 3.5-4-3.5z",
  media:"M3 5h18v14H3zM3 17l6-6 5 5 3-3 4 4M15 9v.01", audio:"M9 18V5l11-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 15a3 3 0 11-6 0 3 3 0 016 0z",
  template:"M3 4h18v16H3zM3 10h18M10 10v10", text:"M3 19l6-14 6 14M5.5 14h7M16 19v-5a3 3 0 016 0v5M16 17h6", pen:"M3 17c4-9 7-12 9-10s-3 8 0 9 5-7 9-9M3 21h18",
  frame:"M4 3h16v18H4zM8 7h8v10H8z", badge:"M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z", ribbon:"M3 7h18l-3 4 3 4H3l3-4z", divider:"M2 12h6M16 12h6M12 8l4 4-4 4-4-4z",
  leaf:"M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l9-9", heart:"M12 20C4 14 3 11 3 8.500a4.500 4.500 0 019-1 4.500 4.500 0 019 1c0 2.500-1 5.500-9 11.500z",
  cube:"M12 3l8 4.5v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9", rotate:"M9 9h6v6H9zM4 12a8 8 0 0114-5M20 12a8 8 0 01-14 5M18 3v4h-4M6 21v-4h4", resize:"M4 4h16v16H4zM9 15l7-7M11 8h5v5", skew:"M7 6h14l-4 12H3z",
  link:"M9 8H7a4 4 0 000 8h2M15 8h2a4 4 0 010 8h-2M8 12h8", unlink:"M9 8H7a4 4 0 000 8h2M15 8h2a4 4 0 010 8h-2", flip:"M4 9h11a5 5 0 010 10M7 5L3 9l4 4M20 15H9M17 11l4 4-4 4", prev:"M15 5l-7 7 7 7", next:"M9 5l7 7-7 7", moment:"M12 3a6 6 0 016 6c0 4-3 7-6 7s-6-3-6-7a6 6 0 016-6zM12 16v2l-2 3", splat:"M12 5a3 3 0 015 3 3 3 0 011 6 3 3 0 01-5 3 3 3 0 01-6-2 3 3 0 01-1-6 3 3 0 016-4zM20 20v.01M4 20v.01", info:"M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8v.01", down:"M12 5v14M6 13l6 6 6-6", search:"M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5"
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]}"/></svg>`;
const iconButton = (name, label, onclick, props = {}) => {
  const b = h("button", {type:"button", title:label, onclick, ...props});
  b.innerHTML = icon(name); b.setAttribute("aria-label", label);
  return b;
};
for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = icon(el.dataset.icon);
const playIcon = () => { $("play").innerHTML = $("viewPlay").innerHTML = icon(playing ? "pause" : "play"); };

/* ---------- drafts and history ---------- */
function thumbnail(P){
  const full = document.createElement("canvas"), small = document.createElement("canvas");
  videoClock.passive = true;
  render(full, P, assets, Math.min(P.duration * .75, P.duration));
  videoClock.passive = false;
  const k = 144 / Math.max(full.width, full.height);
  small.width = full.width * k; small.height = full.height * k;
  small.getContext("2d").drawImage(full, 0, 0, small.width, small.height);
  return small.toDataURL("image/png");
}
function saveDraft(){
  clearTimeout(saveTimer); saveTimer = 0;
  if (!draftId) return Promise.resolve();
  const whole = full();
  const d = {id:draftId, updated:Date.now(), project:JSON.parse(JSON.stringify(whole)), assets:usedAssets(whole, assets), thumb:thumbnail(whole)};
  return putDraft(d).catch(() => status("Could not save the draft. Phone storage may be full."));
}
function changed(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 600); }
function commit(){
  const now = JSON.stringify(full());
  if (now === committed) return;
  undoStack.push(committed); if (undoStack.length > 80) undoStack.shift();
  redoStack = []; committed = now; buttons(); changed();
}
function travel(from, to){
  if (!from.length) return;
  pause(); to.push(committed); committed = from.pop(); multi = null;
  if (path.length) { root = JSON.parse(committed); openView(); } else P = JSON.parse(committed);
  if (!layer()) { sel = ""; dock = ""; }
  if (pen) pen.point = null;
  refresh(); changed();
}
const act = fn => () => { pause(); fn(); commit(); refresh(); };

/* ---------- screens ---------- */
/* ---------- the buttons under a received card ---------- */
// The phone's own map, calendar or WhatsApp does the work; without the app, a web page.
function guestOpen(kind, value, title, start){
  if (native) return native.openAction(kind, value, title, start);
  const url = kind === "map" ? mapLink(value) : kind === "rsvp" ? "https://wa.me/" + value + "?text=" + encodeURIComponent(title) : "";
  if (url) window.open(url, "_blank", "noopener"); else status("Open the card in the app to use this.");
}
const mapLink = place => /^https?:\/\//i.test(place) ? place : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(place);
function rsvpSheet(){
  const say = text => () => { closeSheet(); guestOpen("rsvp", P.rsvp, text + " (" + P.name + ")", 0); };
  sheet(h("h3", {textContent:"RSVP"}), h("small", {textContent:"WhatsApp opens with your answer written. You press send."}),
    button("Yes, I will come", say("Yes, I will come."), {className:"big go"}),
    button("Sorry, I cannot come", say("Sorry, I cannot come."), {className:"big"}),
    button("Cancel", closeSheet, {className:"big"}));
}
// With more than one function to choose from, the button asks which.
function pickFunction(title, list, act_){
  if (list.length === 1) return act_(list[0]);
  sheet(h("h3", {textContent:title}), ...list.map((f, i) => button(f.name || "Function " + (i + 1), () => { closeSheet(); act_(f); }, {className:"big go"})),
    button("Cancel", closeSheet, {className:"big"}));
}
const titleOf = f => f.name ? f.name + " (" + P.name + ")" : P.name;
function guestButtons(){
  const row_ = $("guestActions"), all = functionsOf(P);
  const places = all.filter(f => f.place), dates = all.filter(f => f.at);
  row_.replaceChildren();
  if (places.length) row_.append(button("Location", () => pickFunction("Which location?", places, f => guestOpen("map", f.place, titleOf(f), 0)), {id:"goPlace"}));
  if (dates.length) row_.append(button("Add to calendar", () => pickFunction("Add which function?", dates, f => guestOpen("calendar", f.place, titleOf(f), f.at)), {id:"goCalendar"}));
  if (P.rsvp) row_.append(button("RSVP", rsvpSheet, {id:"goRsvp"}));
}
// the list of functions as words on the card
function programText(){
  const when = at => new Date(at).toLocaleString("en-GB", {weekday:"short", day:"numeric", month:"short", year:"numeric", hour:"numeric", minute:"2-digit", hour12:true});
  return functionsOf(P).filter(f => f.name || f.at || f.place).map(f => [f.name, f.at ? when(f.at) : "", f.place && !/^https?:/i.test(f.place) ? f.place : ""].filter(Boolean).join("\n")).join("\n\n");
}
function show(name){
  pause(); closeSheet();
  screen = name;
  for (const id of ["home","editor","viewer"]) $(id).hidden = id !== name;
}
async function goHome(){
  if (screen === "editor") await saveDraft();
  draftId = ""; dock = ""; sel = ""; multi = null; leaveAll(); show("home");
  const list = $("projects");
  let drafts = [];
  try { drafts = await allDrafts(); } catch (e) { status("Could not read saved projects."); }
  const mine = drafts.filter(d => d.template);
  remindBackup(drafts);
  $("myTemplatesBox").hidden = !mine.length;
  const row_ = d => {
    const thumb = h("canvas", {width:144, height:144});
    if (d.thumb) { const im = new Image(); im.onload = () => thumb.getContext("2d").drawImage(im, (144 - im.width) / 2, (144 - im.height) / 2); im.src = d.thumb; }
    const info = h("div", {}, h("b", {textContent:d.project.name}), h("small", {textContent:`${d.project.ratio} · ${d.project.res}p · ${d.project.fps}fps · ${d.project.duration}s`}));
    // a saved template is never changed by using it: a new project is made from it
    info.onclick = thumb.onclick = () => d.template ? create(d.project, d.assets) : edit(d.id, d.project, d.assets);
    return h("div", {className:"project"}, thumb, info,
      button("Delete", () => sheet(h("h3", {textContent:`Delete "${d.project.name}"?`}),
        h("div", {className:"chips"}, button("Delete", async () => { await deleteDraft(d.id); closeSheet(); goHome(); }), button("Cancel", closeSheet)))));
  };
  list.replaceChildren(...drafts.filter(d => !d.template).map(row_));
  $("myTemplates").replaceChildren(...mine.map(row_));
}
async function saveAsTemplate(){
  const whole = full();
  try {
    await putDraft({id:"t" + uid(), template:true, updated:Date.now(), project:JSON.parse(JSON.stringify(whole)), assets:usedAssets(whole, assets), thumb:thumbnail(whole)});
    closeSheet(); status("Saved. Find it under My Templates on the first screen.");
  } catch (e) { status("Could not save the template. Phone storage may be full."); }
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
  const clean = sanitize(JSON.parse(JSON.stringify(project)), media);
  draftId = id; root = null; path = []; P = clean.project; assets = clean.assets;
  sel = ""; multi = null; dock = ""; T = 0; undoStack = []; redoStack = []; committed = JSON.stringify(P); audio.dataset.id = "?";
  show("editor"); $("title").value = P.name; refresh();
}

function sheet(...content){ $("sheet").replaceChildren(...content); $("shade").hidden = false; }
function closeSheet(){ $("shade").hidden = true; $("sheet").classList.remove("full"); }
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

let fitOnResize = true;
function settingsSheet(){
  pause();
  const form = h("div", {}, h("h3", {textContent:"Project settings"}));
  const done = () => { commit(); refresh(); };
  form.append(button("Color themes", themeSheet, {className:"big go", id:"themes"}), button("Save as my template", saveAsTemplate, {className:"big", id:"saveTemplate"}));
  const Cap = v => v[0].toUpperCase() + v.slice(1);
  choose(form, "Opening", OPENINGS.map(Cap), Cap(P.opening), v => { P.opening = v.toLowerCase(); done(); });
  field(form, "Opening text", h("input", {type:"text", id:"openingText", dir:"auto", maxLength:40, value:P.openingText, onchange:e => { P.openingText = e.target.value; done(); }}));
  form.append(button("Preview opening", () => { if (P.opening === "none") return status("Choose an opening first."); closeSheet(); pause(); setTime(0); play(); }, {className:"big", id:"previewOpening"}));
  form.append(h("h3", {textContent:"Guest buttons"}), h("small", {textContent:"Whoever opens the card gets a button for each one you fill in."}));
  field(form, "Function name", h("input", {type:"text", id:"eventName", dir:"auto", maxLength:40, placeholder:"Barat", value:P.eventName, onchange:e => { P.eventName = e.target.value.trim(); done(); }}));
  field(form, "Event date", h("input", {type:"datetime-local", id:"eventDate", value:P.event ? localStamp(P.event) : "", onchange:e => {
    setEvent(new Date(e.target.value).getTime() || 0); done();
  }}));
  field(form, "Location", h("input", {type:"text", id:"place", dir:"auto", maxLength:200, placeholder:"Venue address or a map link", value:P.place, onchange:e => { P.place = e.target.value.trim(); done(); }}));
  field(form, "RSVP WhatsApp", h("input", {type:"tel", id:"rsvp", maxLength:24, placeholder:"+92 300 1234567", value:P.rsvp ? "+" + P.rsvp : "", onchange:e => {
    // a number without a country code gets the one used for guest lists
    const v = digitsOf(e.target.value).trim(), code = guestList().code, number = code || /^(\+|00)/.test(v) ? waNumber(v, code) : "";
    if (v && !number) return status("Start the number with the country code, like +92.");
    P.rsvp = number; e.target.value = number ? "+" + number : ""; done();
  }}));
  P.extra.forEach((f, i) => {
    form.append(h("h3", {textContent:"Function " + (i + 2)}));
    const put = (key, value) => { P.extra = P.extra.map((x, n) => n === i ? {...x, [key]:value} : x); done(); };
    field(form, "Name", h("input", {type:"text", className:"fName", dir:"auto", maxLength:40, placeholder:"Walima", value:f.name, onchange:e => put("name", e.target.value.trim())}));
    field(form, "Date", h("input", {type:"datetime-local", className:"fDate", value:f.at ? localStamp(f.at) : "", onchange:e => put("at", new Date(e.target.value).getTime() || 0)}));
    field(form, "Location", h("input", {type:"text", className:"fPlace", dir:"auto", maxLength:200, value:f.place, onchange:e => put("place", e.target.value.trim())}));
    form.append(button("Remove function " + (i + 2), () => { P.extra = P.extra.filter((x, n) => n !== i); done(); settingsSheet(); }, {className:"big"}));
  });
  if (P.extra.length < MAX_EXTRA) form.append(button("Add another function", () => { P.extra = [...P.extra, {name:"", at:0, place:""}]; done(); settingsSheet(); }, {className:"big", id:"addFunction"}));
  form.append(button("Write the program on the card", () => {
    const text = programText();
    if (!text) return status("Fill in a name, date or location first.");
    closeSheet(); add("text", {name:"Program", text, size:30, color:P.particleColor});
  }, {className:"big", id:"addProgram"}));
  choose(form, "Ratio", Object.keys(RATIOS), P.ratio, v => { const old = P.ratio; P.ratio = v; if (fitOnResize) fitLayers(P, old, v); done(); });
  const fit = h("input", {type:"checkbox", id:"fitLayers", checked:fitOnResize, onchange:() => fitOnResize = fit.checked});
  field(form, "Fit layers to a new ratio", fit);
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

let washStrength = .5;
function themeSheet(){
  pause();
  const on = washedLayers(full().layers);
  if (on.length) washStrength = on[0].washA;
  const tint = h("input", {type:"checkbox", id:"tintPhotos", checked:on.length > 0});
  const amount = h("input", {type:"range", id:"tintAmount", min:.1, max:1, step:.05, value:washStrength});
  let theme = THEMES.find(t => t.accent === full().decor);
  // applies the wash as it is set now, keeping the group view in step
  const tintNow = () => {
    const whole = full(), colour = theme?.bg2 || whole.bg2;
    washPhotos(whole.layers, colour, tint.checked ? washStrength : 0);
    if (path.length) openView();
  };
  tint.onchange = () => { tintNow(); commit(); refresh(); };
  amount.oninput = () => { washStrength = +amount.value; if (tint.checked) { tintNow(); draw(); } };
  amount.onchange = () => { if (tint.checked) { commit(); refresh(); } };
  const list = h("div", {className:"themes"});
  for (const t of THEMES) {
    const b = button("", () => {
      const whole = full();
      applyTheme(whole, t);
      theme = t;
      if (tint.checked) washPhotos(whole.layers, t.bg2, washStrength);
      // inside a group, the view is made again from the whole card
      if (path.length) openView();
      commit(); refresh(); status(t.name + " theme applied. Undo brings the old colors back.");
    });
    const swatch = h("i");
    swatch.style.background = `linear-gradient(${t.bg1}, ${t.bg2})`;
    swatch.style.color = t.accent; swatch.textContent = "Aa";
    b.append(swatch, h("span", {textContent:t.name}));
    list.append(b);
  }
  const form = h("div", {}, h("h3", {textContent:"Color themes"}), h("small", {textContent:"One tap recolors the whole card."}),
    h("label", {className:"check"}, tint, h("span", {textContent:"Tint photos and videos too"})));
  field(form, "Tint strength", amount);
  form.append(list, button("Done", closeSheet, {className:"big"}));
  sheet(form);
}

/* ---------- countdown to the event ---------- */
// The value a datetime-local box wants, in the phone's own time.
const localStamp = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const COUNTDOWNS = {"Days only":"{days} days to go", "Days, hours, minutes, seconds":"{days}d  {hours}h  {minutes}m  {seconds}s"};
function setEvent(ms){ full().event = ms; P.event = ms; }
function countdownSheet(){
  pause();
  let style = Object.keys(COUNTDOWNS)[0];
  const when = h("input", {type:"datetime-local", id:"eventAt", value:localStamp(P.event || Date.now() + 7 * 86400000)});
  const form = h("div", {}, h("h3", {textContent:"Countdown"}), h("small", {textContent:"Counts down by itself each time the card is opened in the app. A video or picture shows the time left when you export it."}));
  field(form, "Event date", when);
  choose(form, "Show", Object.keys(COUNTDOWNS), style, v => style = v);
  form.append(button("Add to card", () => {
    const ms = new Date(when.value).getTime();
    if (!(ms > Date.now())) return status("Choose a date and time in the future.");
    closeSheet(); setEvent(ms);
    add("text", {name:"Countdown", text:COUNTDOWNS[style], size:style === "Days only" ? 56 : 44, color:P.particleColor, bold:true, start:0});
  }, {className:"big go", id:"addCountdown"}), button("Cancel", closeSheet, {className:"big"}));
  sheet(form);
}
const counts = layers => layers.some(L => L.type === "text" && L.text.search(COUNT_TOKENS) >= 0 || L.children && counts(L.children));
// Keeps a still card's countdown ticking.
setInterval(() => { if (screen !== "home" && !playing && !recording && P.event && !document.hidden && counts(P.layers)) draw(); }, 1000);

function musicSheet(){
  pause();
  const form = h("div", {}, h("h3", {textContent:"Music"}));
  slider(form, "Volume", Math.round(P.vol * 100), 0, 100, v => P.vol = v / 100);
  slider(form, "Fade in", P.fadeIn, 0, 10, v => P.fadeIn = v);
  slider(form, "Fade out", P.fadeOut, 0, 10, v => P.fadeOut = v);
  slider(form, "Start from", P.musicStart, 0, 600, v => P.musicStart = v);
  slider(form, "Speed", P.musicSpeed, .25, 4, v => P.musicSpeed = v);
  form.append(h("small", {textContent:"Fades are in seconds. Start from skips that many seconds of the song."}),
    button("Remove music", () => { closeSheet(); act(() => P.music = "")(); }, {className:"big"}),
    button("Done", closeSheet, {className:"big"}));
  sheet(form);
}

/* ---------- playback ---------- */
function draw(){
  if (screen === "home") return;
  const view = screen === "viewer";
  flatten.id = !view && !playing && !recording && (dock === "Edit Points" || gradientShown()) ? sel : "";
  const shut = view && !playing && !recording && T === 0;
  coverShown = shut ? "hint" : (playing || recording) && intro < COVER_END;
  coverTime = shut ? 0 : intro;
  // inside a group there is no cover
  if (path.length) coverShown = false;
  render(view ? $("viewCard") : card, P, assets, T, view || playing || recording ? null : multi ? picked() : layer());
  coverShown = false;
  if (!view) { if (!playing && !recording) drawHandles(); positions(); }
}
redraw = draw;
// how far the cover has got while a card is opening; COVER_END when it is out of the way
let intro = COVER_END;
const covered = () => P.opening !== "none" && !path.length;
function startMusic(){
  if (!P.music) return;
  const at = P.musicStart + T * P.musicSpeed;
  audio.preservesPitch = false; audio.playbackRate = P.musicSpeed; audio.currentTime = audio.duration ? at % audio.duration : at; audio.volume = musicGain(P, T); audio.play().catch(() => {});
}
function setTime(t){ T = clamp(t, 0, P.duration); draw(); }
function loadMusic(){
  const src = assets[P.music] || "";
  if (audio.dataset.id !== P.music) { audio.dataset.id = P.music; if (src) audio.src = src; else audio.removeAttribute("src"); }
}
function pause(){
  if (!playing) return;
  playing = false; intro = COVER_END; videoClock.playing = false; pauseVideos(true); audio.pause(); playIcon(); draw();
  if (screen === "editor") renderDock();
}
function play(){
  if (playing) return pause();
  if (T >= P.duration - .05) T = 0;
  loadMusic();
  intro = covered() && T === 0 ? 0 : COVER_END;
  playing = true; last = performance.now(); videoClock.playing = intro >= COVER_END; videoClock.silent = false; playIcon();
  if (intro >= COVER_END) startMusic();
  requestAnimationFrame(tick);
}
let drawn = 0;
function tick(now){
  if (!playing) return;
  if (intro < COVER_END) {
    intro = Math.min(COVER_END, intro + Math.max(0, now - last) / 1000); last = now;
    // the card, its videos and its music begin as the cover leaves
    if (intro >= COVER_END) { videoClock.playing = true; if (!recording) startMusic(); }
    videoClock.stamp++; draw(); pauseVideos();
    return requestAnimationFrame(tick);
  }
  T = Math.min(P.duration, T + Math.max(0, now - last) / 1000); last = now;
  if (P.music) audio.volume = musicGain(P, T);
  if (now - drawn >= 1000 / P.fps - 4 || T >= P.duration) { drawn = now; videoClock.stamp++; draw(); pauseVideos(); }
  if (T >= P.duration && !recording) return pause();
  requestAnimationFrame(tick);
}

/* ---------- timeline with the playhead fixed in the middle ---------- */
const clock = s => [s / 60, s % 60, (s % 1) * P.fps].map(v => String(Math.floor(v)).padStart(2, "0")).join(":");
function positions(){
  const mid = $("timeline").clientWidth / 2;
  $("clock").textContent = clock(T);
  // ruler: one long tick each second, short ticks in between
  const x = mid - T * pps;
  $("ruler").style.backgroundSize = `${pps}px 14px, ${pps / 10}px 6px`;
  $("ruler").style.backgroundPosition = `${x}px 0, ${x}px 0`;
  // bookmarks belong to the whole project, so they are not shown inside a group
  const marks = marksShown();
  $("timehead").querySelectorAll(".flag").forEach(f => f.remove());
  for (const t of marks) { const flag = h("i", {className:"flag"}); flag.style.left = mid + (t - T) * pps + "px"; $("timehead").append(flag); }
  $("mark").disabled = !!path.length; $("mark").classList.toggle("on", marks.some(t => Math.abs(t - T) < .1));
  $("line").style.top = $("timeline").offsetTop + "px"; $("line").style.height = $("timeline").offsetHeight + "px";
  for (const clip of $("tracks").querySelectorAll(".clip")) {
    const L = P.layers.find(l => l.id === clip.dataset.id), start = L ? L.start : 0, end = L ? L.end : P.duration;
    clip.style.left = mid + (start - T) * pps + "px";
    clip.style.width = Math.max(6, (end - start) * pps) + "px";
  }
}
function timeline(){
  const rows = [...P.layers].reverse().filter(L => !layer() || L.id === sel).map(L => {
    const clip = h("div", {className:"clip" + (L.id === sel || multi?.has(L.id) ? " sel" : "") + (multi ? " many" : "")},
      h("span", {dir:"auto", textContent:L.type === "text" ? L.text : L.name}), h("i", {className:"l"}), h("i", {className:"r"}));
    clip.dataset.id = L.id;
    const all = animatable(L);
    for (const t of new Set([...all.flatMap(p => p.k.map(k => k.t)), ...L.morph.map(k => k.t)])) {
      const m = h("div", {className:"kf"}); m.style.left = t * pps + "px"; clip.append(m);
    }
    const eye = iconButton(L.hidden ? "eyeoff" : "eye", "Show or hide " + L.name, act(() => L.hidden = !L.hidden), {className:"eye"});
    const dot = h("i"); dot.style.background = L.type === "image" || L.type === "video" ? "#8a8fa8" : L.fill === "none" || isOpen(L) && L.stroke ? L.strokeColor : L.color;
    eye.append(dot);
    if (multi) {
      const tick = h("button", {type:"button", className:"eye tick" + (multi.has(L.id) ? " on" : ""), textContent:multi.has(L.id) ? "✓" : "○", onclick:() => toggle(L.id)});
      tick.setAttribute("aria-label", "Select " + L.name);
      return h("div", {className:"row"}, clip, tick);
    }
    return h("div", {className:"row"}, clip, eye);
  });
  if (P.music && !layer() && !multi) { const clip = h("div", {className:"clip audio", textContent:"♪ Music (tap to edit)"}); clip.dataset.id = "music"; rows.push(h("div", {className:"row"}, clip)); }
  $("tracks").replaceChildren(...rows);
  positions();
}
const marksShown = () => path.length ? [] : (P.marks || []).filter(t => t <= P.duration);
function toggleMark(){
  if (path.length) return;
  pause();
  const near = P.marks.find(t => Math.abs(t - T) < .1);
  if (near === undefined && P.marks.length >= 50) return status("A project can have 50 bookmarks.");
  P.marks = near === undefined ? [...P.marks, +T.toFixed(2)].sort((a, b) => a - b) : P.marks.filter(t => t !== near);
  commit(); refresh();
}
// The nearest bookmark, layer edge or end of the card within a finger's width of any of the given times.
function snap(times, skip, extra = []){
  const to = [0, P.duration, ...marksShown(), ...extra, ...P.layers.filter(l => l.id !== skip).flatMap(l => [l.start, l.end])];
  let best = 0, near = 8 / pps;
  for (const t of times) for (const s of to) if (Math.abs(s - t) < near) { near = Math.abs(s - t); best = s - t; }
  return best;
}
const touches = new Map();
let drag = null, holdTimer = 0;
$("timeline").onpointerdown = e => {
  clearTimeout(holdTimer);
  if (e.target.closest(".eye")) return;
  const clip = e.target.closest(".clip");
  $("timeline").setPointerCapture(e.pointerId);
  touches.set(e.pointerId, e.clientX);
  if (touches.size === 2) { const [a, b] = [...touches.values()]; drag = {mode:"zoom", gap:Math.abs(a - b) || 1, pps}; return; }
  const L = clip && P.layers.find(l => l.id === clip.dataset.id);
  const mode = L && L.id === sel ? e.target.className === "l" || e.target.className === "r" ? e.target.className : "move" : "scrub";
  pause();
  drag = {mode, L, clip:clip?.dataset.id, x:e.clientX, y:e.clientY, T, start:L?.start, end:L?.end, moved:false,
    inner:(L?.children || []).map(c => [c.start, c.end])};
  // holding a layer starts picking several
  if (L && !multi && mode !== "l" && mode !== "r") holdTimer = setTimeout(() => { if (drag && !drag.moved) { drag = null; startMulti(L.id); } }, 550);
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
  drag.moved = true; clearTimeout(holdTimer);
  const dt = dx / pps, {L, start, end} = drag, round = v => Math.round(v * 20) / 20;
  if (drag.mode === "scrub") {
    const t = drag.T - dt, stick = marksShown().find(m => Math.abs(m - t) < 6 / pps);
    return setTime(stick ?? t);
  }
  if (drag.mode === "l") {
    if (L.type === "video") drag.trim ??= L.trimIn;
    L.start = clamp(+(round(start + dt) + snap([round(start + dt)], L.id, [T])).toFixed(2), 0, end - .1);
    if (L.type === "video") { const moved = L.start - start; L.trimIn = +clamp(drag.trim + (moved > 0 ? sourceAt({...L, trimIn:0}, moved) : moved * speedAt(L, 0)), 0, 3600).toFixed(3); }
    // what is inside a group stays where it is in time
    (L.children || []).forEach((c, i) => { c.start = +(drag.inner[i][0] - (L.start - start)).toFixed(2); c.end = +(drag.inner[i][1] - (L.start - start)).toFixed(2); });
  }
  else if (drag.mode === "r") L.end = clamp(+(round(end + dt) + snap([round(end + dt)], L.id, [T])).toFixed(2), start + .1, P.duration);
  else {
    const at = round(start + dt);
    L.start = clamp(+(at + snap([at, at + end - start], L.id, [T])).toFixed(2), 0, P.duration - (end - start)); L.end = +(L.start + end - start).toFixed(2);
  }
  draw();
};
$("timeline").onpointerup = $("timeline").onpointercancel = e => {
  clearTimeout(holdTimer);
  touches.delete(e.pointerId);
  const d = drag;
  if (!d || d.mode === "zoom") { if (!touches.size) drag = null; return; }
  drag = null;
  if (d.moved) { if (d.mode !== "scrub") { commit(); refresh(); } else renderDock(); return; }
  if (e.type === "pointercancel") return;
  if (d.clip === "music") return musicSheet();
  if (multi) { if (d.clip) toggle(d.clip); return; }
  select(d.clip || "");
};

/* ---------- selection and dock ---------- */
function select(id){
  if (dock === "Edit Points") open_("");
  multi = null; sel = id; dock = ""; picking = false; active = ""; curveOpen = false; fxIndex = 0;
  const L = layer();
  if (L && (T < L.start || T > L.end)) T = L.start + Math.min(1, (L.end - L.start) / 2);
  refresh();
}
function open_(name){
  const L = layer();
  if (dock === "Edit Points" && name !== "Edit Points") {
    pen = null; penStroke = null;
    // an empty drawing is not kept
    if (L?.shape === "path" && !L.path.length) { P.layers.splice(P.layers.indexOf(L), 1); sel = ""; dock = ""; commit(); return refresh(); }
    draw();
  }
  picking = false; dock = name; active = ""; curveOpen = false; renderDock(); }
function buttons(){
  $("undo").disabled = !undoStack.length; $("redo").disabled = !redoStack.length; $("copy").disabled = !layer() && !layerClip;
}
function refresh(){ loadMusic(); timeline(); renderDock(); buttons(); draw(); }

/* ---------- text editing ---------- */
const FONT_LABELS = {serif:"Classic", "sans-serif":"Plain", cursive:"Script", monospace:"Typewriter", fantasy:"Fancy", italiana:"Italiana", gloock:"Gloock", baskerville:"Baskerville",
  poiret:"Art Deco", handwriting:"Handwritten", erica:"Bold Party", youngserif:"Young", nastaliq:"اردو نستعلیق", naskh:"عربی نسخ", kufi:"كوفي"};
const QUICK_COLOURS = ["#ffffff","#000000","#f2c76e","#d4af37","#e4486b","#b3122f","#31f5ad","#1e7a4c","#3db6f2","#233a8b","#8a4bd6","#ff8a3d"];
let textTab = "Words";
function textPanel(el, L){
  el.append(h("div", {className:"modes textTabs"}, ...["Words","Font","Style","Spacing","Box"].map(n => button(n, () => { textTab = n; renderDock(); }, {className:textTab === n ? "on" : ""}))));
  const swatches = (key, apply) => el.append(h("div", {className:"quick"}, ...QUICK_COLOURS.map(c => {
    const b = button("", act(() => apply(c)), {title:c, className:L[key].toLowerCase() === c ? "on" : ""}); b.style.background = c; return b;
  }), button("…", () => colorSheet("Color", L[key], v => apply(v)), {title:"More colors", className:"more"})));
  if (textTab === "Font") el.append(h("div", {className:"fonts"}, ...FONTS.map(f => {
    const b = button(FONT_LABELS[f], act(() => L.font = f), {className:L.font === f ? "on" : "", title:f}); b.style.fontFamily = FONT_STACKS[f] || f; return b;
  })));
  if (textTab === "Style") {
    slider(el, "Size", L.size, 10, 300, v => L.size = v);
    // a tap on a color makes the letters plainly that color
    el.append(h("small", {textContent:"Letter color"}));
    swatches("color", c => { L.color = c; L.fill = "solid"; L.colorKeys.k = []; L.colorKeys.v = c; });
    slider(el, "Outline", L.stroke, 0, 40, v => L.stroke = v);
    if (L.stroke) swatches("strokeColor", c => L.strokeColor = c);
    chips(el, [button("Shadow", act(() => L.shadowOn = !L.shadowOn), {className:L.shadowOn ? "on" : ""}),
      button("Gradient and more", () => open_("Color & Fill")), button("Shadow settings", () => { borderTab = "Shadow"; open_("Border & Shadow"); })]);
  }
  if (textTab === "Spacing") {
    slider(el, "Letters", L.spacing, -5, 40, v => L.spacing = v);
    slider(el, "Lines %", Math.round(L.leading * 100), 70, 250, v => L.leading = v / 100);
    slider(el, "Curve", L.curve, -300, 300, v => L.curve = v);
    el.append(h("small", {textContent:"Curve bends the text into an arch (right) or a smile (left). Urdu and Arabic curve word by word and keep their letter spacing."}));
  }
  if (textTab === "Box") {
    chips(el, [button("Background box", act(() => L.boxOn = !L.boxOn), {className:L.boxOn ? "on" : "", id:"boxOn"})]);
    if (!L.boxOn) return;
    swatches("boxColor", c => L.boxColor = c);
    slider(el, "Opacity %", Math.round(L.boxAlpha * 100), 0, 100, v => L.boxAlpha = v / 100);
    slider(el, "Padding", L.boxPad, 0, 80, v => L.boxPad = v);
    slider(el, "Corners", L.boxRound, 0, 100, v => L.boxRound = v);
  }
}
// The three ways of lining up, drawn as short lines.
function iconLess(a, set, on){
  const b = button("", act(set), {className:"lines " + a + (on ? " on" : ""), title:"Align " + a});
  b.setAttribute("aria-label", "Align " + a);
  b.append(h("i"), h("i"), h("i"));
  return b;
}
function editWords(){ textTab = "Words"; open_("Edit"); }
const isTyping = L => !!L && !multi && dock === "Edit" && L.type === "text" && textTab === "Words";
let typePop = "";
const SIZES = [24, 32, 40, 48, 64, 80, 96, 128, 160, 220];
// a button that leaves the keyboard open
function typeTool(label, onclick, props = {}){
  return button(label, onclick, {onpointerdown:e => e.preventDefault(), ...props});
}
const popTo = name => () => { typePop = typePop === name ? "" : name; renderDock(); };
function typeBar(L){
  const align = iconLess(L.align, () => L.align = ALIGNS[(ALIGNS.indexOf(L.align) + 1) % ALIGNS.length], false);
  align.classList.add("alignNext");
  const font = typeTool(FONT_LABELS[L.font] + " ▾", popTo("font"), {id:"typeFont", className:typePop === "font" ? "on" : ""});
  font.style.fontFamily = FONT_STACKS[L.font] || L.font;
  const colour = typeTool("", popTo("color"), {id:"typeColor", title:"Text color"});
  colour.style.background = L.color; colour.setAttribute("aria-label", "Text color");
  for (const b of [align]) b.onpointerdown = e => e.preventDefault();
  return [align, font, typeTool(Math.round(L.size) + "pt ▾", popTo("size"), {id:"typeSize", className:typePop === "size" ? "on" : ""}), colour,
    typeTool("✓", () => open_(""), {id:"typeDone", title:"Done"})];
}
// The box keeps its place while the rest is drawn again, so the keyboard stays where it is.
function typePanel(box_, L){
  let area = $("textWords");
  const fresh = !area || area.dataset.id !== L.id;
  if (fresh) {
    typePop = "";
    area = h("textarea", {dir:"auto", rows:2, maxLength:300, id:"textWords", placeholder:"Enter your text here."});
    area.dataset.id = L.id;
    area.setAttribute("aria-label", "Text");
    box_.replaceChildren(area);
  }
  for (const c of [...box_.children]) if (c !== area) c.remove();
  area.oninput = () => { L.text = area.value; draw(); };
  area.onchange = () => { commit(); timeline(); };
  if (area.value !== L.text) area.value = L.text;
  const flip = (label, key, title, style = "") => { const b = typeTool(label, act(() => L[key] = !L[key]), {className:L[key] ? "on" : "", title}); b.style.cssText = style; return b; };
  area.before(h("div", {className:"typeTools"}, flip("B", "bold", "Bold", "font-weight:900"), flip("I", "italic", "Italic", "font-style:italic"),
    flip("U", "underline", "Underline", "text-decoration:underline"), flip("S", "strike", "Strikethrough", "text-decoration:line-through"), flip("AA", "caps", "Capital letters"),
    typeTool("More ▸", () => { textTab = "Style"; typePop = ""; renderDock(); }, {id:"typeMore"})));
  if (typePop) {
    const pop = h("div", {id:"typePop", onpointerdown:e => { if (e.target.type !== "range") e.preventDefault(); }});
    if (typePop === "font") pop.append(h("div", {className:"fonts"}, ...FONTS.map(f => {
      const b = typeTool(FONT_LABELS[f], act(() => { L.font = f; typePop = ""; }), {className:L.font === f ? "on" : "", title:f}); b.style.fontFamily = FONT_STACKS[f] || f; return b;
    })));
    if (typePop === "size") {
      slider(pop, "Size", L.size, 10, 300, v => L.size = v);
      chips(pop, SIZES.map(n => typeTool(String(n), act(() => { L.size = n; typePop = ""; }), {className:L.size === n ? "on" : ""})));
    }
    if (typePop === "color") {
      pop.append(h("div", {className:"quick"}, ...QUICK_COLOURS.map(c => {
        const b = typeTool("", act(() => { L.color = c; L.fill = "solid"; L.colorKeys.k = []; L.colorKeys.v = c; }), {title:c, className:L.color.toLowerCase() === c ? "on" : ""}); b.style.background = c; return b;
      }), button("…", () => colorSheet("Color", L.color, v => { L.color = v; L.fill = "solid"; L.colorKeys.k = []; L.colorKeys.v = v; }), {title:"More colors", className:"more"})));
    }
    box_.prepend(pop);
  }
  if (fresh) { area.focus(); if (PLACEHOLDERS.includes(L.text)) area.select(); else area.setSelectionRange(area.value.length, area.value.length); }
}

function renderDock(){
  const box_ = $("dock"), L = layer(), scroll = $("dockBody")?.scrollTop || 0;
  if (dock !== "add" && !L) dock = "";
  box_.hidden = !dock && !L;
  const typing = isTyping(L);
  box_.classList.toggle("panel", !!(L && dock && dock !== "add" && !typing));
  box_.classList.toggle("typing", typing);
  $("editor").classList.toggle("typing", typing);
  box_.classList.toggle("adding", dock === "add");
  box_.classList.toggle("multi", !!multi);
  $("fab").hidden = !!(dock || L || multi);
  layerBar(L);
  if (!typing) box_.replaceChildren();
  props = [];
  if (typing) typePanel(box_, L);
  else if (multi) { box_.hidden = false; multiTools(box_); }
  else if (dock === "add") addPanel(box_);
  else if (L && !dock) layerTools(box_, L);
  else if (L && dock === "Edit Points") pointsView(box_, L);
  else if (L && curveOpen && curveProps(L)) curveView(box_, L, curveProps(L));
  else if (L && dock === "Move & Transform") { curveOpen = false; transformView(box_, L); }
  else if (L) {
    const side = h("div", {className:"side"}), body = h("div", {className:"body", id:"dockBody"});
    box_.append(side, body);
    panels[dock](body, L);
    sideBar(side, body, L);
    body.scrollTop = scroll;
  }
  // Only one column of the dock is shown when the curve cannot be opened.
  if (L && curveOpen && dock !== "Edit Points" && !box_.querySelector("#curve")) {
    const list = curveProps(L);
    if (list) { box_.replaceChildren(); curveView(box_, L, list); }
  }
  positions();
}
// The top bar turns into the layer's own bar while a layer is selected.
function layerBar(L){
  $("settings").hidden = $("export").hidden = !!path.length;
  if (!path.length) $("title").value = P.name;
  $("projectBar").hidden = !!(L || multi); $("layerBar").hidden = !(L || multi);
  if (multi) return multiBar();
  if (!L) return projectBar();
  if (isTyping(L)) return $("layerBar").replaceChildren(...typeBar(L));
  const i = P.layers.indexOf(L), back = dock && dock !== "add";
  const swapWith = j => act(() => { if (P.layers[j]) [P.layers[i], P.layers[j]] = [P.layers[j], P.layers[i]]; });
  const title = back ? h("b", {textContent:dock}) : h("input", {value:L.name, maxLength:40, onchange:e => act(() => L.name = e.target.value.trim() || L.type)()});
  const camera = L.type === "camera";
  const menu = () => sheet(h("h3", {textContent:L.name}), ...(camera ? [[L.hidden ? "Turn camera on" : "Turn camera off", act(() => L.hidden = !L.hidden)], ["Copy layer", () => copyLayer(L)]] : [
    ["Flip horizontally", act(() => L.flipX = !L.flipX)], ["Flip vertically", act(() => L.flipY = !L.flipY)],
    ["Fit to frame", act(() => toFrame(L, "fit"))], ["Fill frame", act(() => toFrame(L, "fill"))], ["Stretch to frame", act(() => toFrame(L, "stretch"))],
    linkChoice(L),
    ["Select multiple", () => startMulti(L.id)], ["Copy layer", () => copyLayer(L)], ["Paste layer", pasteLayer, !layerClip], ["Paste style", act(() => pasteStyle(L)), !layerClip],
    ["Bring forward", swapWith(i + 1)], ["Send backward", swapWith(i - 1)], [L.hidden ? "Show layer" : "Hide layer", act(() => L.hidden = !L.hidden)]
  ]).map(([label, fn, off]) => button(label, () => { closeSheet(); fn(); }, {className:"big", disabled:!!off})));
  $("layerBar").replaceChildren(iconButton("back", "Back", () => back ? open_("") : select("")), title,
    iconButton("copy", "Duplicate", () => $("copy").onclick()),
    iconButton("trash", "Delete layer", act(() => { P.layers.splice(i, 1); sel = ""; })),
    iconButton("more", "More", menu));
}
// Sizes a layer against the whole picture and puts it in the middle.
const cameras = () => P.layers.filter(l => l.type === "camera");
const setLink = (l, cam, on) => {
  const others = l.links.includes("*") ? cameras().map(c => c.id) : l.links;
  l.links = [...others.filter(id => id !== cam.id), ...(on ? [cam.id] : [])];
};
function linkChoice(L){
  const cam = cameraOf(P, T) || cameras()[0];
  if (!cam) return ["Link to camera", () => {}, true];
  const on = follows(L, cam), name = cameras().length > 1 ? cam.name : "camera";
  return [(on ? "Unlink from " : "Link to ") + name, act(() => setLink(L, cam, !on))];
}
// A copied camera moves the same layers as the one it was copied from.
const copyLinks = (from, to) => allLayers(P.layers).forEach(l => { if (l.links.includes(from) && !l.links.includes(to)) l.links = [...l.links, to]; });
function linkSheet(){
  const cam = layer();
  if (cam?.type !== "camera") return closeSheet();
  const change = fn => { act(fn)(); linkSheet(); };
  // layers inside groups can be linked by themselves; a linked group takes everything in it along
  const rows = (list, depth_, taken) => [...list].reverse().filter(l => l.type !== "camera").flatMap(l => {
    const tick = h("input", {type:"checkbox", checked:taken || follows(l, cam), disabled:taken, onchange:() => change(() => setLink(l, cam, tick.checked))});
    const row_ = h("label", {className:"linkrow"}, tick, h("span", {dir:"auto", textContent:l.type === "text" ? l.text : l.name}));
    row_.style.paddingInlineStart = depth_ * 24 + 2 + "px";
    return [row_, ...(l.children ? rows(l.children, depth_ + 1, taken || follows(l, cam)) : [])];
  });
  sheet(h("h3", {textContent:(cameras().length > 1 ? cam.name : "Camera") + " moves"}),
    h("small", {textContent:"Tick the layers this camera should move. The others, and the background, stay still. With nothing ticked it moves everything."}),
    h("div", {className:"links"}, ...rows(P.layers, 0, false)),
    button("Everything (untick all)", () => change(() => allLayers(P.layers).forEach(l => setLink(l, cam, false))), {className:"big"}),
    button("Done", closeSheet, {className:"big go"}));
}
function toFrame(L, how){
  const [W, H] = stageSize(P), [w, hh] = box(L), t = local(L), turned = Math.abs(Math.round(value(L.rot, t) / 90)) % 2;
  const fw = turned ? H : W, fh = turned ? W : H, zoom = value(L.scale, t) || 1;
  const k = how === "fit" ? Math.min(fw / w, fh / hh) : Math.max(fw / w, fh / hh);
  setTransform(L, "sx", (how === "stretch" ? fw / w : k) / zoom); setTransform(L, "sy", (how === "stretch" ? fh / hh : k) / zoom);
  setTransform(L, "x", 0); setTransform(L, "y", 0); setTransform(L, "skx", 0); setTransform(L, "sky", 0);
}
function copyLayer(L){
  layerClip = JSON.parse(JSON.stringify({layer:L, assets:Object.fromEntries(allLayers([L]).flatMap(l => [l.asset, l.media]).filter(id => assets[id]).map(id => [id, assets[id]]))}));
  status("Layer copied."); buttons();
}
function pasteLayer(){
  if (!layerClip) return;
  if (P.layers.length >= 100) return status("A project can have 100 layers.");
  if (path.length + groupDepth(layerClip.layer) > 3) return status("Groups can be nested three deep.");
  act(() => {
    const L = JSON.parse(JSON.stringify(layerClip.layer)), len = L.end - L.start;
    Object.assign(assets, layerClip.assets);
    const was = L.id;
    L.id = uid(); if (L.type === "camera") copyLinks(was, L.id);
    L.start = +clamp(T, 0, Math.max(0, P.duration - .1)).toFixed(2); L.end = +Math.min(P.duration, L.start + len).toFixed(2);
    P.layers.push(L); sel = L.id; dock = "";
  })();
}
// Everything about how a layer looks, but not what it is, where it is or when.
const TEXT_STYLE = ["font","size","bold","italic","underline","strike","caps","spacing","leading","curve","align","boxOn","boxColor","boxAlpha","boxPad","boxRound"];
const STYLE = ["fill","color","color2","alpha","gtype","gx1","gy1","gx2","gy2","mids","media","stroke","strokeColor","cap","join","dash","strokeAlign",
  "startHead","endHead","shadow","shadowOn","shadowColor","shadowAlpha","shx","shy","blend","fx","colorKeys"];
function pasteStyle(L){
  if (!layerClip) return;
  const from = JSON.parse(JSON.stringify(layerClip.layer));
  Object.assign(assets, layerClip.assets);
  for (const key of STYLE) L[key] = from[key];
  if (L.type === "image") L.tinted = from.tinted;
  if (L.type === "text" && from.type === "text") for (const key of TEXT_STYLE) L[key] = from[key];
  L.fx = L.fx.filter(f => !EFFECTS[f.type].only || EFFECTS[f.type].only === L.type);
}
function layerTools(parent, L){
  const tool = (name, label, fn) => { const b = h("button", {type:"button", onclick:fn, title:label}); b.innerHTML = icon(name) + `<span>${label}</span>`; return b; };
  const cut = fn => () => T > L.start + .05 && T < L.end - .05 ? act(fn)() : status("Move the playhead inside the layer.");
  const row = (cls, ...items) => parent.append(h("div", {className:"tools " + cls}, ...items));
  row("cuts",
    tool("trimStart", "Trim start", cut(() => trim(L, T - L.start))),
    tool("split", "Split", cut(() => split(L))),
    tool("trimEnd", "Trim end", cut(() => L.end = +T.toFixed(2))));
  if (L.type === "camera") return row("main",
    tool("move", "Move & Transform", () => open_("Move & Transform")),
    tool("fx", "Effects", () => open_("Effects")),
    tool("link2", linking(P, L) ? `Linked layers: ${allLayers(P.layers).filter(l => l.type !== "camera" && follows(l, L)).length}` : "Moves: everything", linkSheet));
  const swaps = L.type === "image" || L.type === "video";
  row(swaps ? "main four" : "main",
    ...(swaps ? [tool("media", "Replace", () => replaceSheet(L))] : []),
    L.type === "group" ? tool("group", "Edit Group", () => enterGroup(L)) : L.type === "video" ? tool("media", "Video", () => open_("Video")) : tool("fill", "Color & Fill", () => open_("Color & Fill")),
    tool("border", "Border & Shadow", () => open_("Border & Shadow")),
    tool("blend", "Blending & Opacity", () => open_("Blending & Opacity")));
  row("more",
    tool("move", "Move & Transform", () => open_("Move & Transform")),
    L.type === "group" ? tool("ungroup", "Ungroup", act(() => ungroup(L))) : L.shape === "path" ? tool("pen", "Edit Points", () => editPoints(L)) : tool("edit", L.type === "text" ? "Edit Text" : "Size & Shape", () => L.type === "text" ? editWords() : open_("Edit")),
    tool("star", "Presets", () => open_("Presets")),
    tool("fx", "Effects", () => open_("Effects")));
}
function sideBar(side, body, L){
  side.append(iconButton("back", "Close panel", () => open_("")));
  if (dock === "Color & Fill") {
    const solid = L.fill === "solid" && (L.type !== "image" || L.tinted), p = L.colorKeys, t = local(L), k = keyAt(p, t);
    side.append(
      iconButton("key", "Keyframe", act(() => {
        if (k) { L.color = k.v; p.k.splice(p.k.indexOf(k), 1); }
        else addKey(p, t, colorAt(L, L.start + t));
      }), {className:k ? "on" : "", disabled:!solid}),
      iconButton("curve", "Curve", () => { curveOpen = !curveOpen; renderDock(); }, {className:curveOpen ? "on" : "", disabled:!solid || p.k.length < 2}));
    return;
  }
  if (!props.length) return;
  const now = props.find(c => c.id === active) || props[0];
  active = now.id;
  for (const c of props) c.tag.classList.toggle("on", c === now);
  const p = now.p, t = local(L), k = keyAt(p, t);
  side.append(
    iconButton("key", "Keyframe", act(() => {
      if (k) { p.v = k.v; p.k.splice(p.k.indexOf(k), 1); }
      else addKey(p, t, value(p, t));
    }), {className:k ? "on" : ""}),
    iconButton("curve", "Curve", () => { curveOpen = !curveOpen; renderDock(); }, {className:curveOpen ? "on" : "", disabled:p.k.length < 2}),
    iconButton("more", "Reset " + now.label, () => sheet(h("h3", {textContent:now.label}),
      button("Reset value and keyframes", () => { closeSheet(); act(() => { p.k = []; p.v = now.def; })(); }, {className:"big"}))));
}

const animatable = L => [...Object.keys(TRANSFORM).map(n => L[n]), L.colorKeys, L.ramp, ...L.fx.flatMap(f => Object.values(f.p))];

/* ---------- picking several layers, and groups ---------- */
const groupAt = n => path.slice(0, n).reduce((g, id) => g.children.find(l => l.id === id), {children:(root || P).layers});
// The whole project, with what is being edited put back in place.
function full(){
  if (!path.length) return P;
  groupAt(path.length).children = P.layers;
  return root;
}
function openView(){
  let list = root.layers, G = null, n = 0;
  for (; n < path.length; n++) { const next = list.find(l => l.id === path[n] && l.children); if (!next) break; G = next; list = G.children; }
  path = path.slice(0, n);
  if (!G) { P = root; root = null; return; }
  P = {...root, layers:list, duration:+(G.end - G.start).toFixed(2), particles:"none", music:""};
}
function projectBar(){ if (path.length) $("title").value = groupAt(path.length).name; }
function enterGroup(G){
  pause(); full(); root = root || P; path.push(G.id); openView();
  sel = ""; dock = ""; multi = null; T = clamp(T - G.start, 0, P.duration);
  refresh(); status("Editing inside " + G.name);
}
// The group's box is stretched to hold whatever is inside it now.
function fitGroup(G){
  const found = G.children.map(c => { const M = layerMatrix(pose(c, (c.start + c.end) / 2)), [w, hh] = box(c); return corners(M, -w / 2, -hh / 2, w / 2, hh / 2); }).flat();
  const b = around(found);
  if (b) { G.w = clamp(Math.round(2 * Math.max(-b[0], b[2])), 4, 2000); G.h = clamp(Math.round(2 * Math.max(-b[1], b[3])), 4, 2000); }
}
function leaveGroup(){
  pause(); full();
  const G = groupAt(path.length);
  fitGroup(G); path.pop();
  if (path.length) openView(); else { P = root; root = null; }
  multi = null; dock = ""; sel = G.id; T = clamp(G.start + T, 0, P.duration);
  if (!G.children.length) { P.layers.splice(P.layers.indexOf(G), 1); sel = ""; }
  commit(); refresh();
}
function leaveAll(){ while (path.length) leaveGroup(); }
const picked = () => P.layers.filter(l => multi?.has(l.id));
function startMulti(id){ pause(); sel = ""; dock = ""; curveOpen = false; picking = false; multi = new Set([id]); refresh(); }
function stopMulti(){ multi = null; refresh(); }
function toggle(id){ if (P.layers.find(l => l.id === id)?.type === "camera") return status("The camera cannot be selected with other layers."); multi.has(id) ? multi.delete(id) : multi.add(id); refresh(); }
function multiBar(){
  $("layerBar").replaceChildren(iconButton("close", "Stop selecting", stopMulti), h("b", {textContent:`${multi.size} selected`}),
    iconButton("group", "Group", () => makeGroup(), {disabled:!multi.size}),
    iconButton("copy", "Duplicate selected", () => duplicatePicked(), {disabled:!multi.size}),
    iconButton("trash", "Delete selected", act(() => { P.layers = P.layers.filter(l => !multi.has(l.id)); multi = null; }), {disabled:!multi.size}));
}
function multiTools(parent){
  const tool = (name, label, fn, off = !multi.size) => { const b = h("button", {type:"button", onclick:fn, title:label, disabled:off}); b.innerHTML = icon(name) + `<span>${label}</span>`; return b; };
  // moves each picked layer in time, keeping its length where there is room
  const moveTo = start => act(() => { for (const L of picked()) { const len = L.end - L.start; L.start = +clamp(start(len), 0, P.duration - .1).toFixed(2); L.end = +Math.min(P.duration, L.start + len).toFixed(2); } });
  parent.append(h("div", {className:"tools main"},
    tool("group", "Group", () => makeGroup()),
    tool("trimStart", "Start at playhead", moveTo(() => T)),
    tool("trimEnd", "End at playhead", moveTo(len => T - len))),
    h("div", {className:"tools more"},
    tool("eyeoff", "Hide or show", act(() => { const hide = picked().some(l => !l.hidden); picked().forEach(l => l.hidden = hide); })),
    tool("copy", "Duplicate", () => duplicatePicked()),
    tool("up", "To front", act(() => { const list = picked(); P.layers = [...P.layers.filter(l => !multi.has(l.id)), ...list]; })),
    tool("align", "Align", () => alignSheet()),
    tool("template", "Select all", () => { multi = new Set(P.layers.filter(l => l.type !== "camera").map(l => l.id)); refresh(); }, false)),
    h("small", {className:"hint", textContent:"Drag on the preview to move the selected layers together."}));
}
/* ---------- align and space out ---------- */
let alignToCard = false;
// Where a layer is on the card now (at its nearest moment, if it is not showing), as it looks:
// a layer turned in 3D is measured after the turn.
function boundsOf(L){
  aim(P, T, L);
  const m = pose(L, clamp(T, L.start, L.end)), [w, hh] = box(L), M = layerMatrix(m);
  if (!tiltOf(L, m)) return {L, depth:depth(m), box:around(corners(M, -w / 2, -hh / 2, w / 2, hh / 2))};
  const [W, H] = stageSize(P), k = P.res / 720, cw = Math.round(W * k / 2) * 2, ch = Math.round(H * k / 2) * 2;
  const S = new DOMMatrix([k, 0, 0, k, cw / 2, ch / 2]).multiply(aim(P, T, L)), back = S.inverse();
  const flat = [[-w / 2, -hh / 2], [w / 2, -hh / 2], [w / 2, hh / 2], [-w / 2, hh / 2]].map(q => onPicture(M, ...q));
  return {L, depth:depth(m), box:around(turned(S, m, flat, cw, ch).map(q => onPicture(back, ...q)))};
}
// The whole path moves, so that animation is kept.
function shiftLayer(L, name, by){
  if (Math.abs(by) < .01) return;
  const [, min, max] = TRANSFORM[name], move = v => +clamp(v + by, min, max).toFixed(2);
  L[name].v = move(L[name].v); L[name].k.forEach(k => k.v = move(k.v));
}
// axis 0 is across, 1 is down; at: 0 first edge, .5 middle, 1 last edge
function alignPicked(axis, at){
  const list = picked().map(boundsOf).filter(b => b.box);
  if (!list.length) return;
  const [W, H] = stageSize(P), size = [W, H][axis];
  const low = alignToCard || list.length < 2 ? -size / 2 : Math.min(...list.map(b => b.box[axis]));
  const high = alignToCard || list.length < 2 ? size / 2 : Math.max(...list.map(b => b.box[axis + 2]));
  const target = low + (high - low) * at;
  act(() => {
    for (const one of list) {
      // a turned layer changes shape as it moves, so it is measured again until it sits on the line
      for (let b = one, tries = 0; tries < 8 && b.box; tries++, b = boundsOf(one.L)) {
        const miss = target - (b.box[axis] + (b.box[axis + 2] - b.box[axis]) * at);
        if (Math.abs(miss) < .3) break;
        shiftLayer(one.L, "xy"[axis], miss / b.depth);
      }
    }
  })();
}
// Equal gaps between neighbours; the two outermost layers stay where they are.
function spacePicked(axis){
  const list = picked().map(boundsOf).filter(b => b.box).sort((a, b) => a.box[axis] + a.box[axis + 2] - b.box[axis] - b.box[axis + 2]);
  if (list.length < 3) return status("Select at least three layers to space them out.");
  act(() => {
    for (let tries = 0; tries < 8; tries++) {
      const now = list.map(b => boundsOf(b.L)), length = b => b.box[axis + 2] - b.box[axis], first = now[0], last = now.at(-1);
      const gap = (last.box[axis + 2] - first.box[axis] - now.reduce((n, b) => n + length(b), 0)) / (now.length - 1);
      let edge = first.box[axis];
      for (const b of now) { if (b !== first && b !== last) shiftLayer(b.L, "xy"[axis], (edge - b.box[axis]) / b.depth); edge += length(b) + gap; }
    }
  })();
}
function alignSheet(){
  if (!multi?.size) return;
  const tile = (label, fn) => button(label, () => { fn(); alignSheet(); });
  const target = (on, label) => button(label, () => { alignToCard = on; alignSheet(); }, {className:alignToCard === on || multi.size < 2 && on ? "on" : ""});
  sheet(h("h3", {textContent:"Align and space"}),
    h("div", {className:"chips"}, target(false, "To selection"), target(true, "To card")),
    h("div", {className:"aligns"}, tile("Left", () => alignPicked(0, 0)), tile("Center", () => alignPicked(0, .5)), tile("Right", () => alignPicked(0, 1)),
      tile("Top", () => alignPicked(1, 0)), tile("Middle", () => alignPicked(1, .5)), tile("Bottom", () => alignPicked(1, 1))),
    h("div", {className:"chips"}, tile("Space across", () => spacePicked(0)), tile("Space down", () => spacePicked(1))),
    button("Done", closeSheet, {className:"big"}));
}
function duplicatePicked(){
  if (P.layers.length + multi.size > 100) return status("A project can have 100 layers.");
  act(() => {
    const copies = picked().map(l => ({...JSON.parse(JSON.stringify(l)), id:uid()}));
    P.layers.push(...copies); multi = new Set(copies.map(l => l.id));
  })();
}
function groupDepth(L){ return L.children ? 1 + Math.max(0, ...L.children.map(groupDepth)) : 0; }
function makeGroup(){
  const list = picked();
  if (!list.length) return;
  if (list.some(l => path.length + groupDepth(l) >= 3)) return status("Groups can be nested three deep.");
  act(() => {
    // the group's box surrounds its layers as they are halfway through their time
    const xs = [], ys = [];
    for (const L of list) {
      const M = layerMatrix(pose(L, (L.start + L.end) / 2)), [w, hh] = box(L);
      for (const [x, y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) { const q = onPicture(M, x * w / 2, y * hh / 2); if (Number.isFinite(q[0] + q[1])) { xs.push(q[0]); ys.push(q[1]); } }
    }
    const span = v => v.length ? [Math.min(...v), Math.max(...v)] : [0, 0], [x0, x1] = span(xs), [y0, y1] = span(ys);
    const cx = Math.round((x0 + x1) / 2), cy = Math.round((y0 + y1) / 2);
    const start = Math.min(...list.map(l => l.start)), end = Math.max(...list.map(l => l.end));
    const at = P.layers.indexOf(list.at(-1)) - (list.length - 1);
    for (const L of list) {
      for (const [p, c] of [[L.x, cx], [L.y, cy]]) { p.v -= c; p.k.forEach(k => k.v -= c); }
      L.start = +(L.start - start).toFixed(2); L.end = +(L.end - start).toFixed(2);
    }
    const G = newLayer("group", {name:"Group " + (P.layers.filter(l => l.type === "group").length + 1), start, end, children:list,
      w:clamp(Math.round(x1 - x0), 4, 2000), h:clamp(Math.round(y1 - y0), 4, 2000), x:prop(cx), y:prop(cy)});
    P.layers = P.layers.filter(l => !multi.has(l.id));
    P.layers.splice(at, 0, G);
    multi = null; sel = G.id;
  })();
}
const MOVEMENT = ["shake","swing","pulse","float","spin","squeeze","flip"];
// Fewer keyframes that stay within `tol` of the sampled motion.
function thin(points, tol){
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]), todo = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop(), [t0, v0] = points[a], [t1, v1] = points[b];
    let worst = tol, at = 0;
    for (let i = a + 1; i < b; i++) { const off = Math.abs(points[i][1] - (v0 + (v1 - v0) * (points[i][0] - t0) / (t1 - t0 || 1))); if (off > worst) { worst = off; at = i; } }
    if (at) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map(i => points[i]);
}
function record(p, points, tol){
  let few = thin(points, tol);
  while (few.length > 200) few = thin(points, tol *= 1.6);
  p.v = +few[0][1].toFixed(4);
  p.k = few.every(q => Math.abs(q[1] - few[0][1]) <= tol) ? [] : few.map(([t, v]) => ({t:+t.toFixed(2), v:+v.toFixed(4), h:false, b:[...CURVES.Linear]}));
}
// Writes the group's movement into a layer. A layer's place is rotation × scale × one skew, which can express any combination.
// A group turned in space turns each layer by the same angle about the same point.
function bake(L, G){
  const len = L.end - L.start, n = Math.max(1, Math.ceil(len * P.fps));
  const out = {x:[], y:[], rot:[], sx:[], sy:[], skx:[], opacity:[], z:[], rx:[], ry:[], pvx:[], pvy:[]};
  const plain = {...L, fx:[]}, fx = L.flipX ? -1 : 1, fy = L.flipY ? -1 : 1;
  const turned = ["rx","ry"].some(name => G[name].v || G[name].k.length);
  // inside a group, depth is measured from the group's own centre
  const spot = [eye.x, eye.y];
  eye.x = eye.y = 0;
  let last = null;
  for (let i = 0; i <= n; i++) {
    const u = len * i / n, inside = L.start + u, g = pose(G, G.start + inside), c = pose(plain, inside);
    const space = layerMatrix({...g, z:0}), M = space.multiply(layerMatrix(c));
    let sx = Math.hypot(M.a, M.b), angle = sx > 1e-6 ? Math.atan2(M.b, M.a) : (last ?? 0) * Math.PI / 180;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    let sy = -sin * M.c + cos * M.d, deg = angle * 180 / Math.PI, skew = sx > 1e-6 ? Math.atan((cos * M.c + sin * M.d) / sx) * 180 / Math.PI : 0;
    // stay close to the previous angle: turning half way round is the same as mirroring both sides
    const near = last ?? c.r + g.r;
    deg += Math.round((near - deg) / 360) * 360;
    if (Math.abs(deg - near) > 90) { deg += deg > near ? -180 : 180; sx = -sx; sy = -sy; }
    last = deg;
    out.x.push([u, clamp(M.e, -2000, 2000)]); out.y.push([u, clamp(M.f, -2000, 2000)]); out.rot.push([u, clamp(deg, -720, 720)]);
    out.sx.push([u, clamp(sx * fx, -50, 50)]); out.sy.push([u, clamp(sy * fy, -50, 50)]); out.skx.push([u, clamp(skew, -80, 80)]);
    out.opacity.push([u, clamp(c.o, 0, 1) * clamp(g.o, 0, 1)]);
    const pivot = turned ? [g.x, g.y] : onPicture(space, c.x + c.pvx, c.y + c.pvy);
    out.z.push([u, g.z]); out.rx.push([u, clamp(g.rx + c.rx, -720, 720)]); out.ry.push([u, clamp(g.ry + c.ry, -720, 720)]);
    out.pvx.push([u, clamp(pivot[0] - M.e, -5000, 5000)]); out.pvy.push([u, clamp(pivot[1] - M.f, -5000, 5000)]);
  }
  eye.x = spot[0]; eye.y = spot[1];
  for (const [name, tol] of [["x",.5], ["y",.5], ["rot",.3], ["sx",.004], ["sy",.004], ["skx",.3], ["opacity",.004], ["z",1], ["rx",.3], ["ry",.3], ["pvx",.5], ["pvy",.5]]) record(L[name], out[name], tol);
  L.scale = prop(1); L.sky = prop(0);
}
// The group's look is handed to each layer; its timing is shifted to the layer's own start.
function inherit(L, G){
  const offset = L.start;
  for (const f of G.fx) {
    if (MOVEMENT.includes(f.type) || L.fx.length >= 12) continue;
    const copy = JSON.parse(JSON.stringify(f));
    for (const p of Object.values(copy.p)) if (p.k.length) {
      const at = value(p, offset), before = p.k.filter(k => k.t <= offset).pop() || p.k[0];
      p.k = [{...before, t:0, v:at, b:[...before.b]}, ...p.k.filter(k => k.t > offset).map(k => ({...k, t:+(k.t - offset).toFixed(2)}))];
    }
    L.fx.push(copy);
  }
  if (G.shadowOn && !L.shadowOn) for (const key of ["shadow","shadowOn","shadowColor","shadowAlpha","shx","shy"]) L[key] = G[key];
  if (G.blend !== "source-over" && L.blend === "source-over") L.blend = G.blend;
  if (G.hidden) L.hidden = true;
}
// Puts the layers back looking and moving as the group showed them.
function ungroup(G){
  if (G.mask !== "none" || G.children.some(c => c.mask !== "none")) return status("Turn the mask off before ungrouping.");
  const still = Object.keys(TRANSFORM).every(n => !G[n].k.length && (n === "x" || n === "y" || G[n].v === TRANSFORM[n][3]))
    && !G.flipX && !G.flipY && G.children.every(c => !c.z.v && !c.z.k.length) && !G.fx.some(f => MOVEMENT.includes(f.type));
  const back = [], length = G.end - G.start;
  // layers placed at different depths were drawn furthest first
  const order = G.children.some(c => c.mask !== "none") ? G.children : G.children.map(c => [c, value(c.z, -c.start)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const tilted = l => ["rx","ry"].some(n => l[n].v || l[n].k.length);
  for (const L of order) {
    L.links = [...new Set([...G.links, ...L.links])];
    // a layer already turned in 3D inside a turned group cannot take both turns itself, so it keeps the group's around it
    if (tilted(G) && tilted(L)) {
      const own = JSON.parse(JSON.stringify(G));
      Object.assign(own, {id:uid(), name:L.name, children:[L]});
      back.push(own);
      continue;
    }
    const end = Math.min(length, L.end);
    if (end - Math.max(0, L.start) < .05) continue;
    if (L.start < 0) trim(L, -L.start);
    L.end = +end.toFixed(2);
    // a group that was only moved leaves every keyframe and curve as it was
    if (still) for (const n of ["x","y"]) { L[n].v += G[n].v; L[n].k.forEach(k => k.v += G[n].v); }
    else bake(L, G);
    inherit(L, G);
    L.start = +(G.start + L.start).toFixed(2); L.end = +(G.start + L.end).toFixed(2);
    if (back.some(o => o.id === L.id) || P.layers.some(o => o.id === L.id)) L.id = uid();
    back.push(L);
  }
  P.layers.splice(P.layers.indexOf(G), 1, ...back);
  sel = ""; multi = back.length ? new Set(back.map(l => l.id)) : null;
}

// A drawn shape's points in the layer's own units.
const absolute = (path, L) => path.map(c => ({c:c.c, p:c.p.map(([x, y, s]) => [x * L.w, y * L.h, s])}));
const pointsOf = L => absolute(pathAt(L, local(L)), L);
// The box is kept centred on the layer and just large enough for the points.
function setPoints(L, list){
  list = list.filter(c => c.p.length).map(c => ({c:c.c, p:c.p.map(([x, y, s]) => [clamp(x, -1000, 1000), clamp(y, -1000, 1000), s])}));
  // with shape keyframes the change goes to the keyframe at the playhead
  const keys = L.morph.map(k => ({t:k.t, list:absolute(k.p, L)}));
  if (keys.length) {
    const t = local(L), now = keys.find(k => Math.abs(k.t - t) < .06);
    if (now) now.list = list; else keys.push({t, list});
    keys.sort((a, b) => a.t - b.t);
  }
  fitPoints(L, list, keys);
}
// Every keyframe shares one box, just large enough for all of them.
function fitPoints(L, list, keys){
  const all = (keys.length ? keys.flatMap(k => k.list) : list).flatMap(c => c.p);
  L.w = clamp(2 * Math.max(0, ...all.map(q => Math.abs(q[0]))), 4, 2000); L.h = clamp(2 * Math.max(0, ...all.map(q => Math.abs(q[1]))), 4, 2000);
  const fit = one => one.map(c => ({c:c.c, p:c.p.map(([x, y, s]) => [+(x / L.w).toFixed(5), +(y / L.h).toFixed(5), s])}));
  L.morph = keys.map(k => ({t:k.t, p:fit(k.list)}));
  L.path = keys.length ? L.morph[0].p : fit(list);
}
function shapeKey(L){
  const t = local(L), at = L.morph.findIndex(k => Math.abs(k.t - t) < .06);
  if (at >= 0) {
    const [gone] = L.morph.splice(at, 1);
    if (!L.morph.length) L.path = gone.p; else L.path = L.morph[0].p;
  } else {
    if (L.morph.length >= 30) return status("A shape can have 30 keyframes.");
    L.morph.push({t, p:JSON.parse(JSON.stringify(pathAt(L, t)))});
    L.morph.sort((a, b) => a.t - b.t);
    L.path = L.morph[0].p;
    pen.free = false;
  }
}
// A change to which points exist is made to every keyframe, so that they keep blending into each other.
function everyShape(L, fn){
  if (!L.morph.length) { const list = pointsOf(L); fn(list); return setPoints(L, list); }
  const keys = L.morph.map(k => ({t:k.t, list:absolute(k.p, L)}));
  for (const k of keys) { fn(k.list); k.list = k.list.filter(c => c.p.length); }
  fitPoints(L, [], keys);
}
// Fewer points that keep the shape of a line.
function simplify(pts, tol){
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  let worst = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const off = len ? Math.abs(dx * (pts[i][1] - a[1]) - dy * (pts[i][0] - a[0])) / len : Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]);
    if (off > worst) { worst = off; at = i; }
  }
  return worst > tol ? [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)] : [a, b];
}
// Turns a ready-made shape into points that can be moved.
function toPoints(L){
  const curved = ["circle","ring","arc","pie","heart","flower","rounded","wave","swoosh"].includes(L.shape);
  // flower petals overlap, so trace their combined edge
  const lines = L.shape === "flower" ? [{closed:true, pts:edgeOf(L.shape, L.w, L.h)}] : outline(L.shape, L.w, L.h);
  const list = lines.map(line => {
    let pts = line.pts.slice();
    if (line.closed && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < .5) pts.pop();
    if (curved) {
      if (line.closed) { const half = Math.floor(pts.length / 2); pts = [...simplify(pts.slice(0, half + 1), 2.5).slice(0, -1), ...simplify([...pts.slice(half), pts[0]], 2.5).slice(0, -1)]; }
      else pts = simplify(pts, 2.5);
    }
    // a point is smooth where the line barely turns there
    return {c:line.closed, p:pts.map((q, i) => {
      const n = pts.length, prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n];
      let turn = Math.abs(Math.atan2(next[1] - q[1], next[0] - q[0]) - Math.atan2(q[1] - prev[1], q[0] - prev[0]));
      turn = Math.min(turn, Math.PI * 2 - turn);
      return [q[0], q[1], curved && turn < .8 ? 1 : 0];
    })};
  });
  L.shape = "path";
  setPoints(L, list);
}
function edgeOf(shape, w, h){
  const g = document.createElement("canvas").getContext("2d"), far = Math.hypot(w, h), pts = [];
  g.beginPath(); shapePath(g, shape, w, h);
  for (let i = 0; i < 180; i++) {
    const a = i * Math.PI / 90, c = Math.cos(a), s = Math.sin(a);
    let r = far; while (r > 0 && !g.isPointInPath(c * r, s * r)) r -= 1;
    pts.push([c * r, s * r]);
  }
  return pts;
}
function editPoints(L){
  pause();
  if (L.shape !== "path") act(() => toPoints(L))();
  startPen(false);
}
function startPen(free){
  const L = layer();
  pen = {contour:Math.max(0, L.path.length - 1), point:null, free};
  if (T < L.start || T > L.end) T = L.start;
  dock = "Edit Points"; curveOpen = false; renderDock(); draw();
}
function newDrawing(free){
  if (P.layers.length >= 100) return status("A project can have 100 layers.");
  pause();
  const start = +Math.max(0, Math.min(T, P.duration - .5)).toFixed(2);
  const L = newLayer("shape", {name:free ? "Freehand" : "Drawing", shape:"path", path:[], start, end:P.duration, w:4, h:4,
    fill:free ? "none" : "solid", color:"#d4f53c", stroke:free ? 10 : 0, strokeColor:"#ffffff"});
  P.layers.push(L); commit(); sel = L.id; multi = null; dock = ""; T = start;
  refresh(); startPen(free);
}
const matrixOf = L => layerMatrix(pose(L, T));
function addContourPoint(L, at){
  const list = pointsOf(L);
  if (!list[pen.contour]) { list.push({c:false, p:[]}); pen.contour = list.length - 1; }
  const c = list[pen.contour];
  if (list.reduce((n, x) => n + x.p.length, 0) >= 1000) return status("A drawing can have 1000 points.");
  const where = pen.point === null ? c.p.length : pen.point + 1;
  pen.point = where;
  if (!L.morph.length) { c.p.splice(where, 0, [at[0], at[1], 0]); return setPoints(L, list); }
  // in other keyframes the new point sits between its neighbours, or moves along with the one beside it
  const n = pen.contour, before = c.p[where - 1], after = c.p[where];
  everyShape(L, one => {
    const own = one[n] || (one[n] = {c:false, p:[]});
    const a = own.p[where - 1], b = own.p[where];
    const q = a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a && before ? [a[0] + at[0] - before[0], a[1] + at[1] - before[1]]
      : b && after ? [b[0] + at[0] - after[0], b[1] + at[1] - after[1]] : [at[0], at[1]];
    own.p.splice(where, 0, [q[0], q[1], 0]);
  });
  const now = pointsOf(L), q = now[n].p[where];
  q[0] = at[0]; q[1] = at[1]; setPoints(L, now);
}
function movePoint(L, x, y){
  const list = pointsOf(L), q = list[pen.contour]?.p[pen.point];
  if (!q) return;
  q[0] = x; q[1] = y; setPoints(L, list);
}
// Touches on the preview while points are being edited.
function penDown(e, p){
  const L = layer(), inverse = matrixOf(L).inverse(), local_ = q => onPicture(inverse, ...q);
  if (!Number.isFinite(local_(p)[0])) return status("The layer has zero size at this moment.");
  const finish = () => { card.onpointermove = drag_; card.onpointerup = card.onpointercancel = drop_; commit(); renderDock(); draw(); };
  if (pen.free) {
    penStroke = [p];
    card.onpointermove = ev => { penStroke.push(point(ev)); draw(); };
    card.onpointerup = card.onpointercancel = () => {
      const line = simplify(penStroke, 2.5).map(local_);
      penStroke = null;
      if (line.length > 1) {
        const list = pointsOf(L);
        if (list.length < 40) { everyShape(L, one => one.push({c:false, p:line.slice(0, 600).map(([x, y]) => [x, y, 1])})); pen.contour = list.length; pen.point = null; }
      }
      finish();
    };
    return;
  }
  const M = matrixOf(L), reach = 24 * stageSize(P)[0] / card.getBoundingClientRect().width;
  let best = reach, hitPoint = null;
  pointsOf(L).forEach((c, i) => c.p.forEach((q, j) => { const on = onPicture(M, q[0], q[1]), d = Math.hypot(on[0] - p[0], on[1] - p[1]); if (d < best) { best = d; hitPoint = [i, j]; } }));
  // tapping the first point of an open line closes it
  if (hitPoint && hitPoint[0] === pen.contour && hitPoint[1] === 0 && !L.path[pen.contour].c && pen.point === L.path[pen.contour].p.length - 1 && L.path[pen.contour].p.length > 2) {
    const list = pointsOf(L); list[pen.contour].c = true; setPoints(L, list); pen.point = null; return finish();
  }
  if (hitPoint) [pen.contour, pen.point] = hitPoint; else addContourPoint(L, local_(p));
  draw();
  let moved = false;
  card.onpointermove = ev => {
    const q = point(ev);
    if (!moved && Math.hypot(q[0] - p[0], q[1] - p[1]) < 4) return;
    moved = true; movePoint(L, ...local_(q)); draw();
  };
  card.onpointerup = card.onpointercancel = finish;
}
function drawPoints(){
  const L = layer(); if (!pen || dock !== "Edit Points" || !L?.path) return;
  const g = overlay(), M = matrixOf(L);
  g.strokeStyle = "#31f5ad"; g.lineWidth = 2;
  pointsOf(L).forEach((c, i) => {
    g.beginPath(); c.p.forEach((q, j) => g[j ? "lineTo" : "moveTo"](...onPicture(M, q[0], q[1]))); if (c.c) g.closePath(); g.stroke();
    if (!pen.free) c.p.forEach((q, j) => {
      const [x, y] = onPicture(M, q[0], q[1]), on = i === pen.contour && j === pen.point;
      g.fillStyle = on ? "#31f5ad" : "#ffffff"; g.beginPath();
      if (q[2]) g.arc(x, y, on ? 11 : 8, 0, Math.PI * 2); else g.rect(x - (on ? 10 : 7), y - (on ? 10 : 7), on ? 20 : 14, on ? 20 : 14);
      g.fill(); g.stroke();
    });
  });
  if (penStroke) { g.lineWidth = 5; g.lineCap = g.lineJoin = "round"; g.beginPath(); penStroke.forEach((q, i) => g[i ? "lineTo" : "moveTo"](...q)); g.stroke(); }
  g.restore();
}
function pointsView(parent, L){
  if (!pen) pen = {contour:0, point:null, free:false};
  if (pen.contour > L.path.length) pen.contour = Math.max(0, L.path.length - 1);
  const c = L.path[pen.contour], q = c?.p[pen.point];
  const edit = fn => act(() => everyShape(L, fn))();
  const tool = (name, label, fn, off) => { const b = h("button", {type:"button", onclick:fn, title:label, disabled:!!off}); b.innerHTML = icon(name) + `<span>${label}</span>`; return b; };
  const body = h("div", {className:"points", id:"dockBody"});
  body.append(h("div", {className:"chips"},
    ...L.path.map((_, i) => button(`Contour ${i + 1}`, () => { pen.contour = i; pen.point = null; renderDock(); draw(); }, {className:i === pen.contour ? "on" : ""})),
    button("+ Contour", () => { pen.contour = L.path.length; pen.point = null; renderDock(); draw(); }, {className:pen.contour === L.path.length ? "on" : "", disabled:L.path.length >= 40}),
    button("◆ Keyframe", act(() => shapeKey(L)), {title:"Shape keyframe", className:L.morph.some(k => Math.abs(k.t - local(L)) < .06) ? "on" : "", disabled:!L.path.length})));
  body.append(h("div", {className:"tools main"},
    tool("pen", "Freehand", () => { pen.free = !pen.free; pen.point = null; renderDock(); draw(); }),
    tool("curve", q?.[2] ? "Make corner" : "Make smooth", () => edit(list => { const one = list[pen.contour].p[pen.point]; one[2] = one[2] ? 0 : 1; }), !q),
    tool("trash", "Delete point", () => { edit(list => list[pen.contour].p.splice(pen.point, 1)); pen.point = null; renderDock(); }, !q)),
    h("div", {className:"tools main"},
    tool("shapes", c?.c ? "Open line" : "Close line", () => edit(list => list[pen.contour].c = !list[pen.contour].c), !c || c.p.length < 3),
    tool("close", "Delete contour", () => { edit(list => list.splice(pen.contour, 1)); pen.contour = 0; pen.point = null; renderDock(); }, !c),
    tool("back", "Done", () => open_(""))));
  body.firstChild.nextSibling.firstChild.classList.toggle("on", pen.free);
  const pad = h("div", {className:"pad", textContent:pen.free ? "Draw on the preview" : q ? "Drag here to move the point" : "Tap the preview to place points"});
  let from = null;
  pad.onpointerdown = e => { const one = pointsOf(L)[pen.contour]?.p[pen.point]; if (!one || pen.free) return; pad.setPointerCapture(e.pointerId); from = {x:e.clientX, y:e.clientY, px:one[0], py:one[1], moved:false}; };
  pad.onpointermove = e => { if (!from) return; from.moved = true; movePoint(L, from.px + e.clientX - from.x, from.py + e.clientY - from.y); draw(); };
  pad.onpointerup = pad.onpointercancel = () => { const moved = from?.moved; from = null; if (moved) { commit(); renderDock(); } };
  body.append(pad);
  parent.append(body);
}

// Removes the first `cut` seconds of a layer and keeps its animation in step.
function trim(L, cut){
  // worked out before the speed keyframes move
  const from = L.type === "video" ? sourceAt(L, cut) : 0;
  for (const c of L.children || []) { c.start = +(c.start - cut).toFixed(2); c.end = +(c.end - cut).toFixed(2); }
  for (const p of animatable(L)) if (p.k.length) {
    const at = value(p, cut), before = p.k.filter(k => k.t <= cut).pop() || p.k[0];
    p.k = [{...before, t:0, v:at, b:[...before.b]}, ...p.k.filter(k => k.t > cut).map(k => ({...k, t:+(k.t - cut).toFixed(2)}))];
  }
  if (L.morph.length) {
    const at = pathAt(L, cut);
    L.morph = [{t:0, p:at}, ...L.morph.filter(k => k.t > cut).map(k => ({t:+(k.t - cut).toFixed(2), p:k.p}))];
    L.path = at;
  }
  if (L.type === "video") L.trimIn = +clamp(from, 0, 3600).toFixed(3);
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
// A ruler that is dragged sideways. The green line stays put and the ticks move under it.
function ruler(parent, label, val, min, max, set, done){
  const range = max - min, step = range <= 10 ? .01 : range <= 100 ? .1 : 1, perPixel = range / (range <= 10 ? 500 : range <= 100 ? 600 : 900);
  const round = v => +clamp(Math.round(v / step) * step, min, max).toFixed(2);
  let now = +val;
  const strip = h("div", {className:"strip"}), tag = h("button", {type:"button", className:"tag", textContent:label});
  const num = h("input", {type:"number", className:"num", step, min, max, value:round(now)});
  strip.setAttribute("role", "slider"); strip.setAttribute("aria-label", label);
  const paintStrip = () => { strip.style.backgroundPositionX = `calc(50% - ${now / perPixel}px)`; };
  const apply = v => { now = round(v); pause(); set(now); num.value = now; paintStrip(); draw(); };
  let drag = null;
  strip.onpointerdown = e => { strip.setPointerCapture(e.pointerId); drag = {x:e.clientX, v:now, moved:false}; };
  strip.onpointermove = e => {
    if (!drag || (!drag.moved && Math.abs(e.clientX - drag.x) < 3)) return;
    drag.moved = true;
    apply(drag.v - (e.clientX - drag.x) * perPixel);
  };
  strip.onpointerup = strip.onpointercancel = () => { const moved = drag?.moved; drag = null; if (moved) done(); };
  num.onchange = () => { apply(num.value === "" ? now : +num.value); done(); };
  paintStrip();
  const row = h("div", {className:"ruler-row"}, tag, strip, num);
  parent.append(row);
  return tag;
}
function slider(parent, label, val, min, max, set, done = commit){
  return ruler(parent, label, val, min, max, set, () => { done(); timeline(); });
}
function colorField(parent, label, val, set){
  field(parent, label, h("input", {type:"color", value:val, oninput:e => { set(e.target.value); draw(); }, onchange:commit}));
}
// A ruler that records keyframes once the property is animated.
function animated(parent, L, label, p, min, max, def, id = label){
  const tag = slider(parent, label, value(p, local(L)), min, max, v => p.k.length ? addKey(p, local(L), v) : p.v = v, () => { commit(); renderDock(); });
  tag.onclick = () => { active = id; renderDock(); };
  if (p.k.length) tag.append(h("small", {textContent:" ◆"}));
  props.push({id, label, p, tag, def});
}
const popup = (parent, items) => {
  const old = parent.querySelector(".popup");
  if (old) return old.remove();
  const menu = h("div", {className:"popup"}, ...items.map(([label, fn, off]) => button(label, () => { menu.remove(); fn(); }, {disabled:!!off})));
  parent.append(menu);
};

/* ---------- curve editor ---------- */
// The properties whose curve is being edited, or null if there is nothing to edit yet.
function curveProps(L){
  let list = [];
  if (dock === "Color & Fill") list = L.fill === "solid" ? [L.colorKeys] : [];
  else if (dock === "Move & Transform") list = group(L);
  else { const c = props.find(c => c.id === active); if (c) list = [c.p]; else if (dock === "Blending & Opacity") list = [L.opacity]; else if (dock === "Effects") list = L.fx[fxIndex] ? Object.entries(L.fx[fxIndex].p).filter(([n]) => active === n[0].toUpperCase() + n.slice(1)).map(([, p]) => p) : []; }
  return list.some(p => p.k.length > 1) ? list : null;
}
const BEZIERS = [["Linear",[0,0,1,1]], ["Ease in",[.55,0,1,.45]], ["Ease out",[0,.55,.45,1]], ["Smooth",[.65,0,.35,1]], ["Overshoot",[.34,1.56,.64,1]]];
const FAMILIES = [["bezier"], ["bounce","elastic","cyclic","random"], ["steps","jitter"]];
const familyOf = k => FAMILIES.findIndex(f => f.includes(k.e || "bezier"));
const sampleKey = (e, b) => e === "bezier" ? {b} : {e, p:EASE_DEFAULTS[e][0], q:EASE_DEFAULTS[e][1], b};
function curveIcon(k){
  const pts = Array.from({length:61}, (_, i) => `${3 + i / 60 * 18},${19 - clamp(ease(k, i / 60), -.2, 1.5) * 13}`).join(" ");
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 6h18v13H3z" stroke-width=".8" stroke-dasharray="1.5 1.5" opacity=".5"/><polyline points="${pts}" stroke-width="1.6"/></svg>`;
}
function setEase(k, e, b){
  delete k.e; delete k.p; delete k.q; delete k.r; k.h = false;
  if (b) k.b = [...b];
  if (e !== "bezier") Object.assign(k, {e, p:EASE_DEFAULTS[e][0], q:EASE_DEFAULTS[e][1]});
}
const easeOf = k => ({b:[...k.b], h:k.h, ...easeExtras(k)});
function putEase(k, c){ setEase(k, c.e || "bezier", c.b); Object.assign(k, easeExtras(c), {h:c.h}); }
// Where the draggable handles sit on the graph, for each kind of curve.
function curveHandles(k){
  if (k.h) return [];
  if (!k.e) return [[k.b[0], k.b[1], 0, 0], [k.b[2], k.b[3], 1, 1]];
  const at = {bounce:[k.p, 1 - k.q], elastic:[k.p, 1 + k.q], cyclic:[k.p, (1 + k.q) / 2], random:[k.p, k.q], steps:[k.p, 0], jitter:[k.p, k.q]}[k.e];
  return [k.r ? [1 - at[0], 1 - at[1]] : at];
}
function dragHandle(k, i, x, y){
  const to2 = v => +v.toFixed(2);
  if (!k.e) { k.b[i * 2] = to2(clamp(x, 0, 1)); k.b[i * 2 + 1] = to2(clamp(y, -.5, 1.5)); return; }
  if (k.r) { x = 1 - x; y = 1 - y; }
  k.p = to2(clamp(x, .02, k.e === "bounce" ? .6 : 1));
  const q = {bounce:1 - y, elastic:y - 1, cyclic:y * 2 - 1, random:y, steps:0, jitter:y}[k.e];
  k.q = to2(clamp(q, 0, 1));
}
function curveView(box_, L, list){
  const p = list.find(q => q.k.length > 1), t = local(L);
  let i = 0;
  while (i < p.k.length - 2 && p.k[i + 1].t <= t + .001) i++;
  const k = p.k[i], end = p.k[i + 1];
  // Properties that move together share the curve.
  const same = () => list.map(q => keyAt(q, k.t)).filter(Boolean);
  const edit = fn => act(() => same().forEach(fn))();
  const go = n => { const a = p.k[n], b = p.k[n + 1]; T = +(L.start + (a.t + b.t) / 2).toFixed(2); renderDock(); draw(); };
  const left = h("div", {className:"side"},
    iconButton("back", "Close curve", () => { curveOpen = false; renderDock(); }),
    iconButton("flip", "Flip curve", () => edit(x => { if (x.e) { if (x.r) delete x.r; else x.r = true; } else { const [a, b, c, d] = x.b; x.b = [1 - c, 1 - d, 1 - a, 1 - b].map(v => +v.toFixed(2)); } }), {disabled:k.e === "steps" || k.e === "jitter" || k.h}),
    iconButton("more", "Curve menu", () => popup(box_, [
      ["Copy Curve", () => { curveClip = easeOf(k); status("Curve copied."); renderDock(); }],
      ["Paste Curve", () => edit(x => putEase(x, curveClip)), !curveClip],
      ["Paste Curve to All Keyframes", () => act(() => list.forEach(q => q.k.forEach(x => putEase(x, curveClip))))(), !curveClip],
      [k.h ? "Stop holding" : "Hold until next keyframe", () => edit(x => x.h = !k.h)]])));
  const canvas = h("canvas", {id:"curve"});
  const name = k.h ? "HOLD" : EASES[k.e || "bezier"].toUpperCase();
  const nav = h("div", {className:"curveNav"},
    iconButton("prev", "Previous keyframes", () => go(i - 1), {disabled:i === 0}), h("span", {textContent:name}),
    iconButton("next", "Next keyframes", () => go(i + 1), {disabled:i >= p.k.length - 2}));
  const graph = h("div", {className:"graph"}, canvas, nav);
  const fam = familyOf(k);
  const pick = (label, sample, on, fn) => {
    const b = h("button", {type:"button", title:label, className:on ? "on" : "", onclick:fn});
    b.setAttribute("aria-label", label); b.innerHTML = curveIcon(sample); return b;
  };
  const choices = fam === 0
    ? BEZIERS.map(([label, b]) => pick(label, {b}, !k.h && k.b.join() === b.join(), () => edit(x => setEase(x, "bezier", b))))
    : FAMILIES[fam].map(e => pick(EASES[e], sampleKey(e, k.b), !k.h && k.e === e, () => edit(x => setEase(x, e))));
  const families = [["Bezier curves", sampleKey("bezier", BEZIERS[3][1]), "bezier", BEZIERS[3][1]], ["Bounce and waves", sampleKey("bounce", k.b), "bounce"], ["Step curves", sampleKey("steps", k.b), "steps"]]
    .map(([label, sample, e, b], n) => pick(label, sample, n === fam, () => { if (n !== fam) edit(x => setEase(x, e, b)); }));
  box_.append(left, graph, h("div", {className:"curveList"}, ...choices), h("div", {className:"curveList families"}, ...families));

  let lo = -.2, hi = 1.2;
  for (let n = 0; n <= 100; n++) { const v = ease(k, n / 100); lo = Math.min(lo, v - .1); hi = Math.max(hi, v + .1); }
  for (const [, y] of curveHandles(k)) { lo = Math.min(lo, y - .1); hi = Math.max(hi, y + .1); }
  const pad = 14;
  const size = () => [canvas.clientWidth, canvas.clientHeight];
  const sx = x => pad + x * (size()[0] - pad * 2), sy = y => size()[1] - (y - lo) / (hi - lo) * size()[1];
  const paintCurve = () => {
    const [W, H] = size(), d = window.devicePixelRatio || 1;
    if (!W || !H) return;
    canvas.width = W * d; canvas.height = H * d;
    const g = canvas.getContext("2d"); g.scale(d, d);
    g.strokeStyle = "#ffffff12"; g.lineWidth = 1;
    for (let n = 0; n <= 20; n++) { g.beginPath(); g.moveTo(sx(n / 20), 0); g.lineTo(sx(n / 20), H); g.moveTo(sx(0), H * n / 20); g.lineTo(sx(1), H * n / 20); g.stroke(); }
    g.strokeStyle = "#ffffff88"; g.setLineDash([4, 3]); g.beginPath();
    for (const y of [0, 1]) { g.moveTo(sx(0), sy(y)); g.lineTo(sx(1), sy(y)); }
    const now = clamp((local(L) - k.t) / (end.t - k.t || 1), 0, 1);
    g.moveTo(sx(now), sy(0)); g.lineTo(sx(now), sy(1)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = "#31f5ad"; g.lineWidth = 3; g.lineJoin = g.lineCap = "round"; g.beginPath();
    for (let n = 0; n <= 400; n++) g.lineTo(sx(n / 400), sy(k.h ? (n === 400 ? 1 : 0) : ease(k, n / 400)));
    g.stroke();
    const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(sx(x), sy(y), r, 0, Math.PI * 2); g.fill(); };
    dot(0, 0, 5, "#31f5ad"); dot(1, 1, 5, "#31f5ad");
    curveHandles(k).forEach(([x, y, ax, ay]) => {
      if (ax !== undefined) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(sx(ax), sy(ay)); g.lineTo(sx(x), sy(y)); g.stroke(); }
      dot(x, y, 11, ax === undefined ? "#f7dd5f" : "#fff");
    });
  };
  let handle = -1;
  const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - pad) / (r.width - pad * 2), lo + (r.bottom - e.clientY) / r.height * (hi - lo)]; };
  canvas.onpointerdown = e => {
    const [x, y] = at(e), near = curveHandles(k).map(q => Math.hypot(q[0] - x, q[1] - y));
    if (!near.length) return;
    pause(); handle = near.indexOf(Math.min(...near)); canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (handle < 0) return;
    dragHandle(k, handle, ...at(e));
    for (const x of same()) if (x !== k) putEase(x, easeOf(k));
    paintCurve(); draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { if (handle < 0) return; handle = -1; commit(); renderDock(); };
  paintCurve();
}

/* ---------- move & transform ---------- */
const GROUPS = {Position:["x","y"], Rotation:["rot"], Scale:["sx","sy"], Skew:["skx","sky"], "3D":["z","rx","ry"]};
const MODES = [["Position","move"], ["Rotation","rotate"], ["Scale","resize"], ["Skew","skew"], ["3D","cube"]];
// Scale also carries the overall zoom that presets and pinching animate.
const group = L => [...GROUPS[moveTab].map(n => L[n]), ...(moveTab === "Scale" && L.scale.k.length ? [L.scale] : [])];
const moved_ = () => { commit(); timeline(); renderDock(); };
const sizeOf = (L, n) => box(L)[n === "sx" ? 0 : 1] * value(L.scale, local(L)) * value(L[n], local(L));
function setSize(L, n, v){
  const base = box(L)[n === "sx" ? 0 : 1] * value(L.scale, local(L));
  if (base < .001) return status("The layer has zero size at this moment.");
  const old = value(L[n], local(L)), next = Math.max(0, v) / base, other = n === "sx" ? "sy" : "sx";
  const otherNow = value(L[other], local(L));
  setTransform(L, n, next);
  if (linkSize) setTransform(L, other, old ? otherNow * next / old : next);
}
function valueBox(label, val, unit, on, set, focus){
  const input = h("input", {type:"text", inputMode:"decimal", className:on ? "on" : "", value:val.toFixed(1) + unit});
  input.setAttribute("aria-label", label);
  input.onfocus = () => { focus?.(); input.value = input.value.replace(/[^0-9.-]/g, ""); input.select(); };
  input.onchange = () => { const v = parseFloat(input.value); if (Number.isFinite(v)) { pause(); set(v); draw(); } moved_(); };
  return {input, el:h("label", {}, input, h("small", {textContent:label})), show:v => input.value = v.toFixed(1) + unit};
}
// A wide ruler: dragging left raises the value, as the other rulers do.
function bigRuler(label, get, set, cls = ""){
  const strip = h("div", {className:"strip big_ " + cls});
  strip.setAttribute("role", "slider"); strip.setAttribute("aria-label", label);
  let from = null, offset = 0;
  strip.onpointerdown = e => { pause(); strip.setPointerCapture(e.pointerId); from = {x:e.clientX, v:get(), moved:false}; };
  strip.onpointermove = e => {
    if (!from || (!from.moved && Math.abs(e.clientX - from.x) < 3)) return;
    from.moved = true; set(from.v.value - (e.clientX - from.x) * from.v.step); draw();
    strip.style.backgroundPositionX = `calc(50% + ${offset + e.clientX - from.x}px)`;
  };
  strip.onpointerup = strip.onpointercancel = e => { const m = from?.moved; if (m) offset += e.clientX - from.x; from = null; if (m) moved_(); };
  return strip;
}
function transformView(box_, L){
  const t = local(L), list = group(L), on = list.some(p => keyAt(p, t));
  const own = GROUPS[moveTab];
  const keyframe = () => {
    if (on) group(L).forEach(p => { const k = keyAt(p, t); if (k) { p.v = k.v; p.k.splice(p.k.indexOf(k), 1); } });
    else own.forEach(n => addKey(L[n], t, value(L[n], t)));
  };
  const reset = names => act(() => names.forEach(n => { L[n].k = []; L[n].v = TRANSFORM[n][3]; }));
  const left = h("div", {className:"side"},
    iconButton("back", "Close panel", () => open_("")),
    iconButton("key", "Keyframe", act(keyframe), {className:on ? "on" : ""}),
    iconButton("curve", "Curve", () => { curveOpen = true; renderDock(); }, {disabled:!list.some(p => p.k.length > 1)}),
    iconButton("more", "Transform menu", () => popup(box_, [
      ["Reset " + moveTab, reset(moveTab === "Scale" ? ["sx","sy","scale"] : own)],
      ["Reset Transform", reset(Object.keys(TRANSFORM).filter(n => n !== "opacity"))]])));
  const middle = h("div", {className:"transform", id:"dockBody"});
  const right = h("div", {className:"side modeSide"}, ...MODES.filter(([mode]) => mode !== "3D" || L.type !== "camera").map(([mode, name]) =>
    iconButton(name, mode, () => { moveTab = mode; renderDock(); }, {className:moveTab === mode ? "on" : ""})));
  box_.append(left, middle, right);

  if (moveTab === "Position") {
    const get = n => value(L[n], local(L)), boxes = {};
    for (const [n, label] of [["x","X"], ["y","Y"]]) boxes[n] = valueBox(label, get(n), "", true, v => setTransform(L, n, v));
    const pad = h("div", {className:"pad", textContent:"Drag here to move"});
    let from = null;
    pad.onpointerdown = e => { pause(); pad.setPointerCapture(e.pointerId); from = {x:e.clientX, y:e.clientY, px:get("x"), py:get("y"), moved:false}; };
    pad.onpointermove = e => {
      if (!from) return;
      from.moved = true; setTransform(L, "x", from.px + (e.clientX - from.x) * 2); setTransform(L, "y", from.py + (e.clientY - from.y) * 2);
      boxes.x.show(get("x")); boxes.y.show(get("y")); draw();
    };
    pad.onpointerup = pad.onpointercancel = () => { const m = from?.moved; from = null; if (m) moved_(); };
    middle.append(h("div", {className:"values"}, boxes.x.el, boxes.y.el), pad,
      button("Center", act(() => { setTransform(L, "x", 0); setTransform(L, "y", 0); }), {className:"center"}));
  }
  if (moveTab === "Rotation") {
    const reading = valueBox("Rotation", value(L.rot, t), "°", true, v => setTransform(L, "rot", v));
    const knob = h("i"), dial = h("div", {className:"dial"}, reading.input, knob);
    dial.setAttribute("role", "slider"); dial.setAttribute("aria-label", "Rotation dial");
    const place = v => { knob.style.transform = `rotate(${v}deg) translateX(var(--r))`; reading.show(v); };
    let from = null;
    const angle = e => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    dial.onpointerdown = e => { if (e.target === reading.input) return; pause(); dial.setPointerCapture(e.pointerId); from = {a:angle(e), v:value(L.rot, local(L)), moved:false}; };
    dial.onpointermove = e => {
      if (!from) return;
      const a = angle(e), d = ((a - from.a) % 360 + 540) % 360 - 180;
      if (!d) return;
      from.a = a; from.v = clamp(from.v + d, -720, 720); from.moved = true;
      setTransform(L, "rot", Math.round(from.v)); place(Math.round(from.v)); draw();
    };
    dial.onpointerup = dial.onpointercancel = () => { const m = from?.moved; from = null; if (m) moved_(); };
    place(value(L.rot, t));
    middle.append(dial);
  }
  if (moveTab === "Scale") {
    const boxes = {};
    const showAll = () => { boxes.sx.show(sizeOf(L, "sx")); boxes.sy.show(sizeOf(L, "sy")); };
    for (const [n, label] of [["sx","Width"], ["sy","Height"]]) boxes[n] = valueBox(label, sizeOf(L, n), "", linkSize || sizeAxis === n, v => setSize(L, n, v),
      () => { sizeAxis = n; if (!linkSize) for (const m in boxes) boxes[m].input.classList.toggle("on", m === n); });
    const link = iconButton(linkSize ? "link" : "unlink", "Keep proportions", () => { linkSize = !linkSize; renderDock(); }, {className:"linkButton" + (linkSize ? " on" : "")});
    middle.append(h("div", {className:"values"}, boxes.sx.el, link, boxes.sy.el),
      bigRuler("Size", () => ({value:sizeOf(L, sizeAxis), step:1}), v => { setSize(L, sizeAxis, v); showAll(); }, "tall"));
  }
  if (moveTab === "Skew") {
    const boxes = {}, rulers = [];
    for (const [n, label] of [["skx","X SKEW"], ["sky","Y SKEW"]]) {
      boxes[n] = valueBox(label, value(L[n], t), "°", n === "skx", v => setTransform(L, n, v));
      rulers.push(bigRuler(label, () => ({value:value(L[n], local(L)), step:.4}), v => { setTransform(L, n, v); boxes[n].show(value(L[n], local(L))); }, n === "sky" ? "white" : ""));
    }
    middle.append(h("div", {className:"values"}, boxes.skx.el, boxes.sky.el), ...rulers);
  }
  if (moveTab === "3D") {
    const boxes = {}, rulers = [];
    for (const [n, label, unit, step] of [["z","Depth","",3], ["rx","X Rotate","°",.6], ["ry","Y Rotate","°",.6]]) {
      boxes[n] = valueBox(label, value(L[n], t), unit, n === "z", v => setTransform(L, n, v));
      rulers.push(bigRuler(label, () => ({value:value(L[n], local(L)), step}), v => { setTransform(L, n, clamp(v, TRANSFORM[n][1], TRANSFORM[n][2])); boxes[n].show(value(L[n], local(L))); }, n === "z" ? "" : "white"));
    }
    middle.append(h("div", {className:"values three"}, boxes.z.el, boxes.rx.el, boxes.ry.el), ...rulers);
  }
}
const chips = (parent, list) => parent.append(h("div", {className:"chips"}, ...list));

/* ---------- colour ---------- */
const SWATCHES = ["#ff4242","#f7b23f","#fdea5f","#1ed91e","#14e3e3","#3b48f5","#de3fd8","#ffffff","#bfbfbf","#878787","#424242","#000000","#5ab7da","#94ca98","#220a22","#0000ff","#00ff00","#f2c76e"];
const PALETTES = {"Royal wedding":["#2a0f1d","#6e2440","#f2c76e","#fff6ea","#c2367a"], "Mehndi":["#0d3b2e","#8a6a00","#ffe08a","#e8590c","#5c940d"],
  "Birthday":["#10204f","#4b2a8c","#ffd23f","#ff5c8a","#3ee0c5"], "Eid":["#06283d","#0b6e4f","#d4af37","#f8f1de","#47b5ff"], "Soft pastel":["#ffd6e0","#c7ceea","#b5ead7","#ffdac1","#e2f0cb"]};
let picking = false;
const saved = (() => { try { return JSON.parse(localStorage.getItem("mrm.swatches") || "[]").filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 10); } catch (e) { return []; } })();
// An animated colour records a keyframe at the playhead instead of changing everywhere.
function setColor(L, c){
  c = c.toLowerCase();
  if (L.colorKeys.k.length) addKey(L.colorKeys, local(L), c); else L.color = c;
}
const applyColor = c => { const L = layer(); if (L) act(() => setColor(L, c))(); };

function solidPicker(el, L){
  const now = colorAt(L, L.start + local(L));
  const bright = [1, 3, 5].reduce((sum, i, n) => sum + parseInt(now.slice(i, i + 2), 16) * [.3, .6, .1][n], 0) > 140;
  const head = h("div", {className:"hex"},
    button(`${now.toUpperCase()} (${Math.round(L.alpha * 100)}%)`, () => colorSheet("Color", now, v => setColor(L, v))),
    iconButton("plus", "Save this color", () => {
      if (!saved.includes(now)) { saved.unshift(now); saved.length = Math.min(saved.length, 10); try { localStorage.setItem("mrm.swatches", JSON.stringify(saved)); } catch (e) {} }
      renderDock();
    }));
  head.style.background = now; head.style.color = bright ? "#111" : "#fff";
  const grid = h("div", {className:"swatches"}, ...[...SWATCHES, ...saved].map(c => {
    const b = button("", () => applyColor(c), {title:c}); b.style.background = c; return b;
  }));
  const tools = h("div", {className:"colorTools"},
    iconButton("dropper", "Pick from preview", () => { picking = !picking; status(picking ? "Tap a color on the preview." : ""); renderDock(); }, {className:picking ? "on" : ""}),
    iconButton("picker", "Custom color", () => colorSheet("Color", now, v => setColor(L, v))),
    iconButton("palette", "Palettes", paletteSheet));
  el.append(h("div", {className:"solid"}, h("div", {className:"swatchBox"}, head, grid), tools));
  const t = local(L);
  if (L.colorKeys.k.length) el.append(h("small", {textContent:`Color is animated · ${L.colorKeys.k.length} keyframes${keyAt(L.colorKeys, t) ? " · on a keyframe" : ""}`}));
}
function paletteSheet(){
  const box_ = h("div", {}, h("h3", {textContent:"Palettes"}));
  for (const [name, list] of Object.entries(PALETTES)) box_.append(h("p", {textContent:name}), h("div", {className:"chips"}, ...list.map(c => {
    const b = button("", () => { closeSheet(); applyColor(c); }, {title:c}); b.style.cssText = `background:${c};width:44px;height:44px;border:1px solid #0003`; return b;
  })));
  sheet(box_);
}
function hsvToHex(hh, s, v){
  return "#" + [5, 3, 1].map(n => { const k = (n + hh / 60) % 6; return Math.round(255 * (v - v * s * clamp(Math.min(k, 4 - k), 0, 1))).toString(16).padStart(2, "0"); }).join("");
}
function hexToHsv(hex){
  const [r, g_, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g_, b), d = v - Math.min(r, g_, b);
  const hh = !d ? 0 : v === r ? ((g_ - b) / d + 6) % 6 : v === g_ ? (b - r) / d + 2 : (r - g_) / d + 4;
  return [hh * 60, v ? d / v : 0, v];
}
// Hue, saturation, brightness, opacity and a hex box.
function colorSheet(title, start, set, plain){
  const L = layer(); if (!L) return;
  pause();
  let [hh, s, v] = hexToHsv(start);
  const preview = h("div", {className:"bigSwatch"}), hex = h("input", {maxLength:7, value:start});
  const update = c => { set(c); preview.style.background = c; hex.value = c.toUpperCase(); draw(); };
  const range = (label, max, val, fn, parent) => field(parent, label, h("input", {type:"range", min:0, max, step:1, value:val, oninput:e => fn(+e.target.value), onchange:commit}));
  const form = h("div", {}, h("h3", {textContent:title}), preview);
  preview.style.background = start;
  range("Hue", 360, hh, x => { hh = x; update(hsvToHex(hh, s, v)); }, form);
  range("Saturation", 100, s * 100, x => { s = x / 100; update(hsvToHex(hh, s, v)); }, form);
  range("Brightness", 100, v * 100, x => { v = x / 100; update(hsvToHex(hh, s, v)); }, form);
  if (!plain) range("Opacity", 100, L.alpha * 100, x => { L.alpha = x / 100; draw(); }, form);
  hex.onchange = () => { const c = "#" + hex.value.replace("#", ""); if (/^#[0-9a-f]{6}$/i.test(c)) { [hh, s, v] = hexToHsv(c); update(c.toLowerCase()); commit(); } else hex.value = start; };
  field(form, "Hex", hex);
  form.append(button("Done", () => { closeSheet(); commit(); refresh(); }, {className:"big"}));
  sheet(form);
}
$("fillInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || !layer()) return;
  try { const {id} = await importImage(f); act(() => { layer().media = id; layer().fill = "media"; })(); }
  catch (err) { status("Could not read that image."); }
};

/* ---------- gradient handles on the preview ---------- */
const gradientShown = () => { const L = layer(); return L && dock === "Color & Fill" && L.fill === "gradient" && (L.type !== "image" || L.tinted) ? L : null; };
function handlePoints(L){
  const M = layerMatrix(pose(L, T)), [w, hh] = box(L);
  return [["gx1","gy1"], ["gx2","gy2"]].map(([kx, ky]) => onPicture(M, L[kx] * w, L[ky] * hh));
}
function moveHandle(L, n, [px, py]){
  const M = layerMatrix(pose(L, T)).inverse(), [w, hh] = box(L), [x, y] = onPicture(M, px, py);
  if (!Number.isFinite(x + y)) return;
  L["gx" + n] = +clamp(x / (w || 1), -1.5, 1.5).toFixed(3);
  L["gy" + n] = +clamp(y / (hh || 1), -1.5, 1.5).toFixed(3);
}
// The route a layer with position keyframes takes.
function drawPath(){
  const L = layer(); if (!L || L.type === "camera" || dock !== "Move & Transform") return;
  const times = [...L.x.k, ...L.y.k].map(k => k.t);
  if (times.length < 2) return;
  const g = overlay(), a = Math.min(...times), b = Math.max(...times);
  g.strokeStyle = "#111"; g.lineWidth = 3; g.beginPath();
  for (let n = 0; n <= 120; n++) { const t = a + (b - a) * n / 120; g.lineTo(value(L.x, t), value(L.y, t)); }
  g.stroke(); g.fillStyle = "#111";
  for (const t of times) { g.beginPath(); g.arc(value(L.x, t), value(L.y, t), 5, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
function drawHandles(){
  drawPoints();
  drawPath();
  const L = gradientShown(); if (!L) return;
  const g = overlay(), [a, b] = handlePoints(L);
  g.strokeStyle = "#ffffff"; g.lineWidth = 4; g.shadowColor = "#000"; g.shadowBlur = 6;
  g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
  [[a, L.color], [b, L.color2]].forEach(([p, c]) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], 18, 0, Math.PI * 2); g.fill(); g.stroke(); });
  g.restore();
}
function pickColor(e){
  const c = document.createElement("canvas"); render(c, P, assets, T);
  const r = card.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width * c.width, 0, c.width - 1), y = clamp((e.clientY - r.top) / r.height * c.height, 0, c.height - 1);
  const d = c.getContext("2d").getImageData(x, y, 1, 1).data;
  picking = false;
  applyColor("#" + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, "0")).join(""));
}

function setSpeed(L, v){
  // the same part of the video stays in the clip, so a faster clip is shorter
  const source = sourceAt(L, L.end - L.start) - L.trimIn;
  L.ramp = prop(1);
  L.speed = clamp(+v.toFixed(2), .1, 4);
  L.end = +clamp(L.start + source / L.speed, L.start + .1, P.duration).toFixed(2);
}
const SPEEDS = [.25, .5, 1, 1.5, 2, 4];
// speed at points along the clip
const RAMPS = {"Speed up":[[0,.5],[1,2]], "Slow down":[[0,2],[1,.5]], "Slow middle":[[0,1.8],[.35,.4],[.65,.4],[1,1.8]], "Fast middle":[[0,.6],[.35,2.5],[.65,2.5],[1,.6]]};
function speedCurve(L, points){
  L.ramp = prop(1);
  for (const [at, v] of points || []) addKey(L.ramp, at * (L.end - L.start), v);
}
const panels = {
  "Video"(el, L){
    el.append(h("div", {className:"pick"}, h("small", {textContent:"Speed"}), ...SPEEDS.map(v => button(v + "×", act(() => setSpeed(L, v)), {className:!L.ramp.k.length && L.speed === v ? "on" : ""}))));
    el.append(h("div", {className:"pick"}, h("small", {textContent:"Speed curve"}), button("Off", act(() => speedCurve(L)), {className:L.ramp.k.length ? "" : "on"}),
      ...Object.entries(RAMPS).map(([name, points]) => button(name, act(() => speedCurve(L, points))))));
    if (L.ramp.k.length) animated(el, L, "Speed now", L.ramp, .1, 4, 1);
    else {
      slider(el, "Speed", L.speed, .1, 4, v => setSpeed(L, v));
      el.append(button("◆ Speed keyframe", act(() => addKey(L.ramp, local(L), L.speed)), {className:"addfx"}));
    }
    slider(el, "Volume", Math.round(L.vol * 100), 0, 100, v => L.vol = v / 100);
    slider(el, "Start in video", L.trimIn, 0, Math.max(.1, Math.min(600, L.srcLen)), v => L.trimIn = v);
    el.append(h("small", {textContent:`The video is ${L.srcLen.toFixed(1)} s long.`}));
  },
  "Edit"(el, L){
    if (L.type === "text") {
      textPanel(el, L);
    } else {
      if (L.type === "shape" && L.shape !== "path") choose(el, "Shape", [...SHAPES, ...OPEN_SHAPES, ...Object.keys(ELEMENTS)], L.shape, v => act(() => L.shape = v)());
      if (L.type === "shape" && !ELEMENTS[L.shape]) el.append(button("Edit Points", () => editPoints(L), {className:"addfx"}));
      slider(el, "Width", L.w, 4, 1440, v => L.w = v);
      slider(el, "Height", L.h, 4, 1440, v => L.h = v);
    }
  },
  "Color & Fill"(el, L){
    const isImage = L.type === "image";
    const mode = isImage && !L.tinted ? "media" : L.fill;
    const setMode = m => act(() => {
      if (isImage) { L.tinted = m !== "media"; L.fill = m === "media" ? "solid" : m; }
      else L.fill = m;
      active = ""; curveOpen = false; picking = false;
    });
    el.append(h("div", {className:"modes"}, ...[["none","noFill","No fill"], ["solid","fill","Solid color"], ["gradient","gradient","Gradient"], ["media","mediaFill","Media"]]
      .filter(([m]) => !(m === "none" && ELEMENTS[L.shape]))
      .map(([m, name, label]) => iconButton(name, label, setMode(m), {className:mode === m ? "on" : ""}))));
    if (mode === "solid") solidPicker(el, L);
    if (mode === "gradient") {
      el.append(h("div", {className:"modes small"}, ...["linear","radial","sweep"].map(t =>
        iconButton(t, t + " gradient", act(() => L.gtype = t), {className:L.gtype === t ? "on" : ""}))));
      const stop = (key, label) => {
        const b = button("", () => colorSheet(label, L[key], v => L[key] = v), {title:label, className:"stop"});
        b.style.background = L[key]; return b;
      };
      const bar = h("div", {className:"gradbar"}); bar.style.background = `linear-gradient(90deg,${[{p:0, c:L.color}, ...L.mids, {p:1, c:L.color2}].map(s => s.c + " " + s.p * 100 + "%")})`;
      el.append(h("div", {className:"stops"}, stop("color", "Start color"), bar, stop("color2", "End color")),
        h("small", {textContent:"Drag the two round handles on the preview."}));
      L.mids.forEach((m, i) => {
        const b = button("", () => colorSheet("Middle color", L.mids[i].c, v => L.mids[i].c = v), {title:"Middle color " + (i + 1), className:"stop"});
        b.style.background = m.c;
        const place = h("input", {type:"range", min:1, max:99, value:Math.round(m.p * 100), title:"Position of color " + (i + 1),
          oninput:e => { L.mids[i].p = e.target.value / 100; draw(); }, onchange:() => act(() => L.mids.sort((a, b) => a.p - b.p))()});
        el.append(h("div", {className:"midrow"}, b, place, iconButton("trash", "Remove color " + (i + 1), act(() => L.mids.splice(i, 1)))));
      });
      el.append(button("＋ Add color", act(() => {
        const at = [0, ...L.mids.map(m => m.p), 1];
        let gap = 0;
        for (let i = 1; i < at.length - 1; i++) if (at[i + 1] - at[i] > at[gap + 1] - at[gap]) gap = i;
        L.mids.push({p:+((at[gap] + at[gap + 1]) / 2).toFixed(2), c:"#ffffff"});
        L.mids.sort((a, b) => a.p - b.p);
      }), {className:"addfx", disabled:L.mids.length >= 4}));
    }
    if (mode === "media") {
      if (isImage) el.append(h("p", {textContent:"Showing the original picture."}));
      else el.append(button(L.media ? "Change media" : "Select media", () => $("fillInput").click(), {className:"addfx"}));
    }
  },
  "Border & Shadow"(el, L){
    const element = !!ELEMENTS[L.shape] || L.type === "group";
    if (element) borderTab = "Shadow";
    el.append(h("div", {className:"modes"}, ...["Stroke","Shadow"].map(n => button(n, () => { borderTab = n; renderDock(); }, {className:borderTab === n ? "on" : "", disabled:element && n === "Stroke"}))));
    const stroke = borderTab === "Stroke", on = stroke ? L.stroke > 0 : L.shadowOn;
    const swatch = h("button", {type:"button", className:"chip", title:stroke ? "Stroke color" : "Shadow color", onclick:() => colorSheet(stroke ? "Stroke color" : "Shadow color", stroke ? L.strokeColor : L.shadowColor, v => L[stroke ? "strokeColor" : "shadowColor"] = v, true)});
    swatch.style.background = stroke ? L.strokeColor : L.shadowColor;
    el.append(h("div", {className:"switchRow"}, swatch, h("b", {textContent:borderTab}),
      h("button", {type:"button", title:borderTab + " on or off", className:"switch" + (on ? " on" : ""), onclick:act(() => { if (stroke) L.stroke = on ? 0 : 8; else L.shadowOn = !on; })})));
    if (!on) return;
    const pick = (label, list, key, show = v => v) => el.append(h("div", {className:"pick"}, h("small", {textContent:label}),
      ...list.map(v => button(show(v), act(() => L[key] = v), {className:L[key] === v ? "on" : "", title:label + " " + v}))));
    if (stroke) {
      slider(el, "Size", L.stroke, 1, 40, v => L.stroke = v);
      pick("Line", DASHES, "dash");
      if (!isOpen(L)) pick("Position", ALIGN_STROKE, "strokeAlign");
      if (L.type === "shape") { pick("Ends", CAPS, "cap"); pick("Corners", JOINS, "join"); }
      if (isOpen(L)) {
        const mark = {none:"—", arrow:"➤", circle:"●", square:"■", diamond:"◆"};
        pick("Start", HEADS, "startHead", v => mark[v]); pick("End", HEADS, "endHead", v => mark[v]);
      }
    } else {
      slider(el, "Blur", L.shadow, 0, 60, v => L.shadow = v);
      slider(el, "Alpha", Math.round(L.shadowAlpha * 100), 0, 100, v => L.shadowAlpha = v / 100);
      slider(el, "Move X", L.shx, -200, 200, v => L.shx = v);
      slider(el, "Move Y", L.shy, -200, 200, v => L.shy = v);
    }
  },
  "Blending & Opacity"(el, L){
    animated(el, L, "Opacity", L.opacity, 0, 1, 1);
    choose(el, "Blend", BLENDS, L.blend, v => act(() => L.blend = v)());
    el.append(h("div", {className:"pick"}, h("small", {textContent:"Mask"}), ...[["none","Off"], ["clip","Clip below"], ["cut","Cut out"]]
      .map(([v, label]) => button(label, act(() => L.mask = v), {className:L.mask === v ? "on" : ""}))),
      h("small", {textContent:L.mask === "none" ? "A mask uses this layer's shape on the layers below it."
        : L.mask === "clip" ? "Layers below show only inside this layer." : "This layer makes a hole in the layers below."}));
  },
  "Presets"(el, L){
    el.append(h("p", {textContent:"A preset adds keyframes that you can edit afterwards."}));
    chips(el, PRESETS.filter(n => n !== "Typewriter" || L.type === "text").map(n => button(n, act(() => { applyPreset(L, n); T = L.start; }))));
  },
  "Effects"(el, L){
    el.append(button("＋ Add Effect", () => effectBrowser(L), {className:"addfx"}));
    L.fx.forEach((f, i) => {
      const def = EFFECTS[f.type], cardEl = h("div", {className:"fxcard"});
      el.append(cardEl);
      cardEl.append(h("div", {className:"fxhead"}, button((i === fxIndex ? "▼  " : "▶  ") + def.name, () => { fxIndex = i === fxIndex ? -1 : i; active = ""; curveOpen = false; renderDock(); }),
        iconButton("trash", "Remove " + def.name, act(() => { L.fx.splice(i, 1); fxIndex = 0; active = ""; }))));
      if (i !== fxIndex) return;
      for (const [n, [min, max, d]] of Object.entries(def.p)) animated(cardEl, L, n[0].toUpperCase() + n.slice(1), f.p[n], min, max, d);
      if (f.type === "draw") chips(cardEl, DRAW_PRESETS.map(n => button(n, act(() => { drawPreset(L, f, n); T = L.start; }))));
      if (f.type === "chroma") colorField(cardEl, "Key color", f.color, v => f.color = v);
    });
  }
};
const DRAW_PRESETS = ["Draw gradually", "Erase gradually", "Draw then erase"];
function drawPreset(L, fx, name){
  const len = L.end - L.start, d = Math.min(2, len);
  fx.p.start.k = []; fx.p.end.k = []; fx.p.start.v = 0; fx.p.end.v = 100;
  const move = (p, a, b) => { addKey(p, a, 0, CURVES.Linear); addKey(p, b, 100); };
  if (name === "Draw gradually") move(fx.p.end, 0, d);
  if (name === "Erase gradually") move(fx.p.start, 0, d);
  if (name === "Draw then erase") { move(fx.p.end, 0, Math.min(2, len / 2)); move(fx.p.start, Math.max(len / 2, len - 2), len); }
}
const CATEGORY_COLORS = {Drawing:"#0f766e", Reveal:"#b45309", Blur:"#3b5bdb", Light:"#e8a317", Color:"#c2367a", Move:"#1c8c6b", Distortion:"#7b52c9", "3D":"#4a5568", Repeat:"#8f3f97", Text:"#2b7fb8"};
function effectThumb(type){
  const sample = newProject({ratio:"1:1", bg:"solid", bg1:"#20243a"}), def = EFFECTS[type];
  const L = def.only === "text" ? newLayer("text", {text:"Abc", size:260, bold:true}) : newLayer("shape", {shape:"heart", w:420, h:420, color:"#d4f53c", color2:"#ff5c8a", fill:"gradient"});
  const fx = newEffect(type);
  if (type === "progress") fx.p.end.v = 66;
  if (type === "draw") { fx.p.end.v = 70; L.fill = "none"; L.stroke = 34; L.strokeColor = "#d4f53c"; }
  if (fx.p.progress) fx.p.progress.v = 62;
  if (type === "shine") fx.p.speed.v = 3.9;
  if (type === "chroma") { L.fill = "solid"; L.stroke = 30; }
  else L.fx.push(fx);
  sample.layers.push(L);
  const full = document.createElement("canvas"), small = h("canvas", {width:120, height:120});
  render(full, sample, {}, .13);
  small.getContext("2d").drawImage(full, 0, 0, 120, 120);
  return small;
}
function effectBrowser(L){
  pause();
  const list = Object.entries(EFFECTS).filter(([type, d]) => L.type === "camera" ? MOVEMENT.includes(type) : !d.only || [].concat(d.only).includes(L.type) && !ELEMENTS[L.shape]);
  let category = "";
  const results = h("div"), search = h("input", {type:"search", placeholder:"Search effects", className:"search", oninput:() => show_()});
  const close = () => { $("sheet").classList.remove("full"); closeSheet(); };
  const addFx = type => () => {
    close();
    if (L.fx.length >= 12) return status("A layer can have 12 effects.");
    act(() => {
      const fx = newEffect(type);
      if (type === "progress") { addKey(fx.p.end, 0, 0, CURVES.Linear); addKey(fx.p.end, Math.min(2, L.end - L.start), 100); }
      if (type === "draw") { drawPreset(L, fx, "Draw gradually"); if (!L.stroke) L.stroke = 8; }
      if (fx.p.progress) { addKey(fx.p.progress, 0, 0, CURVES.Linear); addKey(fx.p.progress, Math.min(1.5, L.end - L.start), 100); }
      if (type === "flow") { if (L.fill !== "gradient") L.fill = "gradient"; if (L.type === "image") L.tinted = true; }
      fxIndex = L.fx.push(fx) - 1; active = "";
    })();
  };
  const show_ = () => {
    const q = search.value.trim().toLowerCase();
    const found = list.filter(([, d]) => q ? d.name.toLowerCase().includes(q) : !category || d.cat === category);
    const grid = h("div", {className:"fxgrid"}, ...found.map(([type, d]) => h("button", {type:"button", onclick:addFx(type)}, effectThumb(type), h("span", {textContent:d.name}))));
    const tiles = h("div", {className:"cats"}, ...[...new Set(list.map(([, d]) => d.cat))].map(c => {
      const b = button(c, () => { category = category === c ? "" : c; search.value = ""; show_(); }, {className:category === c ? "on" : ""});
      b.style.background = CATEGORY_COLORS[c]; return b;
    }));
    results.replaceChildren(grid, ...(q ? [] : [tiles]));
  };
  sheet(h("div", {className:"browserHead"}, iconButton("close", "Close", close), h("b", {textContent:"Effect Browser"}), h("span")), search, results);
  $("sheet").classList.add("full");
  show_();
}

/* ---------- add menu ---------- */
function addCamera(){
  const found = cameraOf(P, T);
  if (found) return select(found.id);
  if (P.layers.length >= 100) return status("A project can have 100 layers.");
  pause();
  const count = P.layers.filter(l => l.type === "camera").length;
  const L = newLayer("camera", {name:"Camera " + (count + 1), start:count ? +Math.min(T, P.duration - .5).toFixed(2) : 0, end:P.duration});
  P.layers.push(L); commit(); select(L.id);
}
function add(type, extra){
  pause();
  const start = +Math.min(T, P.duration - .5).toFixed(2);
  const L = newLayer(type, {start:Math.max(0, start), end:P.duration, ...extra});
  P.layers.push(L); commit(); select(L.id);
}
const ELEMENT_TABS = [...new Set(Object.values(ELEMENTS).map(e => e.cat))];
const thumbs = {};
function elementThumb(id){
  if (!thumbs[id]) {
    const e = ELEMENTS[id], c = h("canvas", {width:96, height:96}), g = c.getContext("2d"), k = 84 / Math.max(e.w, e.h);
    g.translate(48, 48); g.scale(k, k); g.fillStyle = g.strokeStyle = e.color; g.lineJoin = g.lineCap = "round";
    e.draw(g, e.w, e.h); thumbs[id] = c;
  }
  return thumbs[id];
}
let phraseGroup = "Bismillah";
const TAB_ICONS = {Shape:"shapes", Media:"media", Audio:"audio", Borders:"frame", Badges:"badge", Ribbons:"ribbon", Dividers:"divider",
  "Leaves & Flowers":"leaf", Love:"heart", Moments:"moment", Splatter:"splat", Icons:"info", Template:"template", Text:"text", Calligraphy:"pen"};
function addPanel(parent){
  const pick = name => {
    const b = h("button", {type:"button", title:name, className:tab === name ? "on" : "", onclick:() => { tab = name; renderDock(); }});
    b.innerHTML = icon(TAB_ICONS[name]); b.append(h("span", {textContent:name}));
    return b;
  };
  const scroll = $("addTabs")?.scrollLeft || 0;
  const make = (name, label, fn) => { const b = h("button", {type:"button", title:label, onclick:fn}); b.innerHTML = icon(name); b.append(h("span", {textContent:label})); return b; };
  const tabs = h("div", {className:"tabs", id:"addTabs"}, ...["Shape","Media","Audio", ...ELEMENT_TABS, "Template"].map(pick));
  const grid = h("div", {className:"grid", id:"addGrid"});
  const close = iconButton("close", "Close", () => open_(""));
  parent.append(h("div", {className:"addMain"}, tabs, grid), h("div", {className:"addSide"}, make("pen", "Freehand", () => newDrawing(true)), make("curve", "Vector", () => newDrawing(false)), ...(path.length ? [] : [make("move", "Camera", addCamera)]), pick("Calligraphy"), pick("Text"), close));
  tabs.scrollLeft = scroll;
  if (tab === "Shape") for (const shape of OPEN_SHAPES) {
    const c = h("canvas", {width:88, height:88}), g = c.getContext("2d");
    g.translate(44, 44); g.strokeStyle = "#c3c5d0"; g.lineWidth = 6; g.lineCap = g.lineJoin = "round"; shapePath(g, shape, 68, 44); g.stroke();
    grid.append(h("button", {title:shape, onclick:() => add("shape", {shape, name:shape, fill:"none", stroke:12, strokeColor:"#d4f53c", w:420, h:shape === "straight" ? 40 : 200})}, c));
  }
  if (tab === "Shape") for (const shape of SHAPES) {
    const c = h("canvas", {width:88, height:88}), g = c.getContext("2d");
    g.translate(44, 44); g.fillStyle = "#c3c5d0"; shapePath(g, shape, 72, 72); g.fill();
    grid.append(h("button", {title:shape, onclick:() => add("shape", {shape, name:shape, color:"#d4f53c"})}, c));
  }
  if (ELEMENT_TABS.includes(tab)) for (const [id, e] of Object.entries(ELEMENTS)) if (e.cat === tab) {
    const [W, H] = stageSize(P), k = Math.min(1, W * .92 / e.w, H * .92 / e.h);
    grid.append(h("button", {title:id, onclick:() => add("shape", {shape:id, name:id, color:e.color, w:Math.round(e.w * k), h:Math.round(e.h * k)})}, elementThumb(id)));
  }
  if (tab === "Calligraphy") {
    grid.className = "phrases";
    grid.append(h("div", {className:"chips"}, ...Object.keys(PHRASES).map(n => button(n, () => { phraseGroup = n; renderDock(); }, {className:phraseGroup === n ? "on" : ""}))));
    const [font, list] = PHRASES[phraseGroup];
    for (const text of list) grid.append(button(text, () => add("text", {name:phraseGroup, text, font, size:64, color:"#f2c76e"}), {className:"phrase " + font, dir:"rtl"}));
  }
  if (tab === "Media") grid.append(button("Choose photo or PNG", () => $("imageInput").click()), button("Photo slideshow", slideSheet, {id:"slideshow"}), button("Choose video", () => $("videoInput").click()), button("QR code: location or link", qrSheet));
  if (tab === "Audio") grid.append(button("Choose music", () => $("musicInput").click()),
    ...Object.entries(TUNES).map(([key, t]) => button("♪ " + t.name, () => addTune(key), {className:"tune"})));
  if (tab === "Text") grid.append(button("Countdown", countdownSheet, {id:"countdownButton"}));
  if (tab === "Text") for (const [label, extra] of [["Heading",{size:80,bold:true}], ["Body",{size:36}], ["Script",{size:64,font:"cursive"}], ["Urdu",{size:56,font:"nastaliq",text:"اپنا متن لکھیں"}], ["Arabic",{size:56,font:"naskh",text:"اكتب النص هنا"}]])
    grid.append(button(label, () => { add("text", {name:label, ...extra}); editWords(); }));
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
// Where a touch falls in the coordinates of a layer, which the camera may or may not be moving.
function point(e, L = layer()){
  const r = card.getBoundingClientRect(), [W, H] = stageSize(P);
  const q = [(e.clientX - r.left) / r.width * W - W / 2, (e.clientY - r.top) / r.height * H - H / 2];
  const world = onPicture(aim(P, T, L).inverse(), ...q);
  return world.every(Number.isFinite) ? world : q;
}
// The preview's drawing context, set up to draw where the layers are.
function overlay(){
  const g = card.getContext("2d"), k = P.res / 720, M = aim(P, T, layer());
  g.save(); g.setTransform(k, 0, 0, k, card.width / 2, card.height / 2); g.transform(M.a, M.b, M.c, M.d, M.e, M.f);
  return g;
}
function hit(e){
  return [...P.layers].reverse().find(L => {
    if (L.type === "camera" || L.hidden || T < L.start || T > L.end) return false;
    const [px, py] = point(e, L);
    const m = pose(L, T), [w, hh] = box(L), [x, y] = onPicture(layerMatrix(m).inverse(), px, py);
    if (!(Math.abs(x) <= w / 2 && Math.abs(y) <= hh / 2)) return false;
    const edgeX = 30 / Math.abs(m.s * m.sx || 1), edgeY = 30 / Math.abs(m.s * m.sy || 1);
    return (L.fill !== "none" && !ELEMENTS[L.shape]?.hollow) || L.type !== "shape" || Math.abs(x) > w / 2 - edgeX || Math.abs(y) > hh / 2 - edgeY;
  });
}
function beginGesture(){
  const L = layer(); if (!L || !pointers.size) { gesture = null; return; }
  const [a, b] = [...pointers.values()], t = local(L);
  gesture = {L, a, b, x:value(L.x, t), y:value(L.y, t), s:value(L.scale, t), r:value(L.rot, t), moved:false};
}
// Properties of one pair are keyframed together.
function setTransform(L, n, v){
  const [, min, max] = TRANSFORM[n]; v = clamp(v, min, max);
  if (!L[n].k.length) return void (L[n].v = v);
  const t = local(L);
  for (const other of Object.values(GROUPS).find(g => g.includes(n)) || []) if (other !== n && !L[other].k.length) addKey(L[other], t, L[other].v);
  addKey(L[n], t, v);
}
card.onpointerdown = e => {
  pause(); card.setPointerCapture(e.pointerId);
  if (picking) return pickColor(e);
  let p = point(e);
  if (pen && dock === "Edit Points") return penDown(e, p);
  if (layer()?.type === "camera") return status("Move the camera with Move & Transform.");
  if (multi) {
    p = point(e, picked()[0]);
    const from = picked().map(L => ({L, x:value(L.x, local(L)), y:value(L.y, local(L))}));
    let moved = false;
    card.onpointermove = ev => {
      const q = point(ev, from[0]?.L), dx = q[0] - p[0], dy = q[1] - p[1];
      if (!moved && Math.hypot(dx, dy) < 8) return;
      moved = true;
      for (const one of from) { setTransform(one.L, "x", one.x + dx); setTransform(one.L, "y", one.y + dy); }
      snapDrag(from.map(one => one.L));
      draw(); drawGuides();
    };
    card.onpointerup = card.onpointercancel = ev => {
      card.onpointermove = drag_; card.onpointerup = card.onpointercancel = drop_;
      guides = [];
      if (moved) { commit(); timeline(); draw(); } else if (ev.type === "pointerup") { const L = hit(ev); if (L) toggle(L.id); }
    };
    return;
  }
  const G = gradientShown();
  if (G && !pointers.size) {
    const near = handlePoints(G).map(q => Math.hypot(q[0] - p[0], q[1] - p[1]));
    const n = near[0] < near[1] ? 0 : 1;
    if (near[n] < 60) {
      card.onpointermove = m => { moveHandle(G, n + 1, point(m)); draw(); };
      card.onpointerup = card.onpointercancel = () => { card.onpointermove = drag_; card.onpointerup = card.onpointercancel = drop_; commit(); };
      return;
    }
  }
  if (!pointers.size) {
    // a second quick tap on a text opens its words; the first tap may have moved the preview, so the place on the screen counts
    const now = Date.now(), held = layer();
    if (held?.type === "text" && tapped.id === held.id && now - tapped.at < 400 && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < 30) { tapped = {id:"", at:0};
      // open when the finger lifts: only then may the keyboard come up, and nothing takes the focus back
      e.preventDefault();
      card.onpointerup = card.onpointercancel = up => { card.onpointerup = card.onpointercancel = drop_; if (up.type === "pointerup") editWords(); };
      return;
    }
    const L = hit(e); if (L && L.id !== sel) select(L.id);
    tapped = {id:L?.id || "", at:now, x:e.clientX, y:e.clientY};
  }
  pointers.set(e.pointerId, point(e)); beginGesture();
};
/* ---------- guides: a dragged layer settles on the middle and edges of the card and of other layers ---------- */
let guides = [], guideLayer = null;
function snapDrag(layers){
  guideLayer = layers[0];
  const boxes = layers.map(boundsOf).filter(b => b.box);
  guides = [];
  if (!boxes.length) return;
  const [W, H] = stageSize(P), moving = new Set(layers.map(l => l.id));
  const spot = cameraOf(P, T), apart = linking(P, spot), alike = l => !apart || follows(l, spot) === follows(layers[0], spot);
  const others = P.layers.filter(l => !moving.has(l.id) && alike(l) && l.type !== "camera" && !l.hidden && T >= l.start && T <= l.end).map(l => boundsOf(l).box).filter(Boolean);
  for (const axis of [0, 1]) {
    const low = Math.min(...boxes.map(b => b.box[axis])), high = Math.max(...boxes.map(b => b.box[axis + 2])), half = [W, H][axis] / 2;
    const lines = [0, -half, half, ...others.flatMap(o => [(o[axis] + o[axis + 2]) / 2, o[axis], o[axis + 2]])];
    let best = null, near = 10;
    for (const line of lines) for (const own of [(low + high) / 2, low, high]) if (Math.abs(line - own) < near) { near = Math.abs(line - own); best = {line, by:line - own}; }
    if (!best) continue;
    boxes.forEach(b => { const L = b.L, n = "xy"[axis]; setTransform(L, n, value(L[n], local(L)) + best.by / b.depth); });
    guides.push({axis, at:best.line});
  }
}
function drawGuides(){
  if (!guides.length) return;
  const g = card.getContext("2d"), [W, H] = stageSize(P), k = P.res / 720, cam = aim(P, T, guideLayer);
  g.save(); g.setTransform(k, 0, 0, k, card.width / 2, card.height / 2); g.transform(cam.a, cam.b, cam.c, cam.d, cam.e, cam.f);
  g.strokeStyle = "#ff3fa4"; g.lineWidth = 3;
  for (const {axis, at} of guides) { g.beginPath(); if (axis === 0) { g.moveTo(at, -H / 2); g.lineTo(at, H / 2); } else { g.moveTo(-W / 2, at); g.lineTo(W / 2, at); } g.stroke(); }
  g.restore();
}
let tapped = {id:"", at:0};
const drag_ = card.onpointermove = e => {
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
    snapDrag([L]);
  }
  if (b) guides = [];
  draw(); drawGuides();
};
const drop_ = card.onpointerup = card.onpointercancel = e => {
  pointers.delete(e.pointerId); beginGesture();
  guides = [];
  if (!pointers.size) { commit(); timeline(); renderDock(); draw(); }
};

/* ---------- media ---------- */
const readFile = (file, how) => new Promise((ok, no) => {
  const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r[how](file);
});
// A typed address becomes a map search, so that scanning it shows the way.
const qrText = v => /^(https?:\/\/|www\.)/i.test(v) ? v : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(v);
function addQr(value){
  const picture = qrPicture(qrText(value));
  if (!picture) { status("That is too long for a QR code. Use a shorter link."); return false; }
  const id = uid(); assets[id] = picture.toDataURL("image/png");
  closeSheet(); add("image", {name:"QR code", keepColours:true, asset:id, w:220, h:220, start:0, y:prop(480)});
  return true;
}
function qrSheet(){
  const box_ = h("input", {type:"text", dir:"auto", maxLength:200, placeholder:"Venue address or a map link"});
  box_.setAttribute("aria-label", "Address or link");
  sheet(h("h3", {textContent:"QR code"}), h("small", {textContent:"Guests scan it with their camera. An address opens as a map search."}), box_,
    button("Add to card", () => { const v = box_.value.trim(); if (v) addQr(v); else status("Type an address or a link first."); }, {className:"big go"}),
    button("Cancel", closeSheet, {className:"big"}));
}
/* A new photo in the place of an old one: position, animation, effects and timing all stay. */
let replacing = null;
function replaceSheet(L){
  const video = L.type === "video";
  const pickIt = fill => { closeSheet(); replacing = {id:L.id, fill}; $(video ? "replaceVideoInput" : "replaceInput").click(); };
  sheet(h("h3", {textContent:video ? "Replace video" : "Replace photo"}), h("small", {textContent:"Its place, size, animation and timing stay as they are."}),
    button("Fill the same frame (you choose the part)", () => pickIt(true), {className:"big go"}),
    button(video ? "Show the whole video" : "Show the whole picture", () => pickIt(false), {className:"big"}),
    button("Cancel", closeSheet, {className:"big"}));
}
// Lets the user move and zoom a picture inside the frame it has to fill.
// done gets the chosen part as fractions of the picture.
function cropSheet(source, sw, sh, frame, done){
  const bw = Math.min(sw, sh * frame), bh = bw / frame;
  let z = 1, cx = sw / 2, cy = sh / 2;
  const cw = Math.round(Math.min(300, 300 * frame)), ch = Math.max(1, Math.round(cw / frame));
  const c = h("canvas", {id:"cropper", width:cw * 2, height:ch * 2}), g = c.getContext("2d");
  c.style.width = cw + "px"; c.style.height = ch + "px";
  const part = () => {
    const w = bw / z, hh = bh / z;
    cx = clamp(cx, w / 2, sw - w / 2); cy = clamp(cy, hh / 2, sh - hh / 2);
    return {x:cx - w / 2, y:cy - hh / 2, w, h:hh};
  };
  const paint_ = () => { const p = part(); g.clearRect(0, 0, c.width, c.height); g.drawImage(source, p.x, p.y, p.w, p.h, 0, 0, c.width, c.height); };
  const zoom = h("input", {id:"cropZoom", type:"range", min:1, max:4, step:.01, value:1, oninput:e => { z = +e.target.value; paint_(); }});
  const fingers = new Map();
  const spread = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p.x - q.x, p.y - q.y); };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, {x:e.clientX, y:e.clientY}); };
  c.onpointermove = e => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = fingers.size === 2 ? spread() : 0;
    fingers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (fingers.size === 1) {
      // the picture follows the finger
      const each = bw / z / c.getBoundingClientRect().width;
      cx -= (e.clientX - was.x) * each; cy -= (e.clientY - was.y) * each;
    } else if (before) { z = clamp(z * spread() / before, 1, 4); zoom.value = z; }
    paint_();
  };
  c.onpointerup = c.onpointercancel = e => fingers.delete(e.pointerId);
  const form = h("div", {}, h("h3", {textContent:"Choose the part to keep"}), h("small", {textContent:"Drag to move. Pinch or use the slider to zoom."}), c);
  field(form, "Zoom", zoom);
  form.append(button("Use this part", () => { const p = part(); closeSheet(); done({x:p.x / sw, y:p.y / sh, w:p.w / sw, h:p.h / sh}); }, {className:"big go", id:"cropDone"}),
    button("Cancel", closeSheet, {className:"big"}));
  sheet(form); paint_();
}
// the whole picture or video keeps the longer side of the old one
function fitWhole(L, w, hh){ const k = Math.max(L.w, L.h) / Math.max(w, hh); L.w = +(w * k).toFixed(1); L.h = +(hh * k).toFixed(1); }
async function replacePhoto(f){
  const want = replacing, L = want && P.layers.find(l => l.id === want.id);
  replacing = null;
  if (!L || !f) return;
  const put = async rect => {
    let made;
    try { made = await importImage(f, rect); } catch (e) { return status("Could not read this picture."); }
    const now = P.layers.find(l => l.id === want.id);
    if (now) act(() => { now.asset = made.id; if (!rect) fitWhole(now, made.w, made.h); })();
  };
  if (!want.fill) return put();
  let im;
  try { im = await loadImage(await readFile(f, "readAsDataURL")); } catch (e) { return status("Could not read this picture."); }
  cropSheet(im, im.width, im.height, L.w / L.h, put);
}
const loadImage = url => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
// rect is the part to keep, in fractions of the picture; without it the whole picture is kept
async function importImage(f, rect = {x:0, y:0, w:1, h:1}){
  const im = await loadImage(await readFile(f, "readAsDataURL"));
  const w = im.width * rect.w, hh = im.height * rect.h;
  const k = Math.min(1, 1440 / Math.max(w, hh));
  const c = h("canvas", {width:Math.max(1, Math.round(w * k)), height:Math.max(1, Math.round(hh * k))});
  c.getContext("2d").drawImage(im, im.width * rect.x, im.height * rect.y, w, hh, 0, 0, c.width, c.height);
  const id = uid(); assets[id] = c.toDataURL(f.type === "image/png" ? "image/png" : "image/jpeg", .88);
  return {id, w:c.width, h:c.height};
}
/* ---------- many photos, one after another ---------- */
const MAX_SLIDES = 12;
let slides = {seconds:3, move:"Fade", fill:true};
function slideSheet(){
  if (path.length) return status("Leave the group first.");
  pause();
  const form = h("div", {}, h("h3", {textContent:"Photo slideshow"}), h("small", {textContent:"Choose up to " + MAX_SLIDES + " photos. They play one after another from the playhead. Each stays a normal layer you can edit."}));
  choose(form, "Seconds each", [2, 3, 4, 5, 6].map(n => n + " s"), slides.seconds + " s", v => slides.seconds = parseInt(v));
  choose(form, "Movement", ["Fade", "Slide", "Slow zoom"], slides.move, v => slides.move = v);
  choose(form, "Size", ["Fill the screen", "Show whole photo"], slides.fill ? "Fill the screen" : "Show whole photo", v => slides.fill = v === "Fill the screen");
  form.append(button("Choose photos", () => { closeSheet(); $("slideInput").click(); }, {className:"big go", id:"chooseSlides"}), button("Cancel", closeSheet, {className:"big"}));
  sheet(form);
}
async function addSlides(files){
  const want = {...slides}, over = .5, [W, H] = stageSize(P);
  const first = +Math.max(0, Math.min(T, P.duration - .5)).toFixed(2);
  const each = Math.min(want.seconds, (60 - first) / Math.min(files.length, MAX_SLIDES));
  if (each < 1) return status("Not enough time left on the card. Move the playhead earlier.");
  status("Adding photos...");
  const made = [];
  let bad = 0;
  for (const f of files.slice(0, MAX_SLIDES)) {
    try {
      let rect;
      if (want.fill) {
        const im = await loadImage(await readFile(f, "readAsDataURL")), w = Math.min(im.width, im.height * W / H), hh = w * H / W;
        rect = {x:(im.width - w) / 2 / im.width, y:(im.height - hh) / 2 / im.height, w:w / im.width, h:hh / im.height};
      }
      made.push(await importImage(f, rect));
    } catch (e) { bad++; }
  }
  if (screen !== "editor" || path.length) return;
  if (!made.length) return status("Could not read these photos.");
  const total = first + each * made.length, old = P.duration;
  // a longer card: what lasted to the end still does
  if (total > old) {
    P.duration = Math.min(60, Math.ceil(total));
    for (const L of P.layers) if (L.end >= old) L.end = P.duration;
  }
  const list = made.map((m, i) => {
    const k = want.fill ? Math.max(W / m.w, H / m.h) : Math.min(W * .9 / m.w, H * .9 / m.h);
    const start = +(first + i * each).toFixed(2), end = +Math.min(P.duration, start + each + (i < made.length - 1 ? over : 0)).toFixed(2);
    const L = newLayer("image", {name:"Slide " + (i + 1), asset:m.id, w:Math.round(m.w * k), h:Math.round(m.h * k), start, end});
    if (want.fill) L.shadowOn = false;
    applyPreset(L, want.move === "Slide" ? "Slide left" : "Fade in");
    if (want.move === "Slow zoom") { addKey(L.scale, 0, L.scale.v, CURVES.Linear); addKey(L.scale, +(end - start).toFixed(2), +(L.scale.v * 1.12).toFixed(3), CURVES.Linear); }
    return L;
  });
  // photos that fill the screen go behind the words already there
  if (want.fill) P.layers.unshift(...list); else P.layers.push(...list);
  commit(); refresh();
  status(made.length + " photos added." + (bad ? " " + bad + " could not be read." : ""));
}
$("slideInput").onchange = e => {
  const files = [...e.target.files]; e.target.value = "";
  if (files.length && screen === "editor") files.length > 1 ? orderSheet(files.slice(0, MAX_SLIDES), files.length) : addSlides(files);
};
// The phone decides the order in which it hands over files, so the user can set it here.
function orderSheet(files, picked){
  const urls = new Map(files.map(f => [f, URL.createObjectURL(f)]));
  const list = h("div");
  const done = () => { for (const u of urls.values()) URL.revokeObjectURL(u); closeSheet(); };
  const go = h("button", {className:"big go", id:"addSlides", onclick:() => { done(); addSlides(files); }});
  const move = (i, to) => { const [f] = files.splice(i, 1); files.splice(to, 0, f); fill(); };
  const fill = () => {
    list.replaceChildren(...files.map((f, i) => h("div", {className:"slideRow"}, h("b", {textContent:i + 1}), h("img", {src:urls.get(f), alt:""}), h("span", {textContent:f.name, dir:"auto"}),
      button("\u2191", () => move(i, i - 1), {disabled:!i, ariaLabel:"Move up"}),
      button("\u2193", () => move(i, i + 1), {disabled:i === files.length - 1, ariaLabel:"Move down"}),
      button("\u2715", () => { files.splice(i, 1); files.length ? fill() : done(); }, {ariaLabel:"Remove"}))));
    go.textContent = "Add " + files.length + (files.length === 1 ? " photo" : " photos");
  };
  fill();
  sheet(h("h3", {textContent:"Order of the photos"}), h("small", {textContent:picked > MAX_SLIDES ? "Only the first " + MAX_SLIDES + " are used." : "The first one plays first."}),
    list, go, button("Cancel", done, {className:"big"}));
}
$("imageInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f || screen !== "editor") return;
  try {
    const {id, w, h:hh} = await importImage(f), fit = 500 / Math.max(w, hh);
    add("image", {name:"Photo", asset:id, w:Math.round(w * fit), h:Math.round(hh * fit)});
  } catch (err) { status("Could not read that image."); }
};
const MAX_VIDEO = 30 * 1024 * 1024, VIDEO_TYPES = /^data:video\/(mp4|webm|quicktime|3gpp);base64,/;
// The screen stays on while a long job is running.
const awake = on => { try { native?.keepAwake(on); } catch (e) {} };
function loadVideo(url){
  const v = document.createElement("video");
  v.preload = "auto"; v.muted = true; v.playsInline = true;
  return new Promise((ok, no) => {
    v.onloadeddata = () => v.videoWidth ? ok(v) : no(new Error("no picture"));
    v.onerror = () => no(new Error("cannot play"));
    v.src = url;
  });
}
// With a target, the new video takes the place of that layer's video.
async function addVideo(blob, type, seconds, target){
  let url = await readFile(blob, "readAsDataURL");
  // some phones give no type for a video file
  if (!VIDEO_TYPES.test(url)) url = `data:video/${type};base64,` + url.slice(url.indexOf(",") + 1);
  let probe;
  try { probe = await loadVideo(blobUrl(url)); } catch (err) { return status("This phone cannot play that video."); }
  const length = Number.isFinite(probe.duration) ? probe.duration : seconds;
  if (!length) return status("This phone cannot play that video.");
  const id = uid(); assets[id] = url;
  if (target) return swapVideo(target, id, probe, +length.toFixed(2));
  const [W, H] = stageSize(P), k = Math.min(W / probe.videoWidth, H / probe.videoHeight), start = +clamp(T, 0, P.duration - .5).toFixed(2);
  add("video", {name:"Video", asset:id, w:Math.round(probe.videoWidth * k), h:Math.round(probe.videoHeight * k), srcLen:+length.toFixed(2),
    end:+Math.min(P.duration, start + length).toFixed(2)});
  status(length > P.duration - start + .1 ? "Video added. Make the project longer in settings to see all of it." : "Video added.");
}
// A big video is recorded again, smaller, on the phone. This takes as long as the part being kept.
async function shrinkVideo(source, from, seconds, note, stopped){
  // a short piece has room for more detail
  const scale = Math.min(1, (seconds <= 30 ? 1920 : 1280) / Math.max(source.videoWidth, source.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(source.videoWidth * scale / 2) * 2; c.height = Math.round(source.videoHeight * scale / 2) * 2;
  const g = c.getContext("2d"), stream = c.captureStream(30), ctx = new AudioContext();
  try {
    await ctx.resume();
    // the sound goes to the recording only, not to the speaker
    const out = ctx.createMediaStreamDestination();
    source.muted = false; ctx.createMediaElementSource(source).connect(out);
    out.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp8,opus", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
    const bits = Math.round(Math.min(10e6, MAX_VIDEO * 8 * .7 / seconds));
    const rec = new MediaRecorder(stream, {mimeType:type, videoBitsPerSecond:bits, audioBitsPerSecond:96000}), chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const done = new Promise(ok => rec.onstop = ok);
    if (from > 0) await new Promise(ok => { source.onseeked = ok; source.currentTime = from; });
    g.drawImage(source, 0, 0, c.width, c.height);
    await source.play(); rec.start(500);
    await new Promise(ok => {
      const step = () => {
        g.drawImage(source, 0, 0, c.width, c.height);
        const t = source.currentTime - from;
        note(Math.min(100, Math.round(t / seconds * 100)));
        if (t >= seconds || source.ended || stopped()) return ok();
        requestAnimationFrame(step);
      };
      step();
    });
    const kept = Math.min(seconds, source.currentTime - from);
    source.pause(); rec.stop(); await done;
    const kind = type.split(";")[0];
    return {blob:new Blob(chunks, {type:kind}), kind:kind.split("/")[1], seconds:kept};
  } finally { ctx.close(); }
}
// The phone's video chips cut and shrink the chosen file, far quicker than playing it through.
// Resolves to null if this phone cannot, and the slower way is then used.
async function shrinkFast(source, from, seconds, note, stopped){
  if (!native?.shrinkVideo) return null;
  const w = source.videoWidth, hh = source.videoHeight;
  const scale = Math.min(1, (seconds <= 30 ? 1920 : 1280) / Math.max(w, hh));
  // always a touch smaller than the original, so that it is encoded again at our bitrate
  let height = Math.floor(hh * scale / 2) * 2;
  if (height >= hh) height = Math.max(2, Math.floor((hh - 2) / 2) * 2);
  const bits = Math.round(Math.min(10e6, MAX_VIDEO * 8 * .7 / seconds));
  if (!native.shrinkVideo(Math.round(from * 1000), Math.round((from + seconds) * 1000), height, bits)) return null;
  let state;
  while ((state = native.shrinkStatus()).startsWith("running:")) {
    if (stopped()) { native.cancelShrink(); return null; }
    note(+state.slice(8));
    await new Promise(ok => setTimeout(ok, 300));
  }
  const size = state.startsWith("done:") ? +state.slice(5) : 0;
  if (!size || size > MAX_VIDEO) return null;
  const pieces = [];
  for (let at = 0; at < size;) {
    const text = atob(native.readShrunk(at));
    if (!text) return null;
    pieces.push(Uint8Array.from(text, c => c.charCodeAt(0))); at += text.length;
  }
  return {blob:new Blob(pieces, {type:"video/mp4"}), kind:"mp4", seconds};
}
function swapVideo(target, id, probe, length){
  const L = P.layers.find(l => l.id === target.id);
  if (!L) return;
  const put = rect => {
    const now = P.layers.find(l => l.id === target.id);
    if (!now) return;
    act(() => {
      Object.assign(now, {asset:id, srcLen:length, trimIn:0, cropX:0, cropY:0, cropW:1, cropH:1});
      if (rect) Object.assign(now, {cropX:+rect.x.toFixed(4), cropY:+rect.y.toFixed(4), cropW:+rect.w.toFixed(4), cropH:+rect.h.toFixed(4)});
      else fitWhole(now, probe.videoWidth, probe.videoHeight);
    })();
    status(sourceAt(now, now.end - now.start) > length + .1 ? "Video replaced. It is shorter than the layer, so its last frame stays on screen." : "Video replaced.");
  };
  if (target.fill) cropSheet(probe, probe.videoWidth, probe.videoHeight, L.w / L.h, put); else put();
}
// A video too large to keep as it is gets cut and made smaller first.
async function takeVideo(f, target){
  pause();
  const kind = /\.webm$/i.test(f.name) ? "webm" : "mp4";
  if (f.size <= MAX_VIDEO) return addVideo(f, kind, 0, target);
  if (!window.MediaRecorder) return status("Video file is larger than 30 MB.");
  let source;
  try { source = await loadVideo(URL.createObjectURL(f)); } catch (err) { return status("This phone cannot play that video."); }
  if (!Number.isFinite(source.duration)) return status("This phone cannot read the length of that video.");
  bigVideo(source, target);
}
function bigVideo(source, target){
  const total = source.duration, most = Math.min(120, total);
  // a replacement starts with as much as the layer it goes into can show
  const old = target && P.layers.find(l => l.id === target.id);
  let from = 0, busy = false, cancelled = false, keep = Math.min(most, Math.max(1, Math.ceil(old ? sourceAt({...old, trimIn:0}, old.end - old.start) : P.duration - T)));
  const note = h("small", {textContent:`It is ${Math.round(total)} s long. ${native?.shrinkVideo ? "A shorter part is quicker and keeps better quality. You may use other apps while it is prepared." : "Preparing takes as long as the part you keep, and a shorter part keeps better quality. Keep the app open while it is prepared."}`});
  const form = h("div", {}, h("h3", {textContent:"Large video"}), note);
  if (total > most) field(form, "Start at second", h("input", {type:"number", min:0, max:Math.floor(total - 1), value:0, oninput:e => from = clamp(+e.target.value || 0, 0, total - 1)}));
  field(form, "Seconds to keep", h("input", {type:"number", min:1, max:Math.floor(most), value:Math.round(keep), oninput:e => keep = clamp(+e.target.value || 1, 1, most)}));
  const go = button("Prepare video", async () => {
    if (busy) return;
    busy = true; go.disabled = true;
    const gone = () => cancelled || $("shade").hidden || screen !== "editor";
    try {
      awake(true);
      const length = Math.min(keep, total - from), show_ = p => note.textContent = `Preparing video… ${p}%`;
      let made = await shrinkFast(source, from, length, show_, gone);
      if (!made && !gone()) made = await shrinkVideo(source, from, length, p => note.textContent = `Preparing video… ${p}%. Keep the app open.`, gone);
      if (gone()) return;
      closeSheet();
      if (made.blob.size > MAX_VIDEO) return status("The video is still too large. Choose a later start point.");
      await addVideo(made.blob, made.kind, made.seconds, target);
    } catch (err) { closeSheet(); status("This phone could not make the video smaller."); }
    finally { awake(false); }
  }, {className:"big"});
  form.append(go, button("Cancel", () => { cancelled = true; closeSheet(); }, {className:"big"}));
  sheet(form);
}
$("replaceInput").onchange = e => { const f = e.target.files[0]; e.target.value = ""; replacePhoto(f); };
$("videoInput").onchange = e => {
  const f = e.target.files[0]; e.target.value = "";
  if (f && screen === "editor") takeVideo(f);
};
$("replaceVideoInput").onchange = e => {
  const f = e.target.files[0], want = replacing; e.target.value = ""; replacing = null;
  if (f && want && screen === "editor") takeVideo(f, want);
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

// One of the app's own tunes becomes the card's music, and plays so that it can be heard at once.
function addTune(key){
  const data = tuneData(key);
  const id = Object.keys(assets).find(k => assets[k] === data) || uid(); assets[id] = data;
  act(() => { P.music = id; dock = ""; })();
  setTime(0); play();
  status(TUNES[key].name + " added. Tap Music on the timeline to change its volume.");
}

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
// The frame at the playhead as a picture, at full HD or better.
async function exportPicture(type, action){
  closeSheet();
  const canvas = document.createElement("canvas");
  render(canvas, {...P, res:Math.max(1080, P.res)}, assets, Math.min(T, P.duration - .001));
  const blob = await new Promise(done => canvas.toBlob(done, type, .94));
  if (!blob) return status("This phone could not make the picture.");
  return deliver(blob, fileName(type === "image/png" ? ".png" : ".jpg"), action);
}
/* ---------- one card per guest ---------- */
// The list stays on this phone: it is never written into the card or an exported file.
const guestKey = () => "guests:" + draftId;
function guestList(){
  let s;
  try { s = JSON.parse(localStorage.getItem(guestKey())); } catch (e) {}
  return {names:String(s?.names || ""), sent:Array.isArray(s?.sent) ? s.sent : [], code:String(s?.code ?? "92"), direct:s?.direct !== false, pending:String(s?.pending || ""), reply:repliesIn(s?.reply),
    remind:String(s?.remind || REMINDER).slice(0, 500), reminded:Array.isArray(s?.reminded) ? s.reminded : []};
}
const saveGuests = s => { try { localStorage.setItem(guestKey(), JSON.stringify(s)); } catch (e) {} };
// What each guest answered: 0 is not coming, 1 or more is how many people are coming. No entry is no answer yet.
const MAX_PEOPLE = 20;
const repliesIn = r => Object.fromEntries(Object.entries(r && typeof r === "object" ? r : {}).filter(([, n]) => Number.isInteger(n) && n >= 0 && n <= MAX_PEOPLE));
// A guest is known by name and number. When only the name has been corrected, what was noted under
// the old name is found by the number, as long as no guest on the list still has that old name.
function notedKeys(s, g, keys){
  if (keys.includes(keyOf(g))) return [keyOf(g)];
  if (!g.phone) return [];
  const listed = new Set(guestsIn(s.names).map(keyOf));
  return keys.filter(k => k.endsWith("|" + g.phone) && !listed.has(k));
}
const replyOf = (s, g) => { const k = notedKeys(s, g, Object.keys(s.reply)).at(-1); return k === undefined ? null : s.reply[k]; };
const wasSent = (s, g) => notedKeys(s, g, s.sent).length > 0;
function setReply(guest, n){
  const s = guestList(), old = notedKeys(s, guest, Object.keys(s.reply)), rest = Object.entries(s.reply).filter(([k]) => !old.includes(k));
  saveGuests({...s, reply:Object.fromEntries(n === null ? rest : [...rest, [keyOf(guest), n]])});
}
/* A guest who has not answered can be asked again. WhatsApp opens with the words written; the person presses send. */
const REMINDER = "Dear {name}, we are waiting for your reply. Will you be joining us?";
function remind(guest){
  const s = guestList(), number = waNumber(guest.phone, s.code);
  if (!number) return status("This number is not complete.");
  saveGuests({...s, reminded:[...s.reminded.filter(k => k !== keyOf(guest)), keyOf(guest)]});
  guestOpen("rsvp", number, s.remind.split(GUEST).join(guest.name), 0);
  replySheet();
}
function replyTotals(){
  const s = guestList(), answers = guestsIn(s.names).map(g => replyOf(s, g));
  return {coming:answers.filter(n => n > 0).length, people:answers.reduce((sum, n) => sum + (n || 0), 0), no:answers.filter(n => n === 0).length, waiting:answers.filter(n => n === null).length};
}
const REPLY_FILTERS = {"All":() => true, "No reply":n => n === null, "Coming":n => n > 0, "Not coming":n => n === 0};
let replyFilter = "All";
// The list as a table for Excel. A cell that could be taken for a formula is kept as text.
function guestTable(){
  const s = guestList();
  const cell = v => { const t = /^[=+\-@\t]/.test(v) && !looksLikePhone(v) ? "'" + v : v; return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const rows = guestsIn(s.names).map(g => { const n = replyOf(s, g); return [g.name, g.phone, wasSent(s, g) ? "Yes" : "", n === null ? "" : n ? "Coming" : "Not coming", n === null ? "" : String(n)]; });
  // the mark at the start tells Excel that the letters are Unicode, so Urdu and Arabic names stay readable
  return "\ufeff" + [["Name", "Phone", "Sent", "Reply", "People"], ...rows].map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
const sendGuestTable = action => deliver(new Blob([guestTable()], {type:"text/csv"}), (fileName("").trim() || "card") + " - guests.csv", action);
function replySheet(){
  stopQueue();
  const s = guestList(), t = replyTotals();
  const rows = guestsIn(s.names).filter(g => REPLY_FILTERS[replyFilter](replyOf(s, g))).map(g => {
    const n = replyOf(s, g);
    const pick = h("select", {onchange:() => { setReply(g, pick.value === "" ? null : +pick.value); replySheet(); }},
      new Option("No reply", ""), new Option("Not coming", "0"), ...Array.from({length:MAX_PEOPLE}, (_, i) => new Option("Coming: " + (i + 1), i + 1)));
    pick.value = n === null ? "" : String(n);
    pick.setAttribute("aria-label", "Reply from " + g.name);
    const ask = n === null && waNumber(g.phone, s.code) ? [button(s.reminded.includes(keyOf(g)) ? "Again" : "Remind", () => remind(g), {className:"remind"})] : [];
    return h("div", {className:"guest"}, h("span", {dir:"auto", textContent:g.name}), h("small", {textContent:wasSent(s, g) ? "✓ sent" : ""}), ...ask, pick);
  });
  const list = h("div", {className:"guests"}, ...rows.length ? rows : [h("small", {textContent:"No guest here."})]);
  const words = [];
  if (replyFilter === "No reply" && rows.length) {
    const box_ = h("textarea", {dir:"auto", rows:2, maxLength:500, value:s.remind, oninput:() => saveGuests({...guestList(), remind:box_.value})});
    box_.setAttribute("aria-label", "Reminder message");
    words.push(h("small", {textContent:"Remind opens the guest's WhatsApp chat with this message. {name} becomes the name; you press send."}), box_);
  }
  const at = $("sheet").querySelector(".guests")?.scrollTop || 0;
  sheet(h("h3", {textContent:"Replies"}),
    h("p", {className:"next", id:"totals"}, h("b", {textContent:t.people + (t.people === 1 ? " person coming" : " people coming")}),
      h("small", {textContent:`Coming: ${t.coming} · Not coming: ${t.no} · No reply: ${t.waiting}`})),
    h("div", {className:"chips"}, ...Object.keys(REPLY_FILTERS).map(f => button(f, () => { replyFilter = f; replySheet(); }, {className:replyFilter === f ? "on" : ""}))),
    ...words, list,
    button("Save list for Excel (CSV)", () => sendGuestTable("save"), {className:"big"}),
    button("Share list", () => sendGuestTable("share"), {className:"big"}),
    button("Back to guests", guestSheet, {className:"big"}));
  list.scrollTop = at;
}
// The list was edited: a line that was only corrected takes its reply and marks along. That is assumed
// when the number of guests is unchanged and the old name has left the list, at the same place.
function carryNotes(before, after){
  const was = guestsIn(before), now = guestsIn(after);
  if (was.length !== now.length) return;
  const old = new Set(was.map(keyOf)), kept = new Set(now.map(keyOf)), moved = new Map();
  was.forEach((g, i) => { const a = keyOf(g), b = keyOf(now[i]); if (a !== b && !kept.has(a) && !old.has(b)) moved.set(a, b); });
  if (!moved.size) return;
  const s = guestList(), to = k => moved.get(k) || k;
  saveGuests({...s, reply:Object.fromEntries(Object.entries(s.reply).map(([k, n]) => [to(k), n])), sent:s.sent.map(to), reminded:s.reminded.map(to)});
}
const GUEST = "{name}";
const hasGuestLine = list => list.some(l => l.type === "text" && l.text.includes(GUEST) || l.children && hasGuestLine(l.children));
// A copy of the card with the guest's name written in. A long name is made smaller so that it fits.
function cardFor(name){
  const copy = JSON.parse(JSON.stringify(P)), [W] = stageSize(copy);
  const fill = list => list.forEach(L => {
    if (L.children) fill(L.children);
    if (L.type !== "text" || !L.text.includes(GUEST)) return;
    L.text = L.text.split(GUEST).join(name).slice(0, 300);
    const wide = box(L)[0] * Math.abs(L.scale.v * L.sx.v);
    if (wide > W - 40) L.size = Math.max(10, Math.floor(L.size * (W - 40) / wide));
  });
  fill(copy.layers);
  return copy;
}
// The guests in the box, one for each line, without repeats.
const guestsIn = text => [...new Map(text.split("\n").map(guestOf).filter(g => g.name).map(g => [keyOf(g), g])).values()].slice(0, 500);
const keyOf = g => g.phone ? g.name + "|" + g.phone : g.name;
// Makes this guest's card and hands it on: into their WhatsApp chat if there is a number.
async function sendGuest(guest, format){
  const name = guest.name, number = guestList().direct && guest.phone ? waNumber(guest.phone, guestList().code) : "", action = number ? "wa:" + number : "share";
  const card_ = cardFor(name), title = fileName("").trim() + " - " + (name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim().slice(0, 40) || "guest");
  if (format === ".mrm") {
    const blob = new Blob([toMrm(card_, assets)], {type:"application/octet-stream"});
    if (blob.size > MAX_FILE) return status("File is larger than 80 MB. Use smaller images or music.");
    await deliver(blob, title + ".mrm", action);
  } else {
    // the moment when everything has arrived: the playhead, or the last moment if it is at the start
    const canvas = document.createElement("canvas");
    render(canvas, {...card_, res:Math.max(1080, P.res)}, assets, T > 0 ? Math.min(T, P.duration - .001) : P.duration - .001);
    const blob = await new Promise(done => canvas.toBlob(done, "image/jpeg", .94));
    if (!blob) return status("This phone could not make the picture.");
    await deliver(blob, title + ".jpg", action);
  }
  // whether it was really sent only the person knows, so they are asked on coming back
  saveGuests({...guestList(), pending:keyOf(guest)});
  return true;
}
/* Send to all: one guest after another. WhatsApp does not let another app press its send button,
   so each chat is opened with the card ready. No app can see whether it was sent, so that is asked. */
let queue = null, guestFormat = "Picture", autoNext = true;
const waiting = () => { const s = guestList(); return guestsIn(s.names).filter(g => !wasSent(s, g) && !queue?.skipped.has(keyOf(g))); };
const pendingGuest = () => { const s = guestList(); return s.pending ? guestsIn(s.names).find(g => keyOf(g) === s.pending) : null; };
function markGuest(guest, sent){
  const s = guestList(), key = keyOf(guest);
  const old = notedKeys(s, guest, s.sent);
  s.sent = s.sent.filter(k => k !== key && !old.includes(k));
  if (sent) s.sent.push(key);
  saveGuests({...s, pending:""});
}
async function openGuest(guest){
  const mine = queue;
  if (mine?.busy) return;
  if (mine) mine.busy = true;
  const ok = await sendGuest(guest, guestFormat === "Picture" ? "picture" : ".mrm");
  if (mine) mine.busy = false;
  if (queue !== mine) return;
  if (!ok) { mine?.skipped.add(keyOf(guest)); return mine ? queueSheet() : guestSheet(); }
  // on the phone the question waits for the return from WhatsApp
  if (native) awaiting = true; else askSent(guest);
}
let awaiting = false;
function askSent(guest){
  const next = () => queue ? queueSheet(true) : guestSheet();
  const parts = [h("h3", {textContent:"Did you send it?"}), h("p", {className:"next"}, h("b", {dir:"auto", textContent:guest.name}), h("small", {textContent:guest.phone})),
    button("Yes, sent", () => { markGuest(guest, true); next(); }, {className:"big go"}),
    button("No, open it again", () => { markGuest(guest, false); openGuest(guest); }, {className:"big"}),
    button("No, skip this guest", () => { markGuest(guest, false); queue?.skipped.add(keyOf(guest)); next(); }, {className:"big"})];
  if (guestList().direct && guest.phone) parts.push(button("The right chat did not open", () => {
    saveGuests({...guestList(), direct:false}); status("From now you choose the chat yourself in WhatsApp's own list."); openGuest(guest);
  }, {className:"big"}));
  parts.push(button("Stop", () => { markGuest(guest, false); stopQueue(); guestSheet(); }, {className:"big"}));
  sheet(...parts);
}
function stopQueue(){ queue = null; awaiting = false; }
function queueSheet(open){
  const left = waiting(), next = left[0];
  if (!next) { stopQueue(); status("Every guest on the list has had their turn."); return guestSheet(); }
  const all = guestsIn(guestList().names).length, {direct, code} = guestList();
  sheet(h("h3", {textContent:`Send to all · ${all - left.length + 1} of ${all}`}),
    h("p", {className:"next"}, h("b", {dir:"auto", textContent:next.name}), h("small", {textContent:direct && next.phone ? "+" + waNumber(next.phone, code) : "You choose the chat in WhatsApp"})),
    h("small", {textContent:"Press send in WhatsApp, then come back here."}),
    button("Send to " + next.name, () => openGuest(next), {className:"big go"}),
    button("Skip", () => { queue.skipped.add(keyOf(next)); queueSheet(); }, {className:"big"}),
    button("Stop", () => { stopQueue(); guestSheet(); }, {className:"big"}));
  if (open && autoNext) openGuest(next);
}
// Android calls this when the app is in front again.
window.cameBack = () => {
  const guest = awaiting && pendingGuest();
  if (!guest || $("shade").hidden) return;
  awaiting = false; askSent(guest);
};
function guestSheet(){
  stopQueue();
  // left without an answer, for example when the phone closed the app while WhatsApp was open
  const unanswered = pendingGuest();
  if (unanswered) return askSent(unanswered);
  const saved = guestList();
  const area = h("textarea", {dir:"auto", rows:5, value:saved.names, placeholder:"One guest on each line:\nName, 0300 1234567", oninput:() => { saveGuests({...guestList(), names:area.value}); list(); }});
  area.setAttribute("aria-label", "Guest names");
  // compared when the box is left, not at every letter
  let settled = saved.names;
  // The rows are not rebuilt here: leaving the box is often a tap on one of their buttons.
  area.onchange = () => {
    carryNotes(settled, area.value); settled = area.value;
    const s = guestList();
    guestsIn(area.value).forEach((g, i) => {
      const b = rows.children[i]?.querySelector("button");
      if (b) { b.textContent = wasSent(s, g) ? "✓ Again" : "Share"; b.className = wasSent(s, g) ? "done" : ""; }
    });
  };
  const rows = h("div", {className:"guests"}), count = h("small", {});
  const replies = button("Replies: who is coming", replySheet, {className:"big", id:"replies"});
  const list = () => {
    const noted = guestList(), all = guestsIn(area.value);
    replies.hidden = !all.length;
    count.textContent = all.length ? `${all.length} guests · ${all.filter(g => g.phone).length} with numbers` : "";
    rows.replaceChildren(...all.map(g => h("div", {className:"guest"}, h("span", {dir:"auto", textContent:g.name}), h("small", {textContent:g.phone}),
      button(wasSent(noted, g) ? "✓ Again" : "Share", () => openGuest(g), {className:wasSent(noted, g) ? "done" : ""}))));
  };
  const file = h("input", {type:"file", hidden:true, onchange:async () => {
    const f = file.files[0]; file.value = "";
    if (!f) return;
    let found;
    try { found = await readGuestFile(f); } catch (e) { return status(e.message === "old excel" ? "Save the old .xls file as .xlsx or CSV first." : "Could not read this list."); }
    if (!found.length) return status("No names found in this file.");
    const s = guestList(), had = guestsIn(s.names);
    const merged = guestsIn([...had, ...found].map(g => g.phone ? g.name + ", " + g.phone : g.name).join("\n"));
    saveGuests({...s, names:merged.map(g => g.phone ? g.name + ", " + g.phone : g.name).join("\n")});
    guestSheet(); status(`${merged.length - had.length} guests added.`);
  }});
  const code = h("input", {type:"tel", value:saved.code, size:5, oninput:() => saveGuests({...guestList(), code:code.value})});
  const formats = h("div", {className:"chips"}, ...["Picture", ".mrm card"].map(f => button(f, () => { guestFormat = f; guestSheet(); }, {className:guestFormat === f ? "on" : ""})));
  const parts = [h("h3", {textContent:"Cards for guests"})];
  if (!hasGuestLine(P.layers)) parts.push(h("small", {textContent:`Put ${GUEST} in any text where the guest's name should be.`}),
    button("Add a name line", () => { closeSheet(); add("text", {name:"Guest name", text:GUEST, size:48, start:0, y:prop(520)}); status("Move the name line where you want it, then export again."); }, {className:"big"}));
  else {
    parts.push(formats, button("Import list file (Excel, CSV, contacts)", () => file.click(), {className:"big"}), file, area, count);
    field(parts.holder = h("div"), "Country code", code);
    const auto = h("input", {type:"checkbox", checked:autoNext, onchange:() => autoNext = auto.checked});
    field(parts.holder, "Open next after Yes", auto);
    const direct = h("input", {type:"checkbox", checked:saved.direct, onchange:() => saveGuests({...guestList(), direct:direct.checked})});
    field(parts.holder, "Open the chat by number", direct);
    parts.push(parts.holder, button("Send to all", () => {
      queue = {skipped:new Set(), busy:false};
      if (!waiting().length && guestsIn(area.value).length) saveGuests({...guestList(), sent:[]});
      queueSheet();
    }, {className:"big go"}), rows);
  }
  parts.push(replies);
  parts.push(button("Done", closeSheet, {className:"big"}));
  sheet(...parts);
  list();
}
/* ---------- check the card before it is sent ---------- */
const PLACEHOLDERS = ["Your text", "اپنا متن لکھیں", "اكتب النص هنا"];
// The names, dates and places that come with the templates, which every user has to replace.
let samples = null;
const sampleWords = () => samples ||= new Set(Object.keys(TEMPLATES).flatMap(k =>
  template(k).layers.filter(l => ["Names", "Date", "Time", "Venue"].includes(l.name)).map(l => l.text.trim())));
function cardProblems(now = Date.now()){
  const found = [], add = (text, id = "", at = null, fix = "") => found.push({text, id, at, fix});
  const [W, H] = stageSize(P), k = P.res / 720, cw = W * k, ch = H * k, moving = P.layers.some(l => l.type === "camera");
  const quote = s => { const one = s.replace(/\s+/g, " ").trim(); return "“" + (one.length > 28 ? one.slice(0, 27) + "…" : one) + "”"; };
  functionsOf(P).forEach((f, i) => {
    if (f.at && f.at < now) add((f.name || (i ? "Function " + (i + 1) : "The event")) + ": the date has already passed", "", null, "settings");
  });
  let countdown = false, guest = false;
  // Is a text wholly on the card at a moment, as the camera sees it? chain: the layer and the groups around it.
  // A tilted group, or a linked layer inside a still one, cannot be measured and counts as on the card.
  const onCard = (chain, T) => {
    const top = chain[0].L, spot = cameraOf(P, T);
    if (linking(P, spot) && !follows(top, spot) && top.children && anyFollows(top.children, spot)) return true;
    const C = aim(P, T, top);
    let place = new DOMMatrix(), quad = null;
    for (const [i, {L, from}] of chain.entries()) {
      const m = pose(L, T - from + L.start), last = i === chain.length - 1;
      if (!last) { if (tiltOf(L, m)) return true; place = place.multiply(layerMatrix(m)); continue; }
      const M = place.multiply(layerMatrix(m)), [w, h] = box(L);
      quad = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => onPicture(M, x, y));
      if (tiltOf(L, m)) {
        const base = new DOMMatrix().translate(cw / 2, ch / 2).scale(k).multiply(C).multiply(place);
        const local = quad.map(q => onPicture(place.inverse(), ...q));
        return turned(base, m, local, cw, ch).every(([x, y]) => Math.abs(x - cw / 2) <= (W / 2 + 6) * k && Math.abs(y - ch / 2) <= (H / 2 + 6) * k);
      }
    }
    return quad.every(q => { const [x, y] = onPicture(C, ...q); return Math.abs(x) <= W / 2 + 6 && Math.abs(y) <= H / 2 + 6; });
  };
  const walk = (list, offset, above) => list.forEach(L => {
    if (L.hidden || L.type === "camera") return;
    const from = offset + L.start, to = Math.min(offset + L.end, P.duration), chain = [...above, {L, from}], id = chain[0].L.id;
    const label = L.type === "text" ? quote(L.text) : L.name;
    if (from >= P.duration) return add(label + " starts after the card has ended, so it is never seen", id);
    if (L.type === "group") return walk(L.children, from, chain);
    if (L.type !== "text") return;
    const t = (from + to) / 2 - offset, m = pose(L, t);
    const at = offset + t, text = L.text.trim();
    if (!text) return add("An empty text layer", id, at);
    if (/\{(days|hours|minutes|seconds)\}/.test(text)) countdown = true;
    if (text.includes(GUEST)) guest = true;
    if (PLACEHOLDERS.includes(text) || sampleWords().has(text)) add(label + " is still the sample text", id, at);
    if (to - from < 1) add(label + " is on screen for less than a second", id, at);
    if (L.size * Math.abs(m.s * m.sy) < 18) add(label + " may be too small to read on a phone", id, at);
    // a camera may travel over the card, so then a text only has to be whole at some moment
    const moments = moving ? Array.from({length:21}, (_, n) => from + (to - from) * (.02 + n * .048)) : [at];
    if (!moments.some(T => onCard(chain, T))) add(label + (moving ? " is never fully on screen" : " goes off the edge of the card"), id, at);
  });
  eventAt = P.event;
  inside(() => walk(P.layers, 0, []));
  if (countdown && !P.event) add("There is a countdown but no event date", "", null, "settings");
  if (guest) add("{name} is filled in only with “Cards for guests”. Other exports show it as written");
  return found;
}
function checkSheet(){
  const list = cardProblems();
  const go = p => () => {
    closeSheet();
    if (p.fix === "settings") return settingsSheet();
    if (p.at !== null) T = clamp(p.at, 0, P.duration);
    if (p.id) select(p.id); else refresh();
  };
  sheet(h("h3", {textContent:list.length ? "Check before sending" : "Nothing to fix"}),
    h("p", {textContent:list.length ? "Tap a line to go to it." : "No problem was found. Still read the names and the date once yourself."}),
    ...list.map(p => button(p.text, go(p), {className:"big problem", dir:"auto"})),
    button("Back to export", exportSheet, {className:"big"}));
}
function exportSheet(){
  pause(); leaveAll(); refresh(); saveDraft();
  const count = cardProblems().length;
  const pick = (title, note, fn) => h("button", {className:"big", onclick:fn}, h("b", {textContent:title}), h("small", {textContent:note}));
  const format = ext => sheet(h("h3", {textContent:"Export " + ext}),
    pick("Share", "Send it with WhatsApp or another app", () => exportFile(ext, "share")),
    pick("Save", "Keep a copy on this phone", () => exportFile(ext, "save")));
  sheet(h("h3", {textContent:"Export as"}),
    pick("Check card", count ? count + (count === 1 ? " thing" : " things") + " to look at before sending" : "No problems found", checkSheet),
    pick(".mrm  —  Invitation", "Opens in MRM Invite to watch only. Your draft stays editable.", () => format(".mrm")),
    pick(".tmrm  —  Editable template", "XML project file. Anyone who imports it gets their own editable copy.", () => format(".tmrm")),
    pick("Video", "Plays without the app", () => { closeSheet(); exportVideo(); }),
    pick("Cards for guests", "A card with each guest's own name", guestSheet),
    pick("Picture", "The frame you see now, as PNG or JPG", () => sheet(h("h3", {textContent:"Export picture"}),
      ...[["image/jpeg", "JPG", "Small file, good for WhatsApp"], ["image/png", "PNG", "Sharpest, larger file"]].flatMap(([type, label, note]) => [
        pick("Share " + label, note, () => exportPicture(type, "share")), pick("Save " + label, "Keep a copy on this phone", () => exportPicture(type, "save"))]))));
}
// The videos that will be heard, with their times in the whole project.
function videoClips(list, offset, from, to){
  return list.filter(l => !l.hidden).flatMap(L => {
    const s = offset + L.start, a = Math.max(from, s), b = Math.min(to, offset + L.end);
    if (b - a < .05) return [];
    if (L.type === "group") return videoClips(L.children, s, a, b);
    return L.type === "video" && L.vol > 0 ? [{L, from:a, to:b, skip:sourceAt(L, a - s), lead:a - s}] : [];
  });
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
    const lead = covered() ? COVER_END : 0;
    T = 0; intro = COVER_END - lead; draw();
    const stream = card.captureStream(P.fps), sounds = [];
    const clips = videoClips(P.layers, 0, 0, P.duration);
    if (P.music || clips.length) {
      ctx = new AudioContext(); await ctx.resume();
      const out = ctx.createMediaStreamDestination();
      const decode = data => ctx.decodeAudioData(Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), c => c.charCodeAt(0)).buffer);
      const source = (buffer, rate) => {
        const src = ctx.createBufferSource(), level = ctx.createGain();
        src.buffer = buffer; src.playbackRate.value = rate; src.connect(level); level.connect(out);
        return [src, level.gain];
      };
      if (P.music) {
        const [src, gain] = source(await decode(assets[P.music]), P.musicSpeed);
        src.loop = true;
        sounds.push(at => {
          gain.setValueCurveAtTime(Float32Array.from({length:601}, (_, i) => musicGain(P, P.duration * i / 600)), at, P.duration);
          src.start(at, P.musicStart % src.buffer.duration);
        });
      }
      for (const c of clips) {
        let buffer;
        try { buffer = await decode(assets[c.L.asset]); } catch (e) { continue; } // a video without sound
        const [src, gain] = source(buffer, speedAt(c.L, c.lead));
        gain.value = c.L.vol;
        const length = c.to - c.from, used = sourceAt(c.L, c.lead + length) - c.skip;
        if (c.skip < buffer.duration) sounds.push(at => {
          if (c.L.ramp.k.length) src.playbackRate.setValueCurveAtTime(Float32Array.from({length:241}, (_, i) => speedAt(c.L, c.lead + length * i / 240)), at + c.from, length);
          src.start(at + c.from, c.skip, used);
        });
      }
      out.stream.getAudioTracks().forEach(t => stream.addTrack(t));
    }
    const rec = new MediaRecorder(stream, {mimeType:type, videoBitsPerSecond:P.res * 8000}), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(ok => rec.onstop = ok);
    rec.start(500);
    for (const start of sounds) start(ctx.currentTime + lead);
    awake(true);
    playing = true; videoClock.playing = !lead; videoClock.silent = true; last = performance.now(); requestAnimationFrame(tick);
    await new Promise(ok => setTimeout(ok, (P.duration + lead) * 1000 + 150));
    rec.stop(); await stopped;
    const blob = new Blob(chunks, {type:type.split(";")[0]});
    await deliver(blob, fileName(blob.type.includes("mp4") ? ".mp4" : ".webm"), "video");
    status("Video ready.");
  } catch (e) { status("Video export failed: " + e.message); }
  awake(false); playing = false; intro = COVER_END; videoClock.playing = false; pauseVideos(true); recording = false; document.body.style.pointerEvents = "";
  if (ctx) ctx.close();
  refresh();
}

/* ---------- opening files ---------- */
async function openText(text){
  if (recording) return;
  text = text.replace(/^\uFEFF/, "");
  try {
    if (text.startsWith(BACKUP_HEAD)) return await restoreBackup(text);
    if (text.startsWith(MRM_HEAD)) {
      const r = fromMrm(text); // view only: never saved as a draft
      if (screen === "editor") await saveDraft();
      draftId = ""; sel = ""; P = r.project; assets = r.assets; T = 0; audio.dataset.id = "?";
      show("viewer"); $("viewTitle").value = P.name; guestButtons(); draw();
      // a card with a cover waits to be tapped open
      if (P.opening === "none") play();
    } else {
      const r = fromTmrm(text);
      if (screen === "editor") await saveDraft();
      await create(r.project, r.assets);
      status("Template imported as a new project.");
    }
  } catch (e) { status("This is not a valid MRM Invite file."); }
}
$("openFile").onclick = () => native ? native.pickFile() : $("fileInput").click();

/* ---------- backup of everything saved in the app ---------- */
const BACKED_UP = "mrm.backedUp", BACKUP_HEAD = "MRMBACKUP1:", PART_LIMIT = () => MAX_FILE - 1024 * 1024;
// Every project and template, in as many files as their size needs.
async function makeBackup(limit = PART_LIMIT()){
  const parts = [[]];
  let size = 0, left = 0;
  for (const d of await allDrafts()) {
    let guests = null;
    try { guests = localStorage.getItem("guests:" + d.id); } catch (e) {}
    const item = JSON.stringify({id:d.id, updated:d.updated, template:!!d.template, project:d.project, assets:d.assets, thumb:d.thumb, guests});
    const bytes = new Blob([item]).size;
    if (bytes > limit) { left++; continue; }
    if (size + bytes > limit) { parts.push([]); size = 0; }
    parts[parts.length - 1].push(item); size += bytes + 1;
  }
  return {left, files:parts.filter(p => p.length).map(p => BACKUP_HEAD + "[" + p.join(",") + "]")};
}
// A backup is a file like any other, so nothing in it is trusted.
async function restoreBackup(text){
  const items = JSON.parse(text.slice(BACKUP_HEAD.length));
  if (!Array.isArray(items)) throw new Error("not a backup");
  if (screen === "editor") await saveDraft();
  const sure = await new Promise(answer => {
    sheet(h("h3", {textContent:"Restore this backup?"}), h("small", {textContent:items.length + " project(s) and template(s) are in the file. Only restore a backup you made yourself. Newer work on this phone is kept."}),
      button("Restore", () => { closeSheet(); answer(true); }, {className:"big go", id:"doRestore"}), button("Cancel", () => { closeSheet(); answer(false); }, {className:"big"}));
  });
  if (!sure) return;
  const have = new Map((await allDrafts()).map(d => [d.id, d.updated]));
  let added = 0, kept = 0, bad = 0;
  for (const it of items.slice(0, 2000)) {
    try {
      if (!/^[a-z0-9]{1,40}$/i.test(it.id)) throw new Error("id");
      const updated = +it.updated || 0;
      // work that is newer on this phone is never replaced by an older copy
      const guests = () => { try { if (typeof it.guests === "string" && it.guests.length < 500000 && !localStorage.getItem("guests:" + it.id)) localStorage.setItem("guests:" + it.id, it.guests); } catch (e) {} };
      if (have.has(it.id) && have.get(it.id) >= updated) { guests(); kept++; continue; }
      const clean = sanitize(it.project, it.assets);
      const thumb = typeof it.thumb === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(it.thumb) ? it.thumb : "";
      await putDraft({id:it.id, updated, template:it.template === true, project:clean.project, assets:clean.assets, thumb});
      guests();
      added++;
    } catch (e) { bad++; }
  }
  await goHome();
  status(added + " restored." + (kept ? " " + kept + " already here." : "") + (bad ? " " + bad + " could not be read." : ""));
}
async function backupSheet(){
  let made;
  try { made = await makeBackup(); } catch (e) { return status("Could not read saved projects."); }
  const stamp = new Date().toISOString().slice(0, 10), many = made.files.length > 1;
  const save = made.files.map((text, i) => button(many ? "Save part " + (i + 1) + " of " + made.files.length : "Save backup", () => {
    closeSheet();
    try { localStorage.setItem(BACKED_UP, Date.now()); } catch (e) {}
    $("backupReminder").hidden = true;
    deliver(new Blob([text], {type:"application/octet-stream"}), "MRM-backup-" + stamp + (many ? "-part" + (i + 1) : "") + ".mrmbackup", "save");
  }, {className:"big go"}));
  sheet(h("h3", {textContent:"Backup"}), h("small", {textContent:"One file with all your projects, templates and guest lists. Keep it somewhere safe, like Google Drive. It contains your guests' names, so share it with care."}),
    ...(save.length ? save : [h("p", {textContent:"There is nothing to back up yet."})]),
    ...(made.left ? [h("small", {textContent:made.left + " project(s) are too large for a backup file. Export them as .tmrm instead."})] : []),
    button("Restore from a backup file", () => { closeSheet(); $("openFile").onclick(); }, {className:"big", id:"restore"}),
    button("Cancel", closeSheet, {className:"big"}));
}
$("backup").onclick = $("backupReminder").onclick = backupSheet;
// A nudge on the first screen: work that only this phone has is easy to lose.
function remindBackup(drafts){
  let last = 0;
  try { last = +localStorage.getItem("mrm.backedUp") || 0; } catch (e) {}
  const due = last ? Date.now() - last > 14 * 86400000 && drafts.some(d => d.updated > last) : drafts.length >= 3;
  $("backupReminder").hidden = !due;
  $("backupReminder").textContent = last ? "Your last backup is over two weeks old. Back up now" : "Your work is only on this phone. Back up now";
}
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
  else if (screen === "editor" && multi) stopMulti();
  else if (screen === "editor" && dock) open_("");
  else if (screen === "editor" && sel) select("");
  else if (screen === "editor" && path.length) leaveGroup();
  else goHome();
  return true;
}

$("back").onclick = () => path.length ? leaveGroup() : goHome(); $("viewBack").onclick = goHome;
$("title").onchange = e => {
  const G = path.length ? groupAt(path.length) : null, target = G || P;
  target.name = e.target.value.trim() || (G ? "Group" : "New Project"); e.target.value = target.name; commit();
};
$("settings").onclick = settingsSheet; $("export").onclick = exportSheet;
$("play").onclick = play; $("viewPlay").onclick = play;
// a tap on a shut card opens it
$("viewCard").onclick = () => { if (!playing && P.opening !== "none") play(); };
$("viewReplay").onclick = () => { pause(); T = 0; audio.currentTime = 0; play(); };
// The end buttons stop at bookmarks on the way.
$("toStart").onclick = () => { pause(); setTime([...marksShown()].reverse().find(t => t < T - .05) ?? 0); renderDock(); };
$("toEnd").onclick = () => { pause(); setTime(marksShown().find(t => t > T + .05) ?? P.duration); renderDock(); };
$("mark").onclick = toggleMark;
$("undo").onclick = () => travel(undoStack, redoStack);
$("redo").onclick = () => travel(redoStack, undoStack);
$("copy").onclick = () => { const L = layer(); if (!L) return pasteLayer(); act(() => {
  const c = JSON.parse(JSON.stringify(L)); c.id = uid(); P.layers.splice(P.layers.indexOf(L) + 1, 0, c); sel = c.id;
  if (c.type === "camera") copyLinks(L.id, c.id);
})(); };
$("zoom").onclick = () => { pps = pps >= 120 ? 30 : pps * 2; timeline(); };
$("fab").onclick = () => open_("add");
document.addEventListener("visibilitychange", () => { if (document.hidden) { pause(); if (saveTimer) saveDraft(); } });
onresize = draw;
// Draw again once the bundled fonts have loaded.
if (document.fonts) {
  document.fonts.onloadingdone = () => draw();
  for (const f of ["Nastaliq","Naskh","Kufi"]) document.fonts.load(`32px "MRM ${f}"`, "ا").catch(() => {});
  for (const f of ["Italiana","Gloock","Baskerville","Poiret","Handwriting","Erica","Young"]) document.fonts.load(`32px "MRM ${f}"`).catch(() => {});
}
goHome().then(checkIncoming);
