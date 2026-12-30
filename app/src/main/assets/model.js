"use strict";
const MAX_MUSIC = 30 * 1024 * 1024, MAX_FILE = 80 * 1024 * 1024;
const RATIOS = {"16:9":[16,9], "9:16":[9,16], "4:5":[4,5], "1:1":[1,1], "4:3":[4,3]};
const RESOLUTIONS = [540, 720, 1080], RATES = [24, 30, 60];
const FONTS = ["serif","sans-serif","cursive","monospace","fantasy","italiana","gloock","baskerville","poiret","handwriting","erica","youngserif","nastaliq","naskh","kufi"];
const ALIGNS = ["center","left","right"];
const BLENDS = ["source-over","lighter","screen","multiply","overlay","darken","lighten","difference"];
const SHAPES = ["circle","square","rounded","triangle","diamond","pentagon","hexagon","star","flower","heart","arrow","plus","ring","arc","pie","line","parallelogram","trapezoid"];
// Lines that are not closed: they take arrowheads and are drawn as outlines only.
const OPEN_SHAPES = ["straight","zigzag","wave","swoosh","checkline"];
const CAPS = ["round","butt","square"], JOINS = ["round","miter","bevel"], DASHES = ["solid","dashed","dotted"],
  ALIGN_STROKE = ["center","outside","inside"], HEADS = ["none","arrow","circle","square","diamond"];
const FILLS = ["solid","gradient","none"];
const MASKS = ["none","clip","cut"];
const PARTICLES = ["none","petals","confetti","snow"];
const TRANSFORM = {x:["Position X",-2000,2000,0], y:["Position Y",-2000,2000,0], scale:["Scale",0,6,1], rot:["Rotation",-720,720,0], opacity:["Opacity",0,1,1],
  sx:["Width",-50,50,1], sy:["Height",-50,50,1], skx:["X Skew",-80,80,0], sky:["Y Skew",-80,80,0],
  z:["Depth",-900,3000,0], rx:["Rotate X",-720,720,0], ry:["Rotate Y",-720,720,0],
  pvx:["Pivot X",-5000,5000,0], pvy:["Pivot Y",-5000,5000,0]};
const EFFECTS = {
  blur:{cat:"Blur",name:"Gaussian Blur",p:{radius:[0,40,8]}},
  glow:{cat:"Light",name:"Glow",p:{size:[0,60,20]}},
  exposure:{cat:"Color",name:"Exposure",p:{amount:[0,3,1.3]}},
  contrast:{cat:"Color",name:"Contrast",p:{amount:[0,3,1.4]}},
  saturation:{cat:"Color",name:"Saturation",p:{amount:[0,3,1.6]}},
  hue:{cat:"Color",name:"Hue Shift",p:{degrees:[-180,180,90]}},
  gray:{cat:"Color",name:"Black & White",p:{amount:[0,1,1]}},
  invert:{cat:"Color",name:"Invert",p:{amount:[0,1,1]}},
  chroma:{cat:"Color",name:"Chroma Key",only:["image","video"],p:{tolerance:[0,255,90]}},
  shake:{cat:"Move",name:"Shake",p:{amount:[0,80,14],speed:[1,30,12]}},
  swing:{cat:"Move",name:"Swing",p:{angle:[0,90,15],speed:[0,10,1.5]}},
  pulse:{cat:"Move",name:"Pulse",p:{amount:[0,1,.12],speed:[0,10,1.5]}},
  float:{cat:"Move",name:"Float",p:{distance:[0,200,25],speed:[0,5,.6]}},
  spin:{cat:"Move",name:"Auto Spin",p:{speed:[-720,720,90]}},
  squeeze:{cat:"Distortion",name:"Squeeze",p:{amount:[-.9,.9,.3]}},
  flip:{cat:"3D",name:"Card Flip",p:{speed:[0,5,.5]}},
  wipe:{cat:"Reveal",name:"Wipe",p:{progress:[0,100,100],angle:[-180,180,0]}},
  iris:{cat:"Reveal",name:"Circle Reveal",p:{progress:[0,100,100]}},
  blinds:{cat:"Reveal",name:"Blinds",p:{progress:[0,100,100],strips:[2,30,8]}},
  shine:{cat:"Light",name:"Shine Sweep",p:{speed:[0,3,.5],width:[.05,1,.3],strength:[0,1,.8]}},
  flicker:{cat:"Light",name:"Flicker",p:{amount:[0,1,.5],speed:[1,30,8]}},
  flow:{cat:"Color",name:"Gradient Flow",p:{speed:[-3,3,.4]}},
  repeat:{cat:"Repeat",name:"Repeat",p:{count:[1,12,3],dx:[-500,500,0],dy:[-500,500,110]}},
  draw:{cat:"Drawing",name:"Drawing Progress",only:"shape",p:{start:[0,100,0],end:[0,100,100]}},
  progress:{cat:"Text",name:"Text Progress",only:"text",p:{start:[0,100,0],end:[0,100,100]}},
  words:{cat:"Text",name:"Word by Word",only:"text",p:{progress:[0,100,100],rise:[-200,200,30]}},
  lines:{cat:"Text",name:"Line by Line",only:"text",p:{progress:[0,100,100],rise:[-200,200,40]}}
};
const CURVES = {"Linear":[0,0,1,1], "Ease in":[.55,0,1,.45], "Ease out":[0,.55,.45,1], "Smooth":[.65,0,.35,1], "Overshoot":[.34,1.56,.64,1]};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seq = 1;
const uid = () => "i" + Date.now().toString(36) + (seq++).toString(36);
const prop = v => ({v, k:[]});

