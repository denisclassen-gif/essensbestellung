#!/usr/bin/env node
// Grafische Handreichung (layout "grafisch") als bearbeitbare Word-Datei – Layout wie im Druck der App.
// Aufruf: node handreichung_docx.js <inhalt.json> <handreichung-id> <ziel.docx> <piktogramm-ordner>
// Piktogramme: <name>_b.png (blau), _g.png (grau), _ring.png, _voll.png (Kreis für Ablaufschritte)
const fs = require("fs"), path = require("path");
const D = require("docx");
const { Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, BorderStyle,
  ShadingType, AlignmentType, VerticalAlign, HeightRule, TableLayoutType, TabStopType } = D;

const [quelle, id, ziel, icoDir] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(quelle, "utf8"));
const H = C.handreichungen[id];
if (!H || H.layout !== "grafisch") throw new Error("Handreichung " + id + " ist keine grafische Fassung");

// ---------- Maße und Farben (wie im Druck der App) ----------
const SEITE_B = 11906, SEITE_H = 16838, RAND_LR = 850, RAND_O = 794, RAND_U = 737;
const W = SEITE_B - 2 * RAND_LR;                       // nutzbare Breite in DXA
const F = { b: "002664", ink: "1C2330", mute: "5D6676", rule: "D7DDE7", tint: "F3F6FA", a: "B3261E", g: "1D7A46", lc: "9AA7BB" };
const PT = n => Math.round(n * 2);                     // Punkt -> halbe Punkte
const GR = { body: PT(9.5), klein: PT(8.3), mini: PT(7), label: PT(6.8), h2: PT(10.8), h1: PT(17.5) };
const mix = (hex, anteil) => { const c = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)); return c.map(v => Math.round(v * anteil + 255 * (1 - anteil)).toString(16).padStart(2, "0")).join("").toUpperCase(); };

const dunkel = (hex, a) => [0, 2, 4].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * a).toString(16).padStart(2, "0")).join("").toUpperCase();
const KEIN = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const linie = (farbe, size = 4, style = BorderStyle.SINGLE) => ({ style, size, color: farbe });
const keinRand = { top: KEIN, bottom: KEIN, left: KEIN, right: KEIN };
const tabRand = { top: KEIN, bottom: KEIN, left: KEIN, right: KEIN, insideHorizontal: KEIN, insideVertical: KEIN };
const schatten = fill => ({ type: ShadingType.CLEAR, fill, color: "auto" });

// ---------- Text ----------
// **fett** -> fette Läufe
function laeufe(t, o = {}) {
  const teile = String(t || "").split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  return teile.map(s => s.startsWith("**") ? new TextRun({ ...o, text: s.slice(2, -2), bold: true, color: o.fettFarbe || o.color }) : new TextRun({ ...o, text: s }));
}
const P = (kinder, o = {}) => new Paragraph({ ...o, spacing: { before: 0, after: 0, line: 276, lineRule: "auto", ...(o.spacing || {}) }, children: kinder });
const leer = (pt = 1) => P([new TextRun({ text: "", size: PT(pt) })], { spacing: { before: 0, after: 0, line: Math.max(20, PT(pt) * 10), lineRule: "exact" } });
const label = (t, farbe, o = {}) => new TextRun({ text: t, allCaps: true, bold: true, size: GR.label, color: farbe, characterSpacing: 22, ...o });

// ---------- Bilder ----------
const ico = (name, variante, px) => {
  const datei = path.join(icoDir, `${name || "info"}_${variante}.png`);
  const d = fs.existsSync(datei) ? datei : path.join(icoDir, `info_${variante}.png`);
  return new ImageRun({ type: "png", data: fs.readFileSync(d), transformation: { width: px, height: px } });
};
function pngMass(buf) { return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }; }

