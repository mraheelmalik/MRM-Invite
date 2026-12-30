"use strict";
const images = {}, keyed = {};
let redraw = () => {};

// The short side of the picture is always 720 units; positions are measured from the centre.
function stageSize(p){
  const [a, b] = RATIOS[p.ratio];
  return a < b ? [720, 720 * b / a] : [720 * a / b, 720];
}
function image(assets, id){
  const src = assets[id];
  if (!src) return null;
  let im = images[id];
  if (!im || im.src !== src) { im = images[id] = new Image(); im.onload = () => redraw(); im.src = src; }
  return im.complete && im.width ? im : null;
}
// Video layers: each has its own element, moved to the moment being drawn.
const videos = new Map(), videoUrls = new Map();
const videoClock = {playing:false, silent:false, passive:false, stamp:0};
function blobUrl(data){
  if (!videoUrls.has(data)) {
    const comma = data.indexOf(","), bytes = Uint8Array.from(atob(data.slice(comma + 1)), c => c.charCodeAt(0));
    videoUrls.set(data, URL.createObjectURL(new Blob([bytes], {type:data.slice(5, data.indexOf(";"))})));
  }
  return videoUrls.get(data);
}
function videoFrame(L, assets, t){
  const data = assets[L.asset];
  if (!data) return null;
  let v = videos.get(L.id);
  if (!v || v.data !== data) {
    const el = document.createElement("video");
    el.muted = true; el.playsInline = true; el.preload = "auto"; el.preservesPitch = false;
    const entry = {el, data, still:null};
    // the last frame is kept to show while the video is moving to another moment
    el.onloadeddata = el.onseeked = () => {
      if (!entry.still) entry.still = document.createElement("canvas");
      entry.still.width = el.videoWidth; entry.still.height = el.videoHeight;
      entry.still.getContext("2d").drawImage(el, 0, 0);
      if (!videoClock.playing) redraw();
    };
    el.src = blobUrl(data);
    videos.set(L.id, v = entry);
  }
  const el = v.el; v.used = videoClock.stamp;
  // a draft thumbnail must not move the video away from what the preview shows
  if (videoClock.passive || el.readyState < 1) return el.readyState >= 2 && !el.seeking ? el : v.still;
  // a video prepared on the phone may not say how long it is
  const end = Math.max(0, (Number.isFinite(el.duration) ? el.duration : L.srcLen) - .05), want = clamp(sourceAt(L, t), 0, end);
  if (videoClock.playing && want < end) {
    el.playbackRate = speedAt(L, t); el.volume = L.vol; el.muted = videoClock.silent || L.vol === 0;
    if (el.paused) { el.currentTime = want; el.play().catch(() => {}); }
    else if (Math.abs(el.currentTime - want) > .3) el.currentTime = want;
  } else {
    if (!el.paused) el.pause();
    if (Math.abs(el.currentTime - want) > .02 && !el.seeking) el.currentTime = want;
  }
  return el.readyState >= 2 && !el.seeking ? el : v.still;
}
// Stops every video that the last drawing did not use, or all of them.
function pauseVideos(all){ for (const v of videos.values()) if (all || v.used !== videoClock.stamp) v.el.pause(); }

function chromaKey(im, id, color, tolerance){
  const key = `${color}:${Math.round(tolerance / 5)}`;
  if (keyed[id]?.key === key && keyed[id].src === im.src) return keyed[id].canvas;
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const x = c.getContext("2d"); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), px = d.data;
  const [r, gr, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < px.length; i += 4) if (Math.hypot(px[i] - r, px[i+1] - gr, px[i+2] - b) < tolerance) px[i+3] = 0;
  x.putImageData(d, 0, 0);
  keyed[id] = {key, src:im.src, canvas:c};
  return c;
}

// Chroma key for moving pictures, done by the graphics chip because it runs on every frame.
let keyGL = null;
function keyer(){
  if (keyGL !== null) return keyGL;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl");
  if (!gl) return keyGL = false;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, "attribute vec2 uv; varying vec2 at; void main(){ at = uv; gl_Position = vec4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0); }"],
    [gl.FRAGMENT_SHADER, "precision mediump float; uniform sampler2D picture; uniform vec3 key; uniform float limit; varying vec2 at; void main(){ vec4 c = texture2D(picture, at); float a = step(limit, distance(c.rgb, key)); gl_FragColor = vec4(c.rgb * a, c.a * a); }"]]) {
    const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return keyGL = false;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 1,1]), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, "uv");
  gl.enableVertexAttribArray(uv); gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [name, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, val);
  return keyGL = {canvas, gl, key:gl.getUniformLocation(program, "key"), limit:gl.getUniformLocation(program, "limit")};
}
function keyFrame(source, color, tolerance){
  const k = keyer(), w = source.videoWidth || source.width, h = source.videoHeight || source.height;
  if (!k || !w) return source;
  const {canvas, gl} = k;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.uniform3f(k.key, ...[1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255));
  gl.uniform1f(k.limit, tolerance / 255);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return canvas;
}

// Bundled Noto fonts, with the phone's own fonts as a fallback.
const FONT_STACKS = {nastaliq:'"MRM Nastaliq", "Noto Nastaliq Urdu", serif', naskh:'"MRM Naskh", "Noto Naskh Arabic", serif', kufi:'"MRM Kufi", "Noto Kufi Arabic", sans-serif',
  // bundled decorative fonts (SIL Open Font License); their licences sit beside them
  italiana:'"MRM Italiana", serif', gloock:'"MRM Gloock", serif', baskerville:'"MRM Baskerville", serif', poiret:'"MRM Poiret", sans-serif',
  handwriting:'"MRM Handwriting", cursive', erica:'"MRM Erica", sans-serif', youngserif:'"MRM Young", serif'};
const fontOf = L => `${L.italic ? "italic " : ""}${L.bold ? "bold " : ""}${L.size}px ${FONT_STACKS[L.font] || L.font}`;
const lineHeight = L => L.size * (L.font === "nastaliq" ? 2.1 : L.font === "naskh" ? 1.7 : 1.35) * L.leading;
// A line reads right to left if its first letter belongs to a right-to-left script.
const isRtl = s => /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u.test(s);
// when the card being drawn counts down to
let eventAt = 0;
const measure = document.createElement("canvas").getContext("2d");
// Letters that join each other: they are never spaced apart or set one by one.
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}]/u;
function setType(g, L, line){
  g.font = fontOf(L);
  if ("letterSpacing" in g) g.letterSpacing = (JOINED.test(line) ? 0 : L.spacing) + "px";
}
const shownText = L => { const t = countdownText(L.text, eventAt); return L.caps ? t.toUpperCase() : t; };
// The lines of a text layer, the space they take and, for curved text, the circle they follow.
function textLayout(L){
  const lines = shownText(L).split("\n"), lh = lineHeight(L);
  const widths = lines.map(s => { setType(measure, L, s); return measure.measureText(s).width; });
  let w = Math.max(20, ...widths), h = lines.length * lh, arc = null;
  if (Math.abs(L.curve) >= 5) {
    // the widest line covers the chosen angle of the circle
    const angle = Math.abs(L.curve) * Math.PI / 180, radius = w / angle, half = angle / 2;
    arc = {radius, sign:Math.sign(L.curve), sag:radius * (1 - Math.cos(half))};
    w = 2 * radius * (half > Math.PI / 2 ? 1 : Math.sin(half)) + L.size; h += arc.sag;
  }
  return {lines, widths, lh, w, h, arc};
}
function box(L){
  if (L.type !== "text") return [L.w, L.h];
  const {w, h} = textLayout(L), pad = L.boxOn ? L.boxPad * 2 : 0;
  return [w + pad, h + pad];
}

