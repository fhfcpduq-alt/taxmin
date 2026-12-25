// 사운드 검수: audio.js의 합성 코드를 OfflineAudioContext로 렌더링해 수치로 확인한다.
// 사용: node tools/audio_test.mjs [--sheet shots/audio-spectro.png] [--wav <폴더>] [--quick]
//  --sheet : 효과음·환경음·음악의 스펙트로그램 접촉 시트를 저장
//  --wav   : 사람이 들어 볼 WAV 파일을 폴더에 저장
// 실패 항목이 있으면 종료 코드 1.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const url = pathToFileURL(path.join(root, 'tools/audio_test.html')).href;

const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); return ok; };
const f = (v, n = 4) => (v == null ? '-' : Number(v).toFixed(n));
const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : '-inf');
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

async function open(browser, errors, query) {
  const page = await (await browser.newContext()).newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  await page.goto(url + (query || ''));
  await page.waitForFunction('window.T && window.G && G.audio');
  return page;
}

/* ── 1. 오프라인 렌더 검증 ── */
const browser = await chromium.launch();
const errors = [];
const page = await open(browser, errors);

console.log('\n■ 효과음 (볼륨 0.8 / 1.0)');
const s08 = await page.evaluate('T.sfxAll(0.8)');
const s10 = await page.evaluate('T.sfxAll(1)');
console.log(pad('이름', 11) + lpad('피크', 8) + lpad('dBFS', 7) + lpad('RMS', 8) + lpad('길이s', 7) + lpad('피크@1.0', 10) + '  저/중/고');
const names = Object.keys(s08);
check(names.length === 32, `효과음 이름 수 ${names.length} (32여야 함)`);
for (const n of names) {
  const a = s08[n], b = s10[n];
  if (a.error || b.error) { check(false, `sfx ${n}: 오류 ${a.error || b.error}`); continue; }
  const flag = [];
  if (!(a.peak > 0.01)) flag.push('무음');
  if (!(a.peak < 0.95) || !(b.peak < 0.95)) flag.push('클리핑 위험');
  if (a.clipped || b.clipped) flag.push('클립 샘플');
  if (!(a.dur >= 0.03 && a.dur <= 1.5)) flag.push('길이');
  if (a.played !== 1) flag.push('재생 안 됨');
  const soft = a.dur < 0.05 || a.dur > 1.2 ? ' (권장 0.05~1.2s 밖)' : '';
  console.log(pad(n, 11) + lpad(f(a.peak, 3), 8) + lpad(db(a.peak), 7) + lpad(f(a.rms, 4), 8) + lpad(f(a.dur, 2), 7) + lpad(f(b.peak, 3), 10) +
    `  ${f(a.low, 3)}/${f(a.mid, 3)}/${f(a.high, 3)}` + soft + (flag.length ? '  ✗ ' + flag.join(',') : ''));
  check(!flag.length, `sfx ${n}: ${flag.join(',')}`);
}
const peaks = names.filter((n) => n !== 'step').map((n) => s08[n].peak);
check(s08.step.peak < Math.min(...peaks) * 0.75, `step(${s08.step.peak})이 가장 작은 소리가 아님`);
const longOnes = names.filter((n) => s08[n].dur < 0.05 || s08[n].dur > 1.2);
check(longOnes.length <= 3, `길이 권장 범위 밖이 너무 많음: ${longOnes.join(',')}`);
// 서로 구분되는가: (길이, 저/중/고 비율, 영교차율)이 거의 같은 쌍을 찾는다
{
  const feat = (s) => { const t = s.low + s.mid + s.high || 1; return [s.dur, s.low / t, s.mid / t, s.high / t, Math.log10(s.zcr + 1) / 4]; };
  const twins = [];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = feat(s08[names[i]]), b = feat(s08[names[j]]);
    const d = Math.hypot(...a.map((v, k) => v - b[k]));
    if (d < 0.03) twins.push(`${names[i]}≈${names[j]}(${d.toFixed(3)})`);
  }
  console.log('구분이 약한 쌍: ' + (twins.length ? twins.join(', ') : '없음'));
}

const spread = await page.evaluate('T.sfxSpread()');
{
  const wide = Object.keys(spread).filter((n) => spread[n][1] > spread[n][0] * 1.25).map((n) => `${n} ${f(spread[n][0], 2)}~${f(spread[n][1], 2)}`);
  const top = Object.keys(spread).sort((a, b) => spread[b][1] - spread[a][1])[0];
  console.log(`난수 8종 피크 편차(볼륨 1.0): 가장 큰 소리 ${top} ${f(spread[top][1], 3)} / 25% 넘게 흔들리는 것: ${wide.length ? wide.join(', ') : '없음'}`);
  for (const n in spread) check(spread[n][1] < 0.7 && spread[n][0] > 0.01, `sfx ${n}: 난수에 따라 피크 ${spread[n][0]}~${spread[n][1]}`);
}
const unk = await page.evaluate('T.unknown()');
console.log(`모르는 이름 7종 → 재생 ${unk.played}건, 피크 ${unk.peak}`);
check(unk.played === 0 && unk.peak === 0, '모르는 이름이 소리를 냄');