// ---------- Tabellenhelfer ----------
function zelle(kinder, breite, o = {}) {
  const k = kinder.length ? kinder : [leer()];
  if (k[k.length - 1] instanceof Table) k.push(leer(1));
  return new TableCell({ children: k, width: { size: breite, type: WidthType.DXA }, borders: keinRand, margins: { top: 0, bottom: 0, left: 0, right: 0 }, verticalAlign: VerticalAlign.TOP, ...o });
}
function tabelle(spalten, zeilen, o = {}) {
  return new Table({ width: { size: spalten.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: spalten, layout: TableLayoutType.FIXED, borders: tabRand, rows: zeilen, ...o });
}
const zeile = (zellen, o = {}) => new TableRow({ children: zellen, cantSplit: true, ...o });
// gleichmäßig verteilte Breiten mit Rundungsausgleich
function teile(gesamt, anteile) {
  const s = anteile.reduce((a, b) => a + b, 0); const r = anteile.map(x => Math.floor(gesamt * x / s));
  r[r.length - 1] += gesamt - r.reduce((a, b) => a + b, 0); return r;
}

// ---------- Kopf ----------
function kopf() {
  const kinder = [];
  const logo = C.logo ? Buffer.from(C.logo.split(",")[1], "base64") : null;
  const m = logo ? pngMass(logo) : null;
  const links = logo ? [P([new ImageRun({ type: "png", data: logo, transformation: { width: Math.round(50 * m.w / m.h), height: 50 } })])] : [leer()];
  const rechts = [P([label("Nur für den Dienstgebrauch", F.b)], { alignment: AlignmentType.RIGHT }),
    P([label("Stand " + C.meta.stand, F.mute, { bold: false })], { alignment: AlignmentType.RIGHT, spacing: { before: 40, after: 0 } })];
  kinder.push(tabelle([W - 3600, 3600], [zeile([zelle(links, W - 3600), zelle(rechts, 3600, { verticalAlign: VerticalAlign.CENTER })])]));
  const [ober, titel] = /^Handreichung:\s*/.test(H.titel) ? ["Handreichung", H.titel.replace(/^Handreichung:\s*/, "")] : ["", H.titel];
  if (ober) kinder.push(P([label(ober, F.mute, { characterSpacing: 30 })], { spacing: { before: 280, after: 40 } }));
  kinder.push(P([new TextRun({ text: titel, bold: true, size: GR.h1, color: F.b })], { spacing: { before: 0, after: 60, line: 252 } }));
  kinder.push(P(laeufe(H.untertitel || "", { color: F.mute, size: GR.body }), { spacing: { before: 0, after: 0 }, border: { bottom: { style: BorderStyle.SINGLE, size: 16, color: F.b, space: 10 } } }));
  return kinder;
}

// ---------- Abschnittsüberschrift ----------
let nr = 0;
function ueberschrift(titel) {
  nr += 1;
  return P([new TextRun({ text: String(nr).padStart(2, "0") + "   ", bold: true, size: PT(8.5), color: mix(F.b, 0.5) }), new TextRun({ text: titel, bold: true, size: GR.h2, color: F.b })],
    { spacing: { before: 360, after: 160 }, keepNext: true, keepLines: true, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: F.rule, space: 3 } } });
}

// ---------- Bausteine ----------
const B = {};

B.absatz = b => [].concat(b.text).map((t, i) => P(laeufe(t, { size: GR.body, color: F.ink }), { spacing: { before: i ? 100 : 0, after: 0, line: 290 } }));

B.spalten = b => {
  const n = b.spalten.length, br = teile(W, b.spalten.map(() => 1));
  return [tabelle(br, [zeile(b.spalten.map((s, i) => zelle([
    P([ico(s.icon, "b", 14), new TextRun({ text: "  " }), ...laeufe(s.kopf, { bold: true, color: F.b, size: GR.body })], { spacing: { before: 0, after: 60 }, keepNext: true }),
    P(laeufe(s.text || "", { size: PT(9), color: F.ink }), { spacing: { line: 276 } })
  ], br[i], { borders: { ...keinRand, left: i ? linie(F.rule, 4) : KEIN }, margins: { top: 0, bottom: 0, left: i ? 240 : 0, right: i < n - 1 ? 200 : 0 } })))])];
};

