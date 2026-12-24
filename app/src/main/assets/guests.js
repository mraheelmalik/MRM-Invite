"use strict";
// Reading a guest list from a file: Excel (.xlsx), CSV, plain text or phone contacts (.vcf).
const digitsOf = s => String(s).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, d => d.charCodeAt(0) & 15);
const looksLikePhone = s => { const d = digitsOf(s).trim(); return /^\+?[\d\s().-]+$/.test(d) && d.replace(/\D/g, "").length >= 7; };

// "Name, 0300 1234567" -> {name, phone}; the number is optional.
function guestOf(line){
  const m = line.match(/^(.*?)[,;\t،]\s*([^,;\t،]+)$/);
  return m && m[1].trim() && looksLikePhone(m[2]) ? {name:m[1].trim().slice(0, 80), phone:digitsOf(m[2]).trim().slice(0, 30)} : {name:line.trim().slice(0, 80), phone:""};
}
// The number as WhatsApp wants it: country code and number, digits only. Excel drops a leading 0.
function waNumber(phone, code){
  let d = digitsOf(phone).trim();
  const full = d.startsWith("+") || d.startsWith("00");
  d = d.replace(/\D/g, "");
  code = digitsOf(code).replace(/\D/g, "");
  if (full) d = d.replace(/^00/, "");
  else if (!(code && d.startsWith(code) && d.length >= code.length + 9)) d = code + d.replace(/^0+/, "");
  return d.length >= 8 && d.length <= 15 ? d : "";
}

function csvRows(text){
  const first = text.split("\n", 1)[0], sep = [ "\t", ";", "," ].find(c => first.includes(c)) || ",";
  const rows = [[""]]; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows.at(-1);
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else quoted = false; }
    else if (c === '"' && !row.at(-1)) quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
}
function vcfRows(text){
  // long lines are folded; old phones write non-English names as =D8=B9 bytes
  const lines = text.replace(/=\r?\n/g, "").replace(/\r?\n[ \t]/g, "").split(/\r?\n/), rows = [];
  const value = line => {
    const at = line.indexOf(":"), v = line.slice(at + 1);
    if (!/QUOTED-PRINTABLE/i.test(line.slice(0, at))) return v;
    const bytes = []; v.replace(/=([0-9A-F]{2})|([^=])/gi, (_, hex, ch) => bytes.push(hex ? parseInt(hex, 16) : ch.charCodeAt(0)));
    return new TextDecoder().decode(new Uint8Array(bytes));
  };
  let name = "", phone = "";
  for (const line of lines) {
    if (/^BEGIN:VCARD/i.test(line)) name = phone = "";
    else if (/^FN[;:]/i.test(line)) name = value(line).replace(/\\([,;\\])/g, "$1");
    else if (/^(item\d+\.)?TEL[;:]/i.test(line) && (!phone || /CELL|WAID/i.test(line))) phone = value(line).replace(/^tel:/i, "");
    else if (/^END:VCARD/i.test(line) && name) rows.push([name, phone]);
  }
  return rows;
}
// An .xlsx file is a zip of XML files; only the names list and the first sheet are read.
async function xlsxRows(buffer){
  const view = new DataView(buffer), bytes = new Uint8Array(buffer), files = {};
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true), size = view.getUint32(at + 20, true), length = view.getUint16(at + 28, true), local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    files[name] = {method, data:bytes.subarray(start, start + size), full:view.getUint32(at + 24, true)};
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  const read = async name => {
    const f = files[name];
    if (!f) return null;
    if (f.full > 20 * 1024 * 1024) throw new Error("too large");
    const text = f.method ? await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() : new TextDecoder().decode(f.data);
    return new DOMParser().parseFromString(text, "text/xml");
  };
  const all = (node, tag) => [...node.getElementsByTagName(tag)];
  const joined = node => all(node, "t").filter(t => t.parentNode.tagName !== "rPh").map(t => t.textContent).join("");
  const strings = await read("xl/sharedStrings.xml"), shared = strings ? all(strings, "si").map(joined) : [];
  const first = Object.keys(files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, "en", {numeric:true}))[0];
  const sheet = await read(first);
  if (!sheet) throw new Error("no sheet");
  return all(sheet, "row").map(row => {
    const out = [];
    for (const c of all(row, "c")) {
      const letters = (c.getAttribute("r") || "").match(/^[A-Z]+/)?.[0];
      const col = letters ? [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : out.length;
      if (col > 50) continue;
      const v = all(c, "v")[0]?.textContent || "", type = c.getAttribute("t");
      out[col] = type === "s" ? shared[+v] || "" : type === "inlineStr" ? joined(c) : v;
    }
    return Array.from(out, v => v || "");
  });
}
// Finds the name and number columns, by their headings or by what is in them.
function guestsFromRows(rows){
  const table = rows.map(r => r.map(v => String(v).trim())).filter(r => r.some(Boolean));
  if (!table.length) return [];
  const head = table[0].map(v => v.toLowerCase());
  const find = words => head.findIndex(v => words.some(w => v.includes(w)) && !looksLikePhone(v));
  let phone = find(["phone", "mobile", "whatsapp", "contact", "number", "cell", "فون", "موبائل", "نمبر"]);
  let name = find(["name", "guest", "نام", "مہمان"]);
  const titled = name >= 0 || phone >= 0;
  const body = titled ? table.slice(1) : table;
  const wide = Math.max(...table.map(r => r.length));
  if (phone < 0) phone = [...Array(wide).keys()].find(i => i !== name && body.filter(r => looksLikePhone(r[i] || "")).length > body.length / 2) ?? -1;
  if (name < 0) name = [...Array(wide).keys()].find(i => i !== phone && body.some(r => /\p{L}/u.test(r[i] || ""))) ?? 0;
  return body.map(r => ({name:(r[name] || "").replace(/[\s,;،]+/g, " ").trim().slice(0, 80), phone:phone >= 0 && looksLikePhone(r[phone] || "") ? r[phone] : ""})).filter(g => g.name);
}
async function readGuestFile(file){
  if (file.size > 5 * 1024 * 1024) throw new Error("too large");
  const buffer = await file.arrayBuffer(), start = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  if (start[0] === 0x50 && start[1] === 0x4b) return guestsFromRows(await xlsxRows(buffer));
  if (start[0] === 0xd0 && start[1] === 0xcf) throw new Error("old excel");
  // Excel saves "Unicode text" as UTF-16
  const text = new TextDecoder(start[0] === 0xff && start[1] === 0xfe ? "utf-16le" : "utf-8").decode(buffer).replace(/^\ufeff/, "");
  if (/BEGIN:VCARD/i.test(text)) return guestsFromRows([["name", "phone"], ...vcfRows(text)]);
  return guestsFromRows(csvRows(text));
}
