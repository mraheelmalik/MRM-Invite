"use strict";
// set while a themed card is drawn; thumbnails keep the original colours
let decorColour = c => c;
// Original vector artwork. Each draws inside a w × h box centred on 0,0 using the layer's fill.
const ELEMENTS = {};
(function(){
const TAU = Math.PI * 2;
const def = (cat, id, draw, o = {}) => ELEMENTS[id] = {cat, draw, w:400, h:400, color:"#f2c76e", hollow:false, ...o};
const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
const fillPoly = (g, pts) => { poly(g, pts); g.fill(); };
const line = (g, width, ...pts) => { g.lineWidth = width; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const leaf = (g, x, y, angle, len, wide) => {
  g.save(); g.translate(x, y); g.rotate(angle); g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * .5, -wide, len, 0); g.quadraticCurveTo(len * .5, wide, 0, 0); g.fill(); g.restore();
};
const star = (g, x, y, r, n = 5, inner = .45, turn = 0) => fillPoly(g, Array.from({length:n * 2}, (_, i) => {
  const a = i * Math.PI / n - Math.PI / 2 + turn, q = i % 2 ? r * inner : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q];
}));
const heartPath = (g, x, y, w, h) => {
  g.moveTo(x, y + h*.5); g.bezierCurveTo(x - w*.1, y + h*.35, x - w*.5, y + h*.08, x - w*.5, y - h*.17);
  g.bezierCurveTo(x - w*.5, y - h*.55, x - w*.08, y - h*.58, x, y - h*.25);
  g.bezierCurveTo(x + w*.08, y - h*.58, x + w*.5, y - h*.55, x + w*.5, y - h*.17);
  g.bezierCurveTo(x + w*.5, y + h*.08, x + w*.1, y + h*.35, x, y + h*.5);
};
const heart = (g, x, y, w, h) => { g.beginPath(); heartPath(g, x, y, w, h); g.fill(); };
// runs `draw` in each of the four corners, mirrored
const corners = (g, w, h, draw) => [[1,1],[-1,1],[1,-1],[-1,-1]].forEach(([sx, sy]) => {
  g.save(); g.scale(sx, sy); g.translate(-w/2, -h/2); draw(); g.restore();
});
const curl = (g, x, y, r, turns, dir = 1) => {
  g.beginPath();
  for (let i = 0; i <= 60; i++) { const a = i / 60 * turns * TAU, q = r * (1 - i / 75); g.lineTo(x + Math.cos(a) * q * dir, y + Math.sin(a) * q); }
  g.stroke();
};

/* Borders */
const frame = {w:640, h:900, hollow:true}, B = "Borders";
const rect = (g, w, h, inset, width) => { g.lineWidth = width; g.strokeRect(-w/2 + inset, -h/2 + inset, w - inset*2, h - inset*2); };
def(B, "double frame", (g, w, h) => { rect(g, w, h, 6, 12); rect(g, w, h, 28, 3); }, frame);
def(B, "corner curls", (g, w, h) => { const s = Math.min(w, h) * .2; rect(g, w, h, 24, 3);
  corners(g, w, h, () => { g.lineWidth = 7; line(g, 7, [8, s], [8, 8], [s, 8]); curl(g, 44, 44, 30, 1.5); }); }, frame);
def(B, "arch frame", (g, w, h) => { for (const [i, lw] of [[10, 10], [34, 3]]) { g.lineWidth = lw; g.beginPath();
  g.moveTo(-w/2 + i, h/2 - i); g.lineTo(-w/2 + i, -h*.2); g.bezierCurveTo(-w/2 + i, -h*.38, -w*.08, -h*.38, 0, -h/2 + i);
  g.bezierCurveTo(w*.08, -h*.38, w/2 - i, -h*.38, w/2 - i, -h*.2); g.lineTo(w/2 - i, h/2 - i); g.closePath(); g.stroke(); } }, frame);
def(B, "dot frame", (g, w, h) => { const n = 18, m = Math.round(n * h / w);
  for (let i = 0; i <= n; i++) for (const y of [-h/2 + 10, h/2 - 10]) dot(g, -w/2 + 10 + i * (w - 20) / n, y, i % 2 ? 5 : 9);
  for (let i = 1; i < m; i++) for (const x of [-w/2 + 10, w/2 - 10]) dot(g, x, -h/2 + 10 + i * (h - 20) / m, i % 2 ? 5 : 9); }, frame);
def(B, "diamond corners", (g, w, h) => { rect(g, w, h, 30, 4);
  corners(g, w, h, () => { fillPoly(g, [[30, 0], [60, 30], [30, 60], [0, 30]]); dot(g, 78, 30, 7); dot(g, 30, 78, 7); }); }, frame);
def(B, "scallop", (g, w, h) => { const r = w / 24;
  for (let x = -w/2 + r; x <= w/2 - r + 1; x += r * 2) for (const [y, a] of [[-h/2 + r, 0], [h/2 - r, Math.PI]]) { g.lineWidth = 5; g.beginPath(); g.arc(x, y, r, a, a + Math.PI); g.stroke(); }
  for (let y = -h/2 + r*2; y <= h/2 - r*2; y += r * 2) for (const [x, a] of [[-w/2 + r, -1], [w/2 - r, 1]]) { g.beginPath(); g.arc(x, y, r, a*Math.PI/2 - Math.PI/2*(a > 0 ? 2 : 0) , a*Math.PI/2 - Math.PI/2*(a > 0 ? 2 : 0) + Math.PI); g.stroke(); } }, frame);
def(B, "leaf corners", (g, w, h) => { rect(g, w, h, 40, 2);
  corners(g, w, h, () => { for (let i = 0; i < 6; i++) { const d = 40 + i * 30; leaf(g, d, 40, -.7, 44 - i*3, 14); leaf(g, 40, d, Math.PI/2 + .7, 44 - i*3, 14); } dot(g, 40, 40, 14); }); }, frame);
def(B, "flower corners", (g, w, h) => { rect(g, w, h, 48, 3);
  corners(g, w, h, () => { for (let i = 0; i < 8; i++) leaf(g, 48, 48, i * TAU / 8, 46, 14); g.save(); g.fillStyle = "#ffffff"; dot(g, 48, 48, 9); g.restore(); }); }, frame);

/* Badges */
const G = "Badges", badge = {w:460, h:460};
const ringed = (g, path) => { g.beginPath(); path(1); g.fill(); g.lineWidth = 6; g.beginPath(); path(1.1); g.stroke(); };
def(G, "shield", (g, w, h) => ringed(g, s => { const a = w*.42*s, b = h*.42*s;
  g.moveTo(-a, -b); g.quadraticCurveTo(0, -b*.75, a, -b); g.bezierCurveTo(a, b*.35, a*.5, b*.8, 0, b*1.08); g.bezierCurveTo(-a*.5, b*.8, -a, b*.35, -a, -b); g.closePath(); }), badge);
def(G, "seal", (g, w, h) => { fillPoly(g, Array.from({length:48}, (_, i) => { const a = i * TAU / 48, q = i % 2 ? .46 : .5; return [Math.cos(a)*w*q, Math.sin(a)*h*q]; }));
  g.save(); g.strokeStyle = "#ffffff"; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, w*.38, h*.38, 0, 0, TAU); g.stroke(); g.restore(); }, badge);