B.zeitstrahl = b => {
  const s = b.skala, Pk = b.punkte;
  const at = t => s.pos0 + (t - s.tag0) * (s.pos1 - s.pos0) / (s.tag1 - s.tag0);
  const x = Pk.map(p => p.pos != null ? p.pos : at(p.t));
  const anteile = x.map((v, i) => (i < x.length - 1 ? x[i + 1] : 100) - v);
  const br = teile(W, anteile);
  const sp = Object.fromEntries((b.spannen || []).map(sp => [sp.von, sp]));
  // Zeile 1: Fristen-Text, Zeile 2: Bemaßungsklammer
  const z1 = zeile(br.map((w, i) => zelle(sp[i] ? [P(laeufe(sp[i].text, { size: PT(8), color: F.mute, fettFarbe: F.ink }), { alignment: AlignmentType.CENTER })] : [leer()], w, { margins: { top: 0, bottom: 20, left: 60, right: 60 } })));
  const z2 = zeile(br.map((w, i) => zelle([leer()], w, sp[i] ? { borders: { top: KEIN, bottom: linie(F.mute, 4), left: linie(F.mute, 4), right: linie(F.mute, 4) } } : {})), { height: { value: 110, rule: HeightRule.EXACT } });
  const z2a = zeile(br.map(w => zelle([leer()], w)), { height: { value: 70, rule: HeightRule.EXACT } });
  // Zeile 3: Achse – Punkt am Beginn jeder Zelle, Strecke als untere Zellenlinie
  const ende = x.length - 1;
  const achse = zeile(br.map((w, i) => {
    const stil = i === 0 && b.bruch === 0 ? BorderStyle.DOTTED : i === ende ? BorderStyle.DASHED : BorderStyle.SINGLE;
    const zeigeLinie = i < ende || b.offen;
    const punkt = new TextRun({ text: Pk[i].voll ? "●" : "○", bold: true, size: PT(11), color: F.b, position: "-3pt" });
    const kinder = [punkt];
    if (i === ende && b.offen) kinder.push(new TextRun({ text: "\t►", size: PT(8), color: F.b, position: "-3pt" }));
    return zelle([P(kinder, { indent: { left: -95 }, spacing: { line: 200, lineRule: "exact" }, tabStops: [{ type: TabStopType.RIGHT, position: w + 40 }] })], w,
      { borders: { ...keinRand, bottom: zeigeLinie ? linie(F.b, i === 0 || i === ende ? 12 : 16, stil) : KEIN }, verticalAlign: VerticalAlign.BOTTOM });
  }), { height: { value: 230, rule: HeightRule.EXACT } });
  // Zeile 4: Wochenstriche als kleine Zahlen
  const ticks = []; if (s && s.schritt) for (let t = s.tag0 + s.schritt; t < s.tag1; t += s.schritt) if (!Pk.some(p => p.t === t)) ticks.push(t);
  const zt = zeile(br.map((w, i) => {
    const von = x[i], bis = i < ende ? x[i + 1] : 100;
    const hier = ticks.filter(t => at(t) > von && at(t) < bis);
    if (!hier.length) return zelle([leer()], w);
    const pos = hier.map(t => Math.round((at(t) - von) / (bis - von) * w));
    return zelle([P(hier.flatMap(t => [new TextRun({ text: "\t" }), new TextRun({ text: "ˈ" + t, size: PT(6.5), color: F.mute })]), { tabStops: pos.map(p => ({ type: TabStopType.CENTER, position: p })), spacing: { line: 180, lineRule: "exact" } })], w);
  }), { height: { value: 200, rule: HeightRule.EXACT } });
  // Zeile 5: Beschriftung mit Führungslinie
  const z5 = zeile(br.map((w, i) => zelle([
    P([label(Pk[i].tag, F.b)], { spacing: { before: 0, after: 20 } }),
    P(laeufe(Pk[i].kopf, { bold: true, size: PT(8.8), color: F.ink }), { spacing: { after: 20 } }),
    P(laeufe(Pk[i].text || "", { size: PT(8.3), color: F.mute }), { spacing: { line: 252 } })
  ], w, { borders: { ...keinRand, left: linie(F.rule, 4) }, margins: { top: 0, bottom: 40, left: 110, right: 140 } })));
  return [tabelle(br, [z1, z2, z2a, achse, zt, z5])];
};

