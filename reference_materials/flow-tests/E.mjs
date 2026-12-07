import { start, sleep } from './base.mjs';
const W = +process.argv[2] || 1920, H = +process.argv[3] || 950;
const h = await start(W, H); const { b, ev } = h;
let fails = 0; const ok = (n, claim, c, info = '') => { if (!c) fails++; console.log(c ? 'PASS' : 'FAIL', n, claim, info); };
const shapes = async () => JSON.parse(await ev(`JSON.stringify([...__o.shapes.values()].map(s=>({num:s.num,baka:s.bakaId,f:s.savedField})))`));
const hist = async (id) => { await b.click(...JSON.parse(await ev(`(()=>{const e=[...document.querySelectorAll('#bakaId-history-list li')].find(l=>l.textContent.includes(${JSON.stringify(id)}));e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`))); await sleep(1600); };
const typed = async (q, sel = '#bakaId-search-input') => { await h.type(sel, q); await h.enter(); await sleep(1600); };
const rows = () => ev(`JSON.stringify([...document.querySelectorAll('[data-plot-row]')].map(r=>({id:r.dataset.plotRow,t:r.textContent.replace(/\\s+/g,' ').trim(),c:r.querySelector('.plot-check').checked,tip:(r.querySelector('[title^="@"]')||{}).title||''})))`);
const inView = async (num) => ev(`(()=>{const s=[...__o.shapes.values()].find(s=>s.num==${num});const r=s.poly.getBoundingClientRect();const m=__o.map.getBoundingClientRect();return r.left>=m.left&&r.right<=m.right&&r.top>=m.top&&r.bottom<=m.bottom})()`);
await h.toasts();

