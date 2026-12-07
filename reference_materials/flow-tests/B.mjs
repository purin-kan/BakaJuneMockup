import { start, sleep } from './base.mjs';
const W = 1920, H = 950; const h = await start(W, H); const { b, ev } = h;
let fails = 0; const ok = (n, c, info = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', 'step', n, info); };
const modeActive = () => ev(`JSON.stringify([...document.querySelectorAll('.mode-btn')].map(x=>x.dataset.mode+':'+getComputedStyle(x).backgroundColor))`);
const inView = async (num) => ev(`(()=>{const s=[...__o.shapes.values()].find(s=>s.num==${num});const r=s.poly.getBoundingClientRect();const m=__o.map.getBoundingClientRect();return r.left>=m.left&&r.right<=m.right&&r.top>=m.top&&r.bottom<=m.bottom})()`);
const vis = async s => (await h.vis(s)) !== 'hidden' && (await h.vis(s)) !== 'none';
// Default range: today and one year back, read from the page's clock.
const [y1, y0] = JSON.parse(await ev(`(()=>{const f=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');const t=new Date();const a=new Date(t);a.setFullYear(t.getFullYear()-1);return JSON.stringify([f(a),f(t)])})()`));
await h.toasts();
// 1
await h.sel('.mode-btn[data-mode="ภาพถ่ายดาวเทียม"]'); await sleep(300);
const m1 = await ev('__s.store.mapMode'); const row1 = await vis('#mapMode-layer-labels');
await h.sel('.mode-btn[data-mode="ภาพถ่ายดาวเทียม"]'); await sleep(300); const row1b = await vis('#mapMode-layers');
ok(1, m1==='ภาพถ่ายดาวเทียม' && row1 && !row1b, `mode ${m1} labelsRow ${row1} afterSecondClick ${row1b}`);
// 2
await h.tool('วาด'); for (const p of [[1260,460],[1300,460],[1300,520]]) await h.at(...p); await b.dbl(...await b.n2c(1260,520)); await sleep(400); await h.tool('วาด');
let s = await h.st(); let t = await h.toasts();
ok(2, s.shapes.join()==='1' && t.some(x=>x.includes('เติมช่วงวันที่ให้อัตโนมัติ')) && String(s.cloud)==='20' && (await h.txt('#cloud-badge')).includes('อัตโนมัติ'), `dates ${s.dates} cloud ${s.cloud} toasts ${JSON.stringify(t)}`);
// 3
await h.sel('.func-btn[data-func="บาก้าอินเด็กซ์"]'); await h.sel('#btn-start-process'); await sleep(3500);
s = await h.st(); let c = await h.cards();
ok(3, c.length===1 && c[0].includes('เมฆปกคลุม : 20%') && c[0].includes(`ช่วงวันที่ : ${y1} ถึง ${y0}`) && s.mapMode==='ภาพถ่ายดาวเทียม' && await vis('#panel-dataLevel'), JSON.stringify(c) + ' dl ' + await h.vis('#panel-dataLevel') + ' baka ' + await h.vis('#panel-bakaId') + ' mode ' + await h.vis('#panel-mapMode'));
// 4
await h.sel('#data-level-header'); await sleep(200); const t4a = await h.txt('#data-level-toggle'), v4a = await vis('#data-level-body');
await h.sel('#data-level-header'); await sleep(200); const t4b = await h.txt('#data-level-toggle'), v4b = await vis('#data-level-body');
ok(4, t4a.includes('ขยาย') && !v4a && t4b.includes('ย่อ') && v4b, `${t4a}/${v4a} -> ${t4b}/${v4b}`);
// 5
await h.sel('#btn-start-process'); await sleep(3500); c = await h.cards(); ok(5, c.length===1, JSON.stringify(c));
// 6
await h.type('#input-cloud', '15'); await h.enter(); const badge6 = await h.txt('#cloud-badge');
await h.sel('#btn-start-process'); await sleep(3500); c = await h.cards();
ok(6, badge6.includes('กำหนดเอง') && c.length===2 && c[0].includes('เมฆปกคลุม : 15%') && c[1].includes('เมฆปกคลุม : 20%'), badge6+' '+JSON.stringify(c));
// 7
await ev(`(()=>{const e=document.getElementById('input-end-date');e.value='2026-06-30';e.dispatchEvent(new Event('change',{bubbles:true}));return 1})()`); await sleep(300);
const d7 = await ev(`document.getElementById('input-start-date').value+' '+document.getElementById('input-end-date').value`); const hint7 = await h.txt('#date-hint');
const cl7 = await ev(`document.getElementById('input-cloud').value`); const b7 = await h.txt('#cloud-badge');
ok(7, d7==='2025-06-30 2026-06-30' && hint7.includes('ช่องที่กำหนดเองจะไม่ถูกเปลี่ยนอัตโนมัติ') && cl7==='15' && b7.includes('กำหนดเอง'), `${d7} | ${hint7} | ${cl7} ${b7}`);
// 8
await h.sel('#btn-cloud-default'); await sleep(300);
const cl8 = await ev(`document.getElementById('input-cloud').value`), b8 = await h.txt('#cloud-badge'), h8 = await h.txt('#cloud-hint');
ok(8, cl8==='70' && b8.includes('อัตโนมัติ') && h8.includes('อัตโนมัติจากฤดูฝน (เดือนของวันที่สิ้นสุด)'), `${cl8} ${b8} | ${h8}`);
// 9
await h.sel('#btn-start-process'); await sleep(3500); c = await h.cards();
ok(9, c.length===3 && c[0].includes('ช่วงวันที่ : 2025-06-30 ถึง 2026-06-30') && c[0].includes('เมฆปกคลุม : 70%'), JSON.stringify(c));
// 10
const rid = await ev(`document.querySelector('[data-result-card]').dataset.resultCard`);
await h.sel(`.card-toggle[data-rid="${rid}"]`); await sleep(200);
const v10 = await vis(`#result-body-${rid}`), x10 = await vis(`.rs-card-close[data-rid="${rid}"]`);
await h.sel('#legend-toggle'); await sleep(200); const l10 = await vis('#legend-body'), lt10 = await h.txt('#legend-toggle');
ok(10, !v10 && x10 && !l10 && lt10.includes('ขยาย'), `body ${v10} close ${x10} legend ${l10} ${lt10}`);
// 11
await h.sel('#btn-expand-manual'); await sleep(300);
const topics = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[data-topic-id]')].map(x=>x.textContent.trim()))`));
await h.sel('[data-topic-id="process"]'); await sleep(200); const h11 = await ev(`(document.querySelector('#panel-userManual h4')||{}).textContent`);
await h.sel('#btn-collapse-manual'); await sleep(200);
ok(11, topics.length===6 && h11 && h11.includes('ประมวลผล'), JSON.stringify(topics)+' | '+h11);
// 12
await h.sel('.mode-btn[data-mode="แผนที่"]'); await sleep(300);
ok(12, (await ev('__s.store.mapMode'))==='แผนที่' && await vis('#mapMode-layer-terrain') && !(await vis('#mapMode-layer-labels')), 'terrain '+await h.vis('#mapMode-layer-terrain')+' labels '+await h.vis('#mapMode-layer-labels'));
// 13
const fsBtn = await ev(`(()=>{const e=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('⛶')||b.id==='btn-map-only'||b.id==='btn-fullscreen');return e?'#'+e.id:''})()`);
await h.sel(fsBtn); await sleep(400);
const mo = await ev(`document.body.classList.contains('map-only')`); const hid = !(await vis('#panel-leftSidebar')) && !(await vis('#panel-rightSidebar')) && !(await vis('#panel-bakaId'));
const keep = await vis('#zoom-buttons') && await vis(fsBtn) && (await ev('document.querySelectorAll(".ov-heat").length'))>0;
const v13a = await b.view(); await b.drag(W/2, H/2, W/2-100, H/2-40); const v13b = await b.view();
await h.esc(); await sleep(400);
const back = !(await ev(`document.body.classList.contains('map-only')`)) && await vis('#panel-leftSidebar') && await vis('#panel-rightSidebar');
ok(13, mo && hid && keep && v13a.tx!==v13b.tx && back, `btn ${fsBtn} mapOnly ${mo} hidden ${hid} kept ${keep} panned ${v13a.tx!==v13b.tx} restored ${back}`);
// 14
await h.toasts(); await h.type('header .search-textbox', 'ไร่โชคประดิษฐ์'); await h.enter(); await sleep(800);
t = await h.toasts(); const v14 = await b.view(); const in14 = await inView(1);
ok(14, t.some(x=>x.includes('ไปยัง ไร่โชคประดิษฐ์')), JSON.stringify(t)+' plot1 in view '+in14);
// 15
await h.sel('#btn-zoom-plots'); await sleep(1500); t = await h.toasts();
const pos = await ev(`(()=>{const s=[...__o.shapes.values()].find(s=>s.num==1);const r=s.poly.getBoundingClientRect();const L=document.getElementById('panel-leftSidebar').getBoundingClientRect(),R=document.getElementById('panel-rightSidebar').getBoundingClientRect();return JSON.stringify({l:r.left>L.right,r:r.right<R.left})})()`);
const p15 = JSON.parse(pos);
ok(15, t.includes('ซูมไปที่แปลงที่เลือก (1 แปลง)') && await inView(1) && p15.l && p15.r, JSON.stringify(t)+' '+pos);
await b.shot('B-15');
console.log('ERRS', JSON.stringify(b.errs.filter(e => !/tailwind/i.test(e)))); console.log('FAILS', fails);
b.close(); process.exit(0);