B.varianten = b => {
  const luecke = 520, br = teile(W - luecke, [1, 1]);
  const spalte = (v, w) => {
    const f = v.farbe.replace("#", "").toUpperCase();
    const kopfT = tabelle([620, w - 620], [zeile([
      zelle([P([new TextRun({ text: v.buchstabe, bold: true, size: PT(24), color: f })], { spacing: { line: 480, lineRule: "exact" } })], 620, { verticalAlign: VerticalAlign.CENTER }),
      zelle([P([label(v.paragraf, f)], { spacing: { after: 20 } }), P(laeufe(v.kopf, { bold: true, size: PT(9.5), color: F.ink }))], w - 620, { verticalAlign: VerticalAlign.CENTER })])]);
    const dl = v.zeilen.flatMap(([dt, dd]) => [P([label(dt, F.mute)], { spacing: { before: 100, after: 20 }, keepNext: true }), P(laeufe(dd, { size: PT(9), color: F.ink }), { spacing: { line: 266 } })]);
    const fazit = P(laeufe(v.fazit, { bold: true, size: PT(9), color: dunkel(f, 0.8) }), { spacing: { before: 160, after: 0, line: 266 }, indent: { left: 150, right: 60 }, shading: schatten(mix(f, 0.07)), border: { top: { style: BorderStyle.SINGLE, size: 4, color: mix(f, 0.07), space: 4 }, left: { style: BorderStyle.SINGLE, size: 24, color: f, space: 7 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: mix(f, 0.07), space: 4 } } });
    return zelle([kopfT, leer(3), ...dl, fazit], w, { borders: { ...keinRand, top: linie(f, 24) }, margins: { top: 140, bottom: 0, left: 0, right: 0 } });
  };
  return [tabelle([br[0], luecke, br[1]], [zeile([spalte(b.spalten[0], br[0]), zelle([leer()], luecke), spalte(b.spalten[1], br[1])])])];
};

// Liste mit Haarlinien (je Eintrag eine Tabellenzeile, damit die Linien nicht zusammenlaufen)
function linienListe(eintraege, w, icoVar, mitDetail) {
  return tabelle([330, w - 330], eintraege.map((z, i) => zeile([
    zelle([P([ico(z.icon, icoVar, 13)], { spacing: { before: 10 } })], 330, { borders: { ...keinRand, bottom: i < eintraege.length - 1 ? linie(F.rule, 4) : KEIN }, margins: { top: 90, bottom: 90, left: 0, right: 0 } }),
    zelle([P(laeufe(z.text, { size: PT(9), color: F.ink }), { spacing: { line: 266 } }),
      ...(mitDetail && z.detail ? [P(laeufe(z.detail, { size: PT(8.2), color: F.mute }), { spacing: { before: 60, line: 252 } })] : [])], w - 330,
      { borders: { ...keinRand, bottom: i < eintraege.length - 1 ? linie(F.rule, 4) : KEIN }, margins: { top: 90, bottom: 90, left: 60, right: 0 } })])));
}