/* ---------- animation ---------- */
function bezier(b, u){
  const [x1, y1, x2, y2] = b, at = (a, c, s) => 3*a*s*(1-s)*(1-s) + 3*c*s*s*(1-s) + s*s*s;
  let lo = 0, hi = 1, s = u;
  for (let i = 0; i < 24; i++) { s = (lo + hi) / 2; if (at(x1, x2, s) < u) lo = s; else hi = s; }
  return at(y1, y2, s);
}
// Easing other than bezier: p and q (0…1) are what the handle on the graph sets.
const EASES = {bezier:"Cubic bezier easing", bounce:"Bounce", elastic:"Elastic", cyclic:"Cyclic", random:"Random", steps:"Steps", jitter:"Random steps"};
const EASE_DEFAULTS = {bounce:[.25,.75], elastic:[.18,.55], cyclic:[.2,1], random:[.3,.5], steps:[.25,0], jitter:[.2,.5]};
const noise = i => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
function shape_(e, p, q, u){
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (e === "bounce") {
    const d = clamp(p, .05, .6), t0 = d / 2;
    if (u < t0) return (u / t0) ** 2;
    const r = clamp(1 - d / (1 - t0), .2, .92);
    let from = t0, span = d, depth = clamp(q, 0, 1);
    for (let i = 0; i < 16; i++) {
      if (u < from + span) { const x = (u - from) / span; return 1 - depth * 4 * x * (1 - x); }
      from += span; span *= r; depth *= r;
    }
    return 1;
  }
  if (e === "elastic") {
    const half = clamp(p, .04, .5), c = -Math.log(clamp(q, .02, .95)) / half;
    return 1 - Math.exp(-c * u) * Math.cos(Math.PI * u / half) * (1 - u ** 6);
  }
  if (e === "cyclic") {
    const n = Math.max(0, Math.round((1 / clamp(p, .04, 1) - 1) / 2));
    return .5 - clamp(q, 0, 1) * Math.cos(Math.PI * (2 * n + 1) * u) / 2 + (1 - clamp(q, 0, 1)) * (u - .5);
  }
  const n = clamp(Math.round(1 / clamp(p, .02, 1)), 1, 50);
  if (e === "random") {
    const x = u * n * 2, i = Math.floor(x), f = x - i;
    return u + clamp(q, 0, 1) * (noise(i) * (1 - f) + noise(i + 1) * f) * Math.sin(Math.PI * u) * .6;
  }
  const i = Math.floor(u * n + 1e-9);
  if (e === "jitter") return i / n + (i ? clamp(q, 0, 1) * noise(i) * .5 : 0);
  return i / n;
}
// How far along (0…1) the change from keyframe k to the next one is at time fraction u.
function ease(k, u){
  if (!k.e) return bezier(k.b, u);
  return k.r ? 1 - shape_(k.e, k.p, k.q, 1 - u) : shape_(k.e, k.p, k.q, u);
}
const easeExtras = k => ({
  ...(Object.hasOwn(EASE_DEFAULTS, k?.e) ? {e:k.e, p:clamp(Number.isFinite(+k.p) ? +k.p : EASE_DEFAULTS[k.e][0], 0, 1), q:clamp(Number.isFinite(+k.q) ? +k.q : EASE_DEFAULTS[k.e][1], 0, 1)} : {}),
  ...(Object.hasOwn(EASE_DEFAULTS, k?.e) && (k.r === true || k.r === "true") ? {r:true} : {})});

const mixHex = (a, b, u) => "#" + [1, 3, 5].map(i => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(clamp(x + (y - x) * u, 0, 255)).toString(16).padStart(2, "0");
}).join("");
function value(p, t){
  const k = p.k;
  if (!k.length) return p.v;
  if (t <= k[0].t) return k[0].v;
  for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
    const a = k[i-1], b = k[i], u = (t - a.t) / (b.t - a.t || 1);
    return u >= 1 ? b.v : a.h ? a.v : typeof a.v === "string" ? mixHex(a.v, b.v, ease(a, u)) : a.v + (b.v - a.v) * ease(a, u);
  }
  return k[k.length-1].v;
}
const keyAt = (p, t) => p.k.find(k => Math.abs(k.t - t) < .06);
function addKey(p, t, v, curve = CURVES.Smooth){
  const k = keyAt(p, t);
  if (k) k.v = v;
  else { p.k.push({t:+t.toFixed(2), v, h:false, b:[...curve]}); p.k.sort((a, b) => a.t - b.t); }
}