def(G, "plaque", (g, w, h) => ringed(g, s => { const a = w*.43*s, b = h*.3*s, c = Math.min(a, b)*.3;
  g.moveTo(-a + c, -b); g.lineTo(a - c, -b); g.quadraticCurveTo(a - c, -b + c, a, -b + c); g.lineTo(a, b - c); g.quadraticCurveTo(a - c, b - c, a - c, b);
  g.lineTo(-a + c, b); g.quadraticCurveTo(-a + c, b - c, -a, b - c); g.lineTo(-a, -b + c); g.quadraticCurveTo(-a + c, -b + c, -a + c, -b); g.closePath(); }), {w:560, h:320});
def(G, "octagon", (g, w, h) => ringed(g, s => { for (let i = 0; i < 8; i++) { const a = (i + .5) * TAU / 8; g.lineTo(Math.cos(a)*w*.44*s, Math.sin(a)*h*.44*s); } g.closePath(); }), badge);
def(G, "arch badge", (g, w, h) => ringed(g, s => { const a = w*.3*s, b = h*.44*s; g.moveTo(-a, b); g.lineTo(-a, -b + a); g.arc(0, -b + a, a, Math.PI, 0); g.lineTo(a, b); g.closePath(); }), badge);
def(G, "quatrefoil", (g, w, h) => { for (const [x, y] of [[0,-1],[1,0],[0,1],[-1,0]]) { g.beginPath(); g.ellipse(x*w*.22, y*h*.22, w*.27, h*.27, 0, 0, TAU); g.fill(); } g.fillRect(-w*.25, -h*.25, w*.5, h*.5); }, badge);
def(G, "islamic star", (g, w, h) => { for (const turn of [0, Math.PI/4]) { g.save(); g.rotate(turn); g.fillRect(-w*.35, -h*.35, w*.7, h*.7); g.restore(); }
  g.save(); g.strokeStyle = "#ffffff"; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, w*.3, h*.3, 0, 0, TAU); g.stroke(); g.restore(); }, badge);