const rate = await page.evaluate('T.rate()');
console.log(`연타 제한: 1회 피크 ${rate.one.peak} / 같은 시각 4회 → ${rate.same.played}건 재생, 피크 ${rate.same.peak} / 20·50ms 간격 3회 → ${rate.spaced.played}건 / 32종 동시 → ${rate.flood.played}건, 피크 ${rate.flood.peak}`);
check(rate.same.played === 1, '같은 시각 연타가 걸러지지 않음');
check(Math.abs(rate.same.peak - rate.one.peak) < 0.02, '연타 시 소리가 뭉개짐(피크 변화)');
check(rate.spaced.played === 2, `40ms 간격 제한이 이상함(${rate.spaced.played})`);
check(rate.flood.played <= 8 && rate.flood.peak < 0.99, '동시 다발 제한 실패');

console.log('\n■ 환경음 장면 (20초, 볼륨 0.8, 음악 없음)');
const sc = await page.evaluate('T.scenes(20)');
console.log(pad('장면', 14) + lpad('RMS', 8) + lpad('dBFS', 7) + lpad('피크', 8) + lpad('저역', 8) + lpad('중역', 8) + lpad('고역', 8) + lpad('영교차/s', 9));
for (const k in sc) {
  const s = sc[k];
  console.log(pad(k, 14) + lpad(f(s.rms, 4), 8) + lpad(db(s.rms), 7) + lpad(f(s.peak, 3), 8) + lpad(f(s.low, 4), 8) + lpad(f(s.mid, 4), 8) + lpad(f(s.high, 4), 8) + lpad(s.zcr, 9));
  if (k === 'silent') { check(s.peak === 0, '환경음 없음인데 소리가 남'); continue; }
  const lo = k === 'indoorsQuiet' ? 0.0005 : 0.004;
  check(s.rms > lo && s.rms < 0.09, `장면 ${k}: RMS ${s.rms} 범위 밖(${lo}~0.09)`);
  check(s.peak < 0.6 && s.clipped === 0, `장면 ${k}: 피크 ${s.peak}`);
  check(Math.abs(s.dc) < 0.003, `장면 ${k}: DC 치우침 ${s.dc}`);
}
{
  // 서로 다른가: RMS 차이 또는 대역 분포 차이
  const keys = Object.keys(sc).filter((k) => k !== 'silent');
  const prof = (s) => { const t = s.low + s.mid + s.high || 1; return [s.low / t, s.mid / t, s.high / t]; };
  for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) {
    const a = sc[keys[i]], b = sc[keys[j]];
    const dr = Math.abs(a.rms - b.rms) / Math.max(a.rms, b.rms);
    const pa = prof(a), pb = prof(b);
    const dp = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    const dz = Math.abs(a.zcr - b.zcr) / Math.max(a.zcr, b.zcr);
    check(dr > 0.15 || dp > 0.08 || dz > 0.2, `장면 ${keys[i]} ↔ ${keys[j]}가 구분되지 않음 (RMS차 ${dr.toFixed(2)}, 분포차 ${dp.toFixed(2)})`);
  }
  check(sc.rainIndoors.high < sc.rain.high * 0.35, '실내 빗소리가 충분히 먹먹하지 않음');
  check(sc.indoorsBeach.rms < sc.dayBeach.rms * 0.6 && sc.indoorsBeach.high < sc.dayBeach.high * 0.35, '실내에서 바깥 소리가 줄지 않음');
  check(sc.dayBeach.rms > sc.dayInland.rms * 1.5, '물 가까이에서 파도가 커지지 않음');
  check(sc.nightFire.high > sc.nightBeach.high * 0.5 || sc.nightFire.rms > 0.01, '모닥불 소리가 약함');
}

