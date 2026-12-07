import { spawn } from 'node:child_process'; import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
// Screenshots go to shots/ next to this file (git-ignored).
export const DIR = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/');
fs.mkdirSync(DIR + 'shots', { recursive: true });
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function open(w = 1920, h = 950) {
  const port = 9900 + Math.floor(Math.random() * 90);
  const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TEMP}\\edge-bwf-${port}`, '--disable-gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  let tabs; for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(250); } }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; const errs = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
    if (d.method === 'Page.javascriptDialogOpening') { errs.push('DIALOG: ' + d.params.type + ' ' + d.params.message); ws.send(JSON.stringify({ id: 999999 + (++id), method: 'Page.handleJavaScriptDialog', params: { accept: true } })); }
    if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && (d.params.type === 'error' || d.params.type === 'warning')) errs.push(d.params.type + ': ' + d.params.args.map(a => a.value || a.description).join(' ')); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result.exceptionDetails ? 'EXC ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) : r.result.result.value; };
  const size = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(600); };
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await send('Network.setCacheDisabled', { cacheDisabled: true });
  // Never save files: the export steps would otherwise drop CSV/PNG files into the user's Downloads
  // folder. A.mjs checks exports by recording the filename on the anchor click instead.
  await send('Browser.setDownloadBehavior', { behavior: 'deny' }); await send('Page.setDownloadBehavior', { behavior: 'deny' });
  await size(w, h); await send('Page.navigate', { url: (process.env.URL||(process.env.URL||'http://localhost:'+(process.env.PORT||8790)+'/')) }); await sleep(2500);
  await ev("(async()=>{window.__o=(await import('"+(process.env.BASE||'')+"/js/map/overlays.js')).initMapOverlays(); window.__s=await import('"+(process.env.BASE||'')+"/js/state.js'); return 1})()");
  const mouse = async (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: (type === 'mouseMoved' && !extra.buttons) ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : (type === 'mouseMoved' ? (extra.buttons ?? 0) : 1), clickCount: 1, ...extra });
  const click = async (x, y, cc = 1) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { clickCount: cc }); await mouse('mouseReleased', x, y, { clickCount: cc }); await sleep(60); };
  const dbl = async (x, y) => { await click(x, y, 1); await click(x, y, 2); await sleep(100); };
  const drag = async (x0, y0, x1, y1, steps = 8) => { await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0);
    for (let i = 1; i <= steps; i++) { await mouse('mouseMoved', x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, { buttons: 1 }); await sleep(16); }
    await mouse('mouseReleased', x1, y1); await sleep(120); };
  const wheel = async (x, y, dy) => { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy }); await sleep(120); };
  const n2c = async (nx, ny) => JSON.parse(await ev(`(()=>{const o=__o;const r=o.map.getBoundingClientRect();return JSON.stringify([r.left+o.view.tx+${nx}*o.view.scale, r.top+o.view.ty+${ny}*o.view.scale])})()`));
  const view = async () => JSON.parse(await ev(`JSON.stringify(__o.view)`));
  const st = async () => JSON.parse(await ev(`JSON.stringify({state:__s.store.currentState, sel:__s.store.selectedPlots, drawn:Object.keys(__s.store.drawnPlots||{}), proc:__s.store.processedPlots, tool:__s.store.activeTool, mode:__o.mode, draft:__o.draft.length, shapes:[...__o.shapes.values()].map(s=>s.num)})`));
  const shot = async name => { const s = await Promise.race([send('Page.captureScreenshot', { format: 'png' }), sleep(8000).then(() => null)]); if (!s) { console.log('SHOT TIMEOUT', name); return; } fs.writeFileSync(`${DIR}shots/${name}.png`, Buffer.from(s.result.data, 'base64')); };
  const elAt = async (x, y) => ev(`(()=>{const e=document.elementFromPoint(${x},${y});return e?(e.id||e.tagName)+' '+(e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className):'none'})()`);
  const btn = async (sel) => JSON.parse(await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'null';const r=e.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`));
  const btnText = async (txt, root = 'body') => JSON.parse(await ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(root)}+' button, '+${JSON.stringify(root)}+' label')].find(b=>b.textContent.trim().includes(${JSON.stringify(txt)})&&b.offsetParent);if(!e)return 'null';const r=e.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`));
  const close = () => { ws.close(); edge.kill(); };
  return { send, ev, size, mouse, click, dbl, drag, wheel, n2c, view, st, shot, elAt, btn, btnText, errs, close };
}