// 1
await hist('@DSMN06SOLFSGREFL');
let s = await shapes(), t = await h.toasts(), r = JSON.parse(await rows());
ok(1, 'แปลง 1 on saved field, ticked, badge+tip', s.length === 1 && r[0].c && r[0].t.includes('BAKA ID') && r[0].tip === '@DSMN06SOLFSGREFL', JSON.stringify(r));
ok(1, 'toast', t.includes('เพิ่มแปลง 1 จาก @DSMN06SOLFSGREFL'), JSON.stringify(t));
ok(1, 'in view', await inView(1));
ok(1, 'dates + cloud filled', (await ev('__s.store.dateRange.start')) && (await ev('__s.store.cloudCover')) != null, await ev('JSON.stringify([__s.store.dateRange,__s.store.cloudCover])'));
// 2
await typed('@DSMN06SOLFSGRAB1');
s = await shapes(); t = await h.toasts();
ok(2, 'แปลง 2 added', s.length === 2 && s[1].baka === '@DSMN06SOLFSGRAB1', JSON.stringify(s));
ok(2, 'toast', t.includes('เพิ่มแปลง 2 จาก @DSMN06SOLFSGRAB1'), JSON.stringify(t));
// 3
await b.drag(W / 2, H / 2, W / 2 - 500, H / 2 - 150); await sleep(300);
const out1 = !(await inView(1));
await hist('@DSMN06SOLFSGREFL'); t = await h.toasts();
ok(3, 'no new plot, back to 1', (await shapes()).length === 2 && await inView(1), 'was out of view: ' + out1);
ok(3, 'toast', t.includes('@DSMN06SOLFSGREFL : แปลง 1'), JSON.stringify(t));
// 4
await typed('@ABCDEFGHIJKLMNOP'); s = await shapes(); t = await h.toasts();
const f3 = s[2] && s[2].f;
ok(4, 'แปลง 3 on a free field', s.length === 3 && s[2].num === 3 && ![0, 1].includes(f3), JSON.stringify(s));
// 5
await h.tool('ลบ'); await sleep(200);
await b.click(...await h.clientOf(3)); await sleep(400);
await h.tool('ลบ'); await sleep(200);
ok(5, 'แปลง 3 deleted', !(await shapes()).some(x => x.num === 3), JSON.stringify(await shapes()));
await typed('@ABCDEFGHIJKLMNOP'); s = await shapes(); await h.toasts();
ok(5, 'back as แปลง 4 on same field', s.some(x => x.num === 4 && x.f === f3), JSON.stringify(s));
// 6
await ev(`(()=>{document.querySelector('[data-plot-row="1"] .plot-name').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return 1})()`); await sleep(200);
await ev(`(()=>{const i=document.querySelector('.plot-rename-input');i.value='ไร่นายสมชาย';return 1})()`); await h.enter(); await sleep(300); await h.toasts();
await hist('@DSMN06SOLFSGREFL'); t = await h.toasts();
ok(6, 'renamed toast', t.includes('@DSMN06SOLFSGREFL : ไร่นายสมชาย'), JSON.stringify(t));
// 7
await h.sel('.plot-check[value="4"]');
await h.sel('.func-btn[data-func="บาก้าอินเด็กซ์"]'); await h.sel('#btn-start-process'); await sleep(4000);
const titles = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[data-result-card]')].map(c=>c.querySelector('.rs-card-name').parentElement.textContent.replace(/\\s+/g,' ').trim()||c.textContent.slice(0,60).replace(/\\s+/g,' ')))`));
ok(7, 'card titles show IDs', titles.length === 3 && titles[0] === 'ผลรวม 2 แปลง' && titles.some(x => x.includes('ไร่นายสมชาย (@DSMN06SOLFSGREFL)')) && titles.some(x => x.includes('แปลง 2 (@DSMN06SOLFSGRAB1)')), JSON.stringify(titles));
ok(7, 'both plots in view', await inView(1) && await inView(2));
await b.shot('E7-' + W);
// 8
await h.sel('#btn-start-process'); await sleep(250);
const n8 = (await shapes()).length;
await typed('@ZZZZZZZZZZZZZZZZ', 'header .search-textbox'); t = await h.toasts();
ok(8, 'refused while processing', (await shapes()).length === n8 && t.some(x => x.includes('รอให้ประมวลผลเสร็จก่อนเพิ่มแปลงจาก BAKA ID')), JSON.stringify(t));
await sleep(3000);
// 9
await h.toasts(); await h.tool('ลบ'); await sleep(300);
const body9 = await ev('document.body.innerText'); t = await h.toasts();
ok(9, 'delete hint', body9.includes('คลิกรูปแปลงเพื่อลบ') || t.some(x=>x.includes('คลิกรูปแปลงเพื่อลบ')), JSON.stringify(t));
await ev('__o.focusPlots([2])'); await sleep(1500);
await b.click(...await h.clientOf(2)); await sleep(500);
const c9 = await h.cards(); const st9 = await h.st();
ok(9, 'แปลง 2 gone: its card and the combined card close, ไร่นายสมชาย card stays', !(await shapes()).some(x=>x.num===2) && c9.length===1 && c9[0].includes('ไร่นายสมชาย') && st9.state==='processed', JSON.stringify(c9));
await ev('__o.focusPlots([1])'); await sleep(1500);
await b.click(...await h.clientOf(1)); await sleep(500);
const st9b = await h.st(); const hint9 = await h.txt('#start-hint');
ok(9, 'last card gone: start screen, แปลง 4 listed unticked, start disabled', st9b.state==='home' && (await shapes()).map(x=>x.num).join()==='4' && st9b.sel[4]===false && await ev(`document.getElementById('btn-start-process').disabled`) && hint9==='เลือกแปลงอย่างน้อย 1 แปลงในข้อ 2 ก่อนเริ่ม', st9b.state+' '+JSON.stringify(st9b.sel)+' '+hint9);
await h.tool('ลบ');
console.log('ERRS', JSON.stringify(b.errs.filter(e => !/tailwind/i.test(e))));
console.log('FAILS', fails);
process.exit(0);