def(G, "cloud label", (g, w, h) => { g.beginPath(); g.ellipse(0, 0, w*.32, h*.42, 0, 0, TAU); g.fill();
  for (const x of [-1, 1]) { g.beginPath(); g.ellipse(x*w*.3, 0, w*.18, h*.3, 0, 0, TAU); g.fill(); } }, {w:540, h:300});

/* Ribbons */
const R = "Ribbons", rib = {w:620, h:180, color:"#c2367a"};
const tails = (g, w, h, dy) => { g.save(); g.filter = "brightness(.65)"; for (const s of [-1, 1])
  fillPoly(g, [[s*w*.3, -h*.18 + dy], [s*w*.5, -h*.18 + dy], [s*w*.43, h*.12 + dy], [s*w*.5, h*.42 + dy], [s*w*.3, h*.42 + dy]]); g.restore(); };
def(R, "flat ribbon", (g, w, h) => fillPoly(g, [[-w/2, -h*.3], [w/2, -h*.3], [w*.42, 0], [w/2, h*.3], [-w/2, h*.3], [-w*.42, 0]]), rib);
def(R, "tail ribbon", (g, w, h) => { tails(g, w, h, 0); g.fillRect(-w*.36, -h*.4, w*.72, h*.6); }, rib);
def(R, "curved ribbon", (g, w, h) => { tails(g, w, h, h*.06); g.beginPath(); g.moveTo(-w*.38, -h*.2); g.quadraticCurveTo(0, -h*.66, w*.38, -h*.2);
  g.lineTo(w*.38, h*.3); g.quadraticCurveTo(0, -h*.16, -w*.38, h*.3); g.closePath(); g.fill(); }, rib);
def(R, "wave ribbon", (g, w, h) => { g.beginPath(); g.moveTo(-w/2, -h*.15); g.bezierCurveTo(-w*.2, -h*.55, w*.15, h*.15, w/2, -h*.3);
  g.lineTo(w*.43, 0); g.lineTo(w/2, h*.2); g.bezierCurveTo(w*.15, h*.6, -w*.2, -h*.1, -w/2, h*.33); g.lineTo(-w*.43, h*.1); g.closePath(); g.fill(); }, rib);
def(R, "scroll", (g, w, h) => { g.fillRect(-w*.42, -h*.32, w*.84, h*.64); g.save(); g.filter = "brightness(.7)";
  for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s*w*.42 - w*.05, -h*.42, w*.1, h*.84, w*.05); g.fill(); } g.restore(); }, rib);
def(R, "brush stroke", (g, w, h) => { for (let i = 0; i < 22; i++) { const y = -h*.34 + i * h*.68 / 21; g.globalAlpha *= 1; line(g, h*.06, [-w*.5 + rnd(i)*w*.16, y], [w*.5 - rnd(i+40)*w*.16, y - h*.05]); } }, rib);
def(R, "banner", (g, w, h) => fillPoly(g, [[-w*.45, -h/2], [w*.45, -h/2], [w*.45, h*.5], [0, h*.22], [-w*.45, h*.5]]), {w:260, h:420, color:"#8f1d3f"});