function shapePath(g, shape, w, h, path){
  const pts = list => { list.forEach(([x, y], i) => i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)); g.closePath(); };
  const ngon = (n, r2 = null) => pts(Array.from({length:r2 ? n * 2 : n}, (_, i) => {
    const a = i * Math.PI * 2 / (r2 ? n * 2 : n) - Math.PI / 2, r = r2 && i % 2 ? r2 : .5;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }));
  g.beginPath();
  switch (shape) {
    case "circle": g.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI * 2); break;
    case "rounded": g.roundRect(-w/2, -h/2, w, h, Math.min(w, h) * .2); break;
    case "triangle": pts([[0,-.5],[.5,.5],[-.5,.5]]); break;
    case "diamond": pts([[0,-.5],[.5,0],[0,.5],[-.5,0]]); break;
    case "pentagon": ngon(5); break;
    case "hexagon": ngon(6); break;
    case "star": ngon(5, .22); break;
    case "flower":
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4 - Math.PI / 2; g.moveTo(0, 0); g.ellipse(Math.cos(a)*w*.25, Math.sin(a)*h*.25, w*.25, h*.16, a, 0, Math.PI * 2); }
      break;
    case "heart":
      g.moveTo(0, h*.5); g.bezierCurveTo(-w*.1, h*.35, -w*.5, h*.08, -w*.5, -h*.17); g.bezierCurveTo(-w*.5, -h*.55, -w*.08, -h*.58, 0, -h*.25);
      g.bezierCurveTo(w*.08, -h*.58, w*.5, -h*.55, w*.5, -h*.17); g.bezierCurveTo(w*.5, h*.08, w*.1, h*.35, 0, h*.5); break;
    case "arrow": pts([[-.5,-.15],[.05,-.15],[.05,-.4],[.5,0],[.05,.4],[.05,.15],[-.5,.15]]); break;
    case "plus": pts([[-.17,-.5],[.17,-.5],[.17,-.17],[.5,-.17],[.5,.17],[.17,.17],[.17,.5],[-.17,.5],[-.17,.17],[-.5,.17],[-.5,-.17],[-.17,-.17]]); break;
    case "ring": g.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI * 2); g.ellipse(0, 0, w*.34, h*.34, 0, Math.PI * 2, 0, true); break;
    case "arc": g.ellipse(0, 0, w/2, h/2, 0, -.3, Math.PI * 1.5); g.ellipse(0, 0, w*.38, h*.38, 0, Math.PI * 1.5, -.3, true); g.closePath(); break;
    case "pie": g.moveTo(0, 0); g.ellipse(0, 0, w/2, h/2, 0, 0, Math.PI * 1.7); g.closePath(); break;
    case "line": g.rect(-w/2, -h*.04, w, h*.08); break;
    case "parallelogram": pts([[-.25,-.35],[.5,-.35],[.25,.35],[-.5,.35]]); break;
    case "trapezoid": pts([[-.3,-.4],[.3,-.4],[.5,.4],[-.5,.4]]); break;
    case "straight": g.moveTo(-w/2, 0); g.lineTo(w/2, 0); break;
    case "zigzag": [[-.5,.5],[-.25,-.5],[0,.5],[.25,-.5],[.5,.5]].forEach(([x, y], i) => i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h)); break;
    case "wave": g.moveTo(-w/2, 0); g.bezierCurveTo(-w*.33, -h*.65, -w*.17, -h*.65, 0, 0); g.bezierCurveTo(w*.17, h*.65, w*.33, h*.65, w/2, 0); break;
    case "swoosh": g.moveTo(-w/2, h*.3); g.bezierCurveTo(-w*.15, -h*.9, w*.15, h*.9, w/2, -h*.3); break;
    case "checkline": g.moveTo(-w/2, 0); g.lineTo(-w*.15, h/2); g.lineTo(w/2, -h/2); break;
    case "path": for (const c of path || []) contourPath(g, c, w, h); break;
    default: g.rect(-w/2, -h/2, w, h);
  }
}
// Smooth points get tangents that follow their neighbours; corners stay sharp.
function contourPath(g, c, w, h){
  const n = c.p.length, at = i => c.c ? c.p[(i + n) % n] : c.p[clamp(i, 0, n - 1)];
  if (!n) return;
  g.moveTo(c.p[0][0] * w, c.p[0][1] * h);
  for (let i = 0; i < (c.c ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1);
    if (!a[2] && !b[2]) { g.lineTo(b[0] * w, b[1] * h); continue; }
    const before = at(i - 1), after = at(i + 2);
    const c1 = a[2] ? [a[0] + (b[0] - before[0]) / 6, a[1] + (b[1] - before[1]) / 6] : a;
    const c2 = b[2] ? [b[0] - (after[0] - a[0]) / 6, b[1] - (after[1] - a[1]) / 6] : b;
    g.bezierCurveTo(c1[0] * w, c1[1] * h, c2[0] * w, c2[1] * h, b[0] * w, b[1] * h);
  }
  if (c.c) g.closePath();
}
// The outline of a shape as lists of points, so that it can be drawn partly and given arrowheads.
function outline(shape, w, h, path){
  const lines = [];
  let line = null;
  const add = (x, y) => line.pts.push([x, y]);
  const open = (x, y) => { line = {pts:[[x, y]], closed:false}; lines.push(line); };
  const last = () => line.pts[line.pts.length - 1];
  const to = (x, y) => line ? add(x, y) : open(x, y);
  const oval = (cx, cy, rx, ry, rot, a, b, ccw) => {
    let d = b - a;
    if (ccw) { while (d > 0) d -= Math.PI * 2; if (d < -Math.PI * 2 || a - b >= Math.PI * 2) d = -Math.PI * 2; }
    else { while (d < 0) d += Math.PI * 2; if (b - a >= Math.PI * 2) d = Math.PI * 2; }
    for (let i = 0; i <= 64; i++) { const t = a + d * i / 64, x = Math.cos(t) * rx, y = Math.sin(t) * ry; to(cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)); }
  };
  const rect = (x, y, rw, rh) => { open(x, y); add(x + rw, y); add(x + rw, y + rh); add(x, y + rh); line.closed = true; line = null; };
  shapePath({
    beginPath(){}, moveTo:open, lineTo:to,
    closePath(){ if (line) { line.closed = true; line = null; } },
    bezierCurveTo(a, b, c, d, e, f){
      const [x, y] = last();
      for (let i = 1; i <= 40; i++) { const t = i / 40, u = 1 - t; add(u*u*u*x + 3*u*u*t*a + 3*u*t*t*c + t*t*t*e, u*u*u*y + 3*u*u*t*b + 3*u*t*t*d + t*t*t*f); }
    },
    ellipse:oval, rect, roundRect(x, y, rw, rh, r){
      line = null;
      for (const [cx, cy, a] of [[x + rw - r, y + r, -Math.PI / 2], [x + rw - r, y + rh - r, 0], [x + r, y + rh - r, Math.PI / 2], [x + r, y + r, Math.PI]]) oval(cx, cy, r, r, 0, a, a + Math.PI / 2);
      line.closed = true; line = null;
    }
  }, shape, w, h, path);
  // a full circle ends where it starts
  for (const l of lines) if (!l.closed && l.pts.length > 2 && Math.hypot(l.pts[0][0] - l.pts.at(-1)[0], l.pts[0][1] - l.pts.at(-1)[1]) < .5) l.closed = true;
  return lines;
}
// The part of the outline between two fractions (0…1) of its whole length.
function partOf(lines, from, to){
  const segs = [];
  let total = 0;
  lines.forEach((l, n) => {
    const pts = l.closed ? [...l.pts, l.pts[0]] : l.pts;
    for (let i = 1; i < pts.length; i++) { const len = Math.hypot(pts[i][0] - pts[i-1][0], pts[i][1] - pts[i-1][1]); if (len) { segs.push({a:pts[i-1], b:pts[i], at:total, len, n}); total += len; } }
  });
  const out = [], lo = clamp(from, 0, 1) * total, hi = clamp(to, 0, 1) * total;
  let current = -1;
  for (const s of segs) {
    const u = clamp((lo - s.at) / s.len, 0, 1), v = clamp((hi - s.at) / s.len, 0, 1);
    if (v <= u) continue;
    const at = f => [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f];
    if (s.n !== current) { out.push([at(u)]); current = s.n; }
    out.at(-1).push(at(v));
  }
  return out;
}
function head(g, kind, tip, from, size){
  const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  g.save(); g.translate(...tip); g.rotate(a); g.fillStyle = g.strokeStyle; g.setLineDash([]); g.beginPath();
  if (kind === "arrow") { g.moveTo(size * 1.2, 0); g.lineTo(-size, -size); g.lineTo(-size, size); }
  else if (kind === "circle") g.arc(0, 0, size * .8, 0, Math.PI * 2);
  else if (kind === "square") g.rect(-size * .75, -size * .75, size * 1.5, size * 1.5);
  else { g.moveTo(size, 0); g.lineTo(0, -size); g.lineTo(-size, 0); g.lineTo(0, size); }
  g.closePath(); g.fill(); g.restore();
}
const dashOf = L => L.dash === "dashed" ? [L.stroke * 2.5, L.stroke * 2] : L.dash === "dotted" ? [.01, L.stroke * 2] : [];
// A line that is not closed anywhere.
const isOpen = L => OPEN_SHAPES.includes(L.shape) || (L.shape === "path" && !(L.path || []).some(c => c.c));
// Strokes a shape's outline, partly if Drawing Progress is on, with heads on open ends.
function strokeShape(g, L, m, w, h){
  const open = isOpen(L);
  g.setLineDash(dashOf(L)); g.lineCap = L.dash === "dotted" ? "round" : L.cap;
  if (!m.draw && !(open && (L.startHead !== "none" || L.endHead !== "none"))) {
    shapePath(g, L.shape, w, h, L.path);
    if (open || L.strokeAlign === "center") return g.stroke();
    // inside or outside: draw twice as wide and keep only one half
    g.save();
    if (L.strokeAlign === "outside") { g.rect(-w * 3, -h * 3, w * 6, h * 6); g.clip("evenodd"); shapePath(g, L.shape, w, h, L.path); }
    else g.clip();
    g.lineWidth = L.stroke * 2; g.stroke(); g.restore();
    return;
  }
  const parts = partOf(outline(L.shape, w, h, L.path), ...(m.draw || [0, 1]));
  g.beginPath();
  for (const pts of parts) pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](...p));
  g.stroke();
  if (!open || !parts.length) return;
  const size = Math.max(8, L.stroke * 1.6), first = parts[0], end = parts.at(-1);
  // direction is taken a little way back from the tip so curves look right
  const back = (pts, i, step) => { let j = i; while (pts[j + step] && Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < size) j += step; return pts[j]; };
  if (L.startHead !== "none") head(g, L.startHead, first[0], back(first, 0, 1), size);
  if (L.endHead !== "none") head(g, L.endHead, end.at(-1), back(end, end.length - 1, -1), size);
}
function paint(g, fill, c1, c2, angle, w, h){
  if (fill !== "gradient") return c1;
  const a = angle * Math.PI / 180, dx = Math.cos(a) * w / 2, dy = Math.sin(a) * h / 2;
  const gr = g.createLinearGradient(-dx, -dy, dx, dy);
  gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  return gr;
}