B.tunicht = b => {
  const luecke = 520, br = teile(W - luecke, [1.4, 1]);
  const spalte = (titel, liste, w, nicht) => zelle([
    P([label(titel, nicht ? F.mute : F.b)], { spacing: { after: 40 }, border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: nicht ? F.mute : F.b, space: 4 } } }),
    linienListe(liste, w, nicht ? "g" : "b", true)], w);
  return [tabelle([br[0], luecke, br[1]], [zeile([spalte(b.tun_titel, b.tun, br[0], false), zelle([leer()], luecke), spalte(b.nicht_titel, b.nicht, br[1], true)], { cantSplit: false })])];
};

B.liste = b => {
  const luecke = 520, br = teile(W - luecke, [1, 1]), h = Math.ceil(b.punkte.length / 2);
  return [tabelle([br[0], luecke, br[1]], [zeile([zelle([linienListe(b.punkte.slice(0, h), br[0], "b")], br[0]), zelle([leer()], luecke), zelle([linienListe(b.punkte.slice(h), br[1], "b")], br[1])])])];
};

B.schritte = b => {
  const KR = 560, OP = 300, n = b.schritte.length, ops = b.schritte.filter((x, i) => i && x.op).length;
  const sw = teile(W - ops * OP, b.schritte.map(() => 1));
  const spalten = [], r1 = [], r3 = [];
  const halt = { keepNext: true, keepLines: true };
  b.schritte.forEach((x, i) => {
    if (i && x.op) { spalten.push(OP); r1.push(zelle([P([new TextRun({ text: x.op, bold: true, size: PT(13), color: F.mute })], { alignment: AlignmentType.CENTER, ...halt })], OP, { verticalAlign: VerticalAlign.CENTER })); r3.push(zelle([leer()], OP)); }
    const rest = sw[i] - KR; spalten.push(KR, rest);
    const linieRechts = i < n - 1 && !b.schritte[i + 1].op;
    r1.push(zelle([P([ico(x.icon, x.voll ? "voll" : "ring", 24)], halt)], KR, { verticalAlign: VerticalAlign.CENTER }));
    // Verbindungslinie: untere Absatzlinie eines halbhohen Absatzes = Mitte des Kreises
    r1.push(zelle([P([new TextRun({ text: "", size: 2 })], { ...halt, spacing: { line: 190, lineRule: "exact" }, border: linieRechts ? { bottom: { style: BorderStyle.SINGLE, size: 6, color: mix(F.b, 0.4), space: 0 } } : undefined })], rest, { verticalAlign: VerticalAlign.TOP }));
    r3.push(zelle([P(laeufe(x.kopf || "", { bold: true, size: PT(8.8), color: F.ink }), { spacing: { before: 100, after: 30 } }), P(laeufe(x.text || "", { size: PT(8.3), color: F.mute }), { spacing: { line: 252 } })], KR + rest, { columnSpan: 2, margins: { top: 0, bottom: 0, left: 0, right: 200 } }));
  });
  return [tabelle(spalten, [zeile(r1, { height: { value: 400, rule: HeightRule.EXACT } }), zeile(r3)])];
};

const notiz = (lbl, text, o = {}) => {
  const rand = { left: { style: BorderStyle.SINGLE, size: o.dick || 18, color: F.b, space: 9 } };
  const fl = o.fill ? { shading: schatten(o.fill) } : {};
  return [P([label(lbl, F.b)], { spacing: { before: o.vor ?? 220, after: 30 }, indent: { left: 190 }, border: rand, keepNext: true, ...fl }),
    P(laeufe(text, { size: o.gross ? PT(10.2) : GR.body, color: F.ink, fettFarbe: o.fettFarbe }), { spacing: { before: 0, after: 0, line: 290 }, indent: { left: 190, right: o.fill ? 200 : 0 }, border: rand, ...fl })];
};
B.merke = b => [leer(3), tabelle([W], [zeile([zelle([P([label(b.label || "Merke", F.b)], { spacing: { after: 40 } }), P(laeufe(b.text, { size: PT(10.2), color: F.ink, fettFarbe: F.b }), { spacing: { line: 290 } })], W,
  { borders: { ...keinRand, left: linie(F.b, 32) }, shading: schatten(F.tint), margins: { top: 170, bottom: 170, left: 260, right: 260 } })])])];