const fd = await page.evaluate('T.fade()');
console.log(`전환(비 바깥→실내, 3초에 바뀜) 고역 크기: 직전 ${fd.before} → 0.02~0.12초 뒤 ${fd.just} → 0.4~0.6초 뒤 ${fd.mid} → 2.5초 뒤 ${fd.after} (즉시 적용 기준 ${fd.target})`);
check(fd.just > fd.before * 0.6, '장면 전환이 뚝 끊김(페이드 없음)');
check(fd.mid < fd.before * 0.75 && fd.mid > fd.after, '전환 중간값이 이상함');
check(Math.abs(fd.after - fd.target) / fd.target < 0.25, '전환 후 목표 음량에 도달하지 못함');
const dn = await page.evaluate('T.dayNight()');
console.log(`낮/밤(내륙): 4350Hz 풀벌레 성분 — 낮 ${dn.day.cricket} / 해질녘 ${dn.dusk.cricket} / 밤 ${dn.night.cricket}   고역 RMS — 낮 ${dn.day.high} / 밤 ${dn.night.high}`);
check(dn.night.cricket > 0.0015 && dn.night.cricket > dn.day.cricket * 20, '밤 풀벌레가 들리지 않음');
check(dn.dusk.cricket > dn.day.cricket && dn.dusk.cricket < dn.night.cricket, '해질녘 풀벌레 크로스페이드가 이상함');
check(dn.day.high > 0.0005, '낮 새소리가 들리지 않음');

console.log('\n■ 음악');
const tu = await page.evaluate('T.tuning()');
const worstTune = tu.reduce((m, t) => (Math.abs(t.cents) > Math.abs(m.cents) ? t : m), tu[0]);
console.log(`뜯는 음 조율(44.1k/48k × ${tu.length / 2}음): 최대 오차 ${worstTune.cents}센트 (midi ${worstTune.midi} @${worstTune.sr}), 버퍼 피크 ${Math.min(...tu.map((t) => t.peak))}~${Math.max(...tu.map((t) => t.peak))}`);
check(Math.abs(worstTune.cents) < 5, `뜯는 음이 조율에서 벗어남(${worstTune.cents}센트)`);
const mu = await page.evaluate('T.music()');
console.log(pad('조건', 12) + lpad('음 수', 6) + lpad('RMS', 8) + lpad('dBFS', 7) + lpad('피크', 8) + lpad('첫소리s', 8));
for (const k in mu) {
  const s = mu[k];
  console.log(pad(k, 12) + lpad(s.notes, 6) + lpad(f(s.rms, 4), 8) + lpad(db(s.rms), 7) + lpad(f(s.peak, 3), 8) + lpad(f(s.start, 2), 8));
  if (k === 'off') { check(s.notes === 0 && s.peak === 0, '음악 볼륨 0인데 예약됨'); continue; }
  check(s.notes >= (k === 'long10' ? 30 : 5), `음악 ${k}: 음이 너무 적음(${s.notes})`);
  check(s.rms > 0.003, `음악 ${k}: 너무 작음(RMS ${s.rms})`);
  check(s.peak < 0.9 && s.clipped === 0, `음악 ${k}: 피크 ${s.peak}`);
}
check(mu.night06.zcr < mu.day06.zcr, '밤 음악이 낮보다 낮지 않음(영교차율)');

console.log('\n■ 전체 믹스');
const mx = await page.evaluate('T.mix()');
for (const k in mx) {
  const s = mx[k];
  console.log(pad(k, 9) + ` 피크 ${f(s.peak, 3)} (${db(s.peak)} dBFS)  RMS ${f(s.rms, 4)} (${db(s.rms)} dBFS)  클립 샘플 ${s.clipped}  효과음 ${s.played}건  음 ${s.notes}`);
  check(s.peak < 1.0 && s.clipped === 0, `믹스 ${k}: 피크 ${s.peak}, 클립 ${s.clipped}`);
}
check(mx.typical.peak < 0.8, `평소 믹스 피크가 큼(${mx.typical.peak})`);

const r48 = await page.evaluate('T.rate48()');
console.log(`샘플레이트: 44.1k RMS ${r48.k44.rms} 피크 ${r48.k44.peak} / 48k RMS ${r48.k48.rms} 피크 ${r48.k48.peak}`);
check(Math.abs(r48.k44.rms - r48.k48.rms) / r48.k44.rms < 0.2, '샘플레이트에 따라 음량이 달라짐');