/* Dividers */
const D = "Dividers", div = {w:620, h:80};
const rules = (g, w, gap) => { line(g, 4, [-w/2, 0], [-gap, 0]); line(g, 4, [gap, 0], [w/2, 0]); };
def(D, "diamond rule", (g, w, h) => { rules(g, w, h*.9); fillPoly(g, [[0,-h*.45],[h*.45,0],[0,h*.45],[-h*.45,0]]); dot(g, -h*.66, 0, h*.09); dot(g, h*.66, 0, h*.09); }, div);
def(D, "dot chain", (g, w, h) => { for (let i = -8; i <= 8; i++) dot(g, i * w / 17, 0, h * (.32 - Math.abs(i) * .028)); }, div);
def(D, "heart rule", (g, w, h) => { rules(g, w, h*.8); heart(g, 0, 0, h, h*.9); }, div);
def(D, "star rule", (g, w, h) => { rules(g, w, h*1.5); star(g, 0, 0, h*.48); star(g, -h, 0, h*.26); star(g, h, 0, h*.26); }, div);
def(D, "curl rule", (g, w, h) => { g.lineWidth = 5; for (const s of [-1, 1]) { line(g, 5, [s*h*.2, 0], [s*w*.36, 0]); curl(g, s*w*.42, 0, h*.4, 1.4, -s); } dot(g, 0, 0, h*.18); }, div);
def(D, "vine", (g, w, h) => { line(g, 3, [-w/2, 0], [w/2, 0]); for (let i = -7; i <= 7; i++) if (i) { const x = i * w / 16, a = i < 0 ? Math.PI : 0; leaf(g, x, 0, a - .6, h*.6, h*.16); leaf(g, x, 0, a + .6, h*.6, h*.16); } }, div);
def(D, "zigzag", (g, w, h) => line(g, 6, ...Array.from({length:25}, (_, i) => [-w/2 + i * w / 24, i % 2 ? -h*.25 : h*.25])), div);
def(D, "wave", (g, w, h) => line(g, 6, ...Array.from({length:81}, (_, i) => [-w/2 + i * w / 80, Math.sin(i / 80 * TAU * 5) * h*.28])), div);

/* Leaves and flowers */
const F = "Leaves & Flowers";
const wreath = (g, w, h, from, to) => { for (const s of [-1, 1]) for (let i = 0; i < 13; i++) {
  const a = from + (to - from) * i / 12, x = s * Math.cos(a) * w*.4, y = Math.sin(a) * h*.4, dir = Math.atan2(Math.cos(a)*h, -s*Math.sin(a)*w) + Math.PI;
  leaf(g, x, y, dir - .5, w*.1, w*.03); leaf(g, x, y, dir + .5, w*.1, w*.03); } };
def(F, "laurel", (g, w, h) => wreath(g, w, h, Math.PI*.46, -Math.PI*.3), {w:520, h:520, hollow:true});
def(F, "wreath", (g, w, h) => wreath(g, w, h, Math.PI*.5, -Math.PI*.5), {w:520, h:520, color:"#8fbf8a", hollow:true});
def(F, "branch", (g, w, h) => { g.lineWidth = 6; g.beginPath(); g.moveTo(-w/2, h*.3); g.quadraticCurveTo(0, h*.1, w/2, -h*.3); g.stroke();
  for (let i = 1; i < 8; i++) { const u = i/8, x = -w/2 + w*u, y = h*.3*(1-u)*(1-u) + h*.2*u*(1-u) - h*.3*u*u; leaf(g, x, y, -1.2, h*.34, h*.1); leaf(g, x, y, .5, h*.34, h*.1); } }, {w:500, h:260, color:"#8fbf8a"});
