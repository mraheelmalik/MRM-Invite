"use strict";
// The app's own short tunes, worked out here from notes, so that a card can have music without any file.
// Each one is a loop: a note that rings past the end carries on at the beginning.
const TUNE_RATE = 22050;
const TUNES = {
  // beats per minute, chords (as semitones from A3), the melody (one entry per half beat, null is a rest), and the beat
  soft:{name:"Soft strings", bpm:72, voice:"pluck", pad:.11, drum:"",
    chords:[[3,7,10], [-2,2,5], [0,3,7], [-4,0,3]],
    tune:[15,null,19,null,22,null,19,null, 14,null,17,null,21,null,17,null, 12,null,15,null,19,null,22,null, 20,null,19,null,15,null,null,null]},
  festive:{name:"Festive beat", bpm:112, voice:"pluck", pad:.05, drum:"dhol",
    chords:[[0,4,7], [5,9,12], [7,11,14], [0,4,7]],
    tune:[12,12,16,null,19,16,12,null, 17,17,21,null,24,21,17,null, 19,21,23,19,null,23,26,null, 24,null,19,16,12,null,null,null]},
  bells:{name:"Happy bells", bpm:100, voice:"bell", pad:.05, drum:"tap",
    chords:[[3,7,10], [8,12,15], [10,14,17], [3,7,10]],
    tune:[15,19,22,null,27,null,22,null, 20,24,27,null,24,null,20,null, 22,26,29,26,22,null,17,null, 27,null,22,19,15,null,null,null]},
  calm:{name:"Calm", bpm:60, voice:"bell", pad:.14, drum:"",
    chords:[[-7,-3,0], [-2,2,5], [-4,0,3], [-7,-3,0]],
    tune:[17,null,null,null,12,null,null,null, 14,null,null,null,17,null,null,null, 15,null,null,null,20,null,null,null, 17,null,null,null,null,null,null,null]}
};
const pitch = n => 220 * Math.pow(2, n / 12);
function makeTune(key){
  const tune = TUNES[key], half = 30 / tune.bpm, count = tune.tune.length;
  const length = Math.round(count * half * TUNE_RATE), out = new Float32Array(length);
  // adds one sound that starts at a time and lasts a while
  const add = (at, seconds, wave) => {
    const first = Math.round(at * TUNE_RATE), n = Math.round(seconds * TUNE_RATE);
    // the last few thousandths of a second fade to nothing, so no sound ends with a click
    for (let i = 0; i < n; i++) out[(first + i) % length] += wave(i / TUNE_RATE) * Math.min(1, (n - i) / 200);
  };
  const tone = (at, freq, loud) => tune.voice === "bell"
    ? add(at, 1.8, t => loud * Math.min(1, t * 400) * (Math.sin(6.2832 * freq * t) * Math.exp(-2.6 * t) + .35 * Math.sin(6.2832 * freq * 2.76 * t) * Math.exp(-7 * t)))
    : add(at, 1.4, t => loud * Math.min(1, t * 300) * Math.exp(-3.2 * t) * (Math.sin(6.2832 * freq * t) + .4 * Math.sin(12.5664 * freq * t) * Math.exp(-4 * t) + .2 * Math.sin(18.8496 * freq * t) * Math.exp(-8 * t)));
  tune.tune.forEach((n, i) => { if (n !== null) tone(i * half, pitch(n), .3); });
  const bar = count * half / tune.chords.length;
  tune.chords.forEach((chord, c) => {
    for (const n of chord) add(c * bar, bar + .5, t => tune.pad * Math.min(1, t * 2, Math.max(0, bar + .5 - t) * 2) * Math.sin(6.2832 * pitch(n) * t));
    add(c * bar, bar, t => .14 * Math.min(1, t * 100) * Math.exp(-1.2 * t) * Math.sin(6.2832 * pitch(chord[0] - 12) * t));
  });
  // a fixed series of numbers for the noise, so a tune is the same every time
  let seed = 7;
  const noise = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  if (tune.drum) for (let i = 0; i < count; i++) {
    if (tune.drum === "dhol" && (i % 8 === 0 || i % 8 === 3 || i % 8 === 4)) add(i * half, .25, t => .45 * Math.exp(-16 * t) * Math.sin(6.2832 * (110 - 160 * t) * t));
    if (i % 2 === 1 || tune.drum === "dhol" && i % 8 === 6) add(i * half, .07, t => (tune.drum === "dhol" ? .14 : .05) * Math.exp(-60 * t) * noise());
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < length; i++) out[i] *= .8 / peak;
  return out;
}
// The same as a sound file (mono WAV), as a data address.
function tuneData(key){
  const sound = makeTune(key), bytes = new Uint8Array(44 + sound.length * 2), v = new DataView(bytes.buffer);
  const word = (at, s) => [...s].forEach((c, i) => bytes[at + i] = c.charCodeAt(0));
  word(0, "RIFF"); v.setUint32(4, bytes.length - 8, true); word(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, TUNE_RATE, true); v.setUint32(28, TUNE_RATE * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, "data"); v.setUint32(40, sound.length * 2, true);
  sound.forEach((s, i) => v.setInt16(44 + i * 2, s * 32767, true));
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return "data:audio/wav;base64," + btoa(text);
}
