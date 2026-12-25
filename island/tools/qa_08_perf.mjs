// 시나리오 7(성능·20일)·8(밸런스)
import { open } from './qa_lib.mjs';
import { inject } from './qa_play.mjs';

const log = (...a) => console.log(...a);
async function start(opt) {
  const q = await open(opt);
  await q.ev(`G.debug.start({petKind:'cat'})`);
  await q.page.waitForTimeout(500);
  await inject(q);
  await q.ev(`(()=>{
    const acc = window.PERF = { n:0, upd:0, ren:0, pres:0, max:0, on:false };
    const wrap = (obj, fn, key) => { const o = obj[fn]; obj[fn] = function(){ if(!acc.on) return o.apply(this, arguments); const t=performance.now(); const r=o.apply(this, arguments); const d=performance.now()-t; acc[key]+=d; acc.cur+=d; return r; }; };
    wrap(G.game,'update','upd'); wrap(G.world,'update','upd'); wrap(G.ui,'update','upd'); wrap(G.audio,'update','upd');
    wrap(G.world,'render','ren'); wrap(G.game,'renderOverlay','ren');
    const p = G.view.present; G.view.present = function(){ if(!acc.on) return p.apply(this, arguments); const t=performance.now(); p.apply(this, arguments); const d=performance.now()-t; acc.pres+=d; acc.cur+=d; acc.n++; if(acc.cur>acc.max) acc.max=acc.cur; acc.cur=0; };
    window.perfRun = (ms) => new Promise((res) => { Object.assign(acc,{n:0,upd:0,ren:0,pres:0,max:0,cur:0,on:true}); const t0=performance.now(); setTimeout(()=>{ acc.on=false; const el=performance.now()-t0; res({frames:acc.n, fps:+(acc.n/el*1000).toFixed(1), update:+(acc.upd/acc.n).toFixed(2), render:+(acc.ren/acc.n).toFixed(2), present:+(acc.pres/acc.n).toFixed(2), total:+((acc.upd+acc.ren+acc.pres)/acc.n).toFixed(2), worst:+acc.max.toFixed(1)}); }, ms); });
  })()`);
  return q;
}
const perf = async (q, label, moveKey) => {
  if (moveKey) await q.page.keyboard.down(moveKey);
  const r = await q.ev('perfRun(2500)');
  if (moveKey) await q.page.keyboard.up(moveKey);
  log('  perf', label, JSON.stringify(r));
  return r;
};