def(F, "mandala", (g, w) => { for (const [n, len, wide] of [[16,.5,.05],[12,.36,.07],[8,.24,.07]]) { g.save(); g.globalAlpha *= len > .4 ? .55 : len > .3 ? .75 : 1;
  for (let i = 0; i < n; i++) leaf(g, 0, 0, i*TAU/n, w*len, w*wide); g.restore(); } g.save(); g.fillStyle = "#ffffff"; dot(g, 0, 0, w*.05); g.restore(); }, {color:"#e85d8a"});
def(F, "lotus", (g, w, h) => { for (const [a, len] of [[-2.8,.42],[-.34,.42],[-2.35,.52],[-.8,.52],[-1.57,.62]]) leaf(g, 0, h*.22, a, w*len, w*.11); line(g, 8, [-w*.3, h*.34], [0, h*.27], [w*.3, h*.34]); }, {color:"#e85d8a"});
def(F, "rose", (g, w) => { g.lineWidth = w*.035; for (let i = 0; i < 9; i++) { const r = w*.07 + i*w*.045; g.beginPath(); g.arc(Math.cos(i*2.4)*w*.015, Math.sin(i*2.4)*w*.015, r, i*2.4, i*2.4 + 4.2); g.stroke(); } }, {color:"#d6336c"});

/* Love */
const L = "Love", red = {color:"#e63958"};
def(L, "solid heart", (g, w, h) => heart(g, 0, 0, w, h), red);
def(L, "outline heart", (g, w, h) => { g.lineWidth = w*.06; g.beginPath(); heartPath(g, 0, 0, w*.92, h*.92); g.stroke(); }, {...red, hollow:true});
def(L, "triple heart", (g, w, h) => { g.lineWidth = w*.035; for (const s of [.96, .68]) { g.beginPath(); heartPath(g, 0, 0, w*s, h*s); g.stroke(); } heart(g, 0, 0, w*.36, h*.36); }, red);
def(L, "dotted heart", (g, w, h) => { g.lineWidth = w*.045; g.lineCap = "round"; g.setLineDash([1, w*.09]); g.beginPath(); heartPath(g, 0, 0, w*.92, h*.92); g.stroke(); }, {...red, hollow:true});
def(L, "striped heart", (g, w, h) => { g.beginPath(); heartPath(g, 0, 0, w, h); g.clip(); for (let i = -12; i <= 12; i++) line(g, w*.035, [i*w*.09 - h/2, h/2], [i*w*.09 + h/2, -h/2]); }, red);
def(L, "twin hearts", (g, w, h) => { heart(g, -w*.16, h*.05, w*.6, h*.6); g.save(); g.globalAlpha *= .7; heart(g, w*.2, -h*.1, w*.52, h*.52); g.restore(); }, red);
def(L, "heart burst", (g, w, h) => { for (let i = 0; i < 11; i++) { const s = .1 + rnd(i)*.16; heart(g, (rnd(i+9) - .5)*w*.82, (rnd(i+23) - .5)*h*.82, w*s, h*s); } }, red);
def(L, "arrow heart", (g, w, h) => { heart(g, 0, 0, w*.66, h*.66); line(g, w*.025, [-w*.5, h*.3], [w*.46, -h*.28]); fillPoly(g, [[w*.5,-h*.3],[w*.38,-h*.3],[w*.45,-h*.19]]); leaf(g, -w*.5, h*.3, -2.5, w*.12, w*.03); leaf(g, -w*.5, h*.3, 1.6, w*.12, w*.03); }, red);