/* ---------- layers, presets, templates ---------- */
function newLayer(type, extra = {}){
  const L = {id:uid(), type, name:type, hidden:false, start:0, end:8, text:"Your text", font:"serif", size:64, bold:false, italic:false, align:"center",
    underline:false, strike:false, caps:false, spacing:0, leading:1, curve:0, boxOn:false, boxColor:"#000000", boxAlpha:.5, boxPad:20, boxRound:16,
    shape:"square", w:240, h:240, asset:"", fill:"solid", color:"#ffffff", color2:"#f2c76e", alpha:1, gtype:"linear", gx1:0, gy1:-.5, gx2:0, gy2:.5, speed:1, trimIn:0, vol:1, srcLen:0, cropX:0, cropY:0, cropW:1, cropH:1, wash:"#000000", washA:0, keepColours:false, morph:[], mids:[], mask:"none", media:"", tinted:false, links:[],
    stroke:0, strokeColor:"#f2c76e", cap:"round", join:"round", dash:"solid", strokeAlign:"center", startHead:"none", endHead:"none",
    shadow:12, shadowOn:false, shadowColor:"#000000", shadowAlpha:.8, shx:0, shy:6, flipX:false, flipY:false, blend:"source-over", fx:[]};
  for (const k in TRANSFORM) L[k] = prop(TRANSFORM[k][3]);
  L.colorKeys = prop("#ffffff");
  L.ramp = prop(1);
  return Object.assign(L, extra);
}
function newEffect(type){
  const fx = {type, color:"#00ff00", p:{}};
  for (const [n, d] of Object.entries(EFFECTS[type].p)) fx.p[n] = prop(d[2]);
  return fx;
}
const PRESETS = ["Fade in","Fade out","Slide up","Slide down","Slide left","Slide right","Zoom in","Zoom out","Spin in","Pop","Typewriter","Word by word","Line by line","Clear"];
function applyPreset(L, name){
  const len = L.end - L.start, d = Math.min(.8, len / 2);
  const move = (p, from, to, a = 0, curve = CURVES["Ease out"]) => { addKey(p, a, from, curve); addKey(p, a + d, to, curve); };
  const x = L.x.v, y = L.y.v, s = L.scale.v, o = L.opacity.v;
  const TEXT = ["progress","words","lines"];
  if (name === "Clear") { for (const k in TRANSFORM) L[k].k = []; L.fx = L.fx.filter(f => !TEXT.includes(f.type)); return; }
  if (name === "Fade out") return move(L.opacity, o, 0, len - d, CURVES["Ease in"]);
  if (name === "Zoom out") { move(L.scale, s, s * .3, len - d, CURVES["Ease in"]); return move(L.opacity, o, 0, len - d, CURVES["Ease in"]); }
  if (name === "Word by word" || name === "Line by line") {
    if (L.type !== "text") return;
    L.fx = L.fx.filter(f => !TEXT.includes(f.type));
    const fx = newEffect(name === "Word by word" ? "words" : "lines"); L.fx.push(fx);
    addKey(fx.p.progress, 0, 0, CURVES.Linear); addKey(fx.p.progress, Math.min(2.5, len), 100);
    return;
  }
  if (name === "Typewriter") {
    if (L.type !== "text") return;
    L.fx = L.fx.filter(f => !TEXT.includes(f.type));
    const fx = newEffect("progress"); L.fx.push(fx);
    addKey(fx.p.end, 0, 0, CURVES.Linear); addKey(fx.p.end, Math.min(2, len), 100);
    return;
  }
  move(L.opacity, 0, o);
  if (name === "Slide up") move(L.y, y + 150, y);
  if (name === "Slide down") move(L.y, y - 150, y);
  if (name === "Slide left") move(L.x, x + 300, x);
  if (name === "Slide right") move(L.x, x - 300, x);
  if (name === "Zoom in") move(L.scale, s * .3, s);
  if (name === "Spin in") { move(L.rot, L.rot.v - 180, L.rot.v); move(L.scale, 0, s); }
  if (name === "Pop") move(L.scale, 0, s, 0, CURVES.Overshoot);
}

// How loud the music is at a moment, 0 to 1.
const musicGain = (p, t) => clamp(p.vol * (p.fadeIn ? clamp(t / p.fadeIn, 0, 1) : 1) * (p.fadeOut ? clamp((p.duration - t) / p.fadeOut, 0, 1) : 1), 0, 1);

