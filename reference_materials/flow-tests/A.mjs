import { open, sleep } from './lib.mjs';
const W=+(process.env.W||1920), H=+(process.env.H||950);
const b = await open(W, H); const ev=b.ev; for(let i=0;i<40;i++){ if(await ev(`document.readyState==='complete'&&!!document.querySelector('.tool-btn')&&typeof Chart!=='undefined'`)===true) break; await sleep(500);} await sleep(1500);
await ev(`(async()=>{window.__o=(await import('/js/map/overlays.js')).initMapOverlays(); window.__s=await import('/js/state.js'); window.__dl=[];const o=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){__dl.push(this.download);return o.call(this)};return 1})()`);
let fails=0; const ok = (n, cond, info='') => { if(!cond) fails++; console.log((cond?'PASS':'FAIL'), 'step', n, info); };
const sel = async s => { await ev(`document.querySelector(${JSON.stringify(s)}).scrollIntoView({block:'center'})`); await sleep(200); const p = await b.btn(s); if(p==='null'){console.log('NOSEL',s);return;} await b.click(...p); await sleep(150); };
const key = async (k, code, vk, text) => { for (const t of ['keyDown','keyUp']) await b.send('Input.dispatchKeyEvent',{type:t,key:k,code,windowsVirtualKeyCode:vk,text:t==='keyDown'?text:undefined}); await sleep(300); };
const enter = () => key('Enter','Enter',13,'\r'); const esc = () => key('Escape','Escape',27);
const type = async (s, text) => { await sel(s); await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.focus();e.select&&e.select();return 1})()`); await b.send('Input.insertText',{text}); };
const tool = t => sel(`.tool-btn[data-tool="${t}"]`);
const at = async (x,y) => b.click(...await b.n2c(x,y));
const txt = s => ev(`(document.querySelector(${JSON.stringify(s)})||{}).textContent||''`);
const st = async () => ({...(await b.st()), results: JSON.parse(await ev(`JSON.stringify(__s.store.results)`)), names: JSON.parse(await ev(`JSON.stringify(__s.store.plotNames)`))});
const cardTitles = () => ev(`JSON.stringify([...document.querySelectorAll('[data-result-card]')].map(c=>c.dataset.resultCard+':'+c.querySelector('.rs-card-name').textContent+'/'+c.querySelector('.rs-card-func').textContent))`);
const rid = (p,f) => ev(`(__s.store.results.find(r=>r.plotId===${p}&&r.fn===${JSON.stringify(f)})||{}).rid`);
const hint = () => ev(`document.getElementById('start-hint').textContent`);
const heat = () => ev(`document.querySelectorAll('.ov-heat').length`);
// 1-2
await type('#bakaId-search-input','@DSMN06'); await enter();
const err1 = await ev(`(()=>{const e=document.getElementById('bakaId-search-error');return e.classList.contains('hidden')?'':e.textContent})()`);
ok(1, !!err1, err1.slice(0,60));
await ev(`(()=>{const e=document.getElementById('bakaId-search-input');e.value='';e.dispatchEvent(new Event('input'));return 1})()`);
const vA2 = await b.view();
await b.click(...JSON.parse(await ev(`(()=>{const e=[...document.querySelectorAll('#bakaId-history-list li')].find(l=>l.textContent.includes('ไร่โชคประดิษฐ์'));const r=e.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`))); await sleep(1600);
ok(2, (await txt('#bakaId-history-list li')).includes('ไร่โชคประดิษฐ์') && JSON.stringify(vA2)!==JSON.stringify(await b.view()), (await txt('#bakaId-history-list li')).trim().slice(0,50));
const s3 = await st(); const body = await ev('document.body.innerText');
ok(3, s3.shapes.length===0 && body.includes('ยังไม่มีแปลง') && body.includes('วาดแปลงบนแผนที่และเลือกฟังก์ชันก่อนเริ่ม') && body.includes('กรุณาเลือกแปลงที่จะประมวลผล') && await ev(`document.getElementById('btn-start-process').disabled`) && await ev(`document.getElementById('check-all-plots')?.disabled ?? 'n/a'`), 'shapes='+s3.shapes.length);
const v0 = await b.view(); await b.drag(W/2, H/2, W/2-150, H/2-60); const v1 = await b.view();
await b.wheel(W/2+100, H/2, -200); const v2 = await b.view();
await sel('#zoom-out'); const v3 = await b.view(); await sel('#zoom-in'); const v4 = await b.view();
ok(4, v1.tx!==v0.tx && v2.scale>v1.scale && v3.scale<v2.scale && v4.scale>v3.scale, [v0,v1,v2,v3,v4].map(v=>v.scale.toFixed(2)+'@'+Math.round(v.tx)).join(' '));
if(W===1920) await ev(`__o.setView(2,-1452.5,-548)`); else await ev(`(()=>{const r=__o.map.getBoundingClientRect();const sc=1.3;__o.setView(sc, 690-r.left-1300*sc, 420-r.top-480*sc);return 1})()`); await sleep(300);
// 5
await tool('วาด');
await at(1260,460); await at(1300,460); await at(1300,520); await at(1450,300);
const d5a = (await st()).draft; await tool('ย้อนจุด'); const d5b = (await st()).draft;
await b.dbl(...await b.n2c(1260,520)); await sleep(300);
const s5 = await st(); const cloud = await ev(`document.getElementById('input-cloud').value`);
const h5 = await hint(); ok(5, h5==='เลือกฟังก์ชันการวิเคราะห์ก่อนเริ่ม' && await ev(`document.getElementById('btn-start-process').disabled`) && d5a===4 && d5b===3 && s5.shapes.includes(1) && s5.sel[1] && (await txt('#panel-leftSidebar')).includes('วาดเอง') && cloud!=='', `hint ${h5} draft ${d5a}->${d5b}, shapes ${s5.shapes}, cloud ${cloud}`);
await at(1330,460); await at(1380,460); await at(1380,520);
const dr = (await st()).draft; await b.drag(W/2, H/2+150, W/2-40, H/2+130); await sleep(800); const dr2 = (await st()).draft;
await b.dbl(...await b.n2c(1330,520)); await sleep(1000);
const s6 = await st(); ok(6, dr===3 && dr2===3 && s6.shapes.includes(2), `draft ${dr}->${dr2} after drag, shapes ${s6.shapes}`);
await tool('วาดอัตโนมัติ'); await at(1500,350); await sleep(2000);
const s7 = await st(); ok(7, s7.shapes.includes(3) && (await txt('#panel-leftSidebar')).includes('วาดอัตโนมัติ'), 'shapes '+s7.shapes);
await at(1390,684); await sleep(2000);
const s8 = await st(); const toast = await ev(`document.body.innerText.includes('ไม่พบขอบเขตแปลง')`);
ok(8, s8.shapes.length===s7.shapes.length && toast, 'shapes '+s8.shapes+' toast '+toast);
await tool('วาดอัตโนมัติ');
await tool('วาด'); await at(1100,560); await at(1140,560); await at(1140,620); await tool('วาด'); await sleep(300);
const s9 = await st(); ok(9, s9.shapes.includes(4) && s9.mode!=='วาด', 'shapes '+s9.shapes+' tool '+s9.tool);
await b.click(...await b.n2c(1505,360)); await sleep(200);
await sel('.plot-check[value="4"]');
const s10 = await st(); ok(10, s10.sel[3]===false && s10.sel[4]===false, JSON.stringify(s10.sel));
// 11 rename
await sel('.plot-rename-btn[data-id="1"]'); await sleep(200);
const hasInput = await ev(`!!document.querySelector('.plot-rename-input') && document.activeElement===document.querySelector('.plot-rename-input')`);
await b.send('Input.insertText',{text:'ไร่นายสมชาย'}); await enter();
const s11 = await st(); const rowTxt = await txt('[data-plot-row="1"]'); const label1 = await ev(`__o.labels?.[1]?.textContent ?? [...__o.shapes.values()].find(s=>s.num==1)?.g.querySelector('text')?.textContent`);
ok(11, hasInput && s11.names[1]==='ไร่นายสมชาย' && rowTxt.includes('ไร่นายสมชาย') && s11.sel[1]===true && label1==='1', `input ${hasInput} names ${JSON.stringify(s11.names)} sel1 ${s11.sel[1]} maplabel ${label1}`);
// 12
await type('#input-cloud','15'); await enter(); const badge = await txt('#cloud-badge');
ok(12, badge.includes('กำหนดเอง'), badge);
await sel('.func-btn[data-func="บาก้าอินเด็กซ์"]'); const desc = await ev(`document.body.innerText.includes('คำอธิบายบาก้าอินเด็กซ์')`); const h13 = await hint(); ok(13, desc && h13==='พร้อมประมวลผล "บาก้าอินเด็กซ์"' && !(await ev(`document.getElementById('btn-start-process').disabled`)), h13);
await sel('#btn-start-process'); await sleep(500); const s14 = await st();
ok(14, s14.state==='processing' && await ev(`document.getElementById('left-sidebar-body')?.classList.contains('pointer-events-none') ?? 'nobody'`), s14.state);
await sleep(3500);
const s15 = await st(); const ct15 = await cardTitles(); const rsTxt = await ev(`document.getElementById('panel-rightSidebar').innerText`);
ok(15, s15.state==='processed' && JSON.stringify(s15.proc)===JSON.stringify({1:'บาก้าอินเด็กซ์',2:'บาก้าอินเด็กซ์'}) && ct15.includes('ไร่นายสมชาย/บาก้าอินเด็กซ์') && ct15.includes('3:ผลรวม 2 แปลง/บาก้าอินเด็กซ์') && rsTxt.includes('เปรียบเทียบสัดส่วนตามบาก้าอินเด็กซ์') && await ev(`!document.getElementById('legend-baka').classList.contains('hidden')`), ct15+' heat '+await heat());
// 16
await sel('.plot-check[value="1"]'); await sel('.plot-check[value="2"]');
const h16 = await hint(), dis16 = await ev(`document.getElementById('btn-start-process').disabled`);
await sel('.plot-check[value="3"]');
const h16b = await hint();
await sel('.func-btn[data-func="ติดตามผล"]'); await sel('#btn-start-process'); await sleep(4000);
const s16 = await st(); const ct16 = JSON.parse(await cardTitles());
ok(16, h16==='เลือกแปลงอย่างน้อย 1 แปลงในข้อ 2 ก่อนเริ่ม' && dis16===true && h16b.startsWith('พร้อมประมวลผล') && ct16.length===4 && ct16[0].includes('แปลง 3/ติดตามผล') && JSON.stringify(s16.proc)===JSON.stringify({1:'บาก้าอินเด็กซ์',2:'บาก้าอินเด็กซ์',3:'ติดตามผล'}), JSON.stringify(ct16)+' hint '+h16+' / '+h16b);
// 17
await sel('.plot-check[value="3"]'); await sel('.plot-check[value="1"]'); await sel('#btn-start-process'); await sleep(4000);
const s17 = await st(); const ct17 = JSON.parse(await cardTitles());
ok(17, ct17.length===5 && ct17[0]==='5:ไร่นายสมชาย/ติดตามผล' && ct17.some(c=>c.includes('ไร่นายสมชาย/บาก้าอินเด็กซ์')) && s17.proc[1]==='ติดตามผล', JSON.stringify(ct17)+' proc '+JSON.stringify(s17.proc));
await sel('#btn-start-process'); await sleep(4000); const ct17b = JSON.parse(await cardTitles());
ok('17b refresh', ct17b.length===5 && ct17b[0].startsWith('5:'), JSON.stringify(ct17b));
const charts = await ev(`(()=>{const c=[...document.querySelectorAll('#panel-rightSidebar canvas')];return JSON.stringify({n:c.length,uniq:new Set(c.map(x=>x.id)).size,withChart:c.filter(x=>Chart.getChart(x)).length})})()`);
console.log('charts', charts);
// 18 dblclick rename
const nm = await b.btn('.plot-name[data-id="1"]'); await ev(`document.querySelector('.plot-name[data-id="1"]').scrollIntoView({block:'center'})`); await sleep(200);
const nm2 = await b.btn('.plot-name[data-id="1"]'); await b.dbl(...nm2); await sleep(200);
const inp18 = await ev(`!!document.querySelector('.plot-rename-input')`);
await ev(`(()=>{const i=document.querySelector('.plot-rename-input');i.select();return 1})()`); await b.send('Input.insertText',{text:'ไร่สมชาย'}); await enter();
const s18 = await st(); const ct18 = JSON.parse(await cardTitles());
ok(18, inp18 && s18.names[1]==='ไร่สมชาย' && ct18.filter(c=>c.includes('ไร่สมชาย/')).length===2 && s18.sel[1]===true, JSON.stringify(ct18)+' sel1 '+s18.sel[1]);
// 19 rename the combined card
const rc = await ev(`document.querySelector('.rs-combined-card').dataset.resultCard`);
await sel(`#result-card-${rc} .rs-card-rename`); await sleep(200);
const inp19 = await ev(`!!document.activeElement && document.activeElement.classList.contains('rs-card-rename-input')`);
await b.send('Input.insertText',{text:'รอบแรก'}); await enter();
const ct19 = JSON.parse(await cardTitles());
ok(19, inp19 && ct19.includes(rc+':รอบแรก/บาก้าอินเด็กซ์') && !ct19.some(c=>c.includes('ผลรวม')) && JSON.stringify(ct19.filter(c=>!c.startsWith(rc+':')))===JSON.stringify(ct18.filter(c=>!c.startsWith(rc+':'))), JSON.stringify(ct19));
// 20 exports
const r2 = await rid(2,'บาก้าอินเด็กซ์'), r4 = await rid(1,'ติดตามผล');
await sel(`.rs-export-btn[data-fmt="csv"][data-type="histogram"][data-rid="${r2}"]`); await sleep(800);
await sel(`.rs-export-btn[data-fmt="png"][data-type="histogram"][data-rid="${r4}"]`); await sleep(1200);
await sel('#rs-export-all'); await sleep(800);
const dl = JSON.parse(await ev('JSON.stringify(__dl)')); ok(20, ['baka_plot2_histogram.csv','baka_plot1_r5_histogram.png','baka_plots_1-2-3_all.csv'].every(f=>dl.includes(f)), JSON.stringify(dl));
// 21
await sel(`.expand-chart-btn[data-type="line"][data-rid="${r4}"]`); await sleep(600);
const mt = await txt('#modal-title'); ok(21, mt.startsWith('ไร่สมชาย :') && mt.includes('ติดตามผล'), mt);
await b.shot(`A-${W}-21`);
await sel('#modal-close'); await sleep(500);
// 22
const before21 = await st(); const heat0 = await heat();
await sel(`.rs-card-close[data-rid="${r2}"]`); await sleep(400);
const s21 = await st(); const ct21 = JSON.parse(await cardTitles());
ok(22, ct21.length===4 && ct21.some(c=>c.includes('รอบแรก')) && !ct21.some(c=>c.startsWith(r2+':')) && s21.shapes.includes(2) && s21.sel[2]===before21.sel[2] && !(2 in s21.proc) && s21.state==='processed', JSON.stringify(ct21)+` heat ${heat0}->${await heat()}`);
// 23
await sel('#btn-cancel'); await sleep(800);
const s22 = await st(); ok(23, s22.state==='home' && s22.results.length===0 && s22.shapes.length===4 && (await ev(`document.querySelectorAll('.plot-check').length`))===4, s22.state+' shapes '+s22.shapes);
await tool('ลบ'); console.log('tool', JSON.stringify(await b.st()), await ev(`document.querySelector('.tool-btn[data-tool="ลบ"]').getBoundingClientRect().top`));
for (const num of [1,2,3,4]) { await ev(`__o.focusPlots([${num}])`); await sleep(1500); console.log('view',JSON.stringify(await b.view())); const c = await ev(`(()=>{const s=[...__o.shapes.values()].find(s=>s.num==${num});const r=s.poly.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`); console.log('del',num,c,await b.elAt(...JSON.parse(c))); await b.click(...JSON.parse(c)); await sleep(400); console.log(' shapes',(await st()).shapes); }
if ((await b.st()).shapes.length) { console.log('dbg', await ev(`(()=>{const s=[...__o.shapes.values()][0];return JSON.stringify({pts:s.points||s.pts, sup:__o.suppressClick, mode:__o.mode, keys:Object.keys(s)})})()`));
  await ev(`window.__cl=[];__o.svg.addEventListener('click',e=>__cl.push(e.detail+':'+e.target.tagName),true)`);
  const p=JSON.parse(await ev(`(()=>{const s=[...__o.shapes.values()][0];const n=s.points.length;return JSON.stringify([s.points.reduce((a,q)=>a+q[0],0)/n*5,s.points.reduce((a,q)=>a+q[1],0)/n*5])})()`)); const c2=await b.n2c(...p); console.log('centroid',c2, await b.elAt(...c2)); await b.click(...c2); await sleep(500);
  console.log('dbg retry', JSON.stringify((await b.st()).shapes), await ev('JSON.stringify(__cl)')); }
await tool('ลบ');
const s23 = await st(); ok(24, s23.shapes.length===0 && (await ev('document.body.innerText')).includes('ยังไม่มีแปลง') && await ev(`document.getElementById('btn-start-process').disabled`) && Object.keys(s23.names).length===0, 'shapes '+s23.shapes);
console.log('FAILS', fails, 'errors', JSON.stringify(b.errs.filter(e=>!/tailwind/i.test(e))));
b.close(); process.exit(0);