B.kontakte = b => {
  const br = teile(W - 2 * 400, [1, 1, 1]), zeilen = [];
  for (let i = 0; i < b.eintraege.length; i += 3) {
    const z = [];
    [0, 1, 2].forEach(j => {
      const k = b.eintraege[i + j];
      if (j) z.push(zelle([leer()], 400));
      z.push(zelle(k ? [P(laeufe(k.kopf, { bold: true, size: PT(8), color: F.b })), P(laeufe(k.text, { size: PT(8), color: F.ink }), { spacing: { line: 252 } })] : [leer()], br[j], { borders: { ...keinRand, top: k ? linie(F.rule, 4) : KEIN }, margins: { top: 80, bottom: 160, left: 0, right: 0 } }));
    });
    zeilen.push(zeile(z));
  }
  return [tabelle([br[0], 400, br[1], 400, br[2]], zeilen)];
};

// ---------- Entscheidungsbaum ----------
B.baum = b => {
  const L = (function zaehle(k) { return (k.aeste || []).length ? k.aeste.reduce((s, a) => s + zaehle(a), 0) : 1; })(b.wurzel);
  const knoten = [];
  (function lege(k, a, t) { k._a = a; k._t = t; knoten.push(k); let x = a; (k.aeste || []).forEach(c => { lege(c, x, t + 1); x = c._b; }); k._b = (k.aeste || []).length ? x : a + 1; })(b.wurzel, 0, 0);
  const T = Math.max(...knoten.map(k => k._t));
  const SP = 2 * L, sw = teile(W, Array(SP).fill(1));
  const breite = (s, e) => sw.slice(s, e).reduce((a, c) => a + c, 0);
  const MAXW = 3150;
  const ART = { unerlaubt: ["Unerlaubt", F.a], erlaubt: ["Erlaubt", F.g], abh: ["Ausländerbehörde prüft", F.b] };
  const fs8 = PT(7.8);
  // Kasten-Inhalt
  const inhalt = (k, zentriert, w) => {
    const al = zentriert ? AlignmentType.CENTER : AlignmentType.LEFT, r = [];
    if (ART[k.art]) r.push(P([label(k.kopf || (k.art === "abh" && w < 2300 ? "ABH prüft" : ART[k.art][0]), ART[k.art][1])], { alignment: al, spacing: { after: 30 } }));
    if (k.text) r.push(P(laeufe(k.text, { size: fs8, color: k.art === "gruppe" ? F.b : F.ink, bold: k.art === "gruppe" }), { alignment: al, spacing: { line: 240 } }));
    (k.delikte || []).forEach(d => r.push(P(laeufe(d, { size: fs8, bold: true, color: F.ink }), { alignment: al, spacing: { before: 40, line: 240 } })));
    if (k.hinweis) r.push(P(laeufe(k.hinweis, { size: PT(7), color: F.mute }), { alignment: al, spacing: { before: 40, line: 230 } }));
    return r;
  };
  // geschätzte Höhe (DXA) für gleich hohe Elternknoten einer Ebene
  const schaetze = (k, w) => {
    const zpl = Math.max(8, Math.floor((w - 220) / 82));
    const zeilen = s => Math.ceil(String(s || "").replace(/\*\*/g, "").length / zpl);
    return 160 + (ART[k.art] ? 190 : 0) + zeilen(k.text) * 200 + (k.delikte || []).reduce((s, d) => s + 40 + zeilen(d) * 200, 0) + (k.hinweis ? 40 + zeilen(k.hinweis) * 185 : 0);
  };
  const kasten = (k, w, minH) => {
    const f = ART[k.art] ? ART[k.art][1] : F.b;
    let borders, fill = null, zent = !k.art || k.art === "frage";
    if (ART[k.art]) { borders = { top: linie(f, 24), bottom: KEIN, left: KEIN, right: KEIN }; fill = mix(f, 0.07); }
    else if (k.art === "gruppe") borders = { top: linie(F.b, 8), bottom: linie(F.b, 8), left: linie(F.b, 30), right: linie(F.b, 8) };
    else borders = { top: linie(F.b, 8), bottom: linie(F.b, 8), left: linie(F.b, 8), right: linie(F.b, 8) };
    return new Table({ width: { size: w, type: WidthType.DXA }, columnWidths: [w], layout: TableLayoutType.FIXED, alignment: AlignmentType.CENTER, borders: tabRand,
      rows: [new TableRow({ cantSplit: true, height: minH ? { value: minH, rule: HeightRule.ATLEAST } : undefined, children: [new TableCell({ children: inhalt(k, zent, w), width: { size: w, type: WidthType.DXA }, borders, shading: fill ? schatten(fill) : undefined, margins: { top: 80, bottom: 80, left: 110, right: 110 }, verticalAlign: VerticalAlign.CENTER })] })] });
  };
  // Zeilen aufbauen; Blätter oberhalb der letzten Ebene ziehen sich nach unten (verbundene Zellen)
  const belegt = Array(SP).fill(-1);    // bis zu welcher Tabellenzeile eine Spalte durch eine verbundene Zelle belegt ist
  const zeilen = []; let zi = 0;
  const baueZeile = (segmente, o = {}) => {   // segmente: [{s,e,zelle}] – Lücken mit leeren Zellen füllen, belegte Spalten auslassen
    const zellen = []; let c = 0;
    const frei = (a, e) => { let s = a; for (let i = a; i <= e; i++) { const besetzt = i < e && belegt[i] >= zi; if (i === e || besetzt) { if (i > s) zellen.push(zelle([leer()], breite(s, i), { columnSpan: i - s })); s = i + 1; } } };
    segmente.sort((x, y) => x.s - y.s).forEach(sg => { frei(c, sg.s); zellen.push(sg.z); c = sg.e; });
    frei(c, SP);
    zeilen.push(zeile(zellen, o)); zi++;
  };
  const zeilenProEbene = 3; const gesamt = T * zeilenProEbene + 1;
  for (let t = 0; t <= T; t++) {
    const ebene = knoten.filter(k => k._t === t);
    const eltern = ebene.filter(k => (k.aeste || []).length);
    const minH = eltern.length > 1 ? Math.max(...eltern.map(k => schaetze(k, Math.min(MAXW, breite(2 * k._a, 2 * k._b) - 120)))) : 0;
    // Knotenzeile
    baueZeile(ebene.map(k => {
      const s = 2 * k._a, e = 2 * k._b, w = breite(s, e), kw = Math.min(MAXW, w - 120);
      const blatt = !(k.aeste || []).length;
      const rs = blatt && t < T ? gesamt - zi : 1;
      if (rs > 1) for (let i = s; i < e; i++) belegt[i] = zi + rs - 1;
      return { s, e, z: zelle([kasten(k, kw, blatt ? 0 : minH)], w, { columnSpan: e - s, rowSpan: rs > 1 ? rs : undefined, verticalAlign: blatt ? VerticalAlign.TOP : VerticalAlign.BOTTOM }) };
    }), { cantSplit: true });
    if (t === T) break;
    // Verbinder: Querbalken und Abzweige
    const r1 = [], r2 = [];
    eltern.forEach(k => {
      const pc = k._a + k._b, cs = k.aeste.map(c => c._a + c._b), lo = Math.min(...cs), hi = Math.max(...cs);
      if (cs.length === 1) r1.push({ s: pc, e: pc + 1, z: zelle([leer()], breite(pc, pc + 1), { borders: { ...keinRand, left: linie(F.lc, 6) } }) });
      else {
        if (pc > lo) r1.push({ s: lo, e: pc, z: zelle([leer()], breite(lo, pc), { columnSpan: pc - lo, borders: { ...keinRand, bottom: linie(F.lc, 6) } }) });
        r1.push({ s: pc, e: hi, z: zelle([leer()], breite(pc, hi), { columnSpan: hi - pc, borders: { ...keinRand, bottom: linie(F.lc, 6), left: linie(F.lc, 6) } }) });
      }
      k.aeste.forEach((c, i) => {
        const cc = cs[i], e = i < cs.length - 1 ? cs[i + 1] : 2 * k._b;
        r2.push({ s: cc, e, z: zelle([P([label(c.ast || "", F.mute, { size: PT(6.3) })], { indent: { left: 70 }, spacing: { line: 160, lineRule: "exact" } })], breite(cc, e), { columnSpan: e - cc, borders: { ...keinRand, left: linie(F.lc, 6) }, verticalAlign: VerticalAlign.CENTER }) });
      });
    });
    baueZeile(r1, { height: { value: 140, rule: HeightRule.EXACT } });
    baueZeile(r2, { height: { value: 230, rule: HeightRule.EXACT } });
  }
  return [tabelle(sw, zeilen)];
};

