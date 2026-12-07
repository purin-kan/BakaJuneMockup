import { open, sleep } from './lib.mjs';
const b = await open(1280, 800); const ev = b.ev;
const ok = (n, c, i='') => console.log(c?'PASS':'FAIL', n, i);
const enter = async () => { for (const t of ['keyDown','keyUp']) await b.send('Input.dispatchKeyEvent',{type:t,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:t==='keyDown'?'\r':undefined}); await sleep(200); };
const esc = async () => { for (const t of ['keyDown','keyUp']) await b.send('Input.dispatchKeyEvent',{type:t,key:'Escape',code:'Escape',windowsVirtualKeyCode:27}); await sleep(200); };
// setup: 2 plots via the store events, function, run
await ev(`(()=>{const {bus,store}=__s; bus.emit('draw:complete',{plotId:1,auto:false,areaRai:3}); bus.emit('draw:complete',{plotId:2,auto:false,areaRai:4}); bus.emit('func:select',{key:'บาก้าอินเด็กซ์',group:'',desc:''}); bus.emit('process:start'); bus.emit('process:complete'); return store.results.map(r=>r.rid).join()})()`);
await sleep(800);
const titles = () => ev(`[...document.querySelectorAll('.rs-card-name')].map(e=>e.textContent).join('|')`);
ok('cards', (await titles())==='ผลรวม 2 แปลง|แปลง 1|แปลง 2', await titles());
// ✎ on plot 1 card
const c1 = await ev(`document.querySelector('[data-plot-id="1"]').dataset.resultCard`);
await b.click(...await b.btn(`#result-card-${c1} .rs-card-rename`)); await sleep(200);
ok('input open', await ev(`!!document.querySelector('.rs-card-rename-input') && document.activeElement.classList.contains('rs-card-rename-input')`));
await b.send('Input.insertText',{text:'ไร่ทดสอบ'}); await enter();
ok('renamed', (await titles())==='ผลรวม 2 แปลง|ไร่ทดสอบ|แปลง 2', await titles());
await b.shot('rename');
// plot rename does not override the custom card name, but updates plot 2 card + table
await ev(`__s.bus.emit('plot:rename',{id:1,name:'A'}), __s.bus.emit('plot:rename',{id:2,name:'B'})`); await sleep(100);
ok('plot rename', (await titles())==='ผลรวม 2 แปลง|ไร่ทดสอบ|B', await titles() + ' table ' + await ev(`[...document.querySelectorAll('.rs-pname')].map(e=>e.textContent).join()`));
// dblclick on combined title, Esc cancels
const cc = await ev(`document.querySelector('.rs-combined-card').dataset.resultCard`);
await b.dbl(...await b.btn(`#result-card-${cc} .rs-card-name`)); await sleep(200);
await b.send('Input.insertText',{text:'zzz'}); await esc();
ok('esc cancels', (await titles()).startsWith('ผลรวม 2 แปลง|') && !(await ev(`!!document.querySelector('.rs-card-rename-input')`)), await titles());
// dblclick rename combined, save by blur
await b.dbl(...await b.btn(`#result-card-${cc} .rs-card-name`)); await sleep(200);
await b.send('Input.insertText',{text:'รวมไร่'}); await b.click(5, 400); await sleep(200);
ok('blur saves', (await titles()).startsWith('รวมไร่|'), await titles());
// rerun same settings keeps names
await ev(`__s.bus.emit('process:start'), __s.bus.emit('process:complete')`); await sleep(800);
ok('rerun keeps', (await titles())==='รวมไร่|A|B'.replace('A','ไร่ทดสอบ'), await titles());
// clear name -> default
await b.click(...await b.btn(`#result-card-${c1} .rs-card-rename`)); await sleep(200);
await ev(`(()=>{const i=document.querySelector('.rs-card-rename-input'); i.value=''; return 1})()`); await enter();
ok('empty resets', (await titles())==='รวมไร่|A|B', await titles());
// close toast uses name
await b.click(...await b.btn(`#result-card-${cc} .rs-card-close`)); await sleep(200);
ok('close toast', await ev(`document.body.innerText.includes('ปิดผลลัพธ์ รวมไร่')`));
console.log('errs', b.errs); b.close(); process.exit(0);