/* Moments */
const M = "Moments", multi = ["#ff5c8a","#3ee0c5","#ffd23f","#7ab6ff"];
const tint = (g, i) => { g.fillStyle = g.strokeStyle = decorColour(multi[i % 4]); };
def(M, "balloons", (g, w, h) => { [[-.24,-.18],[.22,-.24],[0,-.04]].forEach(([x, y], i) => { line(g, 3, [x*w, y*h + h*.18], [0, h*.48]); tint(g, i); g.beginPath(); g.ellipse(x*w, y*h, w*.17, h*.2, 0, 0, TAU); g.fill(); fillPoly(g, [[x*w, y*h+h*.19], [x*w-12, y*h+h*.23], [x*w+12, y*h+h*.23]]); }); });
def(M, "confetti burst", (g, w, h) => { for (let i = 0; i < 60; i++) { g.save(); tint(g, i); g.translate((rnd(i)-.5)*w, (rnd(i+70)-.5)*h); g.rotate(rnd(i+5)*TAU); g.fillRect(-9, -4, 18, 8); g.restore(); } });
def(M, "bunting", (g, w, h) => { g.lineWidth = 4; g.beginPath(); g.moveTo(-w/2, -h*.3); g.quadraticCurveTo(0, h*.3, w/2, -h*.3); g.stroke();
  for (let i = 0; i < 9; i++) { const u = (i+.5)/9, x = -w/2 + w*u, y = -h*.3 + 1.2*h*u*(1-u); tint(g, i); fillPoly(g, [[x-w*.04, y], [x+w*.04, y], [x, y+h*.45]]); } }, {w:640, h:180, color:"#ffffff"});
def(M, "firework", (g, w) => { for (let i = 0; i < 18; i++) { const a = i*TAU/18; tint(g, i); line(g, w*.014, [Math.cos(a)*w*.12, Math.sin(a)*w*.12], [Math.cos(a)*w*(i%2 ? .36 : .46), Math.sin(a)*w*(i%2 ? .36 : .46)]); dot(g, Math.cos(a)*w*.49, Math.sin(a)*w*.49, w*.012); } });
def(M, "crescent", (g, w) => { g.beginPath(); g.arc(0, 0, w*.45, .55, TAU - 1.05); g.bezierCurveTo(-w*.3, -w*.34, -w*.3, w*.36, Math.cos(.55)*w*.45, Math.sin(.55)*w*.45); g.fill(); star(g, w*.2, -w*.06, w*.13); });
def(M, "hanging stars", (g, w, h) => { [.45,.7,.35,.85,.55,.75,.4].forEach((len, i) => { const x = -w*.42 + i*w*.14, y = -h/2 + h*len; line(g, 2, [x, -h/2], [x, y]); star(g, x, y, w*(i%2 ? .05 : .035)); }); }, {w:560});
def(M, "lantern", (g, w, h) => { line(g, 4, [0, -h/2], [0, -h*.34]); fillPoly(g, [[-w*.14,-h*.26],[0,-h*.36],[w*.14,-h*.26]]); fillPoly(g, [[-w*.14,-h*.24],[w*.14,-h*.24],[w*.26,h*.02],[w*.14,h*.3],[-w*.14,h*.3],[-w*.26,h*.02]]);
  g.fillRect(-w*.18, h*.31, w*.36, h*.05); dot(g, 0, h*.42, w*.035); g.save(); g.fillStyle = decorColour("#fff3bf"); g.beginPath(); g.ellipse(0, h*.02, w*.1, h*.18, 0, 0, TAU); g.fill(); g.restore(); }, {w:240, h:480});
def(M, "mosque", (g, w, h) => { const dome = (x, y, a, b) => { g.beginPath(); g.moveTo(x-a, y); g.bezierCurveTo(x-a*1.15, y-b*.7, x-a*.2, y-b*.6, x, y-b); g.bezierCurveTo(x+a*.2, y-b*.6, x+a*1.15, y-b*.7, x+a, y); g.closePath(); g.fill(); };
  g.fillRect(-w*.34, h*.05, w*.68, h*.45); dome(0, h*.05, w*.2, h*.42); dome(-w*.25, h*.05, w*.08, h*.2); dome(w*.25, h*.05, w*.08, h*.2);
  for (const s of [-1, 1]) { g.fillRect(s*w*.43 - w*.035, -h*.2, w*.07, h*.7); dome(s*w*.43, -h*.2, w*.05, h*.18); } }, {w:620, h:360});
def(M, "cake", (g, w, h) => { g.fillRect(-w*.42, h*.14, w*.84, h*.28); g.fillRect(-w*.29, -h*.12, w*.58, h*.24); g.fillRect(-w*.46, h*.44, w*.92, h*.05);
  for (const x of [-.16, 0, .16]) { g.fillRect(x*w - 5, -h*.28, 10, h*.15); g.save(); g.fillStyle = decorColour("#ffb000"); leaf(g, x*w, -h*.29, -Math.PI/2, h*.11, h*.035); g.restore(); } }, {color:"#ff8fb1"});