// ---------- Dokument ----------
const kinder = [...kopf()];
for (const b of H.bloecke) {
  if (b.typ === "umbruch") { kinder.push(P([], { pageBreakBefore: true })); continue; }
  if (b.titel) kinder.push(ueberschrift(b.titel));
  else kinder.push(leer(6));
  if (b.lead) kinder.push(P(laeufe(b.lead, { size: GR.body, color: F.mute, fettFarbe: F.ink }), { spacing: { before: 0, after: 180, line: 290 }, keepNext: true }));
  if (!B[b.typ]) throw new Error("Baustein fehlt: " + b.typ);
  kinder.push(...B[b.typ](b));
  (b.notizen || []).forEach(n => kinder.push(...notiz(n.label || "Hinweis", n.text)));
  if (b.fuss) kinder.push(P(laeufe(b.fuss, { size: PT(7.6), color: F.mute }), { spacing: { before: 140, line: 250 } }));
}
// Quellen
const Q = C.quellen_leitfaden || {};
const qs = [...new Set(H.bloecke.flatMap(b => [b.q, ...(JSON.stringify(b).match(/"q":"[^"]+"/g) || []).map(x => x.slice(5, -1))]).filter(Boolean))];
kinder.push(P([new TextRun({ text: "Quellen: ", bold: true, size: PT(7), color: F.mute }),
  new TextRun({ text: qs.map(q => (Q[q] || {}).titel || q).join(" · ") + ". Arbeitshilfe – maßgeblich sind die aktuellen Gesetze, Erlasse und die Entscheidung der zuständigen Ausländerbehörde." + (C.meta.copyright ? " " + C.meta.copyright : ""), size: PT(7), color: F.mute })],
  { spacing: { before: 400, line: 240 }, border: { top: { style: BorderStyle.SINGLE, size: 4, color: F.rule, space: 6 } } }));

const doc = new Document({
  creator: "Polizeidirektion Leipzig", title: H.titel, description: H.untertitel || "",
  styles: { default: { document: { run: { font: "Arial", size: GR.body, color: F.ink } } } },
  sections: [{ properties: { page: { size: { width: SEITE_B, height: SEITE_H }, margin: { top: RAND_O, right: RAND_LR, bottom: RAND_U, left: RAND_LR, header: 400, footer: 400 } } }, children: kinder }]
});
Packer.toBuffer(doc).then(buf => { fs.writeFileSync(ziel, buf); console.log("geschrieben:", ziel); });