/* ── 스펙트로그램 접촉 시트 / WAV ── */
const sheet = opt('sheet', null);
if (sheet) {
  const items = [];
  const nm = await page.evaluate('G.audio._names');
  for (const n of nm) items.push({ label: n, seconds: 1.3, sfx: [{ name: n, t: 0.03 }], opts: { sfx: 1 } });
  for (const k of ['dayBeach', 'dayInland', 'nightFire', 'nightBeach', 'rain', 'rainIndoors', 'indoorsFire']) items.push({ label: k + ' 12s', seconds: 12, scene: k, opts: { sfx: 1 } });
  items.push({ label: 'music day 20s (0-3k)', seconds: 20, opts: { sfx: 0, music: 1 }, maxHz: 3000 });
  items.push({ label: 'music night 20s (0-3k)', seconds: 20, scene: { night: 1 }, opts: { sfx: 0, music: 1 }, maxHz: 3000 });
  await page.evaluate(`T.sheet(${JSON.stringify(items)}.map(it => (typeof it.scene === 'string' ? Object.assign(it, { scene: T.SCENES[it.scene] }) : it)), 6, 210, 110)`);
  await page.locator('#sheet').screenshot({ path: path.resolve(root, sheet) });
  console.log('\n스펙트로그램 저장:', sheet);
}
const wavDir = opt('wav', null);
if (wavDir) {
  const dir = path.resolve(root, wavDir);
  fs.mkdirSync(dir, { recursive: true });
  const nm = await page.evaluate('G.audio._names');
  const all = nm.map((name, i) => ({ name, t: 0.3 + i * 1.4 }));
  const jobs = [
    ['sfx_all.wav', `T.wav(${0.3 + nm.length * 1.4 + 0.5}, null, ${JSON.stringify(all)}, { sfx: 0.8 })`],
    ['amb_day_beach.wav', 'T.wav(20, T.SCENES.dayBeach, [], { sfx: 0.8 })'],
    ['amb_night_fire.wav', 'T.wav(20, T.SCENES.nightFire, [], { sfx: 0.8 })'],
    ['amb_rain.wav', 'T.wav(15, T.SCENES.rain, [], { sfx: 0.8 })'],
    ['amb_rain_indoors.wav', 'T.wav(15, T.SCENES.rainIndoors, [], { sfx: 0.8 })'],
    ['music_day.wav', 'T.wav(60, null, [], { sfx: 0, music: 0.6 })'],
    ['music_night.wav', 'T.wav(60, { night: 1 }, [], { sfx: 0, music: 0.6 })'],
    ['mix_title.wav', 'T.wav(40, T.SCENES.title, [], { sfx: 0.8, music: 0.6 })'],
    ['mix_night_camp.wav', 'T.wav(40, T.SCENES.nightFire, [{name:"chop",t:3},{name:"chop",t:3.6},{name:"treefall",t:4.2},{name:"pickup",t:6},{name:"bark",t:9},{name:"heart",t:9.4},{name:"quest",t:14}], { sfx: 0.8, music: 0.6 })'],
  ];
  for (const [name, js] of jobs) fs.writeFileSync(path.join(dir, name), Buffer.from(await page.evaluate(js), 'base64'));
  console.log('WAV 저장:', dir);
}
await browser.close();
check(errors.length === 0, '오프라인 검수 중 콘솔 문제: ' + errors.slice(0, 5).join(' | '));

/* ── 2. 실시간 경로: 제스처 없이(suspended) / 자동 재생 허용(running) ── */
console.log('\n■ 실시간 경로');
for (const [label, query, launch] of [
  ['running(자동 재생 허용)', '', { args: ['--autoplay-policy=no-user-gesture-required'] }],
  ['suspended(제스처 전)', '?mode=suspended', {}],
  ['미지원 브라우저', '?mode=none', {}],
  ['컨텍스트 생성 실패', '?mode=throw', {}],
]) {
  const b = await chromium.launch(launch);
  const errs = [];
  const p = await open(b, errs, query);
  const r = await p.evaluate('T.live(2500)');
  console.log(`${pad(label, 20)} 상태 ${r.before.state}→${r.after.state} (숨김 중 ${r.hiddenState})  프레임 ${r.frames}  음 ${r.after.notes}  효과음 ${r.after.voices}건  출력 피크 ${r.livePeak}  예외 ${r.errs.length}  콘솔 ${errs.length}`);
  check(r.errs.length === 0, `${label}: 예외 ${r.errs.join(' | ')}`);
  check(errs.length === 0, `${label}: 콘솔 ${errs.slice(0, 5).join(' | ')}`);
  if (!query) {
    check(r.before.state === 'running', '헤드리스에서 컨텍스트가 돌지 않아 실시간 검증을 못 함');
    check(r.after.voices > 10, 'running인데 효과음이 재생되지 않음');
    check(r.livePeak > 0.001 && r.livePeak < 1, `running 출력 피크 이상(${r.livePeak})`);
    check(r.hiddenState !== 'running', '탭을 숨겨도 컨텍스트가 멈추지 않음');
    check(r.after.state === 'running', '탭 복귀 후 컨텍스트가 다시 돌지 않음');
  } else if (query.includes('suspended')) {
    check(r.before.created && r.after.state === 'suspended', `suspended 흉내 실패(${r.after.state})`);
    check(r.after.voices === 0 && r.after.notes === 0, 'suspended인데 소리가 예약되어 쌓임');
  } else {
    check(!r.after.created && r.after.voices === 0, '오디오를 못 쓰는데 엔진이 만들어짐');
  }
  await b.close();
}

console.log('\n' + (fails.length ? `✗ 실패 ${fails.length}건\n  - ` + fails.join('\n  - ') : '✓ 모든 검수 통과'));
process.exit(fails.length ? 1 : 0);