def(M, "gift", (g, w, h) => { g.fillRect(-w*.36, -h*.08, w*.72, h*.5); g.fillRect(-w*.42, -h*.22, w*.84, h*.14); g.save(); g.fillStyle = g.strokeStyle = decorColour("#ffd23f"); g.fillRect(-w*.05, -h*.22, w*.1, h*.64);
  for (const s of [-1, 1]) { g.lineWidth = w*.04; g.beginPath(); g.ellipse(s*w*.12, -h*.31, w*.12, h*.07, s*.5, 0, TAU); g.stroke(); } g.restore(); }, {color:"#c2367a"});
def(M, "wedding rings", (g, w, h) => { g.lineWidth = w*.05; for (const x of [-.16, .16]) { g.beginPath(); g.arc(x*w, h*.08, w*.27, 0, TAU); g.stroke(); } fillPoly(g, [[-w*.16,-h*.34],[-w*.08,-h*.26],[-w*.16,-h*.18],[-w*.24,-h*.26]]); });
def(M, "sparkles", (g, w, h) => { star(g, -w*.12, h*.08, w*.3, 4, .22); star(g, w*.26, -h*.24, w*.18, 4, .22); star(g, w*.3, h*.3, w*.11, 4, .22); });

/* Splatter */
for (let n = 1; n <= 5; n++) def("Splatter", "splash " + n, (g, w, h) => {
  const s = n * 97;
  g.beginPath();
  for (let i = 0; i <= 26; i++) { const a = i*TAU/26, q = .2 + rnd(s+i)*.14, m = a - TAU/52;
    g.quadraticCurveTo(Math.cos(m)*w*(q + (i%3 ? .02 : .2*rnd(s+i+50))), Math.sin(m)*h*(q + (i%3 ? .02 : .2*rnd(s+i+50))), Math.cos(a)*w*q*.9, Math.sin(a)*h*q*.9); }
  g.fill();
  for (let i = 0; i < 16; i++) { const a = rnd(s+i+100)*TAU, q = .36 + rnd(s+i+200)*.12; dot(g, Math.cos(a)*w*q, Math.sin(a)*h*q, w*(.006 + rnd(s+i+300)*.02)); }
}, {color:multi[n % 4]});

/* Icons (generic symbols, no company logos) */
const I = "Icons", ic = {w:160, h:160, color:"#ffffff"};
def(I, "location", (g, w, h) => { g.beginPath(); g.moveTo(0, h/2); g.bezierCurveTo(-w*.6, -h*.1, -w*.35, -h/2, 0, -h/2); g.bezierCurveTo(w*.35, -h/2, w*.6, -h*.1, 0, h/2); g.moveTo(w*.14, -h*.18); g.arc(0, -h*.18, w*.14, 0, TAU, true); g.fill(); }, ic);
def(I, "phone", (g, w, h) => { g.lineWidth = w*.08; g.beginPath(); g.roundRect(-w*.26, -h*.46, w*.52, h*.92, w*.1); g.stroke(); dot(g, 0, h*.32, w*.05); }, ic);
def(I, "message", (g, w, h) => { g.beginPath(); g.ellipse(0, -h*.05, w*.46, h*.38, 0, 0, TAU); g.fill(); fillPoly(g, [[-w*.34, h*.14], [-w*.42, h*.46], [-w*.08, h*.3]]); }, ic);
def(I, "calendar", (g, w, h) => { g.lineWidth = w*.07; g.strokeRect(-w*.42, -h*.34, w*.84, h*.76); g.fillRect(-w*.42, -h*.34, w*.84, h*.2); for (const x of [-.22, .22]) g.fillRect(x*w - w*.04, -h*.48, w*.08, h*.2); for (const x of [-.2, 0, .2]) for (const y of [.06, .24]) dot(g, x*w, y*h, w*.05); }, ic);
def(I, "clock", (g, w) => { g.lineWidth = w*.08; g.beginPath(); g.arc(0, 0, w*.43, 0, TAU); g.stroke(); line(g, w*.08, [0, -w*.26], [0, 0], [w*.18, w*.1]); }, ic);
def(I, "person", (g, w, h) => { dot(g, 0, -h*.2, w*.22); g.beginPath(); g.ellipse(0, h*.46, w*.4, h*.38, 0, Math.PI, 0); g.fill(); }, ic);
def(I, "globe", (g, w) => { g.lineWidth = w*.05; for (const [a, b] of [[.45,.45],[.2,.45],[.45,.17]]) { g.beginPath(); g.ellipse(0, 0, w*a, w*b, 0, 0, TAU); g.stroke(); } line(g, w*.05, [-w*.45, 0], [w*.45, 0]); line(g, w*.05, [0, -w*.45], [0, w*.45]); }, ic);
def(I, "share nodes", (g, w, h) => { line(g, w*.07, [w*.28, -h*.3], [-w*.28, 0], [w*.28, h*.3]); dot(g, w*.28, -h*.3, w*.15); dot(g, -w*.28, 0, w*.15); dot(g, w*.28, h*.3, w*.15); }, ic);
def(I, "play button", (g, w) => { g.beginPath(); g.arc(0, 0, w*.48, 0, TAU); g.moveTo(-w*.15, -w*.22); g.lineTo(-w*.15, w*.22); g.lineTo(w*.24, 0); g.closePath(); g.fill("evenodd"); }, ic);
def(I, "envelope", (g, w, h) => { g.lineWidth = w*.07; g.strokeRect(-w*.44, -h*.3, w*.88, h*.6); line(g, w*.07, [-w*.44, -h*.3], [0, h*.05], [w*.44, -h*.3]); }, ic);
})();