function newProject(o = {}){
  return {name:"New Project", ratio:"9:16", res:720, fps:30, duration:8, bg:"gradient", bg1:"#2a0f1d", bg2:"#6e2440",
    particles:"none", particleColor:"#f2c76e", music:"", musicSpeed:1, vol:1, fadeIn:0, fadeOut:0, musicStart:0, marks:[], decor:"", event:0, opening:"none", openingText:"You're invited", place:"", rsvp:"", eventName:"", extra:[], layers:[], ...o};
}
/* ---------- fitting a card to another size ---------- */
// Places move with the card; sizes change by one amount, so nothing is squashed, and going back to the
// first size restores it. A frame that went round the whole card still does; a photo behind it still covers it.
function fitLayers(p, from, to){
  const [W1, H1] = stageSize({ratio:from}), [W2, H2] = stageSize({ratio:to});
  const wide = W2 / W1, tall = H2 / H1, unit = (W, H) => Math.min(W / 720, H / 1280), size = unit(W2, H2) / unit(W1, H1);
  const by = (pr, f) => { pr.v = +(pr.v * f).toFixed(4); for (const k of pr.k) k.v = +(k.v * f).toFixed(4); };
  for (const L of p.layers) {
    by(L.x, wide); by(L.y, tall);
    if (L.type === "camera") continue;
    const s = Math.abs(L.scale.v) || 1, full = (L.type === "shape" || L.type === "image") && L.w * s * Math.abs(L.sx.v) >= W1 * .85 && L.h * s * Math.abs(L.sy.v) >= H1 * .85;
    if (!full) { by(L.scale, size); by(L.pvx, size); by(L.pvy, size); }
    else if (L.type === "shape") { by(L.sx, wide); by(L.sy, tall); }
    else by(L.scale, Math.max(wide, tall));
  }
}
const TEMPLATES = {wedding:"Wedding", birthday:"Birthday", mehndi:"Mehndi", nikah:"Nikah (Urdu)", walima:"Walima (Urdu)", eid:"Eid Mubarak", aqiqah:"Aqiqah"};
function template(kind){
  const look = {
    wedding:["#2a0f1d","#6e2440","#f2c76e","petals","Wedding Invitation","Ali & Sara","Together with our families,\nwe invite you to celebrate with us.","Saturday, 20 February 2027","7:00 PM","Royal Garden Hall, Lahore"],
    birthday:["#10204f","#4b2a8c","#ffd23f","confetti","Birthday Party","Hamza turns 7","Come join the fun, games and cake!","Sunday, 14 March 2027","5:00 PM","House 12, Model Town"],
    mehndi:["#0d3b2e","#8a6a00","#ffe08a","petals","Mehndi Night","Sara's Mehndi","An evening of colour, music and dance.","Thursday, 18 February 2027","8:00 PM","Family Home, Gulberg"],
    nikah:["#062e2a","#0f5c4f","#f2d58a","petals","دعوتِ نکاح","علی اور سارہ","آپ کی شرکت ہمارے لیے\nخوشی کا باعث ہوگی","ہفتہ، 20 فروری 2027","بعد نمازِ عصر","جامع مسجد، لاہور"],
    walima:["#1b1035","#5a2a6e","#ffd9a0","confetti","دعوتِ ولیمہ","علی اور سارہ","ہماری خوشی میں شامل ہو کر\nدعاؤں سے نوازیں","اتوار، 21 فروری 2027","رات 8 بجے","رائل گارڈن ہال، لاہور"],
    eid:["#071a3d","#144a6b","#ffe29a","snow","Eid Mubarak","عید مبارک","May this Eid bring peace\nand joy to your home.","Join us for Eid lunch","1:00 PM","Our Home, Johar Town"],
    aqiqah:["#3a1f4d","#b45a7a","#fff0c2","confetti","Aqiqah Ceremony","Baby Ayaan","With grateful hearts we invite you\nto pray for our little one.","Friday, 5 March 2027","1:30 PM","Family Home, DHA"]
  }[kind];
  const [bg1, bg2, accent, particles, ...words] = look;
  const p = newProject({name:words[0], bg1, bg2, particles, particleColor:accent});
  const frame = newLayer("shape", {name:"Frame", w:660, h:1220, fill:"none", stroke:4, strokeColor:accent});
  applyPreset(frame, "Zoom in"); p.layers.push(frame);
  // Urdu cards use Nastaliq, which needs taller rows, and their lines arrive word by word.
  const urdu = kind === "nikah" || kind === "walima";
  const rows = urdu
    ? [["Heading",-450,70,.2,accent], ["Names",-230,82,.9,"#ffffff"], ["Message",0,36,1.6,"#ffffff"],
      ["Date",230,38,3.2,accent], ["Time",345,34,3.5,"#ffffff"], ["Venue",460,34,3.8,"#ffffff"]]
    : [["Heading",-450,56,.2,accent,{italic:true}], ["Names",-160,80,.9,"#ffffff",{bold:true}], ["Message",0,30,1.6,"#ffffff"],
      ["Date",170,38,2.3,accent,{bold:true}], ["Time",235,34,2.6,"#ffffff"], ["Venue",320,32,2.9,"#ffffff"]];
  rows.forEach(([name, y, size, start, color, extra], i) => {
    const L = newLayer("text", {name, text:words[i], size, color, y:prop(y), start, ...urdu && {font:"nastaliq"}, ...extra});
    applyPreset(L, urdu && name === "Message" ? "Word by word" : "Slide up"); p.layers.push(L);
  });
  return p;
}