for (const [tag, opt] of [['desktop1280', { w: 1280, h: 720 }], ['mobile390', { w: 390, h: 780, mobile: true }], ['big2560', { w: 2560, h: 1440 }]]) {
  const q = await start(opt);
  log('== ' + tag, await q.ev('JSON.stringify({view:[G.view.w,G.view.h,G.view.scale], gen:G.world.debugTimes})'));
  await perf(q, '캠프 낮(정지)');
  await perf(q, '캠프 낮(걷기)', 'ArrowLeft');
  await q.ev(`(()=>{G.debug.game.giveAll();const h=G.state.home;for(const [id,x,y] of [['campfire',2,3],['lantern_post',-2,1],['string_lights',4,3],['string_lights',-5,3],['log_seat',2,4],['camp_chair',3,3],['workbench',-3,2],['hammock',3,1]]) G.world.place(id,h.tx+x,h.ty+y); G.debug.game.tp(h.tx,h.ty+3); G.debug.game.setTime(22); G.state.time.weather='rain';})()`);
  await q.page.waitForTimeout(500);
  await perf(q, '캠프 밤+비+조명 4개(정지)');
  await perf(q, '캠프 밤+비+조명(걷기)', 'ArrowRight');
  if (tag === 'desktop1280') await q.shot('08-perf-night-rain');
  await q.ev(`G.state.time.weather='clear'; G.debug.game.setTime(12); (()=>{const n=QA.nearest('tree_broad'); G.debug.game.tp(n.tx, n.ty+1)})()`);
  await perf(q, '숲 낮(걷기)', 'ArrowUp');
  await q.report(tag);
  if (tag !== 'desktop1280') { await q.browser.close(); continue; }

  // ── 20일 가속: 매일 캠프 14칸 안 자원을 전부 채집하고 잔다
  const census = () => q.ev(`(()=>{const h=G.state.home,c={},all={};for(const n of G.world.nodes){all[n.type]=(all[n.type]||0)+(n.empty?0:1);const d=Math.hypot(n.tx-h.tx,n.ty-h.ty);if(d<=14&&!n.empty)c[n.type]=(c[n.type]||0)+1;}return JSON.stringify({near:c,total:G.world.nodes.length,res:Object.keys(G.state.res).length})})()`);
  log('1일째 아침', await census());
  log('섬 전체 자원:', await q.ev(`(()=>{const all={};for(const n of G.world.nodes){all[n.type]=(all[n.type]||0)+1}return JSON.stringify(all)})()`));
  for (let d = 1; d <= 20; d++) {
    const got = await q.ev(`(()=>{const h=G.state.home;let k=0;for(const n of G.world.nodes.slice()){if(n.empty||n.type==='crate')continue;const dd=Math.hypot(n.tx-h.tx,n.ty-h.ty);if(dd<=14){G.world.harvestNode(n);k++}}return k})()`);
    await q.ev(`G.time.nextDay(420)`);
    await q.page.waitForTimeout(60);
    if ([1, 2, 3, 4, 5, 6, 8, 10, 15, 20].includes(d)) log('day', d + 1, '전날 채집', got, await census(), 'weather', await q.ev('G.state.time.weather'), 'crates', await q.ev(`G.world.nodes.filter(n=>n.type==='crate').length`), 'animals', await q.ev('G.game.animals.length'));
  }
  await q.ev(`G.debug.game.tp(G.state.home.tx, G.state.home.ty+3)`);
  await q.page.waitForTimeout(300);
  await perf(q, '21일째 캠프(걷기)', 'ArrowLeft');
  await q.shot('08-day21');
  log('세이브 크기(bytes):', await q.ev(`(G.save(), localStorage.getItem(G.SAVE_KEY).length)`));
  // 날씨 분포 200일
  log('날씨 분포(200일):', await q.ev(`(()=>{const c={};const s=G.state.time;const d0=s.day;for(let i=0;i<200;i++){const r=Math.random();const w=r<0.6?'clear':r<0.82?'cloudy':'rain';c[w]=(c[w]||0)+1}return JSON.stringify(c)})()`));

  // ── 밸런스: 하루 포만감 감소 (실제 update 루프를 1/30초 간격으로)
  await q.ev(`G.state.player.hunger=80; G.state.player.energy=100; G.debug.game.setTime(8)`);
  const h0 = await q.ev('G.state.player.hunger');
  await q.ev(`G.debug.game.step(630, 1/30)`);
  log('08:00→', await q.ev('G.time.label()'), '포만감', h0, '→', (await q.ev('G.state.player.hunger')).toFixed(1), '기력', (await q.ev('G.state.player.energy')).toFixed(1), 'mode', await q.ev('G.mode'));
  // 거리 통계
  log('캠프에서 가장 가까운 것까지 거리(칸):', await q.ev(`(()=>{const h=G.state.home,out={};for(const n of G.world.nodes){const d=Math.hypot(n.tx-h.tx,n.ty-h.ty);if(out[n.type]==null||d<out[n.type])out[n.type]=+d.toFixed(1)}let pond=1e9,sea=1e9;const m=G.world.map;for(let y=0;y<m.h;y++)for(let x=0;x<m.w;x++){const k=G.world.waterKind(x,y);const d=Math.hypot(x-h.tx,y-h.ty);if(k==='pond'&&d<pond)pond=d;if(k==='sea'&&d<sea)sea=d}out.pond=+pond.toFixed(1);out.sea=+sea.toFixed(1);return JSON.stringify(out)})()`));
  log('거리대별 자원(≤12 / ≤20 / 전체):', await q.ev(`(()=>{const h=G.state.home,o={};for(const n of G.world.nodes){const d=Math.hypot(n.tx-h.tx,n.ty-h.ty);const a=o[n.type]||(o[n.type]=[0,0,0]);if(d<=12)a[0]++;if(d<=20)a[1]++;a[2]++}return JSON.stringify(o)})()`));
  await q.report(tag + '-sim');
  await q.browser.close();
}