const rgba = (hex, a) => a >= 1 ? hex : `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(",")},${a})`;
const colorAt = (L, T) => L.colorKeys.k.length ? value(L.colorKeys, T - L.start) : L.color;
// The fill of a layer whose box is w × h: a colour, a gradient or a picture.
// A photo or video frame washed in one colour. Light and dark stay, and so does transparency.
const washCanvas = document.createElement("canvas");
function wash(im, L, sx, sy, sw, sh){
  const k = Math.min(1, 1440 / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  washCanvas.width = w; washCanvas.height = h;
  const x = washCanvas.getContext("2d");
  x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
  x.globalCompositeOperation = "color"; x.globalAlpha = L.washA; x.fillStyle = L.wash; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = "destination-in"; x.globalAlpha = 1; x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
  return washCanvas;
}
function layerPaint(g, L, T, assets, w, h){
  if (L.fill === "media") {
    let im = image(assets, L.media);
    if (im && L.washA > 0) im = wash(im, L, 0, 0, im.width, im.height);
    if (!im) return rgba("#808080", L.alpha);
    const pattern = g.createPattern(im, "no-repeat"), k = Math.max(w / im.width, h / im.height);
    pattern.setTransform(new DOMMatrix([k, 0, 0, k, -im.width * k / 2, -im.height * k / 2]));
    return pattern;
  }
  if (L.fill !== "gradient") return rgba(colorAt(L, T), L.alpha);
  const x1 = L.gx1 * w, y1 = L.gy1 * h, x2 = L.gx2 * w, y2 = L.gy2 * h;
  const gr = L.gtype === "radial" ? g.createRadialGradient(x1, y1, 0, x1, y1, Math.max(1, Math.hypot(x2 - x1, y2 - y1)))
    : L.gtype === "sweep" ? g.createConicGradient(Math.atan2(y2 - y1, x2 - x1), x1, y1) : g.createLinearGradient(x1, y1, x2, y2 + (x1 === x2 && y1 === y2 ? 1 : 0));
  const stops = [{p:0, c:L.color}, ...L.mids, {p:1, c:L.color2}];
  const flow = L.fx.find(f => f.type === "flow");
  if (!flow) { for (const s of stops) gr.addColorStop(s.p, rgba(s.c, L.alpha)); return gr; }
  // flowing colours run there and back, so they repeat without a seam
  const phase = (T - L.start) * value(flow.p.speed, T - L.start);
  const at = u => {
    const x = Math.abs(((u % 2) + 2) % 2 - 1), v = 1 - x, i = stops.findIndex((s, n) => n && v <= s.p), a = stops[i - 1], b = stops[i];
    return mixHex(a.c, b.c, (v - a.p) / (b.p - a.p || 1));
  };
  for (let i = 0; i <= 24; i++) gr.addColorStop(i / 24, rgba(at(i / 24 - phase * 2), L.alpha));
  return gr;
}
const scratch = document.createElement("canvas");
// A photo or PNG recoloured with the layer's fill, keeping its transparent parts.
function tintImage(im, L, T, assets){
  scratch.width = im.width; scratch.height = im.height;
  const x = scratch.getContext("2d");
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.translate(im.width / 2, im.height / 2);
  x.fillStyle = L.fill === "none" ? "transparent" : layerPaint(x, L, T, assets, im.width, im.height);
  x.fillRect(-im.width / 2, -im.height / 2, im.width, im.height);
  return scratch;
}

// Position, size and visibility of a layer at a moment, after movement effects.
function pose(L, T){
  const t = T - L.start;
  const m = {x:value(L.x, t), y:value(L.y, t), s:value(L.scale, t), r:value(L.rot, t), o:value(L.opacity, t), sx:value(L.sx, t) * (L.flipX ? -1 : 1), sy:value(L.sy, t) * (L.flipY ? -1 : 1), kx:value(L.skx, t), ky:value(L.sky, t), z:value(L.z, t), rx:value(L.rx, t), ry:value(L.ry, t), pvx:value(L.pvx, t), pvy:value(L.pvy, t),
    filters:[], reveal:[], shine:null, glow:0, draw:null, copies:1, dx:0, dy:0, from:0, to:1, chroma:null};
  for (const f of L.fx) {
    const v = n => value(f.p[n], t), wave = n => Math.sin(t * v(n) * Math.PI * 2);
    switch (f.type) {
      case "blur": m.filters.push(["blur", v("radius")]); break;
      case "glow": m.glow = v("size"); break;
      case "exposure": m.filters.push(["brightness", v("amount")]); break;
      case "contrast": m.filters.push(["contrast", v("amount")]); break;
      case "saturation": m.filters.push(["saturate", v("amount")]); break;
      case "hue": m.filters.push(["hue-rotate", v("degrees")]); break;
      case "gray": m.filters.push(["grayscale", v("amount")]); break;
      case "invert": m.filters.push(["invert", v("amount")]); break;
      case "chroma": m.chroma = [f.color, v("tolerance")]; break;
      case "shake": m.x += Math.sin(t * v("speed") * 7.3) * v("amount"); m.y += Math.cos(t * v("speed") * 9.1) * v("amount"); break;
      case "swing": m.r += wave("speed") * v("angle"); break;
      case "pulse": m.s *= 1 + wave("speed") * v("amount"); break;
      case "float": m.y += wave("speed") * v("distance"); break;
      case "spin": m.r += t * v("speed"); break;
      case "squeeze": m.sx *= 1 - v("amount"); m.sy *= 1 + v("amount"); break;
      case "flip": m.sx *= Math.cos(t * v("speed") * Math.PI * 2); break;
      case "repeat": m.copies = Math.round(v("count")); m.dx = v("dx"); m.dy = v("dy"); break;
      case "draw": m.draw = [v("start") / 100, v("end") / 100]; break;
      case "wipe": case "iris": case "blinds":
        m.reveal.push({type:f.type, p:clamp(v("progress") / 100, 0, 1), angle:f.p.angle ? v("angle") : 0, strips:f.p.strips ? Math.round(v("strips")) : 0}); break;
      case "shine": m.shine = {at:((t * v("speed")) % 1 + 1) % 1, width:v("width"), strength:v("strength")}; break;
      case "flicker": m.o *= 1 - v("amount") * Math.abs(noise(Math.floor(t * v("speed")))); break;
      case "progress": m.from = v("start") / 100; m.to = v("end") / 100; break;
      case "words": case "lines": m.units = {type:f.type, p:clamp(v("progress") / 100, 0, 1), rise:v("rise")}; break;
    }
  }
  return m;
}

const skew = m => [1, Math.tan(m.ky * Math.PI / 180), Math.tan(m.kx * Math.PI / 180), 1, 0, 0];
// Where the camera is; layers further away move and grow less around this point.
const eye = {x:0, y:0};
const depth = m => 1200 / (1200 + m.z);
// From a layer's own coordinates to the picture's.
const layerMatrix = m => new DOMMatrix().translate(eye.x, eye.y).scale(depth(m)).translate(-eye.x, -eye.y).translate(m.x, m.y).rotate(m.r).scale(m.s * m.sx, m.s * m.sy).multiply(new DOMMatrix(skew(m)));
const onPicture = (M, x, y) => [M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f];

// Whole lines are drawn so the browser shapes and orders every script correctly.
// Text Progress reveals them with a moving window, from the side where reading starts.
function drawText(g, L, m, T, assets){
  g.textAlign = "left"; g.textBaseline = "middle";
  const {lines, widths, lh, w, h, arc} = textLayout(L), total = Array.from(lines.join("")).length;
  if (L.boxOn) {
    const [bw, bh] = box(L), was = g.globalAlpha;
    g.globalAlpha = was * L.boxAlpha; g.fillStyle = decorColour(L.boxColor);
    g.beginPath();
    if (g.roundRect) g.roundRect(-bw / 2, -bh / 2, bw, bh, Math.min(L.boxRound, bw / 2, bh / 2)); else g.rect(-bw / 2, -bh / 2, bw, bh);
    g.fill(); g.globalAlpha = was;
  }
  const first = m.from * total, last = m.to * total;
  g.fillStyle = layerPaint(g, L, T, assets, w, h);
  const paint = (line, x, y) => {
    if (L.stroke) {
      g.setLineDash(dashOf(L)); g.lineCap = L.cap; g.lineWidth = L.strokeAlign === "outside" ? L.stroke * 2 : L.stroke;
      g.strokeText(line, x, y);
    }
    if (L.fill !== "none") g.fillText(line, x, y);
    if ((L.underline || L.strike) && L.fill !== "none") {
      const width = g.measureText(line).width, thick = Math.max(1, L.size / 16);
      if (L.underline) g.fillRect(x, y + L.size * (L.font === "nastaliq" ? .85 : .45), width, thick);
      if (L.strike) g.fillRect(x, y, width, thick);
    }
  };
  // Word by Word and Line by Line: every unit fades in and settles from `rise` below its place.
  const units = m.units, words = line => [...line.matchAll(/\S+/g)];
  const count = units ? lines.reduce((n, l) => n + (units.type === "lines" ? (l.trim() ? 1 : 0) : words(l).length), 0) : 0;
  let shown = 0;
  const arrive = draw => {
    const k = clamp(units.p * count - shown++, 0, 1);
    if (k <= 0) return;
    g.save(); g.globalAlpha *= k; g.translate(0, (1 - k) * (1 - k) * units.rise); draw(); g.restore();
  };
  // Each letter (each word where letters join) is set and turned at its own place on the circle.
  const curved = (line, width, y, rtl) => {
    const joined = JOINED.test(line), parts = joined ? words(line).map(m => ({text:m[0], at:m.index})) : (() => { let at = 0; return Array.from(line, c => ({text:c, at:(at += c.length) - c.length})); })();
    let word = 0, spaceBefore = true;
    parts.forEach(part => {
      const before = g.measureText(line.slice(0, part.at)).width, own = g.measureText(line.slice(0, part.at + part.text.length)).width - before;
      const blank = !part.text.trim();
      if (!blank && spaceBefore && !joined) word = shown++;
      spaceBefore = blank;
      if (blank) return;
      const place = seen - Array.from(line).length + Array.from(line.slice(0, part.at)).length;
      if (place < Math.floor(first) || place >= Math.ceil(last)) return;
      const s = (rtl ? width - before - own : before) + own / 2 - width / 2, turn = s / arc.radius;
      let k = 1;
      if (units) k = clamp(units.p * count - (units.type === "lines" ? shown : joined ? shown++ : word), 0, 1);
      if (k <= 0) return;
      g.save();
      g.globalAlpha *= k;
      g.translate(arc.radius * Math.sin(turn), y + arc.sign * (arc.radius * (1 - Math.cos(turn)) - arc.sag / 2) + (units ? (1 - k) * (1 - k) * units.rise : 0));
      g.rotate(arc.sign * turn);
      paint(part.text, -own / 2, 0);
      g.restore();
    });
    if (units?.type === "lines" && line.trim()) shown++;
  };
  let seen = 0;
  lines.forEach((line, i) => {
    const length = Array.from(line).length;
    const a = clamp((first - seen) / (length || 1), 0, 1), b = clamp((last - seen) / (length || 1), 0, 1);
    seen += length;
    const rtl = isRtl(line);
    g.direction = rtl ? "rtl" : "ltr";
    setType(g, L, line);
    const width = widths[i], y = (i - (lines.length - 1) / 2) * lh;
    if (arc) return curved(line, width, y, rtl);
    const x = L.align === "left" ? -w / 2 : L.align === "right" ? w / 2 - width : -width / 2;
    g.save();
    if (a > 0 || b < 1) {
      const pad = L.size, from = rtl ? 1 - b : a, to = rtl ? 1 - a : b;
      const x0 = x + from * width - (from <= 0 ? pad : 0), x1 = x + to * width + (to >= 1 ? pad : 0);
      g.beginPath(); g.rect(x0, y - lh, b > a ? x1 - x0 : 0, lh * 2); g.clip();
    }
    if (!units) { if (b > a) paint(line, x, y); }
    else if (units.type === "lines") { if (line.trim()) arrive(() => { if (b > a) paint(line, x, y); }); }
    else {
      // The whole line is drawn each time and clipped to one word, so joined scripts keep their shapes.
      const list = words(line), gap = g.measureText(" ").width / 2;
      list.forEach((word, n) => arrive(() => {
        const before = g.measureText(line.slice(0, word.index)).width, after = g.measureText(line.slice(0, word.index + word[0].length)).width;
        const left = rtl ? x + width - after : x + before, right = rtl ? x + width - before : x + after;
        const atStart = rtl ? n === list.length - 1 : n === 0, atEnd = rtl ? n === 0 : n === list.length - 1;
        g.beginPath();
        g.rect(left - (atStart ? L.size : gap), y - lh, right - left + (atStart ? L.size : gap) + (atEnd ? L.size : gap), lh * 2);
        g.clip();
        if (b > a) paint(line, x, y);
      }));
    }
    g.restore();
  });
  if ("letterSpacing" in g) g.letterSpacing = "0px";
}

// A group is drawn on its own canvas first, so that its opacity, blending and effects act on the whole.
const corners = (M, x0, y0, x1, y1) => [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x, y]) => onPicture(M, x, y));
function around(points){
  const xs = points.map(p => p[0]).filter(Number.isFinite), ys = points.map(p => p[1]).filter(Number.isFinite);
  return xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : null;
}
// The area a layer paints at a moment, in the coordinates it is placed in, with room for shadow and blur.
function inside(fn){
  const x = eye.x, y = eye.y;
  eye.x = eye.y = 0;
  try { return fn(); } finally { eye.x = x; eye.y = y; }
}
function area(L, T){
  if (L.hidden || T < L.start || T > L.end) return null;
  const m = pose(L, T);
  let inner;
  if (L.type === "group") {
    const parts = inside(() => L.children.map(c => area(c, T - L.start))).filter(Boolean);
    inner = around(parts.flatMap(([a, b, c, d]) => [[a, b], [c, d]]));
  } else {
    const [w, h] = box(L), pad = (L.stroke || 0) * 2 + 20 + Math.max(w, h) * .1;
    inner = [-w / 2 - pad, -h / 2 - pad, w / 2 + pad, h / 2 + pad];
  }
  if (!inner) return null;
  const spread = 130 + (L.shadowOn ? Math.max(Math.abs(L.shx), Math.abs(L.shy)) + L.shadow : 0);
  const [x0, y0, x1, y1] = around(corners(layerMatrix(m), ...inner)) || [0, 0, 0, 0];
  const far = (m.copies - 1) || 0;
  return [x0 - spread + Math.min(0, m.dx * far), y0 - spread + Math.min(0, m.dy * far), x1 + spread + Math.max(0, m.dx * far), y1 + spread + Math.max(0, m.dy * far)];
}
const buffers = {};
function groupPicture(L, m, T, assets, k, view){
  const parts = inside(() => L.children.map(c => area(c, T - L.start))).filter(Boolean);
  // linked layers inside this still group are moved by the camera: the same move, seen from inside the group
  let Q = null, spot = null;
  if (held && anyFollows(L.children, held.spot)) { const G = layerMatrix(m); spot = held.spot; Q = G.inverse().multiply(held.M).multiply(G); }
  const content = around(parts.flatMap(([a, b, c, d]) => [[a, b], [c, d], ...(Q ? corners(Q, a, b, c, d) : [])]));
  if (!content) return null;
  // the part of the group's own space that the picture can show
  const seen = [];
  for (let c = 0; c < m.copies; c++) {
    const M = layerMatrix({...m, x:m.x + m.dx * c, y:m.y + m.dy * c}).inverse();
    seen.push(...corners(M, view[0] - 150, view[1] - 150, view[2] + 150, view[3] + 150));
  }
  const limit = around(seen);
  if (!limit) return null;
  const x0 = Math.max(content[0], limit[0]), y0 = Math.max(content[1], limit[1]), x1 = Math.min(content[2], limit[2]), y1 = Math.min(content[3], limit[3]);
  const w = x1 - x0, h = y1 - y0;
  if (!(w > 0 && h > 0)) return null;
  // sharp when the group is enlarged, without letting the canvas grow past what a phone can hold
  const zoom = clamp(Math.abs(m.s) * Math.max(Math.abs(m.sx), Math.abs(m.sy)), .25, 2);
  const res = Math.min(k * zoom, Math.sqrt(5e6 / (w * h)), 4096 / Math.max(w, h));
  const c = buffers[L.id] || (buffers[L.id] = document.createElement("canvas"));
  c.width = Math.max(1, Math.ceil(w * res)); c.height = Math.max(1, Math.ceil(h * res));
  const g = c.getContext("2d");
  g.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
  const window_ = [x0, y0, x1, y1], outer = held;
  const place = Q && ((cv, child, fn) => {
    const moved = follows(child, spot);
    held = moved ? null : {spot, M:Q};
    cv.save();
    if (moved) cv.transform(Q.a, Q.b, Q.c, Q.d, Q.e, Q.f);
    fn(moved ? around(corners(Q.inverse(), ...window_)) || window_ : window_);
    cv.restore();
  });
  held = null;
  inside(() => drawList(g, L.children, T - L.start, assets, res, window_, place));
  held = outer;
  return [c, x0, y0, c.width / res, c.height / res];
}
// Spare canvases the size of the one being drawn on, for work that must be combined in one step.
const spare = [];
let spares = 0;
function borrow(g){
  const c = spare[spares] || (spare[spares] = document.createElement("canvas"));
  spares++;
  c.width = g.canvas.width; c.height = g.canvas.height;
  const x = c.getContext("2d"); x.setTransform(g.getTransform());
  return x;
}
function stamp(g, x, blend = "source-over"){
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = blend; g.drawImage(x.canvas, 0, 0); g.restore();
  spares--;
}
const shown = (L, T) => !L.hidden && T >= L.start && T <= L.end;
// A mask layer is not seen itself: it keeps, or cuts away, what is below it in the same list.
function drawList(g, list, T, assets, k, view, place){
  const put = (c, L) => place ? place(c, L, seen => drawLayer(c, L, T, assets, k, seen)) : drawLayer(c, L, T, assets, k, view);
  // without masks, layers placed further away are drawn first
  if (!list.some(L => L.mask !== "none") && list.some(L => L.z.v || L.z.k.length))
    list = list.map(L => [L, value(L.z, T - L.start)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  let last = -1;
  list.forEach((L, i) => { if (L.mask !== "none" && shown(L, T)) last = i; });
  if (last >= 0) {
    const under = borrow(g);
    for (const L of list.slice(0, last + 1)) {
      if (L.mask === "none") put(under, L);
      else if (shown(L, T)) {
        const shape = borrow(under);
        put(shape, L);
        stamp(under, shape, L.mask === "clip" ? "destination-in" : "destination-out");
      }
    }
    stamp(g, under);
  }
  for (const L of list.slice(last + 1)) put(g, L);
}
// Hides the part of a layer that a reveal effect has not reached yet, in the layer's own coordinates.
function revealClip(g, L, r){
  if (r.p >= 1) return;
  const [w, h] = box(L), pad = (L.stroke || 0) + 40;
  g.beginPath();
  if (r.type === "iris") g.arc(0, 0, r.p * (Math.hypot(w, h) / 2 + pad), 0, Math.PI * 2);
  else if (r.type === "blinds") {
    const each = (h + pad * 2) / r.strips;
    for (let i = 0; i < r.strips; i++) g.rect(-w / 2 - pad, -h / 2 - pad + i * each, w + pad * 2, each * r.p);
  } else {
    const a = r.angle * Math.PI / 180, E = Math.abs(w / 2 * Math.cos(a)) + Math.abs(h / 2 * Math.sin(a)) + pad, R = Math.hypot(w, h) + pad;
    g.rotate(a); g.rect(-E, -R, 2 * E * r.p, 2 * R); g.rotate(-a);
  }
  g.clip();
}
function drawLayer(g, L, T, assets, k, view){
  if (!shown(L, T)) return;
  if (L.morph.length) L = {...L, path:pathAt(L, T - L.start)};
  const m = pose(L, T);
  if (!tiltOf(L, m)) return flatLayer(g, L, m, T, assets, k, view, L.blend);
  // drawn flat on a larger canvas first, then turned in space about the layer's centre
  const sheet = tiltSheet[tilts] || (tiltSheet[tilts] = document.createElement("canvas"));
  const W = g.canvas.width, H = g.canvas.height, px = Math.round(W * .3), py = Math.round(H * .3), M = g.getTransform();
  sheet.width = W + px * 2; sheet.height = H + py * 2;
  const flat = sheet.getContext("2d");
  flat.setTransform(M.a, M.b, M.c, M.d, M.e + px, M.f + py);
  const wide = [view[0] - (view[2] - view[0]) * .3, view[1] - (view[3] - view[1]) * .3, view[2] + (view[2] - view[0]) * .3, view[3] + (view[3] - view[1]) * .3];
  tilts++;
  flatLayer(flat, L, m, T, assets, k, wide, "source-over");
  tilts--;
  warp(g, sheet, px, py, ...pivotOf(M, m), m.rx * Math.PI / 180, m.ry * Math.PI / 180, L.blend, eyeDistance(M));
}
// The layer whose points or handles are being edited is shown flat, so that they sit on it.
const flatten = {id:""};
const tiltOf = (L, m) => L.id !== flatten.id && !!(m.rx % 360 || m.ry % 360);
// The point a layer turns about, on the canvas: its centre, unless it came out of a turned group.
const pivotOf = (M, m) => {
  const P0 = new DOMMatrix().translate(eye.x, eye.y).scale(depth(m)).translate(-eye.x, -eye.y);
  return onPicture(M.multiply(P0), m.x + m.pvx, m.y + m.pvy);
};
// How far the eye is from a turned layer, in canvas pixels: fixed in the picture's own units, so that
// a layer looks the same inside a group as outside it.
const eyeDistance = M => 1760 * Math.hypot(M.a, M.b);
// Where points of a turned layer land on a canvas W x H, the same way the turned picture is drawn.
function turned(S, m, points, W, H){
  const [cx, cy] = pivotOf(S, m), far = Math.max(eyeDistance(S), Math.hypot(W + Math.round(W * .3) * 2, H + Math.round(H * .3) * 2));
  const a = m.rx * Math.PI / 180, b = m.ry * Math.PI / 180;
  return points.map(q => {
    const [px, py] = onPicture(S, ...q), dx = px - cx, dy = py - cy, y = dy * Math.cos(a), z = dy * Math.sin(a);
    const x = dx * Math.cos(b) + z * Math.sin(b), f = far / (far + z * Math.cos(b) - dx * Math.sin(b));
    return [cx + x * f, cy + y * f];
  });
}
const tiltSheet = [];
let tilts = 0, tiltGL = null;
function tilter(){
  if (tiltGL !== null) return tiltGL;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl");
  if (!gl) return tiltGL = false;
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `attribute vec2 uv; uniform vec2 size, sheet, pad, mid, rx, ry; uniform float far; varying vec2 at;
    void main(){
      at = uv;
      vec2 d = uv * sheet - pad - mid;
      float y = d.y * rx.x, z = d.y * rx.y, x = d.x * ry.x + z * ry.y, depth = z * ry.x - d.x * ry.y;
      float w = (far + depth) / far;
      vec2 s = mid * w + vec2(x, y);
      gl_Position = vec4(s.x / size.x * 2.0 - w, w - s.y / size.y * 2.0, 0.0, w);
    }`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, "precision mediump float; uniform sampler2D picture; varying vec2 at; void main(){ gl_FragColor = texture2D(picture, at); }"));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return tiltGL = false;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 1,1]), gl.STATIC_DRAW);
  const uv = gl.getAttribLocation(program, "uv");
  gl.enableVertexAttribArray(uv); gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [key, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, key, val);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const where = Object.fromEntries(["size","sheet","pad","mid","rx","ry","far"].map(n => [n, gl.getUniformLocation(program, n)]));
  return tiltGL = {canvas, gl, where};
}
function warp(g, sheet, px, py, cx, cy, rx, ry, blend, distance){
  const W = g.canvas.width, H = g.canvas.height, t = tilter();
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = blend;
  if (t) {
    const {canvas, gl, where} = t;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    gl.uniform2f(where.size, W, H); gl.uniform2f(where.sheet, sheet.width, sheet.height); gl.uniform2f(where.pad, px, py); gl.uniform2f(where.mid, cx, cy);
    gl.uniform2f(where.rx, Math.cos(rx), Math.sin(rx)); gl.uniform2f(where.ry, Math.cos(ry), Math.sin(ry));
    gl.uniform1f(where.far, Math.max(distance, Math.hypot(sheet.width, sheet.height)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    g.drawImage(canvas, 0, 0);
  } else {
    // without WebGL the turn is shown without perspective
    g.translate(cx, cy); g.scale(Math.cos(ry) || .001, Math.cos(rx) || .001); g.translate(-cx - px, -cy - py); g.drawImage(sheet, 0, 0);
  }
  g.restore();
}
function flatLayer(g, L, m, T, assets, k, view, blend){
  if (!m.shine) return paintLayer(g, L, m, T, assets, k, view, blend);
  const own = borrow(g);
  paintLayer(own, L, m, T, assets, k, view, "source-over");
  // a slanted band of light crossing the layer, only where the layer has something
  const M = own.getTransform().multiply(layerMatrix(m)), [w, h] = box(L), found = around(corners(M, -w / 2, -h / 2, w / 2, h / 2));
  if (found) {
    const [x0, y0, x1, y1] = found, half = Math.max(1, m.shine.width * (x1 - x0) / 2), x = x0 - half * 2 + (x1 - x0 + half * 4) * m.shine.at, y = (y0 + y1) / 2;
    const light = own.createLinearGradient(x - half, y - half * .35, x + half, y + half * .35);
    light.addColorStop(0, "rgba(255,255,255,0)"); light.addColorStop(.5, `rgba(255,255,255,${m.shine.strength})`); light.addColorStop(1, "rgba(255,255,255,0)");
    own.setTransform(1, 0, 0, 1, 0, 0); own.globalCompositeOperation = "source-atop"; own.fillStyle = light; own.fillRect(0, 0, own.canvas.width, own.canvas.height);
  }
  stamp(g, own, blend);
}
function paintLayer(g, L, m, T, assets, k, view, blend){
  for (let c = 0; c < m.copies; c++) {
    g.save();
    if (m.z) { g.translate(eye.x, eye.y); g.scale(depth(m), depth(m)); g.translate(-eye.x, -eye.y); }
    g.translate(m.x + m.dx * c, m.y + m.dy * c); g.rotate(m.r * Math.PI / 180); g.scale(m.s * m.sx, m.s * m.sy); g.transform(...skew(m));
    g.globalAlpha = clamp(m.o, 0, 1);
    g.globalCompositeOperation = blend;
    for (const r of m.reveal) revealClip(g, L, r);
    // blur and shadow are in canvas pixels, so they are scaled with the output size
    if (m.filters.length) g.filter = m.filters.map(([n, v]) => `${n}(${n === "blur" ? v * k + "px" : n === "hue-rotate" ? v + "deg" : v})`).join(" ");
    if (m.glow) { g.shadowColor = L.fill === "none" ? L.strokeColor : colorAt(L, T); g.shadowBlur = m.glow * k; }
    else if (L.shadowOn) { g.shadowColor = L.shadowColor + Math.round(L.shadowAlpha * 255).toString(16).padStart(2, "0"); g.shadowBlur = L.shadow * k; g.shadowOffsetX = L.shx * k; g.shadowOffsetY = L.shy * k; }
    g.strokeStyle = L.strokeColor; g.lineWidth = L.stroke; g.lineJoin = L.join;
    if (L.type === "group") {
      const drawn = groupPicture(L, m, T, assets, k, view);
      if (drawn) g.drawImage(...drawn);
    } else if (L.type === "text") drawText(g, L, m, T, assets);
    else if (L.type === "image" || L.type === "video") {
      let im = L.type === "video" ? videoFrame(L, assets, T - L.start) : image(assets, L.asset);
      if (!im && L.type === "video") { g.fillStyle = "#3a3f55"; g.fillRect(-L.w/2, -L.h/2, L.w, L.h); }
      if (im) {
        if (m.chroma) im = L.type === "image" ? chromaKey(im, L.asset, ...m.chroma) : keyFrame(im, ...m.chroma);
        if (L.tinted && L.type === "image") im = tintImage(im, L, T, assets);
        const iw = im.videoWidth || im.width, ih = im.videoHeight || im.height;
        let from = L.type === "video" ? [L.cropX * iw, L.cropY * ih, L.cropW * iw, L.cropH * ih] : [0, 0, iw, ih];
        if (L.washA > 0 && !L.tinted) { im = wash(im, L, ...from); from = [0, 0, im.width, im.height]; }
        g.drawImage(im, ...from, -L.w/2, -L.h/2, L.w, L.h);
        if (L.stroke) {
          const by = L.strokeAlign === "outside" ? L.stroke / 2 : L.strokeAlign === "inside" ? -L.stroke / 2 : 0;
          g.setLineDash(dashOf(L)); g.strokeRect(-L.w/2 - by, -L.h/2 - by, L.w + by * 2, L.h + by * 2);
        }
      }
    } else if (ELEMENTS[L.shape]) {
      g.fillStyle = g.strokeStyle = layerPaint(g, L, T, assets, L.w, L.h);
      g.lineJoin = g.lineCap = "round";
      ELEMENTS[L.shape].draw(g, L.w, L.h);
    } else {
      if (L.fill !== "none" && !OPEN_SHAPES.includes(L.shape)) { shapePath(g, L.shape, L.w, L.h, L.path); g.fillStyle = layerPaint(g, L, T, assets, L.w, L.h); g.fill(L.shape === "path" ? "evenodd" : "nonzero"); }
      if (L.stroke) strokeShape(g, L, m, L.w, L.h);
    }
    g.restore();
  }
}

/* The cover a card opens with. It stays shut for half a second, then opens.
   The card's own time starts only when the cover is gone, so nothing plays unseen. */
const COVER_HOLD = .5, COVER_END = 1.7;
// only playing shows it, so that it is never in the way while editing
let coverShown = false, coverTime = 0;
function drawCover(g, p, W, H, T, hint){
  const u = clamp((T - COVER_HOLD) / (COVER_END - COVER_HOLD), 0, 1);
  if (u >= 1) return;
  const ease = v => v * v * (3 - 2 * v), q = ease(u), x = W / 2, y = H / 2;
  const fill = () => { const gr = g.createLinearGradient(0, -y, 0, y); gr.addColorStop(0, p.bg2); gr.addColorStop(1, p.bg1); return gr; };
  const panel = (pts, shade = 0) => {
    g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath();
    g.fillStyle = fill(); g.fill();
    if (shade) { g.fillStyle = `rgba(0,0,0,${shade})`; g.fill(); }
    g.strokeStyle = p.particleColor; g.lineWidth = 3; g.stroke();
  };
  const words = (at, alpha) => {
    if (alpha <= 0) return;
    g.save(); g.globalAlpha = alpha; g.fillStyle = p.particleColor; g.textAlign = "center"; g.textBaseline = "middle";
    const text = p.openingText, face = isRtl(text) ? FONT_STACKS.nastaliq : "serif";
    g.direction = isRtl(text) ? "rtl" : "ltr"; g.font = `italic 52px ${face}`;
    g.fillText(text, 0, at, W * .85);
    if (hint) { g.direction = "ltr"; g.font = "28px sans-serif"; g.fillText("Tap to open", 0, at + 90); }
    g.restore();
  };
  g.save(); g.lineJoin = "round";
  if (p.opening === "envelope") {
    // the flap lifts first, then the envelope drops away
    const flap = ease(clamp(u / .5, 0, 1)), drop = ease(clamp((u - .4) / .6, 0, 1));
    g.translate(0, drop * (H + 80));
    panel([[-x, -y], [x, -y], [x, y], [-x, y]]);
    panel([[-x, -y], [0, 0], [-x, y]], .08); panel([[x, -y], [0, 0], [x, y]], .08);
    panel([[-x, y], [0, -40], [x, y]], .14);
    g.save(); g.translate(0, -y); g.scale(1, 1 - flap * 1.7);
    panel([[-x, 0], [x, 0], [0, y + 30]], .2);
    g.restore();
    if (!flap) { g.beginPath(); g.arc(0, 30, 46, 0, Math.PI * 2); g.fillStyle = p.particleColor; g.fill(); g.strokeStyle = p.bg1; g.lineWidth = 4; g.beginPath(); g.arc(0, 30, 34, 0, Math.PI * 2); g.stroke(); }
    words(y * .55, 1 - u * 3);
  } else for (const side of [-1, 1]) {
    g.save();
    if (p.opening === "curtain") {
      // each half gathers towards its own side
      g.translate(side * x, 0); g.scale(1 - q, 1); g.translate(-side * x, 0);
      const a = side < 0 ? -x : 0, wide = x / 5;
      panel([[a, -y], [a + x, -y], [a + x, y], [a, y]]);
      for (let i = 0; i < 5; i++) {
        const fold = g.createLinearGradient(a + i * wide, 0, a + (i + 1) * wide, 0);
        fold.addColorStop(0, "rgba(0,0,0,.35)"); fold.addColorStop(.5, "rgba(255,255,255,.1)"); fold.addColorStop(1, "rgba(0,0,0,.35)");
        g.fillStyle = fold; g.fillRect(a + i * wide, -y, wide, H);
      }
    } else {
      g.translate(side * q * (x + 10), 0);
      const a = side < 0 ? -x : 0;
      panel([[a, -y], [a + x, -y], [a + x, y], [a, y]]);
      panel([[a + 30, -y + 40], [a + x - 30, -y + 40], [a + x - 30, y - 40], [a + 30, y - 40]], .1);
      g.beginPath(); g.arc(side * 26, 80, 11, 0, Math.PI * 2); g.fillStyle = p.particleColor; g.fill();
    }
    g.restore();
  }
  if (p.opening !== "envelope") words(-40, 1 - u * 3);
  g.restore();
}

function render(canvas, p, assets, T, selected){
  const [W, H] = stageSize(p), k = p.res / 720;
  const cw = Math.round(W * k / 2) * 2, ch = Math.round(H * k / 2) * 2;
  if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  const g = canvas.getContext("2d");
  eventAt = p.event;
  decorColour = p.decor ? c => shifted(c, "#f2c76e", p.decor) : c => c;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cw, ch);
  g.setTransform(k, 0, 0, k, cw / 2, ch / 2);
  // the camera moves the whole scene, background and particles included
  const still = linking(p, cameraOf(p, T));
  // background and particles stand still while the camera holds only the linked layers
  const cam = aim(p, T, still ? {links:[]} : null), back = cam.inverse(), edge = [-W / 2, -H / 2, W / 2, H / 2];
  const view = around(corners(back, ...edge)) || edge;
  g.save(); g.transform(cam.a, cam.b, cam.c, cam.d, cam.e, cam.f);
  if (p.bg !== "none") {
    g.fillStyle = paint(g, p.bg, p.bg1, p.bg2, 90, W, H);
    g.fillRect(view[0] - 2, view[1] - 2, view[2] - view[0] + 4, view[3] - view[1] + 4);
  }
  if (p.particles !== "none") {
    // the same pattern repeats over whatever the camera can see
    const tile = (v, size) => clamp(Math.floor((v + size / 2) / size) || 0, -2, 2), tall = H + 80;
    for (let ox = tile(view[0], W); ox <= tile(view[2], W); ox++) for (let oy = tile(view[1], tall); oy <= tile(view[3], tall); oy++)
      for (let i = 0; i < 60; i++) {
        g.save();
        g.translate(ox * W + (i * 104.9) % W - W/2 + Math.sin(T * 1.3 + i) * 22, oy * tall + ((i * 181.3) + T * (45 + (i % 7) * 12)) % tall - H/2 - 40);
        g.rotate(T * (1 + i % 3) + i); g.globalAlpha = .6;
        // white flakes would vanish on a light background
        g.fillStyle = i % 3 || p.bg !== "none" && lightness(p.bg1) > .7 ? p.particleColor : "#ffffff";
        if (p.particles === "confetti") g.fillRect(-6, -3, 12, 7);
        else { g.beginPath(); g.ellipse(0, 0, p.particles === "snow" ? 4 : 8, 4, 0, 0, 7); g.fill(); }
        g.restore();
      }
  }
  // with linked layers each one is placed either under the camera or on the still card
  const spot = cameraOf(p, T);
  const place = still && ((c, L, fn) => {
    held = follows(L, spot) ? null : {spot, M:cameraMatrix(p, T)};
    const M = aim(p, T, L);
    c.save(); c.transform(M.a, M.b, M.c, M.d, M.e, M.f);
    fn(around(corners(M.inverse(), ...edge)) || edge);
    c.restore(); held = null;
  });
  drawList(g, p.layers.filter(L => L.type !== "camera"), T, assets, k, view, place);
  for (const one of [].concat(selected || [])) if (one.type !== "camera" && T >= one.start && T <= one.end) {
    const own = still ? aim(p, T, one) : null;
    const M = layerMatrix(pose(one, T)), [w, h] = box(one);
    g.save(); if (own) g.transform(own.a, own.b, own.c, own.d, own.e, own.f); g.strokeStyle = "#31f5ad"; g.lineWidth = 3; g.setLineDash([12, 8]);
    const m = pose(one, T);
    let quad = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x, y]) => onPicture(M, x * w / 2, y * h / 2));
    if (tiltOf(one, m)) {
      // the outline follows the layer as it is turned in space
      quad = turned(g.getTransform(), m, quad, cw, ch);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.beginPath(); quad.forEach((q, i) => g[i ? "lineTo" : "moveTo"](...q));
    g.closePath(); g.stroke(); g.restore();
  }
  g.restore();
  decorColour = c => c;
  if (coverShown && p.opening !== "none") {
    g.save(); g.setTransform(k, 0, 0, k, cw / 2, ch / 2);
    drawCover(g, p, W, H, coverTime, coverShown === "hint");
    g.restore();
  }
}
// With several cameras at the same moment, the one on top of the timeline is used.
const cameraOf = (p, T) => p.layers.findLast(l => l.type === "camera" && shown(l, T));
function cameraMatrix(p, T){
  const L = cameraOf(p, T);
  if (!L) return new DOMMatrix();
  const m = pose(L, T);
  // skew is held short of the angle at which the picture would collapse into a line
  let lx = Math.tan(-clamp(m.kx, -80, 80) * Math.PI / 180), ly = Math.tan(-clamp(m.ky, -80, 80) * Math.PI / 180);
  if (lx * ly > .9) { const ease = Math.sqrt(.9 / (lx * ly)); lx *= ease; ly *= ease; }
  return new DOMMatrix().scale(m.s * m.sx || .001, m.s * m.sy || .001).multiply(new DOMMatrix([1, ly, lx, 1, 0, 0])).rotate(-m.r).translate(-m.x, -m.y);
}
// Once any layer is linked to a camera, it moves only those; with none linked it moves everything.
const follows = (l, spot) => l.links.includes(spot.id) || l.links.includes("*");
const anyFollows = (list, spot) => list.some(l => l.type !== "camera" && (follows(l, spot) || !!l.children && anyFollows(l.children, spot)));
const linking = (p, spot) => !!spot && anyFollows(p.layers, spot);
// While a still layer is drawn: the camera, in its coordinates, for linked layers inside it.
let held = null;
// Sets the eye for one layer and gives the camera's matrix as it applies to that layer.
function aim(p, T, L){
  const spot = cameraOf(p, T), moved = spot && !(L && L.type !== "camera" && linking(p, spot) && !follows(L, spot));
  const lens = moved ? pose(spot, T) : null;
  eye.x = lens ? lens.x : 0; eye.y = lens ? lens.y : 0;
  return moved ? cameraMatrix(p, T) : new DOMMatrix();
}
