// node run.mjs <clicks.json> <out.json> [params-json] [module]
// Serves this folder, opens headless Edge, runs debugAt() on every click with the given params.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const DIR = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, '$1');
const [clicksFile, outFile, paramsJson = '{}', mod = 'ab.js'] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const types = { '.js': 'text/javascript', '.png': 'image/png', '.html': 'text/html' };
const srv = http.createServer((q, s) => {
  const f = path.join(DIR, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(200, { 'content-type': 'text/html' }); return s.end('<!doctype html><title>h</title>'); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0);
const hp = srv.address().port;
const port = 9700 + Math.floor(Math.random() * 200);
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TEMP}\\edge-ad-${port}`, '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
let tabs; for (let i = 0; i < 80; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {};
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result.result.value; };
await send('Page.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: `http://127.0.0.1:${hp}/blank.html` }); await sleep(800);
const clicks = JSON.parse(fs.readFileSync(clicksFile, 'utf8'));
const res = await ev(`(async () => {
  const m = await import('/${mod}?' + Date.now());
  if (m.setParams) m.setParams(${paramsJson});
  const clicks = ${JSON.stringify(clicks)};
  const out = []; const t0 = performance.now();
  await (m.prepareAutoBound('/satellite.png'));
  const t1 = performance.now();
  for (const c of clicks) { const a = performance.now(); const r = await (m.P.MODE === "rect" ? m.debugRect : m.debugAt)('/satellite.png', c.x, c.y); r.ms = Math.round(performance.now() - a); out.push({ ...c, ...r }); }
  return { prepMs: Math.round(t1 - t0), out };
})()`);
fs.writeFileSync(outFile, JSON.stringify(res));
ws.close(); edge.kill(); srv.close();
const ms = res.out.map(o => o.ms); console.log('prep', res.prepMs, 'ms; click avg', Math.round(ms.reduce((a, b) => a + b, 0) / ms.length), 'max', Math.max(...ms));
process.exit(0);
