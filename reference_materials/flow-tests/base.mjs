import { open, sleep } from './lib.mjs';
export { sleep };
export async function start(W, H) {
  const b = await open(W, H); const ev = b.ev;
  for (let i = 0; i < 40; i++) { if (await ev(`document.readyState==='complete'&&!!document.querySelector('.tool-btn')&&typeof Chart!=='undefined'`) === true) break; await sleep(500); }
  await sleep(1500);
  await ev(`(async()=>{window.__o=(await import('/js/map/overlays.js')).initMapOverlays(); window.__s=await import('/js/state.js'); window.__toasts=[]; window.__s.bus.on('toast',t=>__toasts.push(t.message)); return 1})()`);
  const h = { b, ev, W, H };
  h.sel = async s => { await ev(`document.querySelector(${JSON.stringify(s)}).scrollIntoView({block:'center'})`); await sleep(200); const p = await b.btn(s); if (p === 'null') { console.log('NOSEL', s); return; } await b.click(...p); await sleep(150); };
  h.key = async (k, code, vk, text) => { for (const t of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type: t, key: k, code, windowsVirtualKeyCode: vk, text: t === 'keyDown' ? text : undefined }); await sleep(300); };
  h.enter = () => h.key('Enter', 'Enter', 13, '\r'); h.esc = () => h.key('Escape', 'Escape', 27);
  h.type = async (s, text) => { await h.sel(s); await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.focus();e.select&&e.select();return 1})()`); await b.send('Input.insertText', { text }); };
  h.tool = t => h.sel(`.tool-btn[data-tool="${t}"]`);
  h.at = async (x, y) => b.click(...await b.n2c(x, y));
  h.txt = s => ev(`(document.querySelector(${JSON.stringify(s)})||{}).textContent||''`);
  h.st = async () => ({ ...(await b.st()), results: JSON.parse(await ev(`JSON.stringify(__s.store.results)`)), names: JSON.parse(await ev(`JSON.stringify(__s.store.plotNames)`)), mapMode: await ev('__s.store.mapMode'), cloud: await ev('__s.store.cloudCover'), dates: await ev('JSON.stringify(__s.store.dateRange)') });
  h.cards = async () => JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[data-result-card]')].map(c=>c.dataset.resultCard+':'+c.querySelector('.rs-card-name').textContent+'/'+c.querySelector('.rs-card-func').textContent+' | '+c.querySelector('.rs-card-stats').textContent.replace(/\s+/g,' ')))`));
  h.toasts = async () => { const t = JSON.parse(await ev('JSON.stringify(__toasts)')); await ev('__toasts.length=0'); return t; };
  h.vis = s => ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)return 'none';const r=e.getBoundingClientRect();return e.offsetParent?JSON.stringify([Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]):'hidden'})()`);
  h.clientOf = async num => JSON.parse(await ev(`(()=>{const s=[...__o.shapes.values()].find(s=>s.num==${num});const r=s.poly.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`));
  return h;
}