/* ---------- one tap colour themes ---------- */
const THEMES = [
  {name:"Maroon & Gold", bg1:"#2a0f1d", bg2:"#6e2440", accent:"#f2c76e", ink:"#ffffff"},
  {name:"Royal Blue", bg1:"#08153a", bg2:"#1d3f8a", accent:"#ffd36b", ink:"#ffffff"},
  {name:"Emerald", bg1:"#05261f", bg2:"#0f5c4a", accent:"#f4d98c", ink:"#ffffff"},
  {name:"Ivory", bg1:"#fbf5ea", bg2:"#efe0c4", accent:"#9a6a12", ink:"#2b2118"},
  {name:"Blush Pink", bg1:"#fde8ee", bg2:"#f6c4d3", accent:"#b02a5b", ink:"#3a1c2a"},
  {name:"Midnight", bg1:"#050507", bg2:"#1c1c28", accent:"#e8c97a", ink:"#ffffff"},
  {name:"Purple Night", bg1:"#1b0b33", bg2:"#53238a", accent:"#ffd166", ink:"#ffffff"},
  {name:"Sunset", bg1:"#3b0d2e", bg2:"#b23a2e", accent:"#ffd98a", ink:"#ffffff"}
];
const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const lightness = c => { const [r, g, b] = rgbOf(c); return .299 * r + .587 * g + .114 * b; };
const colourful = c => { const v = rgbOf(c); return Math.max(...v) - Math.min(...v) > .2; };
function toHsl(c){
  const [r, g, b] = rgbOf(c), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
  const hue = !d ? 0 : 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return [hue, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function fromHsl(hue, s, l){
  const f = n => { const k = (n + hue / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return "#" + f(0) + f(8) + f(4);
}
// The card's main colour becomes the accent. Every other colour stays as far from it in
// hue and lightness as it was, so colours that differed before still differ.
function shifted(c, main, accent){
  if (c.toLowerCase() === main.toLowerCase()) return accent;
  const [h1, s1, l1] = toHsl(c), [hm, , lm] = toHsl(main), [ha, , la] = toHsl(accent);
  const low = Math.max(.27, la - .18), high = Math.min(.75, la + .18);
  return fromHsl((ha + h1 - hm + 360) % 360, Math.max(.55, s1), Math.min(high, Math.max(low, la + (l1 - lm) * .6)));
}
// Calls fn for every colour a layer draws with, and keeps what it returns.
function eachColour(layers, fn){
  for (const L of layers) {
    if (L.type !== "group" && L.type !== "camera" && L.type !== "video") {
      for (const key of ["color", "color2", "strokeColor", "boxColor"]) L[key] = fn(L[key], L, key);
      for (const m of L.mids) m.c = fn(m.c, L, "mid");
      for (const k of L.colorKeys.k) k.v = fn(k.v, L, "key");
    }
    if (L.children) eachColour(L.children, fn);
  }
}
// Colourful things move to the theme's colours. White, black and grey things stay readable:
// what stood out against the old background becomes the ink, the rest the background colour.
function applyTheme(p, t){
  const oldLight = p.bg !== "none" && (lightness(p.bg1) + lightness(p.bg === "gradient" ? p.bg2 : p.bg1)) / 2 > .5;
  // the main colour is the one the card uses most
  const count = new Map();
  const saw = c => { if (colourful(c)) count.set(c.toLowerCase(), (count.get(c.toLowerCase()) || 0) + 1); };
  saw(p.particleColor);
  eachColour(p.layers, (c, L, key) => { if (key === "color" && L.fill !== "none" || key === "strokeColor" && L.stroke || key === "boxColor" && L.boxOn) saw(c); return c; });
  const main = [...count].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "#f2c76e";
  eachColour(p.layers, c => colourful(c) ? shifted(c, main, t.accent) : (lightness(c) > .5) !== oldLight ? t.ink : t.bg1);
  // the fixed colours inside elements (balloons, bunting, gift ribbon) follow this
  p.decor = t.accent;
  Object.assign(p, {bg1:t.bg1, bg2:t.bg2, particleColor:t.accent});
}

const isQr = L => L.keepColours || L.name === "QR code";
// Washes every photo and video in the theme's colour. A strength of 0 takes the wash off.
function washPhotos(layers, colour, strength){
  for (const L of layers) {
    if ((L.type === "image" && !L.tinted && !isQr(L)) || L.type === "video" || L.fill === "media") Object.assign(L, {wash:colour, washA:strength});
    if (L.children) washPhotos(L.children, colour, strength);
  }
}
const washedLayers = layers => layers.flatMap(L => [...(L.washA > 0 ? [L] : []), ...washedLayers(L.children || [])]);

const OPENINGS = ["none","envelope","curtain","doors"];
/* ---------- countdown to the event ---------- */
const COUNT_TOKENS = /\{(days|hours|minutes|seconds)\}/g;
function countdownText(text, event, now = Date.now()){
  if (!event || !text.includes("{")) return text;
  const left = Math.max(0, Math.floor((event - now) / 1000));
  const part = {days:Math.floor(left / 86400), hours:Math.floor(left / 3600) % 24, minutes:Math.floor(left / 60) % 60, seconds:left % 60};
  return text.replace(COUNT_TOKENS, (all, k) => k === "days" ? String(part[k]) : String(part[k]).padStart(2, "0"));
}

/* ---------- checking untrusted files ---------- */
// Rebuilds a project from known fields only, with checked types and ranges.
// The other functions of a wedding: a list, or JSON text when read from XML.
const MAX_EXTRA = 5;
function readExtra(v){
  if (typeof v === "string") try { v = JSON.parse(v); } catch (e) { v = []; }
  const text = (x, max) => typeof x === "string" ? x.slice(0, max) : "";
  return (Array.isArray(v) ? v : []).slice(0, MAX_EXTRA).map(f => ({name:text(f?.name, 40), at:clamp(+f?.at || 0, 0, 4e12), place:text(f?.place, 200)}));
}
// every function of the card, the main one first
const functionsOf = p => [{name:p.eventName, at:p.event, place:p.place}, ...p.extra];

function sanitize(s, rawAssets){
  const num = (v, a, b, d) => Number.isFinite(+v) && v !== "" && v !== null ? clamp(+v, a, b) : d;
  const str = (v, max, d = "") => typeof v === "string" ? v.slice(0, max) : d;
  const color = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d;
  const one = (v, list, d) => list.includes(v) ? v : d;
  const bool = v => v === true || v === "true";
  const assets = {};
  for (const [k, v] of Object.entries(rawAssets || {}))
    if (/^i[a-z0-9]{1,30}$/.test(k) && typeof v === "string" && /^data:(image\/(jpeg|png|webp)|audio\/[\w.+-]+|video\/(mp4|webm|quicktime|3gpp));base64,[A-Za-z0-9+/=]+$/.test(v)) assets[k] = v;
  if (!s || !Array.isArray(s.layers)) throw new Error("no layers");
  const base = newProject(), duration = num(s.duration, 1, 60, 8);
  const p = newProject({name:str(s.name, 60, base.name), ratio:one(s.ratio, Object.keys(RATIOS), "9:16"),
    res:one(+s.res, RESOLUTIONS, 720), fps:one(+s.fps, RATES, 30), duration, bg:one(s.bg, FILLS, "gradient"),
    bg1:color(s.bg1, base.bg1), bg2:color(s.bg2, base.bg2), particles:one(s.particles, PARTICLES, "none"),
    particleColor:color(s.particleColor, base.particleColor), decor:color(s.decor, ""), event:num(s.event, 0, 4e12, 0), opening:one(s.opening, OPENINGS, "none"), openingText:str(s.openingText, 40, base.openingText),
    eventName:str(s.eventName, 40), extra:readExtra(s.extra), place:str(s.place, 200), rsvp:/^[0-9]{8,15}$/.test(s.rsvp) ? String(s.rsvp) : "",
    music:assets[s.music]?.startsWith("data:audio/") ? s.music : "",
    vol:num(s.vol, 0, 1, 1), fadeIn:num(s.fadeIn, 0, 10, 0), fadeOut:num(s.fadeOut, 0, 10, 0), musicStart:num(s.musicStart, 0, 600, 0), musicSpeed:num(s.musicSpeed, .25, 4, 1)});
  // bookmarks: a list, or "1,2.5" when read from XML
  p.marks = [...new Set((Array.isArray(s.marks) ? s.marks : String(s.marks ?? "").split(","))
    .filter(v => v !== "" && v !== null && Number.isFinite(+v)).map(v => +(+v).toFixed(2)).filter(v => v >= 0 && v <= duration))]
    .sort((a, b) => a - b).slice(0, 50);
  const keys = (src, min, max, def) => ({v:num(src?.v, min, max, def), k:(Array.isArray(src?.k) ? src.k : []).slice(0, 200)
    .filter(k => k && Number.isFinite(+k.t) && Number.isFinite(+k.v))
    .map(k => ({t:clamp(+k.t, 0, 60), v:clamp(+k.v, min, max), h:bool(k.h),
      b:[0,1,2,3].map(i => num(k.b?.[i], i % 2 ? -1 : 0, i % 2 ? 2 : 1, i < 2 ? 0 : 1)), ...easeExtras(k)}))
    .sort((a, b) => a.t - b.t)});
  let count = 0;
  // Layers inside a group keep times counted from the start of the group, which may be negative after a trim.
  const layer = (l, siblings, depth) => {
    if (!l || !["text","shape","image","group","camera","video"].includes(l.type) || (l.type === "camera" && depth) || (l.type === "group" && depth >= 3) || ++count > 300) return;
    const L = newLayer(l.type);
    if (/^i[a-z0-9]{1,30}$/.test(l.id) && !siblings.some(o => o.id === l.id)) L.id = l.id;
    const low = depth ? -60 : 0, end = num(l.end, low + .1, depth ? 60 : duration, duration);
    Object.assign(L, {name:str(l.name, 40, l.type), hidden:bool(l.hidden), end, start:num(l.start, low, end - .1, Math.max(low, 0)), text:str(l.text, 300),
      font:one(l.font, FONTS, "serif"), size:num(l.size, 10, 300, 64), bold:bool(l.bold), italic:bool(l.italic),
      underline:bool(l.underline), strike:bool(l.strike), caps:bool(l.caps), spacing:num(l.spacing, -5, 40, 0), leading:num(l.leading, .7, 2.5, 1), curve:num(l.curve, -300, 300, 0),
      boxOn:bool(l.boxOn), boxColor:color(l.boxColor, "#000000"), boxAlpha:num(l.boxAlpha, 0, 1, .5), boxPad:num(l.boxPad, 0, 80, 20), boxRound:num(l.boxRound, 0, 100, 16),
      shape:one(l.shape, [...SHAPES, ...OPEN_SHAPES, "path", ...Object.keys(ELEMENTS)], "square"), align:one(l.align, ALIGNS, "center"), w:num(l.w, 4, 2000, 240), h:num(l.h, 4, 2000, 240),
      asset:assets[l.asset]?.startsWith(l.type === "video" ? "data:video/" : "data:image/") ? l.asset : "",
      speed:num(l.speed, .1, 4, 1), trimIn:num(l.trimIn, 0, 3600, 0), vol:num(l.vol, 0, 1, 1), srcLen:num(l.srcLen, 0, 3600, 0),
      cropX:num(l.cropX, 0, 1, 0), cropY:num(l.cropY, 0, 1, 0), cropW:num(l.cropW, .01, 1, 1), cropH:num(l.cropH, .01, 1, 1),
      wash:color(l.wash, "#000000"), washA:num(l.washA, 0, 1, 0), keepColours:bool(l.keepColours), fill:one(l.fill, [...FILLS, "media"], "solid"), alpha:num(l.alpha, 0, 1, 1), tinted:bool(l.tinted),
      // ids of the cameras that move this layer; "*" (also what older files meant by "linked") is every camera
      links:bool(l.linked) ? ["*"] : [...new Set((Array.isArray(l.links) ? l.links : String(l.links ?? "").split(",")).filter(v => /^(\*|i[a-z0-9]{1,30})$/.test(v)))].slice(0, 20),
      media:assets[l.media]?.startsWith("data:image/") ? l.media : "", gtype:one(l.gtype, ["linear","radial","sweep"], "linear"),
      color:color(l.color, "#ffffff"), color2:color(l.color2, "#f2c76e"),
      stroke:num(l.stroke, 0, 40, 0), strokeColor:color(l.strokeColor, "#f2c76e"), shadow:num(l.shadow, 0, 60, 0),
      cap:one(l.cap, CAPS, "round"), join:one(l.join, JOINS, "round"), dash:one(l.dash, DASHES, "solid"), strokeAlign:one(l.strokeAlign, ALIGN_STROKE, "center"),
      startHead:one(l.startHead, HEADS, "none"), endHead:one(l.endHead, HEADS, "none"),
      // older files had only a shadow size
      shadowOn:l.shadowOn === undefined ? num(l.shadow, 0, 60, 0) > 0 : bool(l.shadowOn), shadowColor:color(l.shadowColor, "#000000"), shadowAlpha:num(l.shadowAlpha, 0, 1, .8),
      shx:num(l.shx, -200, 200, 0), shy:num(l.shy, -200, 200, num(l.shadow, 0, 60, 0) / 2), flipX:bool(l.flipX), flipY:bool(l.flipY),
      blend:one(l.blend, BLENDS, "source-over"), mask:one(l.mask, MASKS, "none"), mids:cleanMids(l.mids)});
    for (const n in TRANSFORM) { const [, a, b, d] = TRANSFORM[n]; L[n] = keys(l[n], a, b, d); }
    // older files stored only an angle for the gradient
    const angle = num(l.angle, 0, 360, 90) * Math.PI / 180, dx = +(Math.cos(angle) / 2).toFixed(3), dy = +(Math.sin(angle) / 2).toFixed(3);
    Object.assign(L, {gx1:num(l.gx1, -1.5, 1.5, -dx), gy1:num(l.gy1, -1.5, 1.5, -dy), gx2:num(l.gx2, -1.5, 1.5, dx), gy2:num(l.gy2, -1.5, 1.5, dy)});
    L.ramp = keys(l.ramp, .1, 4, 1);
    L.colorKeys = {v:"#ffffff", k:(Array.isArray(l.colorKeys?.k) ? l.colorKeys.k : []).slice(0, 200)
      .filter(k => k && Number.isFinite(+k.t) && /^#[0-9a-f]{6}$/i.test(k.v))
      .map(k => ({t:clamp(+k.t, 0, 60), v:k.v, h:bool(k.h), b:[0,1,2,3].map(i => num(k.b?.[i], i % 2 ? -1 : 0, i % 2 ? 2 : 1, i < 2 ? 0 : 1)), ...easeExtras(k)}))
      .sort((a, b) => a.t - b.t)};
    for (const f of (Array.isArray(l.fx) ? l.fx : []).slice(0, 12)) {
      if (!f || !Object.hasOwn(EFFECTS, f.type)) continue;
      const fx = newEffect(f.type); fx.color = color(f.color, "#00ff00");
      for (const [n, [a, b, d]] of Object.entries(EFFECTS[f.type].p)) fx.p[n] = keys(f.p?.[n], a, b, d);
      L.fx.push(fx);
    }
    if (L.shape === "path") { L.path = cleanPath(l.path); L.morph = cleanMorph(l.morph); }
    if (L.type === "group") {
      L.children = [];
      for (const child of (Array.isArray(l.children) ? l.children : []).slice(0, 100)) layer(child, L.children, depth + 1);
    }
    siblings.push(L);
  };
  for (const l of s.layers.slice(0, 100)) layer(l, p.layers, 0);
  return {project:p, assets};
}
// Keyframes of a drawn shape: the whole set of contours at a moment.
function cleanMorph(src){
  let list = src;
  if (typeof list === "string") try { list = JSON.parse(list); } catch (e) { list = []; }
  return (Array.isArray(list) ? list : []).slice(0, 30).filter(k => k && Number.isFinite(+k.t))
    .map(k => ({t:clamp(+k.t, 0, 60), p:cleanPath(k.p)})).filter(k => k.p.length).sort((a, b) => a.t - b.t);
}
// The drawn shape at a time counted from the start of its layer. Shapes with the same points blend into each other.
function pathAt(L, t){
  const k = L.morph;
  if (!k.length) return L.path;
  if (t <= k[0].t) return k[0].p;
  for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
    const a = k[i - 1], b = k[i], u = ease({b:CURVES.Smooth}, (t - a.t) / (b.t - a.t || 1));
    if (a.p.length !== b.p.length || a.p.some((c, n) => c.p.length !== b.p[n].p.length)) return a.p;
    return a.p.map((c, n) => ({c:c.c, p:c.p.map(([x, y, s], j) => [x + (b.p[n].p[j][0] - x) * u, y + (b.p[n].p[j][1] - y) * u, s])}));
  }
  return k.at(-1).p;
}
// A video's speed can change along the clip. These count from the start of the clip.
const speedAt = (L, t) => L.ramp.k.length ? clamp(value(L.ramp, t), .1, 4) : L.speed;
// Where in the video the clip is at a time: the speed added up so far.
function sourceAt(L, t){
  if (!L.ramp.k.length) return L.trimIn + t * L.speed;
  if (t <= 0) return L.trimIn + t * speedAt(L, 0);
  const n = Math.ceil(t * 60), step = t / n;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += speedAt(L, (i + .5) * step);
  return L.trimIn + sum * step;
}
// Extra gradient colours between the two ends.
function cleanMids(src){
  let list = src;
  if (typeof list === "string") try { list = JSON.parse(list); } catch (e) { list = []; }
  return (Array.isArray(list) ? list : []).slice(0, 4).filter(m => m && Number.isFinite(+m.p) && /^#[0-9a-f]{6}$/i.test(m.c))
    .map(m => ({p:clamp(+m.p, .01, .99), c:m.c})).sort((a, b) => a.p - b.p);
}
// A drawn shape: contours of [x, y, smooth], with x and y as fractions of the layer's width and height.
function cleanPath(src){
  let list = src;
  if (typeof list === "string") try { list = JSON.parse(list); } catch (e) { list = []; }
  return (Array.isArray(list) ? list : []).slice(0, 40).map(c => ({c:c?.c === true,
    p:(Array.isArray(c?.p) ? c.p : []).slice(0, 600).filter(q => Array.isArray(q) && Number.isFinite(+q[0]) && Number.isFinite(+q[1]))
      .map(q => [clamp(+q[0], -5, 5), clamp(+q[1], -5, 5), q[2] ? 1 : 0])})).filter(c => c.p.length);
}
// Every layer, including those inside groups.
const allLayers = list => list.flatMap(l => [l, ...allLayers(l.children || [])]);
function usedAssets(p, all){
  const used = new Set([p.music, ...allLayers(p.layers).flatMap(l => [l.asset, l.media])]);
  return Object.fromEntries(Object.entries(all).filter(([k]) => used.has(k)));
}

/* ---------- .mrm (view only) and .tmrm (editable XML) ---------- */
const MRM_HEAD = "MRM3:";
const scramble = bytes => bytes.map((b, i) => b ^ (71 + i % 113));
// Stops casual editing in a text editor. It is not encryption.
function toMrm(p, assets){
  const bytes = scramble(new TextEncoder().encode(JSON.stringify({project:p, assets:usedAssets(p, assets)})));
  let bin = "";
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return MRM_HEAD + btoa(bin);
}
function fromMrm(text){
  const bin = atob(text.slice(MRM_HEAD.length)), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const d = JSON.parse(new TextDecoder().decode(scramble(bytes)));
  return sanitize(d.project, d.assets);
}

const clean = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
function toTmrm(p, assets){
  const doc = document.implementation.createDocument(null, "tmrm");
  const el = (parent, tag, attrs = {}) => {
    const e = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, clean(v));
    parent.appendChild(e); parent.appendChild(doc.createTextNode("\n"));
    return e;
  };
  const prop_ = (parent, name, pr) => {
    const e = el(parent, "prop", {name, v:pr.v});
    for (const k of pr.k) el(e, "key", {...k, b:k.b.join(",")});
  };
  const root = doc.documentElement; root.setAttribute("version", "1");
  const {layers, ...settings} = p, pe = el(root, "project", {...settings, extra:JSON.stringify(settings.extra)});
  const write = (parent, L) => {
    const {text, fx, colorKeys, ramp, children, path, mids, morph, ...plain} = L;
    for (const n in TRANSFORM) delete plain[n];
    const le = el(parent, "layer", {...plain, mids:JSON.stringify(mids), links:plain.links.join(","), ...(path && {path:JSON.stringify(path), morph:JSON.stringify(morph)})});
    el(le, "text").textContent = clean(text);
    for (const n in TRANSFORM) prop_(le, n, L[n]);
    prop_(le, "colorKeys", L.colorKeys);
    prop_(le, "ramp", ramp);
    for (const f of fx) { const fe = el(le, "effect", {type:f.type, color:f.color}); for (const [n, pr] of Object.entries(f.p)) prop_(fe, n, pr); }
    for (const child of children || []) write(le, child);
  };
  for (const L of layers) write(pe, L);
  for (const [id, data] of Object.entries(usedAssets(p, assets))) el(root, "asset", {id}).textContent = data;
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(doc);
}
function fromTmrm(text){
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("not allowed");
  const doc = new DOMParser().parseFromString(text, "text/xml"), root = doc.documentElement;
  if (root.nodeName !== "tmrm" || doc.querySelector("parsererror")) throw new Error("not tmrm");
  const kids = (e, tag) => [...e.children].filter(c => c.tagName === tag);
  const attrs = e => Object.fromEntries([...e.attributes].map(a => [a.name, a.value]));
  const props = e => Object.fromEntries(kids(e, "prop").map(pr => [pr.getAttribute("name"),
    {v:pr.getAttribute("v"), k:kids(pr, "key").map(k => ({...attrs(k), b:(k.getAttribute("b") || "").split(",")}))}]));
  const pe = kids(root, "project")[0];
  const read = (le, depth) => ({...attrs(le), text:kids(le, "text")[0]?.textContent || "", ...props(le),
    fx:kids(le, "effect").map(f => ({...attrs(f), p:props(f)})), children:depth < 4 ? kids(le, "layer").map(c => read(c, depth + 1)) : []});
  const project = {...attrs(pe), layers:kids(pe, "layer").map(le => read(le, 0))};
  return sanitize(project, Object.fromEntries(kids(root, "asset").map(a => [a.getAttribute("id"), a.textContent])));
}

/* ---------- drafts ---------- */
const memory = new Map(); // used only if the database is unavailable
const database = new Promise(done => {
  try {
    const r = indexedDB.open("mrm", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("drafts", {keyPath:"id"});
    r.onsuccess = () => done(r.result); r.onerror = () => done(null);
  } catch (e) { done(null); }
});
async function store(mode, run){
  const db = await database;
  if (!db) return null;
  return new Promise((ok, no) => {
    const tx = db.transaction("drafts", mode), req = run(tx.objectStore("drafts"));
    tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const putDraft = async d => { memory.set(d.id, d); await store("readwrite", s => s.put(d)); };
const deleteDraft = async id => { memory.delete(id); await store("readwrite", s => s.delete(id)); };
const allDrafts = async () => ((await store("readonly", s => s.getAll())) || [...memory.values()]).sort((a, b) => b.updated - a.updated);
