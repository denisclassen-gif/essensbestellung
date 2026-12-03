// Piktogramme der App als PNG für handreichung_docx.js rendern.
// Aufruf: node handreichung_icons.mjs <app.html> <zielordner> <name1,name2,...>
import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
const [html, out, liste] = process.argv.slice(2);
const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 4 });
await p.goto("file://" + html); await p.waitForTimeout(600);
for (const n of liste.split(",")) {
  for (const [v, css, inner] of [
    ["b", "width:24px;height:24px;color:#002664", ""],
    ["g", "width:24px;height:24px;color:#5d6676", ""],
    ["ring", "width:30px;height:30px;border-radius:50%;border:1.5px solid #002664;background:#fff;color:#002664;display:grid;place-items:center;box-sizing:border-box", "x"],
    ["voll", "width:30px;height:30px;border-radius:50%;background:#002664;color:#fff;display:grid;place-items:center;box-sizing:border-box", "x"]]) {
    await p.evaluate(([n, css, inner]) => {
      document.body.innerHTML = ""; document.body.style.background = "transparent";
      const d = document.createElement("div"); d.id = "ic"; d.style.cssText = css + ";position:fixed;left:10px;top:10px";
      d.innerHTML = inner ? `<span style="width:17px;height:17px;display:block">${svg(n, 1.6)}</span>` : svg(n, 1.6);
      d.querySelectorAll("svg").forEach(s => { s.style.width = "100%"; s.style.height = "100%"; s.style.display = "block"; });
      document.body.appendChild(d);
    }, [n, css, inner]);
    await p.locator("#ic").screenshot({ path: `${out}/${n}_${v}.png`, omitBackground: true });
  }
}
await b.close(); console.log("ok");