/* Calligraphy: ready-made wording, drawn with the app's Arabic and Urdu fonts. */
const PHRASES = {
  "Bismillah":["naskh", ["بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ","بِسْمِ ٱللَّٰهِ"]],
  "Dhikr":["naskh", ["ٱللَّٰهُ","ٱللَّٰهُ أَكْبَرُ","ٱلْحَمْدُ لِلَّٰهِ","سُبْحَانَ ٱللَّٰهِ","مَا شَاءَ ٱللَّٰهُ","إِنْ شَاءَ ٱللَّٰهُ","يَا رَحْمَٰنُ","يَا حَيُّ يَا قَيُّومُ"]],
  "Kalma":["naskh", ["لَا إِلَٰهَ إِلَّا ٱللَّٰهُ","لَا إِلَٰهَ إِلَّا ٱللَّٰهُ\nمُحَمَّدٌ رَسُولُ ٱللَّٰهِ"]],
  "Blessings":["naskh", ["صَلَّى ٱللَّٰهُ عَلَيْهِ وَسَلَّمَ","عَلَيْهِ ٱلسَّلَامُ","رَضِيَ ٱللَّٰهُ عَنْهُ","رَضِيَ ٱللَّٰهُ عَنْهَا","رَحِمَهُ ٱللَّٰهُ"]],
  "Eid & Jumah":["naskh", ["عِيدٌ مُبَارَكٌ","عِيدٌ سَعِيدٌ","عِيدُ ٱلْفِطْرِ","عِيدُ ٱلْأَضْحَى","حَجٌّ مَبْرُورٌ","جُمُعَةٌ مُبَارَكَةٌ"]],
  "Islamic Months":["naskh", ["مُحَرَّم","صَفَر","رَبِيع ٱلْأَوَّل","رَبِيع ٱلثَّانِي","جُمَادَى ٱلْأُولَى","جُمَادَى ٱلْآخِرَة","رَجَب","شَعْبَان","رَمَضَان","شَوَّال","ذُو ٱلْقَعْدَة","ذُو ٱلْحِجَّة"]],
  "Urdu":["nastaliq", ["شادی مبارک","دعوتِ ولیمہ","رسمِ حنا","بارات","منگنی مبارک","سالگرہ مبارک","عقیقہ مبارک","خوش آمدید","آپ کی تشریف آوری ہمارے لیے باعثِ مسرت ہو گی"]]
};
