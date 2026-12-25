/* 모닥불 섬 — ui.js
 * UI 섹터: 타이틀·새 게임 흐름, HUD, 토스트, 패널(가방·제작·요리·훈제·수첩·설정),
 * 확인 대화상자, 꾸미기 모드, 터치 조작, 화면 전환 페이드.
 * 규칙(인벤토리·제작·먹기 등)은 core 의 API 를 호출만 한다. 모양은 css/ui.css.
 */
(function () {
  'use strict';
  const G = window.G;
  const U = G.util;
  const S = G.sprites;
  const TILE = G.TILE || 16;

  /* ═════════ UI 전용 도트 아이콘 (ui_ 접두어, 이 파일에서만 쓴다) ═════════ */
  const LG = {
    o: 'outline', w: 'white', c: 'cream', k: 'khaki', t: 'tan', b: 'brown', B: 'bark',
    a: 'orange', A: 'lyellow', y: 'yellow', r: 'red', R: 'dred', p: 'pink',
    g: 'lgreen', G: 'green', d: 'dgreen', m: 'mgreen', P: 'dpine',
    s: 'stone', l: 'lstone', S: 'dstone', u: 'blue', U: 'lblue', e: 'ember',
  };
  const ICONS = {
    ui_hunger: [
      '......oooo..',
      '.....oaaaao.',
      '....oaaAAaao',
      '....oaaaAaao',
      '....oaaaaaao',
      '....oaaaabbo',
      '...ooaaabbo.',
      '..owwoobbo..',
      '.owwwooo....',
      'owwwo.......',
      'owowo.......',
      '.o.o........',
    ],
    ui_energy: [
      '......oooo..',
      '.....ogggo..',
      '....ogggo...',
      '...ogggo....',
      '..oggggooo..',
      '..oggggggo..',
      '..oooggggo..',
      '....ogggo...',
      '...ogggo....',
      '..ogggo.....',
      '..oggo......',
      '..ooo.......',
    ],
    ui_cozy: [
      '............',
      '.....oo.....',
      '....oaao....',
      '....oaao....',
      '...oaBBao...',
      '...oaBBao...',
      '..oaaBBaao..',
      '..oaaBBaao..',
      '.oaaaBBaaao.',
      '.oaaaBBaaao.',
      'oooooooooooo',
      '............',
    ],
    ui_heart: [
      '.oo...oo.',
      'orro.orro',
      'orprorrro',
      'orrrrrrro',
      '.orrrrro.',
      '..orrro..',
      '...oro...',
      '....o....',
    ],
    ui_heart_off: [
      '.mm...mm.',
      'mPPm.mPPm',
      'mPPPmPPPm',
      'mPPPPPPPm',
      '.mPPPPPm.',
      '..mPPPm..',
      '...mPm...',
      '....m....',
    ],
    ui_sun: [
      '.....aa.....',
      '.a...aa...a.',
      '..a......a..',
      '....aaaa....',
      '...ayyyya...',
      'aa.ayAyya.aa',
      'aa.ayyyya.aa',
      '...ayyyya...',
      '....aaaa....',
      '..a......a..',
      '.a...aa...a.',
      '.....aa.....',
    ],
    ui_moon: [
      '............',
      '....oooo....',
      '...oyyyo....',
      '..oyyyo.....',
      '.oyyyo......',
      '.oyyyo......',
      '.oyyyo...o..',
      '.oyyyyo.oyo.',
      '..oyyyyoyyo.',
      '...oyyyyyo..',
      '....ooooo...',
      '............',
    ],
    ui_cloud: [
      '............',
      '............',
      '....ooo.....',
      '...owwwo....',
      '..owwwwwoo..',
      '.oowwwwwwwo.',
      'owwwwwwwwwwo',
      'owwwwwwwwwwo',
      'ollllllllllo',
      '.oooooooooo.',
      '............',
      '............',
    ],
    ui_rain: [
      '....ooo.....',
      '...owwwo....',
      '..owwwwwoo..',
      '.oowwwwwwwo.',
      'owwwwwwwwwwo',
      'ollllllllllo',
      '.oooooooooo.',
      '............',
      '..u..u..u...',
      '.u..u..u....',
      '............',
      '...u..u..u..',
    ],
    ui_bag: [
      '................',
      '......oooo......',
      '.....oo..oo.....',
      '...oooooooooo...',
      '..oaaaaaaaaaao..',
      '..oaAaaaaaaaao..',
      '..oooooyyooooo..',
      '..oaaaoyyoaaao..',
      '..oaooooooooao..',
      '..oaokkkkkkoao..',
      '..oaokkkkkkoao..',
      '..oaokkkkkkoao..',
      '..oaooooooooao..',
      '..obbbbbbbbbbo..',
      '...oooooooooo...',
      '................',
    ],
    ui_craft: [
      '................',
      '..oooooooooooo..',
      '.ollllllllllllo.',
      '.osssssssssssso.',
      '.osssssssssssso.',
      '.oSSSSSSSSSSSSo.',
      '..oooootboooo...',
      '......otbo......',
      '......otbo......',
      '......otbo......',
      '......otbo......',
      '......otbo......',
      '......otbo......',
      '......otbo......',
      '......oooo......',
      '................',
    ],
    ui_build: [
      '................',
      '......oooo......',
      '.....o....o.....',
      '.....o....o.....',
      '....oooooooo....',
      '....obbbbbbo....',
      '...oooooooooo...',
      '...oyyyyyyyyo...',
      '...oyAAyyyyao...',
      '...oyAAyyyyao...',
      '...oyyyyyyaao...',
      '...oyyyyyaaao...',
      '...oooooooooo...',
      '....obbbbbbo....',
      '....oooooooo....',
      '................',
    ],
    ui_journal: [
      '................',
      '...ooooooooooo..',
      '...otttttttato..',
      '.oootttttttato..',
      '...otccccctato..',
      '...otccccctato..',
      '.oootttttttato..',
      '...otttttttato..',
      '...otttttttato..',
      '.oootttttttato..',
      '...otttttttato..',
      '...otttttttato..',
      '.oootttttttato..',
      '...obbbbbbbabo..',
      '...ooooooooooo..',
      '................',
    ],
    ui_x: [
      'cc....cc',
      'ccc..ccc',
      '.cccccc.',
      '..cccc..',
      '..cccc..',
      '.cccccc.',
      'ccc..ccc',
      'cc....cc',
    ],
    ui_check: [
      '.......gg',
      '......ggg',
      '.....ggg.',
      'gg..ggg..',
      'gggggg...',
      '.gggg....',
      '..gg.....',
      '.........',
    ],
    ui_lock: [
      '..tttt..',
      '.tt..tt.',
      '.t....t.',
      '.t....t.',
      'tttttttt',
      'tkkkkkkt',
      'tkkBBkkt',
      'tkkBBkkt',
      'tkkkkkkt',
      'tttttttt',
    ],
    // 훈제(연기가 오르는 훈제 상자)
    ui_smoke: [
      '.....oo.....',
      '....owwo....',
      '....owwwo...',
      '.....owwo...',
      '....owwo....',
      '....owo.....',
      '..oooooooo..',
      '.obbbbbbbbo.',
      '.obbbBBbbbo.',
      '.obbbBBbbbo.',
      '.obbbBBbbbo.',
      '.oooooooooo.',
    ],
    // 편지(유리병 스프라이트가 없을 때 대신 쓴다)
    ui_note: [
      '............',
      '..oooooooo..',
      '.occcccccco.',
      '.octttttcco.',
      '.occcccccco.',
      '.octtttccco.',
      '.occcccccco.',
      '.octttttcco.',
      '.occcccccco.',
      '.okkkkkkkko.',
      '..oooooooo..',
      '............',
    ],
  };
  for (const name in ICONS) S.grid(name, ICONS[name], LG);
  S.grid('ui_flame', [[
    '....oo....',
    '...oeeo...',
    '...oeeo...',
    '..oeaaeo..',
    '..oeaaeo..',
    '.oeayyaeo.',
    '.oeayyaeo.',
    '.oeayyaeo.',
    '..oeaaeo..',
    '.oobbbboo.',
    'obbbbbbbbo',
    '.oooooooo.',
  ], [
    '.....o....',
    '....oeo...',
    '...oeeeo..',
    '...oeaeo..',
    '..oeaaeo..',
    '..oeayaeo.',
    '.oeayyaeo.',
    '.oeayyaeo.',
    '..oeaaeo..',
    '.oobbbboo.',
    'obbbbbbbbo',
    '.oooooooo.',
  ]], LG);
  // 톱니바퀴(설정)는 계산해서 찍는다
  (function () {
    const [c, x] = S.canvas(16, 16);
    const on = (px, py) => {
      const dx = px - 7.5, dy = py - 7.5, d = Math.hypot(dx, dy);
      if (d < 2) return false;
      if (d <= 4.9) return true;
      const k = Math.atan2(dy, dx) / (Math.PI / 4);
      return d <= 6.7 && Math.abs(k - Math.round(k)) < 0.24;
    };
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) {
      if (on(px, py)) {
        x.fillStyle = px + py > 17 ? G.PAL.stone : G.PAL.lstone;
        x.fillRect(px, py, 1, 1);
      } else if (on(px - 1, py) || on(px + 1, py) || on(px, py - 1) || on(px, py + 1)) {
        x.fillStyle = G.PAL.outline;
        x.fillRect(px, py, 1, 1);
      }
    }
    S.define('ui_gear', c, { fw: 16, fh: 16 });
  })();

  /* ═════════ 작은 도우미 ═════════ */
  const ui = (G.ui = {});
  let root = null, inited = false, touch = false;
  const E = {};          // 주요 DOM 요소
  const hc = {};         // HUD 값 캐시(바뀔 때만 DOM 수정)

  function put(e, k) {
    if (k == null || k === false || k === true) return;
    if (Array.isArray(k)) { for (const x of k) put(e, x); return; }
    if (k.nodeType) { e.appendChild(k); return; }
    if (typeof k === 'object') {
      for (const key in k) {
        const v = k[key];
        if (v == null || v === false) continue;
        if (key.slice(0, 2) === 'on') e.addEventListener(key.slice(2), v);
        else e.setAttribute(key, v === true ? '' : v);
      }
      return;
    }
    e.appendChild(document.createTextNode(String(k)));
  }
  /** el(tag, class, ...자식|속성객체) */
  function el(tag, cls) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (let i = 2; i < arguments.length; i++) put(e, arguments[i]);
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function setText(e, v) { v = String(v); if (e._t !== v) { e._t = v; e.textContent = v; } }
  function button(cls, kids, onClick, attrs) {
    const b = el('button', cls, { type: 'button' }, attrs, kids);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(ev, b); });
    return b;
  }
  /** 받침에 따라 조사 고르기: josa('보리','과','와') → '와' */
  function josa(w, withB, noB) {
    const c = String(w).charCodeAt(String(w).length - 1);
    if (!(c >= 0xac00 && c <= 0xd7a3)) return noB;
    return (c - 0xac00) % 28 ? withB : noB;
  }
  const narrow = () => window.innerWidth <= 700;
  const low = () => window.innerHeight <= 480; // 가로로 든 폰
  const sfx = (n) => { try { G.sfx(n); } catch (e) { /* 무시 */ } };

  /* 음량·평화 모드는 세이브와 따로 기기에 기억한다(core 의 readSettings/writeSettings 가 peace 까지 다룬다) */
  function saveSettings() { try { if (G.state && G.state.settings) G.writeSettings(G.state.settings); } catch (e) { /* 무시 */ } }

  /* 아이템 아이콘 <img> */
  function icon(id, scale, cls) {
    if (id[0] === '@') id = id === '@fish' ? 'fish_any' : id.slice(1);
    scale = scale || 2;
    return el('img', 'ic' + (cls ? ' ' + cls : ''), { src: S.iconURL(id, scale), width: 16 * scale, height: 16 * scale, alt: '', draggable: 'false' });
  }
  /* 스프라이트 한 프레임을 원래 크기×scale 로 */
  const urlCache = {};
  function sprURL(name, scale, frame) {
    const key = name + '@' + scale + '#' + (frame | 0);
    if (urlCache[key]) return urlCache[key];
    const s = S.get(name);
    if (!s) return S.iconURL(name, scale);
    const [c, x] = S.canvas(s.fw * scale, s.fh * scale);
    x.drawImage(s.canvas, (frame | 0) * s.fw, 0, s.fw, s.fh, 0, 0, s.fw * scale, s.fh * scale);
    return (urlCache[key] = c.toDataURL());
  }
  function sprImg(name, scale, cls) {
    const s = S.get(name);
    const w = s ? s.fw : 16, h = s ? s.fh : 16;
    return el('img', 'ic' + (cls ? ' ' + cls : ''), { src: sprURL(name, scale), width: w * scale, height: h * scale, alt: '', draggable: 'false' });
  }

  /* 애니메이션되는 스프라이트 미리보기 캔버스 */
  const anims = [];
  let clock = 0;
  function drawAnim(c, f) {
    const a = c._a, x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);
    const s = S.get(a.name);
    if (s) {
      const fr = ((f % s.frames) + s.frames) % s.frames;
      x.drawImage(s.canvas, fr * s.fw, 0, s.fw, s.fh, Math.floor((c.width - s.fw) / 2), c.height - s.fh, s.fw, s.fh);
    } else {
      S.draw(x, a.name, c.width / 2, c.height, 0); // 없는 스프라이트 → core 가 자홍 상자
    }
    a.last = f;
  }
  function sprCanvas(name, scale, opts) {
    opts = opts || {};
    const s = S.get(name);
    const w = opts.w || (s ? s.fw : 16), h = opts.h || (s ? s.fh : 16);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.className = 'spr' + (opts.cls ? ' ' + opts.cls : '');
    c.style.width = w * scale + 'px';
    c.style.height = h * scale + 'px';
    c.setAttribute('aria-hidden', 'true');
    c._a = { name, fps: opts.fps == null ? 5 : opts.fps, last: -1 };
    drawAnim(c, 0);
    anims.push(c);
    return c;
  }
  function setSpr(c, name, fps) {
    c._a.name = name;
    if (fps != null) c._a.fps = fps;
    drawAnim(c, c._a.fps ? Math.floor(clock * c._a.fps) : 0);
  }
  function tickAnims(dt) {
    clock += dt;
    for (let i = anims.length - 1; i >= 0; i--) {
      const c = anims[i];
      if (!c.isConnected) { anims.splice(i, 1); continue; }
      const a = c._a;
      if (!a.fps) continue;
      const f = Math.floor(clock * a.fps);
      if (f !== a.last) drawAnim(c, f);
    }
  }

  function mapId() { return (G.world && G.world.cur) || (G.state && G.state.player && G.state.player.map) || 'island'; }
  function cozy() { try { return G.cozy(); } catch (e) { return 0; } }

  /* ═════════ 타이틀 · 새 게임 흐름 ═════════ */
  const LOOKS = ['주황 조끼', '초록 후드', '파란 셔츠', '노란 우비'];
  const PETS = {
    dog: { name: '강아지', vars: ['누렁이', '흰둥이', '검둥이'], def: '보리', say: '멍! 어디든 같이 가요.' },
    cat: { name: '고양이', vars: ['치즈', '고등어', '턱시도'], def: '나비', say: '야옹. 낚시할 때 곁에 있을게요.' },
  };
  const T = { step: 'home', look: 0, kind: 'dog', variant: 0 };

  function titleStep(step) { T.step = step; renderTitle(); }

  function renderTitle() {
    const box = E.title;
    clear(box);
    box.className = 'title t-' + T.step;
    if (T.step === 'home') renderTitleHome(box);
    else if (T.step === 'look') renderTitleLook(box);
    else if (T.step === 'opts') renderTitleOpts(box);
    else renderTitlePet(box);
    if (root.classList.contains('kbd')) {
      const d = box.querySelector('[data-default]');
      if (d) d.focus();
    }
  }

  function renderTitleHome(box) {
    const fireName = S.has('f_campfire') ? 'f_campfire' : 'ui_flame';
    const fire = sprCanvas(fireName, narrow() ? 3 : 4, { fps: 7, cls: 'logo-fire' });
    const logo = el('div', 'logo',
      el('h1', 'logo-row', { 'aria-label': '모닥불 섬' },
        el('span', 'logo-t', { 'data-t': '모닥불' }, '모닥불'), el('span', 'logo-fw', fire), el('span', 'logo-t', { 'data-t': '섬' }, '섬')),
      el('p', 'logo-sub', '무인도 캠핑 생활'));
    const sv = G.readSave ? G.readSave() : null;
    const menu = el('div', 't-menu');
    if (sv) {
      const info = sv.time.day + '일째 · ' + sv.pet.name + josa(sv.pet.name, '과', '와') + ' 함께';
      menu.appendChild(button('btn big', [el('span', 'b-main', '이어하기'), el('span', 'b-sub', info)], () => {
        sfx('ui');
        try { if (!G.continue()) flash('저장된 캠프를 찾지 못했어요.'); } catch (e) { console.error('[ui] 이어하기 실패', e); }
      }, { 'data-default': true }));
    }
    menu.appendChild(button('btn big' + (sv ? ' ghost' : ''), el('span', 'b-main', '새로 시작'), () => {
      sfx('ui');
      if (sv) {
        askConfirm({ text: '저장된 캠프가 있어요.\n새로 시작하면 그 캠프는 사라져요.', yes: '새로 시작', no: '그만두기', danger: true, onYes: () => titleStep('look') });
      } else titleStep('look');
    }, sv ? null : { 'data-default': true }));
    menu.appendChild(button('btn ghost t-opt', '설정', () => { sfx('ui'); titleStep('opts'); }));
    box.appendChild(logo);
    box.appendChild(menu);
  }

  /* 타이틀에서 여는 설정: 소리와 평화 모드(패널의 설정과 같은 부품) */
  function renderTitleOpts(box) {
    box.appendChild(el('div', 't-card patch stitch opts-card',
      el('h2', 't-h', '설정'),
      el('section', 'set-sec', el('h3', 'sec', '소리'), slider('효과음', 'sfx'), slider('음악', 'music')),
      el('section', 'set-sec', el('h3', 'sec', '놀이 방식'), peaceToggle()),
      el('div', 't-actions', el('span'),
        button('btn', '돌아가기', () => { sfx('ui'); titleStep('home'); }, { 'data-default': true }))));
  }

  function renderTitleLook(box) {
    const grid = el('div', 'pick-grid look-grid', { role: 'radiogroup', 'aria-label': '캠퍼 고르기' });
    const cards = [];
    LOOKS.forEach((name, i) => {
      const cv = sprCanvas('p' + i + '_down', narrow() || low() ? 3 : 4, { fps: i === T.look ? 5 : 0, w: 16, h: 24 });
      const b = button('pick' + (i === T.look ? ' on' : ''), [el('span', 'pick-stage', cv), el('span', 'pick-name', name)], () => {
        T.look = i; sfx('ui');
        cards.forEach((c, j) => {
          c.b.classList.toggle('on', j === i);
          c.b.setAttribute('aria-checked', j === i ? 'true' : 'false');
          setSpr(c.cv, 'p' + j + '_down', j === i ? 5 : 0);
        });
      }, { role: 'radio', 'aria-checked': i === T.look ? 'true' : 'false' });
      cards.push({ b, cv });
      grid.appendChild(b);
    });
    box.appendChild(el('div', 't-card patch stitch',
      el('p', 't-stepno', '첫 번째 · 캠퍼'),
      el('h2', 't-h', '누가 섬으로 떠나나요?'),
      grid,
      el('div', 't-actions',
        button('btn ghost', '뒤로', () => { sfx('ui'); titleStep('home'); }),
        button('btn', '다음', () => { sfx('ui'); titleStep('pet'); }, { 'data-default': true }))));
  }

  function renderTitlePet(box) {
    const kinds = {}, vars = [];
    const big = low() ? 3 : narrow() ? 5 : 6;
    const say = el('p', 'pet-say');
    const input = el('input', 'name-input', { type: 'text', maxlength: 6, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': '반려동물 이름', value: PETS[T.kind].def });
    E.nameInput = input;
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); startGame(); }
      else if (e.key === 'Escape') input.blur();
    });
    const sync = () => {
      for (const k in kinds) {
        const on = k === T.kind;
        kinds[k].b.classList.toggle('on', on);
        kinds[k].b.setAttribute('aria-checked', on ? 'true' : 'false');
        setSpr(kinds[k].cv, k + (on ? T.variant : kinds[k].v) + (on ? '_happy' : '_sit'), on ? 4 : 0);
      }
      vars.forEach((v, i) => {
        v.b.classList.toggle('on', i === T.variant);
        v.b.setAttribute('aria-checked', i === T.variant ? 'true' : 'false');
        setSpr(v.cv, T.kind + i + '_sit', 0);
        setText(v.name, PETS[T.kind].vars[i]);
      });
      setText(say, PETS[T.kind].say);
    };
    const kindGrid = el('div', 'pick-grid kind-grid', { role: 'radiogroup', 'aria-label': '반려동물 종류' });
    for (const k of ['dog', 'cat']) {
      const cv = sprCanvas(k + '0_sit', big, { fps: 0 });
      const b = button('pick kind', [el('span', 'pick-stage', cv), el('span', 'pick-name', PETS[k].name)], () => {
        if (T.kind !== k) {
          // 이름을 따로 짓지 않았으면 기본 이름도 같이 바꾼다
          const cur = input.value.trim();
          if (!cur || cur === PETS[T.kind].def) input.value = PETS[k].def;
          kinds[T.kind].v = T.variant;
          T.kind = k; T.variant = kinds[k].v;
        }
        sfx(k === 'dog' ? 'bark' : 'meow');
        sync();
      }, { role: 'radio' });
      kinds[k] = { b, cv, v: k === T.kind ? T.variant : 0 };
      kindGrid.appendChild(b);
    }
    const varRow = el('div', 'pick-grid var-grid', { role: 'radiogroup', 'aria-label': '무늬' });
    for (let i = 0; i < 3; i++) {
      const cv = sprCanvas(T.kind + i + '_sit', 2, { fps: 0 });
      const name = el('span', 'pick-name');
      const b = button('pick var', [cv, name], () => { T.variant = i; sfx('ui'); sync(); }, { role: 'radio' });
      vars.push({ b, cv, name });
      varRow.appendChild(b);
    }
    sync();
    box.appendChild(el('div', 't-card patch stitch pet-card',
      el('p', 't-stepno', '두 번째 · 길동무'),
      el('h2', 't-h', '함께 지낼 친구를 골라요'),
      kindGrid, say,
      el('div', 'pet-row',
        el('div', 'pet-col', el('p', 'lbl', '무늬'), varRow),
        el('label', 'pet-col name-col', el('span', 'lbl', '이름 (6자까지)'), input)),
      el('div', 't-actions',
        button('btn ghost', '뒤로', () => { sfx('ui'); titleStep('look'); }),
        button('btn go', '섬으로 떠나기', () => startGame(), { 'data-default': true }))));
  }

  function startGame() {
    const def = PETS[T.kind].def;
    let name = E.nameInput ? Array.from((E.nameInput.value || '').trim()).slice(0, 6).join('') : '';
    if (!name) name = def;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    sfx('ui');
    try {
      G.start({ petKind: T.kind, petVariant: T.variant, petName: name, look: T.look });
    } catch (e) {
      console.error('[ui] 새 게임 시작 실패', e);
    }
  }

  /* ═════════ HUD ═════════ */
  const WEATHER = { sun: '맑음', moon: '맑은 밤', cloud: '흐림', rain: '비' };

  function gauge(kind, iconName, label) {
    const cells = el('span', 'cells');
    for (let i = 0; i < 10; i++) cells.appendChild(el('i'));
    const g = el('div', 'gauge g-' + kind, { role: 'meter', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100 }, sprImg(iconName, 2, 'g-ic'), cells);
    g._cells = cells.children;
    return g;
  }
  function setGauge(g, v) {
    v = U.clamp(Math.round(v || 0), 0, 100);
    if (g._v === v) return;
    g._v = v;
    const half = Math.round(v / 5); // 0..20 (반 칸 단위)
    for (let i = 0; i < 10; i++) {
      const st = half >= (i + 1) * 2 ? 'f' : half >= i * 2 + 1 ? 'h' : '';
      if (g._cells[i].className !== st) g._cells[i].className = st;
    }
    g.classList.toggle('low', v < 20);
    g.setAttribute('aria-valuenow', v);
  }

  function buildHUD() {
    E.gHunger = gauge('hunger', 'ui_hunger', '포만감');
    E.gEnergy = gauge('energy', 'ui_energy', '기력');
    const status = el('div', 'patch hud-status', E.gHunger, E.gEnergy);

    E.petImg = el('img', 'ic', { width: 32, height: 32, alt: '', draggable: 'false' });
    E.petName = el('span', 'pet-name');
    E.petHearts = el('span', 'hearts');
    for (let i = 0; i < 3; i++) E.petHearts.appendChild(el('img', 'ic', { width: 18, height: 16, alt: '', draggable: 'false' }));
    E.pet = button('patch hud-pet', [E.petImg, el('span', 'pet-tx', E.petName, E.petHearts)], () => { P.journalTab = 'pet'; openPanel('journal'); });

    E.questT = el('span', 'q-title');
    E.questP = el('span', 'q-prog');
    E.questBar = el('i', 'q-bar');
    E.quest = button('patch hud-quest', [el('span', 'q-tag', '목표'), E.questT, E.questP, E.questBar], () => { P.journalTab = 'goals'; openPanel('journal'); }, { 'aria-label': '수첩 열기' });

    E.day = el('span', 'memo-day');
    E.time = el('span', 'memo-time');
    E.weather = el('img', 'ic memo-w', { width: 24, height: 24, alt: '', draggable: 'false' });
    E.memo = el('div', 'memo', el('i', 'memo-tape'), el('div', 'memo-l1', E.day, E.weather), E.time);
    E.cozyN = el('b', 'cozy-n');
    E.cozy = el('div', 'patch hud-cozy', { title: '아늑함' }, sprImg('ui_cozy', 2), el('span', 'cozy-l', '아늑함'), E.cozyN);

    const menu = el('div', 'hud-menu', { role: 'toolbar', 'aria-label': '메뉴' });
    const mb = (id, ic, label, key, fn) => {
      const b = button('patch mbtn mb-' + id, [sprImg(ic, 2), el('span', 'mb-l', label), el('kbd', 'mb-k', key)], () => { fn(); }, { 'aria-label': label, title: label + ' (' + key + ')' });
      menu.appendChild(b);
      return b;
    };
    mb('bag', 'ui_bag', '가방', 'I', () => openPanel('bag'));
    mb('craft', 'ui_craft', '제작', 'C', () => openPanel('craft'));
    mb('build', 'ui_build', '꾸미기', 'B', () => enterBuild());
    mb('journal', 'ui_journal', '수첩', 'J', () => { P.journalTab = 'goals'; openPanel('journal'); });
    mb('settings', 'ui_gear', '설정', 'Esc', () => openPanel('settings'));

    E.hintKey = el('kbd', 'hint-k');
    E.hintT = el('span', 'hint-t');
    E.hint = el('div', 'patch hud-hint', { hidden: true, 'aria-live': 'polite' }, E.hintKey, E.hintT);

    // 은신처에 숨어 있을 때 화면 아래에 뜨는 작은 안내
    // 활이 있으면 "F 활쏘기"(터치는 B), 없으면 흐린 글씨로 알려 준다
    E.hideKey = el('kbd', 'hint-k');
    E.hideBow = el('span', 'hh-bow', { hidden: true }, el('i', 'dot'), E.hideKey, el('span', null, '활쏘기'));
    E.hideNo = el('span', 'hh-no', { hidden: true }, el('i', 'dot'), E.hideNoT = el('span', null, '활이 없어요'));
    E.hide = el('div', 'patch hud-hide', { hidden: true, role: 'status' }, el('b', null, '숨는 중'), el('i', 'dot'), el('span', null, '움직이면 나와요'), E.hideBow, E.hideNo);

    E.hud = el('div', 'hud',
      el('div', 'hud-tl', status, E.pet, E.quest),
      el('div', 'hud-tr', E.memo, E.cozy),
      menu, E.hide, E.hint);
    root.appendChild(E.hud);
  }

  function weatherKey() {
    const w = G.state.time.weather;
    if (w === 'rain') return 'rain';
    if (w === 'cloudy') return 'cloud';
    return G.time.isNight() ? 'moon' : 'sun';
  }

  function refreshHUD() {
    const s = G.state;
    if (!s || !E.hud || G.mode === 'title') return;
    const p = s.player;
    setGauge(E.gHunger, p.hunger);
    setGauge(E.gEnergy, p.energy);
    setText(E.day, s.time.day + '일째');
    setText(E.time, G.time.label());
    const wk = weatherKey();
    if (hc.w !== wk) { hc.w = wk; E.weather.src = sprURL('ui_' + wk, 2); E.weather.alt = WEATHER[wk]; }
    const night = G.time.isNight();
    if (hc.night !== night) { hc.night = night; E.memo.classList.toggle('night', night); }
    setText(E.cozyN, cozy());
    // 반려동물
    const pk = s.pet.kind + (s.pet.variant | 0);
    if (hc.pk !== pk) { hc.pk = pk; E.petImg.src = S.iconURL(pk + '_sit', 2); }
    setText(E.petName, s.pet.name);
    const lv = G.petLevel();
    if (hc.lv !== lv) {
      hc.lv = lv;
      for (let i = 0; i < 3; i++) E.petHearts.children[i].src = sprURL(i < lv ? 'ui_heart' : 'ui_heart_off', 2);
      E.pet.setAttribute('aria-label', s.pet.name + ' · ' + G.PET_LEVEL_NAMES[lv]);
      E.pet.title = G.PET_LEVEL_NAMES[lv];
    }
    // 수첩 목표
    const q = G.quests.active(1)[0];
    if (q) {
      const pr = G.quests.progress(q);
      setText(E.questT, q.title);
      setText(E.questP, pr.max > 1 ? Math.floor(pr.cur) + '/' + pr.max : '');
      const pct = Math.round((pr.cur / pr.max) * 100);
      if (hc.qp !== pct) { hc.qp = pct; E.questBar.style.width = pct + '%'; }
    } else {
      setText(E.questT, '수첩을 다 채웠어요');
      setText(E.questP, '');
      if (hc.qp !== 100) { hc.qp = 100; E.questBar.style.width = '100%'; }
    }
    // 활이 있을 때만 B 버튼
    const bow = G.inv.has('bow');
    if (hc.bow !== bow && E.tbB) { hc.bow = bow; E.tbB.hidden = !bow; }
  }

  function setHint(d) {
    if (!E.hint) return;
    const text = d && (typeof d === 'string' ? d : d.text);
    if (!text) { E.hint.hidden = true; return; }
    const key = (d && d.key) || 'act';
    setText(E.hintKey, touch ? (key === 'tool' ? 'B' : 'A') : (key === 'tool' ? 'F' : 'Space'));
    setText(E.hintT, text);
    E.hint.hidden = false;
  }

  /* ═════════ 토스트 ═════════ */
  const toasts = [];
  const bannerQ = []; // 차례를 기다리는 배너(수첩 달성·물고기·설계도). 배너는 한 번에 하나만 보인다
  const isCard = (t) => t.kind === 'quest' || t.kind === 'fish' || t.kind === 'blueprint';
  let bannerGap = 0; // 패널을 닫은 직후 잠깐 숨을 고르고 첫 배너를 올린다
  /* 패널(가방·제작·요리·훈제·수첩·설정)이 열려 있는 동안에는 배너를 띄우지 않고 줄에 붙잡아 둔다 */
  const bannerHeld = () => !!P.name;
  function pushToast(node, life, box, extra) {
    extra = extra || {};
    if (box === E.banner && isCard(extra)) {
      // 패널이 열려 있거나, 떠 있는(사라지는 중인 것 포함) 배너가 있거나, 줄이 있으면 뒤에 선다
      const cur = toasts.find((t) => t.box === box && isCard(t));
      if (bannerHeld() || cur || bannerQ.length) {
        // 지금 떠 있는 배너는 조금 일찍 내린다
        if (cur && !cur.out) cur.life = Math.min(cur.life, Math.max(cur.t + 0.4, 2.2));
        if (bannerQ.length < 12) bannerQ.push({ node, life, extra });
        return null;
      }
    }
    return showToast(node, life, box, extra);
  }
  /* 패널을 열 때: 떠 있던 배너는 거둬서 줄 맨 앞에 다시 세운다(닫으면 처음부터 다시 보여 준다) */
  function holdBanners() {
    for (let i = toasts.length - 1; i >= 0; i--) {
      const t = toasts[i];
      if (t.box !== E.banner || !isCard(t) || t.out) continue;
      if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
      toasts.splice(i, 1);
      bannerQ.unshift({ node: t.el, life: t.life0 || t.life, extra: t.extra || { kind: t.kind } });
    }
  }
  function showToast(node, life, box, extra) {
    const t = Object.assign({ el: node, t: 0, life, life0: life, box, out: false, extra }, extra);
    toasts.push(t);
    if (box === E.banner) {
      // 눌러서 바로 닫기(거뒀다가 다시 올린 배너에 두 번 달지 않는다)
      if (!node._toast) node.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const c = node._toast; if (c) c.t = Math.max(c.t, c.life); });
      node._toast = t;
    }
    box.appendChild(node);
    // 너무 많이 쌓이면 오래된 것부터 내보낸다
    const same = toasts.filter((x) => x.box === box && !x.out);
    const max = box === E.side ? 5 : 3;
    for (let i = 0; i < same.length - max; i++) same[i].t = same[i].life;
    return t;
  }
  function tickToasts(dt) {
    for (let i = toasts.length - 1; i >= 0; i--) {
      const t = toasts[i];
      t.t += dt;
      if (!t.out && t.t >= t.life) { t.out = true; t.el.classList.add('out'); }
      if (t.out && t.t >= t.life + 0.3) {
        if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
        toasts.splice(i, 1);
      }
    }
    // 앞 배너가 완전히 사라진 뒤에 다음 배너를 올린다(뒤에 더 기다리면 조금 짧게). 패널이 열려 있으면 기다린다
    if (bannerGap > 0) bannerGap -= dt;
    else if (bannerQ.length && !bannerHeld() && !toasts.some((t) => t.box === E.banner && isCard(t))) {
      const n = bannerQ.shift();
      showToast(n.node, bannerQ.length ? Math.min(n.life, 2.6) : n.life, E.banner, n.extra);
    }
  }
  function flash(text, ic) {
    if (!E.banner || !text) return;
    // 같은 문구가 떠 있으면 시간만 늘린다
    const cur = toasts.find((t) => t.kind === 'msg' && t.text === text && !t.out);
    if (cur) { cur.t = 0; bump(cur.el); return; }
    const node = el('div', 'toast msg patch', ic ? icon(ic, 2) : null, el('span', null, text));
    pushToast(node, 2.6, E.banner, { kind: 'msg', text });
  }
  function bump(node) {
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
  }
  function itemToast(d) {
    if (!d || !G.ITEMS[d.id] || !E.side) return;
    if (G.mode === 'panel' && P.name) return; // 패널 안에서는 목록이 바로 바뀌니 생략
    const cur = toasts.find((t) => t.kind === 'item' && t.id === d.id && !t.out);
    if (cur) {
      cur.n += d.n; cur.t = 0;
      setText(cur.nEl, '+' + cur.n);
      bump(cur.el);
      return;
    }
    const nEl = el('b', 'it-n', '+' + d.n);
    const node = el('div', 'toast item patch', icon(d.id, 2), el('span', 'it-name', G.ITEMS[d.id].name), nEl);
    pushToast(node, 2.4, E.side, { kind: 'item', id: d.id, n: d.n, nEl });
  }
  function questToast(q) {
    if (!q || !E.banner) return;
    const rw = [];
    if (q.reward) for (const k in q.reward) rw.push(el('span', 'qd-rw', icon(k, 1), (G.ITEMS[k] ? G.ITEMS[k].name : k) + ' ' + q.reward[k] + '개'));
    const node = el('div', 'toast qdone patch stitch', { role: 'status' },
      el('span', 'stamp', '달성'),
      el('span', 'qd-body', el('span', 'qd-k', '캠핑 수첩'), el('span', 'qd-t', q.title), rw.length ? el('span', 'qd-r', el('span', 'qd-rl', '선물'), rw) : null));
    pushToast(node, 4.2, E.banner, { kind: 'quest' });
    P.dirty = true;
  }
  /* 설계도(유리병 편지) 발견: 수첩 달성 배너와 같은 부품 */
  function blueprintToast(b) {
    if (!b || !E.banner) return;
    const un = (b.unlocks || []).map((id) => el('span', 'qd-rw', icon(id, 1), G.ITEMS[id] ? G.ITEMS[id].name : id));
    const node = el('div', 'toast qdone bp patch stitch', { role: 'status' },
      el('span', 'stamp', '발견'),
      el('span', 'qd-body', el('span', 'qd-k', '유리병 편지를 찾았어요'), el('span', 'qd-t', b.name || '설계도'),
        un.length ? el('span', 'qd-r', el('span', 'qd-rl', '새로 만들 수 있어요'), un) : null));
    pushToast(node, 5, E.banner, { kind: 'blueprint' });
    P.dirty = true;
  }
  function fishToast(d) {
    if (!d || !G.FISH[d.id] || !E.banner) return;
    const f = G.FISH[d.id];
    const tags = [];
    if (d.isNew) tags.push(el('span', 'fc-tag new', '새 물고기'));
    else if (d.isBest) tags.push(el('span', 'fc-tag best', '최고 기록'));
    const node = el('div', 'toast fishcard patch paper', { role: 'status' },
      el('span', 'fc-pic', icon(d.id, 3)),
      el('span', 'fc-body',
        el('span', 'fc-where', (f.where === 'sea' ? '바다' : '연못') + '에서 낚았어요'),
        el('span', 'fc-name', f.name),
        el('span', 'fc-line', el('b', 'fc-size', Math.round(d.size || 0)), el('span', 'fc-cm', 'cm'), tags)));
    pushToast(node, 4.4, E.banner, { kind: 'fish' });
    P.dirty = true;
  }

  /* 처음 시작할 때 잠깐 보이는 조작 안내 */
  const tip = { t: 0 };
  function keyLine(parts) {
    const out = [];
    parts.forEach((p, i) => {
      if (i) out.push(el('i', 'dot'));
      out.push(el('span', 'kl', p[0].map((k) => el('kbd', null, k)), p[1]));
    });
    return out;
  }
  function showTip(sec) {
    if (!E.tip) return;
    clear(E.tip);
    if (touch) put(E.tip, keyLine([[['왼쪽 아래'], '끌어서 이동'], [['A'], '줍기·베기·낚시']]));
    else put(E.tip, keyLine([[['방향키', 'WASD'], '이동'], [['Space'], '행동'], [['I'], '가방'], [['C'], '제작'], [['B'], '꾸미기']]));
    E.tip.hidden = false;
    E.tip.classList.remove('out');
    tip.t = sec || 10;
  }
  function tickTip(dt) {
    if (tip.t <= 0) return;
    tip.t -= dt;
    if (tip.t <= 0.3) E.tip.classList.add('out');
    if (tip.t <= 0) E.tip.hidden = true;
  }

  /* ═════════ 패널 ═════════ */
  const P = { name: null, craftTab: 'tool', journalTab: 'goals', bagSel: null, dirty: false, t: 0, rows: null };
  const MAIN_TABS = [['bag', '가방', 'ui_bag'], ['craft', '제작', 'ui_craft'], ['journal', '수첩', 'ui_journal'], ['settings', '설정', 'ui_gear']];
  const CAT_NAMES = { tool: '도구', food: '먹을거리', fish: '물고기', mat: '재료', furn: '가구', misc: '그 밖에' };

  function openPanel(name, opts) {
    if (!inited || fd.on || cf) return false;
    if (name === 'inv') name = 'bag';
    if (!['bag', 'craft', 'cook', 'smoke', 'journal', 'settings'].includes(name)) return false;
    if (G.mode === 'build') exitBuild(true);
    if (G.mode !== 'play' && G.mode !== 'panel') return false;
    if (name === 'smoke' && !smokeTarget()) { flash('훈제소 앞에서 열 수 있어요.'); return false; }
    const was = P.name;
    P.name = name;
    if (!was) holdBanners();
    P.t = 0;
    P.dirty = false;
    if (opts && opts.tab) { if (name === 'craft') P.craftTab = opts.tab; else if (name === 'journal') P.journalTab = opts.tab; }
    G.input.clear();
    resetStick();
    G.setMode('panel');
    E.scrim.hidden = false;
    E.panel.hidden = false;
    renderPanel();
    if (!was) sfx('open'); else sfx('ui');
    if (root.classList.contains('kbd')) focusFirst(E.panel);
    return true;
  }
  function hidePanel() {
    if (P.name) bannerGap = 0.3;
    P.name = null; P.rows = null; P.bag = null; P.fire = null; P.smoke = null;
    if (E.panel) { E.panel.hidden = true; E.scrim.hidden = true; clear(E.panel); }
  }
  function closePanel() {
    if (!P.name) return;
    hidePanel();
    sfx('close');
    if (G.mode === 'panel') G.setMode('play');
  }

  function renderPanel() {
    const p = E.panel;
    clear(p);
    p.className = 'panel patch stitch p-' + P.name;
    const tabs = el('div', 'p-tabs', { role: 'tablist' });
    const list = P.name === 'cook' ? [['cook', '요리', 'ui_flame']].concat(MAIN_TABS)
      : P.name === 'smoke' ? [['smoke', '훈제', 'ui_smoke']].concat(MAIN_TABS) : MAIN_TABS;
    for (const [id, label, ic] of list) {
      const on = id === P.name;
      tabs.appendChild(button('p-tab' + (on ? ' on' : ''), [sprImg(ic, 1), el('span', null, label)], () => { if (P.name !== id) openPanel(id); }, { role: 'tab', 'aria-selected': on ? 'true' : 'false' }));
    }
    const close = button('p-close', sprImg('ui_x', 2), () => closePanel(), { 'aria-label': '닫기', title: '닫기 (Esc)' });
    const body = el('div', 'p-body');
    p.appendChild(el('div', 'p-head', tabs, close));
    p.appendChild(body);
    p.setAttribute('aria-label', (list.find((t) => t[0] === P.name) || [0, ''])[1]);
    P.rows = null; P.bag = null; P.fire = null; P.smoke = null;
    ({ bag: renderBag, craft: renderCraft, cook: renderCook, smoke: renderSmoke, journal: renderJournal, settings: renderSettings })[P.name](body);
  }

  /* 변화가 생겼을 때 열려 있는 패널만 제자리 갱신 */
  function refreshPanel() {
    if (!P.name) return;
    if (P.name === 'bag') fillBag();
    else if (P.name === 'craft') { if (P.craftTab === 'home') fillCraft(); else { updateRows(); markCraftTabs(); } }
    else if (P.name === 'cook') { updateRows(); updateFire(); }
    else if (P.name === 'smoke') fillSmoke();
    else if (P.name === 'journal') fillJournal();
  }
  /* 열려 있는 동안 조금씩 변하는 것(불 막대·훈제 진행)만 제자리에서 고친다 */
  function livePanel() {
    if (P.name === 'cook') updateFire();
    else if (P.name === 'smoke') updateSmoke();
  }
  function tickPanelNotes(dt) {
    const f = P.fire, m = P.smoke;
    if (f && f.noteT > 0) { f.noteT -= dt; if (f.noteT <= 0) { setText(f.note, ''); f.note.className = 'fb-note'; f.top.classList.remove('warned'); } }
    if (m && m.noteT > 0) { m.noteT -= dt; if (m.noteT <= 0) { m.msg = ''; updateSmoke(); } }
  }
  /* 키보드로 다루다가 포커스가 꺼진 버튼에 남았거나 사라졌으면 가까운 곳으로 옮긴다 */
  function keepFocus(prefer) {
    if (!root.classList.contains('kbd') || !P.name) return;
    const a = document.activeElement;
    if (a && a !== document.body && E.panel.contains(a) && !a.disabled) return;
    if (prefer && !prefer.disabled && prefer.isConnected) { prefer.focus(); return; }
    focusFirst(E.panel);
  }

  /* ── 가방 ── */
  function renderBag(body) {
    const grid = el('div', 'bag-grid scroll');
    const detail = el('div', 'bag-detail');
    body.appendChild(el('div', 'bag', grid, detail));
    P.bag = { grid, detail };
    fillBag();
  }
  function fillBag() {
    if (!P.bag) return;
    const { grid } = P.bag;
    const list = G.inv.list();
    const refocus = root.classList.contains('kbd') && E.panel.contains(document.activeElement) && document.activeElement.classList.contains('slot');
    clear(grid);
    if (!list.length) {
      grid.appendChild(el('p', 'empty', '가방이 비어 있어요.', el('br'), '섬을 걸으며 이것저것 주워 볼까요?'));
      P.bagSel = null;
      fillDetail();
      return;
    }
    if (!P.bagSel || !list.some((it) => it.id === P.bagSel)) P.bagSel = list[0].id;
    let cat = null, sec = null, focusEl = null;
    for (const it of list) {
      if (it.def.cat !== cat) {
        cat = it.def.cat;
        grid.appendChild(el('h3', 'sec', CAT_NAMES[cat] || CAT_NAMES.misc));
        sec = el('div', 'slots');
        grid.appendChild(sec);
      }
      const b = el('button', 'slot' + (it.id === P.bagSel ? ' on' : ''), { type: 'button', title: it.def.name, 'aria-label': it.def.name + ' ' + it.n + '개' },
        icon(it.id, 2), it.n > 1 ? el('span', 'cnt', it.n) : null);
      const pick = () => {
        if (P.bagSel === it.id) return;
        P.bagSel = it.id;
        for (const s of grid.querySelectorAll('.slot.on')) s.classList.remove('on');
        b.classList.add('on');
        fillDetail();
      };
      b.addEventListener('click', () => { sfx('ui'); pick(); });
      b.addEventListener('focus', pick);
      b._act = () => bagPrimary(it.id);
      if (it.id === P.bagSel) focusEl = b;
      sec.appendChild(b);
    }
    fillDetail();
    if (refocus && focusEl) focusEl.focus();
  }
  function fxChip(ic, label, val) { return el('span', 'fx', sprImg(ic, 1), label + ' ', el('b', null, '+' + val)); }
  function fillDetail() {
    const box = P.bag.detail;
    clear(box);
    const id = P.bagSel, d = id && G.ITEMS[id];
    if (!d) { box.appendChild(el('p', 'd-none', '물건을 고르면 여기에 설명이 나와요.')); return; }
    const n = G.inv.count(id);
    const pet = G.state.pet;
    box.appendChild(el('div', 'd-top', el('span', 'd-icon', icon(id, narrow() ? 3 : 4)),
      el('div', 'd-tt', el('div', 'd-name', d.name), el('div', 'd-cat', (CAT_NAMES[d.cat] || '') + ' · ' + n + '개'))));
    box.appendChild(el('p', 'd-desc', d.desc || ''));
    const fx = el('div', 'd-fx');
    if (d.food) {
      if (d.food.hunger) fx.appendChild(fxChip('ui_hunger', '포만감', d.food.hunger));
      if (d.food.energy) fx.appendChild(fxChip('ui_energy', '기력', d.food.energy));
    }
    if (d.pet) fx.appendChild(fxChip('ui_heart', pet.name + josa(pet.name, '이', '') + '가 좋아해요', d.pet));
    if (d.furn && G.FURN[id]) {
      fx.appendChild(fxChip('ui_cozy', '아늑함', G.FURN[id].cozy));
      const wh = G.FURN[id].where;
      fx.appendChild(el('span', 'fx', wh === 'in' ? '집 안에 놓아요' : wh === 'out' ? '야외에 놓아요' : '어디든 놓을 수 있어요'));
    }
    if (fx.firstChild) box.appendChild(fx);
    const act = el('div', 'd-act');
    if (d.food) act.appendChild(button('btn', '먹기', () => doEat(id)));
    if (d.pet) act.appendChild(button('btn ghost', pet.name + '에게 주기', () => doFeed(id)));
    if (d.furn) {
      const ok = furnAllowed(id);
      act.appendChild(button('btn', '놓기', () => { closePanel(); enterBuild(id); }, ok ? null : { disabled: true }));
      if (!ok) act.appendChild(el('span', 'd-note', G.FURN[id].where === 'in' ? '집 안에서 놓을 수 있어요' : '밖에서 놓을 수 있어요'));
    }
    if (act.firstChild) box.appendChild(act);
  }
  function bagPrimary(id) {
    const d = G.ITEMS[id];
    if (!d) return;
    if (d.food) doEat(id);
    else if (d.furn && furnAllowed(id)) { closePanel(); enterBuild(id); }
    else if (d.pet) doFeed(id);
  }
  /* 물건을 다 써서 칸이 사라질 때 고를 이웃(같은 분류 우선) */
  function bagNeighbor(id) {
    const list = G.inv.list();
    const i = list.findIndex((it) => it.id === id);
    if (i < 0 || list[i].n > 1) return id;
    const cat = list[i].def.cat;
    const nx = list[i + 1], pv = list[i - 1];
    if (nx && nx.def.cat === cat) return nx.id;
    if (pv && pv.def.cat === cat) return pv.id;
    return (nx || pv || { id: null }).id;
  }
  function useBag(id, fn) {
    const next = bagNeighbor(id);
    if (!fn(id)) { sfx('error'); return; }
    if (!G.inv.has(id)) P.bagSel = next;
    refreshHUD();
    P.dirty = false;
    fillBag();
    popFx(P.bag && P.bag.detail);
  }
  function doEat(id) { useBag(id, G.eat); }
  function doFeed(id) { useBag(id, G.feedPet); }
  function popFx(node) { if (node) bump(node); }

  /* ── 제작 · 요리 공통 줄 ── */
  function buildRow(r) {
    const out = G.ITEMS[r.out] || { name: r.out, desc: '' };
    const costs = [];
    const costBox = el('div', 'rc-cost');
    for (const k in r.cost) {
      const num = el('span', 'ct-n');
      const c = el('span', 'ct', { title: G.ITEMS[k] ? G.ITEMS[k].name : k }, icon(k, 1), num);
      costs.push({ id: k, need: r.cost[k], el: c, num });
      costBox.appendChild(c);
    }
    let toolEl = null;
    if (r.tool) { toolEl = el('span', 'ct tool', { title: G.ITEMS[r.tool].name }, icon(r.tool, 1), el('span', 'ct-n', G.ITEMS[r.tool].name)); costBox.appendChild(toolEl); }
    const own = el('span', 'rc-own');
    const why = el('div', 'rc-why');
    const b = button('btn rc-btn', r.tab === 'cook' ? '요리하기' : '만들기', () => makeRow(row));
    const node = el('div', 'rc', { title: out.desc || '' },
      el('span', 'rc-ic', icon(r.out, 2), el('i', 'rc-lock', sprImg('ui_lock', 1))),
      el('div', 'rc-main',
        el('div', 'rc-name', out.name, (r.n || 1) > 1 ? el('span', 'rc-x', '×' + r.n) : null, own),
        costBox, why),
      b);
    const row = { r, el: node, btn: b, why, own, costs, toolEl };
    updateRow(row);
    return row;
  }
  function updateRow(row) {
    const r = row.r;
    const unlocked = G.craft.unlocked(r);
    const why = G.craft.why(r);
    row.el.classList.toggle('can', !why);
    row.el.classList.toggle('locked', !unlocked);
    for (const c of row.costs) {
      const have = G.inv.count(c.id);
      setText(c.num, Math.min(have, 99) + '/' + c.need);
      c.el.classList.toggle('short', have < c.need);
    }
    if (row.toolEl) row.toolEl.classList.toggle('short', !G.inv.has(r.tool));
    const n = G.inv.count(r.out);
    setText(row.own, n ? '보유 ' + n : '');
    setText(row.why, why && why !== '재료가 부족해요' ? why : '');
    row.why.hidden = !row.why.textContent;
    row.btn.disabled = !!why;
    row.btn.setAttribute('aria-label', (G.ITEMS[r.out] ? G.ITEMS[r.out].name : r.out) + ' ' + row.btn.textContent + (why ? ' — ' + why : ''));
  }
  function updateRows() { if (P.rows) for (const row of P.rows) updateRow(row); }
  function makeRow(row) {
    if (!G.craft.make(row.r)) { sfx('error'); updateRow(row); return; }
    P.dirty = false;
    updateRows();
    if (P.name === 'craft') markCraftTabs();
    bump(row.el);
    refreshHUD();
    // 만들고 나서 버튼이 꺼졌으면 포커스가 사라지지 않게 줄 안의 다른 곳으로 옮기지 않고 그대로 둔다
  }
  function rankRecipe(r) { return G.craft.can(r) ? 0 : G.craft.unlocked(r) ? 1 : 2; }
  function fillRows(list, recipes) {
    clear(list);
    const sorted = recipes.map((r, i) => ({ r, i, k: rankRecipe(r) })).sort((a, b) => (a.k - b.k) || (a.i - b.i));
    P.rows = sorted.map((x) => buildRow(x.r));
    for (const row of P.rows) list.appendChild(row.el);
    list.scrollTop = 0;
  }

  /* ── 제작 ── */
  function renderCraft(body) {
    const tabs = el('div', 'subtabs', { role: 'tablist' });
    const list = el('div', 'rc-list scroll');
    P.craft = { tabs, list, btns: {} };
    for (const t of G.TABS.concat([{ id: 'home', name: '집' }])) {
      const b = button('subtab' + (t.id === P.craftTab ? ' on' : ''), [t.name, el('i', 'pip')], () => {
        if (P.craftTab === t.id) return;
        P.craftTab = t.id; sfx('ui');
        for (const k in P.craft.btns) { P.craft.btns[k].classList.toggle('on', k === t.id); P.craft.btns[k].setAttribute('aria-selected', k === t.id ? 'true' : 'false'); }
        fillCraft();
      }, { role: 'tab', 'aria-selected': t.id === P.craftTab ? 'true' : 'false' });
      P.craft.btns[t.id] = b;
      tabs.appendChild(b);
    }
    body.appendChild(el('div', 'craft', tabs, list));
    fillCraft();
  }
  function markCraftTabs() {
    if (!P.craft) return;
    for (const t of G.TABS) {
      const any = G.RECIPES.some((r) => r.tab === t.id && G.craft.can(r));
      P.craft.btns[t.id].classList.toggle('has', any);
    }
    P.craft.btns.home.classList.toggle('has', !!G.home.next() && !G.home.why());
  }
  function fillCraft() {
    const list = P.craft.list;
    if (P.craftTab === 'home') { P.rows = null; fillHome(list); }
    else fillRows(list, G.RECIPES.filter((r) => r.tab === P.craftTab));
    markCraftTabs();
  }

  /* ── 집 탭 ── */
  const SWATCH = ['sw-a', 'sw-b', 'sw-c', 'sw-d'];
  function fillHome(list) {
    clear(list);
    const s = G.state, h = G.HOMES[s.home.tier], nx = G.home.next();
    const k = narrow() ? 1 : 2;
    list.appendChild(el('div', 'home-now',
      el('span', 'home-pic', sprImg(h.sprite, k)),
      el('div', null, el('div', 'home-k', '지금 사는 곳'), el('div', 'home-n', h.name), el('div', 'home-d', '방 ' + h.room.w + '×' + h.room.h + '칸 · 아늑함 +' + h.cozy))));
    if (nx) {
      const why = G.home.why();
      const cz = cozy();
      const costBox = el('div', 'rc-cost');
      for (const id in nx.cost) {
        const have = G.inv.count(id);
        costBox.appendChild(el('span', 'ct' + (have < nx.cost[id] ? ' short' : ''), { title: G.ITEMS[id].name }, icon(id, 1), el('span', 'ct-n', Math.min(have, 99) + '/' + nx.cost[id])));
      }
      costBox.appendChild(el('span', 'ct' + (cz < nx.needCozy ? ' short' : ''), { title: '아늑함' }, sprImg('ui_cozy', 1), el('span', 'ct-n', '아늑함 ' + Math.min(cz, nx.needCozy) + '/' + nx.needCozy)));
      const b = button('btn rc-btn', '짓기', () => {
        if (!G.home.upgrade()) { sfx('error'); return; }
        flash(G.HOMES[G.state.home.tier].name + josa(G.HOMES[G.state.home.tier].name, '으로', '로') + ' 넓혔어요!');
        P.dirty = false;
        fillCraft();
        refreshHUD();
      }, why ? { disabled: true } : null);
      list.appendChild(el('div', 'rc home-next' + (why ? '' : ' can'),
        el('span', 'rc-ic home-pic', sprImg(nx.sprite, 1)),
        el('div', 'rc-main',
          el('div', 'rc-name', '다음 집 · ' + nx.name, el('span', 'rc-own', '방 ' + nx.room.w + '×' + nx.room.h + '칸')),
          costBox,
          why && why !== '재료가 부족해요' ? el('div', 'rc-why', why) : null),
        b));
    } else {
      list.appendChild(el('p', 'home-max', '더 바랄 게 없는 집이에요. 이제 마음껏 꾸며 봐요.'));
    }
    // 바닥·벽 무늬 (집 안에 있을 때만)
    const indoors = mapId() === 'home';
    const mk = (title, arr, key, pre) => {
      const row = el('div', 'chips');
      arr.forEach((o, i) => {
        row.appendChild(button('chip' + (s.home[key] === i ? ' on' : ''), [el('i', 'sw ' + pre + SWATCH[i]), o.name], () => {
          if (s.home[key] === i) return;
          s.home[key] = i;
          try { if (G.world && G.world.rebuildHome) G.world.rebuildHome(); } catch (e) { console.error(e); }
          sfx('place');
          fillCraft();
        }, indoors ? { 'aria-pressed': s.home[key] === i ? 'true' : 'false' } : { disabled: true }));
      });
      return el('div', 'home-deco', el('h3', 'sec', title), row);
    };
    list.appendChild(mk('바닥', G.FLOORS, 'floor', 'f-'));
    list.appendChild(mk('벽', G.WALLS, 'wall', 'w-'));
    if (!indoors) list.appendChild(el('p', 'home-note', '바닥과 벽은 집 안에 들어가서 바꿀 수 있어요.'));
  }

  /* ── 요리 ── */
  /* 게임플레이가 넘겨 준 G.target 이 지금 놓여 있는 kind 가구인가 */
  function targetOf(kind) {
    const o = G.target;
    const d = o && G.FURN[o.id];
    if (!d || d.kind !== kind || !G.state) return null;
    for (const m of ['island', 'home']) if ((G.state.placed[m] || []).indexOf(o) >= 0) return o;
    return null;
  }
  function fireText(o) {
    const h = G.fire.hours(o);
    if (h <= 0) return '불이 꺼졌어요';
    if (h < 1) return '곧 꺼져요';
    return '불 ' + Math.round(h) + '시간 남음';
  }
  function renderCook(body) {
    const list = el('div', 'rc-list scroll');
    const o = G.fire ? targetOf('fire') : null;
    let head;
    if (o) {
      // 불 남은 시간 막대 + [장작 넣기]
      const flame = sprCanvas('ui_flame', 2, { fps: 6 });
      const label = el('span', 'fb-label'), note = el('span', 'fb-note');
      const fill = el('i');
      const bar = el('span', 'pbar fb-bar', { role: 'meter', 'aria-label': '불 남은 시간', 'aria-valuemin': 0, 'aria-valuemax': 100 }, fill);
      const wood = el('span', 'ct-n'), branch = el('span', 'ct-n');
      const cw = el('span', 'ct', { title: '가진 나무' }, icon('wood', 1), wood);
      const cb = el('span', 'ct', { title: '가진 나뭇가지' }, icon('branch', 1), branch);
      const top = el('div', 'fb-top', label, note);
      const btn = button('btn fb-btn', '장작 넣기', () => feedFire(), G.fire.isLit(o) ? null : { 'data-default': true });
      head = el('div', 'firebox',
        el('span', 'fb-ic', flame),
        el('div', 'fb-main', top, bar),
        el('div', 'fb-side', el('span', 'fb-stock', cw, cb), btn));
      P.fire = { o, box: head, top, flame, label, note, fill, bar, wood, branch, cw, cb, btn, noteT: 0, lit: null, w: null };
      updateFire();
    } else {
      const near = G.craft.nearStation({ station: 'fire' });
      head = el('p', 'cook-head', sprCanvas('ui_flame', 2, { fps: 6 }), near ? '불이 좋아요. 무엇을 만들까요?' : '모닥불 곁에서 요리할 수 있어요.');
    }
    body.appendChild(el('div', 'craft', head, list));
    fillRows(list, G.RECIPES.filter((r) => r.tab === 'cook'));
  }
  function updateFire() {
    const f = P.fire;
    if (!f) return;
    const o = f.o, h = G.fire.hours(o), lit = G.fire.isLit(o);
    setText(f.label, fireText(o));
    const w = (Math.round(G.fire.ratio(o) * 200) / 2) + '%';
    if (f.w !== w) { f.w = w; f.fill.style.width = w; f.bar.setAttribute('aria-valuenow', Math.round(G.fire.ratio(o) * 100)); }
    f.box.classList.toggle('low', lit && h < 1);
    if (f.lit !== lit) {
      const first = f.lit === null;
      f.lit = lit;
      f.box.classList.toggle('out', !lit);
      setSpr(f.flame, 'ui_flame', lit ? 6 : 0);
      if (!first) updateRows(); // 불이 꺼지거나 다시 붙으면 요리 가능 여부가 바뀐다
    }
    const nw = G.inv.count('wood'), nb = G.inv.count('branch');
    setText(f.wood, Math.min(nw, 99)); setText(f.branch, Math.min(nb, 99));
    f.cw.classList.toggle('short', !nw); f.cb.classList.toggle('short', !nb);
    f.btn.setAttribute('aria-label', '장작 넣기 — ' + f.label.textContent + ', 나무 ' + nw + '개, 나뭇가지 ' + nb + '개');
  }
  function fireNote(text, cls) {
    const f = P.fire;
    if (!f) return;
    setText(f.note, text);
    f.note.className = 'fb-note' + (cls ? ' ' + cls : '');
    f.top.classList.toggle('warned', cls === 'warn'); // 좁은 화면에서는 경고가 남은 시간 글자 자리를 잠깐 차지한다
    f.noteT = 2.4;
  }
  function feedFire() {
    const f = P.fire;
    if (!f) return;
    const id = G.fire.fuelItem();
    const r = G.fire.add(f.o);
    if (r === 'ok') {
      const hrs = Math.round((G.fire.FUEL[id] || 0) / 6) / 10;
      fireNote('+' + hrs + '시간', 'ok');
      P.dirty = false;
      updateFire();
      updateRows();
      bump(f.box);
      refreshHUD();
    } else {
      sfx('error');
      fireNote(r === 'full' ? '장작이 가득해요' : '나무나 나뭇가지가 필요해요', 'warn');
      bump(f.note);
    }
  }

  /* ── 훈제 ── */
  function smokeTarget() {
    if (!G.smoke || !G.state) return null;
    const t = targetOf('smoker');
    if (t) return t;
    // 대상이 정해지지 않았으면 플레이어와 가장 가까운 훈제소
    const p = G.state.player;
    let best = null, bd = Infinity;
    for (const o of (G.state.placed[p.map] || [])) {
      const d = G.FURN[o.id];
      if (!d || d.kind !== 'smoker') continue;
      const dist = p.x == null ? 0 : Math.hypot((o.tx + d.w / 2) * TILE - p.x, (o.ty + d.h / 2) * TILE - p.y);
      if (dist < bd) { bd = dist; best = o; }
    }
    return best;
  }
  const hoursText = (min) => (Math.round(min / 6) / 10) + '시간';
  function leftText(min) {
    if (min >= 60) return '약 ' + Math.round(min / 60) + '시간 남음';
    return '약 ' + Math.max(10, Math.ceil(min / 10) * 10) + '분 남음';
  }
  function renderSmoke(body) {
    const o = smokeTarget();
    if (!o) { body.appendChild(el('p', 'empty', '훈제소 앞에서 열 수 있어요.')); return; }
    const cells = [];
    const grid = el('div', 'sm-slots', { role: 'list', 'aria-label': '훈제 칸' });
    for (let i = 0; i < G.smoke.SLOTS; i++) {
      const img = el('img', 'ic', { width: 32, height: 32, alt: '', draggable: 'false', hidden: true });
      const fill = el('i');
      const bar = el('span', 'pbar sm-bar', fill);
      const name = el('span', 'sm-name'), st = el('span', 'sm-st');
      const cell = el('div', 'sm-slot s-empty', { role: 'listitem' },
        el('span', 'sm-pic', img, el('i', 'sm-done', sprImg('ui_check', 1))),
        el('span', 'sm-tx', name, bar, st));
      cells.push({ cell, img, fill, name, st, key: null, w: null });
      grid.appendChild(cell);
    }
    const note = el('span', 'sm-note', { role: 'status' });
    const take = button('btn sm-take', '모두 꺼내기', () => smokeTake());
    const list = el('div', 'rc-list scroll sm-list');
    const fish = G.SMOKE['@fish'], meat = G.SMOKE.meat_raw;
    const tip = '넣어 두고 다른 일을 해도 돼요.' + (fish && meat ? ' 생선 ' + hoursText(fish.min) + ', 고기 ' + hoursText(meat.min) + '.' : '');
    body.appendChild(el('div', 'craft smoke',
      el('p', 'cook-head', sprImg('ui_smoke', 2), el('span', null, tip)),
      el('div', 'sm-cols',
        el('div', 'sm-left', grid, el('div', 'sm-act', note, take)),
        el('div', 'sm-right', el('h3', 'sec', '가방에서 넣기'), list))));
    P.smoke = { o, cells, note, take, list, rows: [], msg: '', noteT: 0 };
    fillSmoke();
  }
  /* 가방에서 넣을 수 있는 것 목록을 다시 채운다(가방이 바뀔 때) */
  function fillSmoke() {
    const m = P.smoke;
    if (!m) return;
    const a = document.activeElement;
    const hadIdx = m.rows.findIndex((r) => r.btn === a);
    const hadId = hadIdx >= 0 ? m.rows[hadIdx].id : null;
    const st = m.list.scrollTop;
    clear(m.list);
    m.rows = [];
    const cands = G.smoke.candidates();
    if (!cands.length) m.list.appendChild(el('p', 'empty', '훈제할 생선이나 고기가 없어요.'));
    for (const it of cands) {
      const rule = G.smoke.rule(it.id);
      const out = G.ITEMS[rule.out] || { name: rule.out };
      const btn = button('btn rc-btn', '넣기', () => smokePut(it.id), { 'aria-label': it.def.name + ' 넣기 — ' + out.name + ', ' + hoursText(rule.min) });
      const node = el('div', 'rc sm-row', { title: it.def.desc || '' },
        el('span', 'rc-ic', icon(it.id, 2)),
        el('div', 'rc-main',
          el('div', 'rc-name', it.def.name, el('span', 'rc-own', '보유 ' + it.n)),
          el('div', 'rc-cost', el('span', 'ct', icon(rule.out, 1), el('span', 'ct-n', out.name + ' · ' + hoursText(rule.min))))),
        btn);
      // 줄 어디를 눌러도 하나 넣는다
      node.addEventListener('click', () => smokePut(it.id));
      m.rows.push({ id: it.id, node, btn });
      m.list.appendChild(node);
    }
    m.list.scrollTop = st;
    updateSmoke();
    if (hadIdx >= 0 && root.classList.contains('kbd')) {
      const same = m.rows.find((r) => r.id === hadId) || m.rows[Math.min(hadIdx, m.rows.length - 1)];
      keepFocus(same && same.btn);
    } else keepFocus();
  }
  /* 칸·막대·버튼 상태만 제자리에서 고친다(0.25초마다 + 변화가 있을 때) */
  function updateSmoke() {
    const m = P.smoke;
    if (!m) return;
    const sl = G.smoke.slots(m.o);
    let ready = 0;
    m.cells.forEach((c, i) => {
      const d = sl[i];
      const state = !d ? 'empty' : d.left <= 0 ? 'done' : 'on';
      const id = !d ? '' : state === 'done' ? d.out : d.in;
      const key = state + ':' + id;
      if (c.key !== key) {
        c.key = key;
        c.cell.className = 'sm-slot s-' + state;
        c.img.hidden = !id;
        if (id) c.img.src = S.iconURL(id, 2);
        setText(c.name, !d ? '빈 칸' : G.ITEMS[id] ? G.ITEMS[id].name : id);
      }
      let text = '';
      if (state === 'on') {
        const w = (Math.round(U.clamp(1 - d.left / (d.total || 1), 0, 1) * 200) / 2) + '%';
        if (c.w !== w) { c.w = w; c.fill.style.width = w; }
        text = leftText(d.left);
      } else if (state === 'done') { text = '완성'; ready++; }
      setText(c.st, text);
      c.cell.setAttribute('aria-label', (i + 1) + '번 칸: ' + c.name.textContent + (text ? ', ' + text : ''));
    });
    const full = sl.length >= G.smoke.SLOTS;
    m.take.disabled = !ready;
    if (ready) m.take.setAttribute('data-default', ''); else m.take.removeAttribute('data-default');
    for (const r of m.rows) { r.btn.disabled = full; r.node.classList.toggle('can', !full); }
    const text = m.msg || (full ? '칸이 가득 찼어요' : ready ? '다 된 것이 ' + ready + '개 있어요' : sl.length ? sl.length + '칸에서 훈제하는 중이에요' : '비어 있어요. 가방에서 골라 넣어요');
    setText(m.note, text);
    m.note.className = 'sm-note' + (m.msg ? ' hot' : full ? ' warn' : '');
  }
  function smokeMsg(text) { const m = P.smoke; if (m) { m.msg = text; m.noteT = 2.6; } }
  function smokePut(id) {
    const m = P.smoke;
    if (!m) return;
    const n = G.smoke.slots(m.o).length;
    if (!G.smoke.put(m.o, id)) {
      sfx('error');
      smokeMsg(n >= G.smoke.SLOTS ? '칸이 가득 찼어요' : '넣을 수 없어요');
      updateSmoke();
      bump(m.note);
      return;
    }
    m.msg = ''; m.noteT = 0;
    P.dirty = false;
    fillSmoke();
    if (m.cells[n]) bump(m.cells[n].cell);
    refreshHUD();
  }
  function smokeTake() {
    const m = P.smoke;
    if (!m) return;
    const got = {};
    for (const d of G.smoke.slots(m.o)) if (d.left <= 0) got[d.out] = (got[d.out] || 0) + 1;
    if (!G.smoke.take(m.o)) { sfx('error'); return; }
    const names = Object.keys(got).map((k) => (G.ITEMS[k] ? G.ITEMS[k].name : k) + ' ' + got[k] + '개');
    smokeMsg(names.join(', ') + '를 가방에 넣었어요');
    P.dirty = false;
    fillSmoke();
    bump(m.note);
    refreshHUD();
  }

  /* ── 수첩 ── */
  const J_TABS = [['goals', '할 일'], ['dex', '물고기 도감'], ['bottles', '유리병 편지'], ['pet', '길동무']];
  function renderJournal(body) {
    const tabs = el('div', 'subtabs', { role: 'tablist' });
    const page = el('div', 'j-page scroll');
    P.journal = { page, btns: {} };
    for (const [id, name] of J_TABS) {
      const b = button('subtab' + (id === P.journalTab ? ' on' : ''), name, () => {
        if (P.journalTab === id) return;
        P.journalTab = id; sfx('ui');
        for (const k in P.journal.btns) { P.journal.btns[k].classList.toggle('on', k === id); P.journal.btns[k].setAttribute('aria-selected', k === id ? 'true' : 'false'); }
        page.scrollTop = 0;
        fillJournal();
      }, { role: 'tab', 'aria-selected': id === P.journalTab ? 'true' : 'false' });
      P.journal.btns[id] = b;
      tabs.appendChild(b);
    }
    body.appendChild(el('div', 'journal', tabs, page));
    fillJournal();
  }
  function fillJournal() {
    if (!P.journal) return;
    const page = P.journal.page;
    const st = page.scrollTop;
    clear(page);
    page.className = 'j-page scroll j-' + P.journalTab;
    if (P.journalTab === 'goals') fillGoals(page);
    else if (P.journalTab === 'dex') fillDex(page);
    else if (P.journalTab === 'bottles') fillBottles(page);
    else fillPet(page);
    page.scrollTop = st;
  }
  function progBar(cur, max) {
    const bar = el('span', 'pbar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': Math.floor(cur) });
    const fill = el('i');
    fill.style.width = Math.round((cur / max) * 100) + '%';
    bar.appendChild(fill);
    return bar;
  }
  function rewardChips(q) {
    if (!q.reward) return null;
    const box = el('span', 'g-rw', el('span', 'qd-rl', '선물'));
    for (const k in q.reward) box.appendChild(el('span', 'ct', icon(k, 1), el('span', 'ct-n', (G.ITEMS[k] ? G.ITEMS[k].name : k) + ' ' + q.reward[k])));
    return box;
  }
  function fillGoals(page) {
    const done = G.QUESTS.filter((q) => G.state.quests[q.id]);
    const act = G.quests.active(3);
    const left = G.QUESTS.length - done.length - act.length;
    page.appendChild(el('h3', 'sec', '지금 할 일'));
    if (!act.length) page.appendChild(el('p', 'empty', '수첩을 끝까지 채웠어요. 이제 섬은 온전히 우리 것이에요.'));
    for (const q of act) {
      const pr = G.quests.progress(q);
      page.appendChild(el('div', 'goal',
        el('div', 'g-top', el('span', 'g-title', q.title), el('span', 'g-num', Math.floor(pr.cur) + '/' + pr.max)),
        el('p', 'g-desc', q.desc),
        el('div', 'g-bot', progBar(pr.cur, pr.max), rewardChips(q))));
    }
    if (left > 0) page.appendChild(el('p', 'g-more', '뒤쪽에 ' + left + '장이 더 남아 있어요.'));
    if (done.length) {
      page.appendChild(el('h3', 'sec', '다 한 일 · ' + done.length));
      const box = el('div', 'done-list');
      for (const q of done.slice().reverse()) box.appendChild(el('span', 'done', sprImg('ui_check', 1), q.title));
      page.appendChild(box);
    }
  }
  /* 유리병 편지(설계도) 4칸: 찾은 것은 이름·설명, 못 찾은 것은 물음표 */
  function fillBottles(page) {
    const all = G.BLUEPRINTS || [];
    if (!all.length) { page.appendChild(el('p', 'empty', '아직 적어 둔 편지가 없어요.')); return; }
    const have = (G.state && G.state.blueprints) || {};
    const got = all.filter((b) => have[b.id]).length;
    page.appendChild(el('h3', 'sec', '유리병 편지 · ' + got + '/' + all.length));
    const grid = el('div', 'bottles');
    const pic = S.has('bottle') ? 'bottle' : 'ui_note';
    for (const b of all) {
      if (have[b.id]) {
        const un = el('span', 'bt-un');
        for (const id of (b.unlocks || [])) un.appendChild(el('span', 'ct', icon(id, 1), el('span', 'ct-n', G.ITEMS[id] ? G.ITEMS[id].name : id)));
        grid.appendChild(el('div', 'bottle got',
          el('span', 'bt-pic', sprImg(pic, 2)),
          el('span', 'bt-tx', el('span', 'bt-name', b.name), el('span', 'bt-desc', b.desc || ''), un.firstChild ? un : null)));
      } else {
        grid.appendChild(el('div', 'bottle', { 'aria-label': '아직 못 찾은 편지' },
          el('span', 'bt-pic', el('b', 'bt-q', '?')),
          el('span', 'bt-tx', el('span', 'bt-desc', '섬 끝자락 어딘가에…'))));
      }
    }
    page.appendChild(grid);
    page.appendChild(el('p', 'pet-tip', got < all.length
      ? '섬 끝자락에 떠밀려 온 유리병을 주우면, 안에 든 편지에서 새로 만드는 법을 배워요.'
      : '유리병 편지를 모두 찾았어요. 배운 것은 제작에서 만들 수 있어요.'));
  }
  const FISH_TIME = { any: '하루 종일', day: '낮', night: '밤' };
  function fillDex(page) {
    const dex = G.state.fishdex || {};
    const ids = Object.keys(G.FISH);
    const got = ids.filter((id) => dex[id]).length;
    page.appendChild(el('h3', 'sec', '물고기 도감 · ' + got + '/' + ids.length));
    const grid = el('div', 'dex');
    for (const id of ids) {
      const f = G.FISH[id], d = dex[id];
      const where = (f.where === 'sea' ? '바다' : '연못') + ' · ' + FISH_TIME[f.time];
      grid.appendChild(el('div', 'fish' + (d ? ' got' : ''),
        el('span', 'fish-pic', icon(id, 3)),
        el('span', 'fish-name', d ? f.name : '???'),
        el('span', 'fish-where', where),
        el('span', 'fish-rec', d ? d.n + '마리 · 최고 ' + Math.round(d.best) + 'cm' : (f.rain ? '비 오는 날을 좋아해요' : '아직 못 만났어요'))));
    }
    page.appendChild(grid);
  }
  function fillPet(page) {
    const pet = G.state.pet, info = PETS[pet.kind] || PETS.dog;
    const lv = G.petLevel();
    const steps = [20, 50, 100];
    const next = steps[lv];
    const prev = lv ? steps[lv - 1] : 0;
    const hearts = el('span', 'hearts');
    for (let i = 0; i < 3; i++) hearts.appendChild(sprImg(i < lv ? 'ui_heart' : 'ui_heart_off', 2));
    const likes = Object.keys(G.ITEMS).filter((k) => G.ITEMS[k].pet && G.ITEMS[k].cat !== 'fish').sort((a, b) => G.ITEMS[b].pet - G.ITEMS[a].pet).slice(0, 4);
    const likeBox = el('div', 'pet-likes');
    for (const k of likes) likeBox.appendChild(el('span', 'ct', icon(k, 1), el('span', 'ct-n', G.ITEMS[k].name)));
    likeBox.appendChild(el('span', 'ct', icon('fish_any', 1), el('span', 'ct-n', '물고기')));
    const pv = pet.kind + (pet.variant | 0);
    page.appendChild(el('div', 'petcard',
      el('span', 'pick-stage pet-stage', sprCanvas(pv + '_happy', narrow() ? 5 : 6, { fps: 4 })),
      el('div', 'pet-info',
        el('div', 'pet-n', pet.name, el('span', 'pet-kind', info.name + ' · ' + info.vars[pet.variant | 0])),
        el('div', 'pet-lv', hearts, el('span', null, G.PET_LEVEL_NAMES[lv])),
        next ? el('div', 'pet-prog', progBar(pet.affection - prev, next - prev), el('span', 'pet-next', '다음 단계까지 ' + Math.max(0, Math.ceil(next - pet.affection)))) : el('p', 'pet-max', '세상에서 가장 가까운 사이예요.'),
        el('p', 'pet-today', '오늘 쓰다듬은 횟수 ' + Math.min(5, pet.pettedToday | 0) + '/5'))));
    page.appendChild(el('h3', 'sec', '좋아하는 것'));
    page.appendChild(likeBox);
    page.appendChild(el('p', 'pet-tip', '곁에 다가가 쓰다듬거나, 가방에서 좋아하는 것을 건네면 더 친해져요. 친해질수록 선물을 자주 물어 와요.'));
  }

  /* ── 설정 ── */
  function slider(label, key) {
    const st = G.state.settings || (G.state.settings = { sfx: 0.8, music: 0.6 });
    const val = el('span', 'sl-val', Math.round(st[key] * 10));
    const inp = el('input', 'sl', { type: 'range', min: 0, max: 10, step: 1, value: Math.round(st[key] * 10), 'aria-label': label });
    const apply = () => {
      st[key] = U.clamp(+inp.value / 10, 0, 1);
      setText(val, inp.value);
      inp.style.setProperty('--v', (+inp.value * 10) + '%');
      try { if (G.audio && G.audio.setVolume) G.audio.setVolume(st.sfx, st.music); } catch (e) { /* 무시 */ }
    };
    inp.style.setProperty('--v', (+inp.value * 10) + '%');
    inp.addEventListener('input', apply);
    inp.addEventListener('change', () => { apply(); if (key === 'sfx') sfx('ui'); });
    // 위·아래 방향키는 값을 바꾸지 않고 다음 칸으로 넘어간다(조절은 좌·우)
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      moveFocus(E.panel && E.panel.contains(inp) ? E.panel : E.title, 0, e.key === 'ArrowDown' ? 1 : -1);
    });
    return el('label', 'set-row', el('span', 'set-l', label), inp, val);
  }
  /* 평화 모드(늑대 없음) 켜고 끄기 — 줄 전체가 버튼 */
  function peaceToggle() {
    const st = G.state.settings || (G.state.settings = { sfx: 0.8, music: 0.6, peace: false });
    const state = el('span', 'tg-st');
    const b = button('set-row set-toggle', [
      el('span', 'tg-tx', el('span', 'tg-l', '평화 모드'), el('span', 'tg-d', '밤 숲에 늑대가 나오지 않아요')),
      el('i', 'tg-sw', el('i')), state,
    ], () => {
      st.peace = !st.peace;
      sync();
      sfx('ui');
      saveSettings(); // 음량처럼 이 기기에 기억
    }, { role: 'switch', 'aria-label': '평화 모드 — 밤 숲에 늑대가 나오지 않아요' });
    const sync = () => {
      b.classList.toggle('on', !!st.peace);
      b.setAttribute('aria-checked', st.peace ? 'true' : 'false');
      setText(state, st.peace ? '켜짐' : '꺼짐');
    };
    sync();
    return b;
  }
  function renderSettings(body) {
    const keys = el('div', 'keys');
    const kr = (ks, text) => keys.appendChild(el('div', 'key-row', el('span', 'key-k', ks.map((k) => el('kbd', null, k))), el('span', 'key-t', text)));
    if (touch) {
      kr(['왼쪽 아래'], '누른 채 끌면 그쪽으로 걸어요');
      kr(['A'], '줍기 · 베기 · 낚시 · 쓰다듬기');
      kr(['B'], '활 쏘기 (활이 있을 때)');
      kr(['꾸미기'], '가구를 고르고 놓을 칸을 톡 눌러요');
    } else {
      kr(['방향키', 'WASD'], '이동');
      kr(['Space', 'E'], '줍기 · 베기 · 낚시 · 쓰다듬기');
      kr(['F'], '활 쏘기 (활이 있을 때)');
      kr(['I'], '가방');
      kr(['C'], '제작');
      kr(['B'], '꾸미기');
      kr(['J'], '수첩');
      kr(['Esc'], '닫기 · 설정');
    }
    const tips = el('ul', 'set-tips',
      el('li', null, '불은 장작이 떨어지면 꺼져요. 불 앞에서 나무나 나뭇가지를 넣어 주세요.'),
      el('li', null, '덫은 캠프에서 멀찍이 놓고, 다음 날 아침에 살펴봐요.'));
    const saved = el('span', 'save-note');
    const page = el('div', 'settings scroll',
      el('section', 'set-sec',
        el('h3', 'sec', '소리'),
        slider('효과음', 'sfx'), slider('음악', 'music')),
      el('section', 'set-sec',
        el('h3', 'sec', '놀이 방식'), peaceToggle()),
      el('section', 'set-sec set-keys',
        el('h3', 'sec', '조작법'), keys, tips),
      el('section', 'set-sec',
        el('h3', 'sec', '캠프 기록'),
        el('div', 'set-btns',
          button('btn', '저장하기', () => {
            const ok = G.save();
            sfx(ok ? 'ui' : 'error');
            setText(saved, ok ? '저장했어요.' : '이 브라우저에서는 저장이 유지되지 않아요. 창을 닫으면 사라져요.');
          }),
          button('btn ghost', '타이틀로', () => {
            askConfirm({ text: '지금까지의 캠프를 저장하고\n타이틀로 돌아갈까요?', yes: '돌아가기', no: '계속하기', onYes: () => { G.save(); hidePanel(); goTitle(); } });
          }),
          button('btn danger', '처음부터 다시', () => {
            askConfirm({ text: '이 섬에서의 기록을 모두 지우고\n처음부터 다시 시작할까요?', yes: '지우고 다시', no: '그만두기', danger: true, onYes: () => { G.clearSave(); hidePanel(); goTitle(); } });
          })),
        saved));
    body.appendChild(page);
  }
  function goTitle() {
    exitBuild(true);
    if (G.toTitle) G.toTitle();
    else { G.mode = 'title'; G.bus.emit('mode', { mode: 'title', prev: 'play' }); }
  }

  /* ═════════ 확인 대화상자 ═════════ */
  let cf = null;
  function askConfirm(o) {
    if (!inited || !o) return;
    if (cf) closeConfirm(false, true);
    cf = { o, t: 0, setMode: false };
    if (G.mode === 'build') exitBuild(true);
    if (G.mode === 'play') { cf.setMode = true; G.input.clear(); resetStick(); G.setMode('panel'); }
    const box = E.cfBox;
    clear(box);
    const text = el('p', 'cf-text');
    String(o.text || '').split('\n').forEach((line, i) => { if (i) text.appendChild(el('br')); text.appendChild(document.createTextNode(line)); });
    const yes = button('btn cf-yes' + (o.danger ? ' danger' : ''), o.yes || '네', () => closeConfirm(true));
    const no = button('btn ghost cf-no', o.no || '아니요', () => closeConfirm(false));
    box.appendChild(text);
    box.appendChild(el('div', 'cf-btns', no, yes));
    E.confirm.hidden = false;
    sfx('open');
    (o.danger ? no : yes).focus({ preventScroll: true });
  }
  function closeConfirm(yes, silent) {
    if (!cf) return;
    const c = cf;
    cf = null;
    E.confirm.hidden = true;
    if (c.setMode && G.mode === 'panel') G.setMode('play');
    if (silent) return;
    sfx(yes ? 'ui' : 'close');
    const fn = yes ? c.o.onYes : c.o.onNo;
    if (typeof fn === 'function') { try { fn(); } catch (e) { console.error('[ui:confirm]', e); } }
  }

  /* ═════════ 화면 전환 페이드 ═════════ */
  const fd = { on: false, phase: 0, t: 0, text: '', mid: null, hold: 0.8 };
  const FADE_IN = 0.4, FADE_OUT = 0.4;
  function runMid(fn) { if (typeof fn === 'function') { try { fn(); } catch (e) { console.error('[ui:fade]', e); } } }
  ui.fade = function (text, midFn) {
    if (!inited) { runMid(midFn); return; }
    if (fd.on) {
      // 이미 전환 중이면 이어 붙이지 않고 바로 실행한다
      runMid(midFn);
      if (text) { fd.text = text; if (fd.phase >= 2) setText(E.fadeT, text); }
      return;
    }
    if (cf) closeConfirm(false, true);
    if (P.name) hidePanel();
    if (G.mode === 'build') exitBuild(true);
    fd.on = true; fd.phase = 1; fd.t = 0; fd.text = text || ''; fd.mid = midFn;
    fd.hold = text ? 0.8 : 0.2;
    G.input.clear();
    resetStick();
    G.setMode('cut');
    setText(E.fadeT, '');
    E.fadeT.classList.remove('show');
    E.fade.style.opacity = '0';
    E.fade.hidden = false;
  };
  function tickFade(dt) {
    if (!fd.on) return;
    fd.t += dt;
    const step = (v) => String(Math.round(U.clamp(v, 0, 1) * 8) / 8); // 8단계로 뚝뚝 끊기게
    if (fd.phase === 1) {
      E.fade.style.opacity = step(fd.t / FADE_IN);
      if (fd.t >= FADE_IN) {
        E.fade.style.opacity = '1';
        const mid = fd.mid; fd.mid = null;
        runMid(mid);
        setText(E.fadeT, fd.text);
        E.fadeT.classList.add('show');
        fd.phase = 2; fd.t = 0;
      }
    } else if (fd.phase === 2) {
      if (fd.t >= fd.hold) { fd.phase = 3; fd.t = 0; E.fadeT.classList.remove('show'); }
    } else {
      E.fade.style.opacity = step(1 - fd.t / FADE_OUT);
      if (fd.t >= FADE_OUT) {
        fd.on = false; fd.phase = 0;
        E.fade.hidden = true;
        if (G.mode === 'cut') G.setMode('play');
        refreshHUD();
      }
    }
  }

  /* ═════════ 꾸미기 모드 ═════════ */
  const B = { sel: null, ptr: null, usePtr: false, tgt: null, ok: false, pick: null, dirty: false, shake: 0, info: '', note: '', noteT: 0, lock: 0, insetT: 0 };

  function furnAllowed(id) {
    const d = G.FURN[id];
    if (!d) return false;
    return d.where === 'both' || (d.where === 'in') === (mapId() === 'home');
  }
  /* 꾸미기 줄이 화면을 가리는 높이를 월드 카메라에 알려 준다(G.view.inset, 버퍼 px) */
  function syncInset() {
    const V = G.view;
    if (!V) return;
    const ins = V.inset || (V.inset = { top: 0, bottom: 0 });
    let top = 0, bottom = 0, bb = 0;
    if (G.mode === 'build' && E.build && !E.build.hidden) {
      const r = E.build.getBoundingClientRect();
      const k = V.scale || 1, edge = 4; // 픽셀 테두리가 바깥으로 나온 만큼
      if (r.height > 0) {
        if (r.top + r.height / 2 < window.innerHeight / 2) { top = Math.ceil((r.bottom + edge) / k); bb = Math.round(r.bottom); }
        else bottom = Math.ceil((window.innerHeight - r.top + edge) / k);
      }
    }
    if (ins.top !== top) ins.top = top;
    if (ins.bottom !== bottom) ins.bottom = bottom;
    // 꾸미기 줄이 위에 있을 때 그 아래로 알림을 내린다(css 의 --build-b)
    if (hc.buildB !== bb && root) { hc.buildB = bb; if (bb) root.style.setProperty('--build-b', bb + 'px'); else root.style.removeProperty('--build-b'); }
  }
  function enterBuild(sel) {
    if (!inited || fd.on || cf) return;
    if (P.name) closePanel();
    if (G.mode !== 'play' && G.mode !== 'build') return;
    B.sel = sel && G.inv.has(sel) && furnAllowed(sel) ? sel : null;
    if (!B.sel) {
      // 놓을 수 있는 가구가 한 종류뿐이면 바로 집어 든다
      const ids = G.inv.list().filter((it) => it.def.furn && G.FURN[it.id] && furnAllowed(it.id)).map((it) => it.id);
      if (ids.length === 1) B.sel = ids[0];
    }
    B.usePtr = false; B.pick = null; B.tgt = null; B.note = ''; B.info = null; B.lock = 0;
    G.setMode('build');
    E.build.hidden = false;
    fillTray();
    syncInset();
    sfx('open');
  }
  function exitBuild(silent) {
    if (E.build) E.build.hidden = true;
    B.sel = null; B.tgt = null; B.pick = null;
    if (G.mode === 'build') {
      G.setMode('play');
      if (!silent) sfx('close');
    }
    syncInset();
  }
  function fillTray() {
    if (!E.tray) return;
    B.dirty = false;
    const list = G.inv.list().filter((it) => it.def.furn && G.FURN[it.id]);
    if (B.sel && !G.inv.has(B.sel)) B.sel = null;
    clear(E.tray);
    if (!list.length) {
      E.tray.appendChild(el('p', 'tray-empty', '놓을 가구가 없어요. 제작에서 만들어 봐요.'));
      return;
    }
    // 지금 있는 곳에 놓을 수 있는 것부터
    list.sort((a, b) => (furnAllowed(b.id) ? 1 : 0) - (furnAllowed(a.id) ? 1 : 0));
    for (const it of list) {
      const ok = furnAllowed(it.id);
      const b = button('slot tr' + (it.id === B.sel ? ' on' : '') + (ok ? '' : ' off'), [icon(it.id, 2), el('span', 'cnt', it.n)], () => {
        if (!ok) { sfx('error'); setNote(G.FURN[it.id].where === 'in' ? '집 안에서 놓을 수 있어요' : '밖에서 놓을 수 있어요'); return; }
        B.sel = B.sel === it.id ? null : it.id;
        sfx('ui');
        for (const s of E.tray.children) s.classList.toggle('on', s._id === B.sel);
      }, { title: it.def.name, 'aria-label': it.def.name + ' ' + it.n + '개', 'aria-pressed': it.id === B.sel ? 'true' : 'false' });
      b._id = it.id;
      E.tray.appendChild(b);
    }
  }
  function setNote(text) { B.note = text; B.noteT = 1.6; }
  function cycleSel(dir) {
    const ids = G.inv.list().filter((it) => it.def.furn && furnAllowed(it.id)).map((it) => it.id);
    if (!ids.length) return;
    const i = ids.indexOf(B.sel);
    const n = i + dir;
    B.sel = n >= ids.length || n < -1 ? null : n === -1 ? ids[ids.length - 1] : ids[n];
    if (i === -1 && dir < 0) B.sel = ids[ids.length - 1];
    sfx('ui');
    for (const s of E.tray.children) {
      const on = s._id === B.sel;
      s.classList.toggle('on', on);
      if (on && s.scrollIntoView) s.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function facing() {
    const p = G.state.player;
    if (G.world && G.world.facingTile) {
      try { const f = G.world.facingTile(p.x, p.y, p.dir); if (f) return f; } catch (e) { /* 아래 대체 계산 */ }
    }
    const tx = Math.floor(p.x / TILE), ty = Math.floor((p.y - 1) / TILE);
    const d = p.dir;
    return { tx: tx + (d === 'left' ? -1 : d === 'right' ? 1 : 0), ty: ty + (d === 'up' ? -1 : d === 'down' ? 1 : 0) };
  }
  function computeTarget() {
    const s = G.state;
    if (!s || s.player.x == null) { B.tgt = null; return; }
    const d = B.sel ? G.FURN[B.sel] : null;
    const w = d ? d.w : 1, h = d ? d.h : 1;
    let tx, ty;
    if (B.usePtr && B.ptr) {
      tx = Math.floor(B.ptr.x / TILE - (w - 1) / 2);
      ty = Math.floor(B.ptr.y / TILE - (h - 1) / 2);
      if (d && d.kind === 'wall' && mapId() === 'home' && ty < 1) ty = 1;
    } else {
      const f = facing();
      const dir = s.player.dir;
      tx = f.tx; ty = f.ty;
      if (dir === 'up') { ty -= h - 1; tx -= (w - 1) >> 1; }
      else if (dir === 'left') { tx -= w - 1; }
      else if (dir !== 'right') { tx -= (w - 1) >> 1; }
    }
    B.tgt = { tx, ty };
    B.ok = false; B.pick = null;
    const W = G.world;
    if (d) {
      try { B.ok = !!(W && W.canPlace && W.canPlace(B.sel, tx, ty)); } catch (e) { B.ok = false; }
    } else if (W && W.placedAt) {
      try { B.pick = W.placedAt(tx, ty) || null; } catch (e) { B.pick = null; }
    }
  }
  function buildAct() {
    computeTarget();
    const W = G.world;
    if (!B.tgt || !W) { sfx('error'); return; }
    if (B.sel) {
      let o = null;
      if (B.ok && W.place) { try { o = W.place(B.sel, B.tgt.tx, B.tgt.ty); } catch (e) { console.error('[ui] place', e); } }
      if (o) {
        G.inv.remove(B.sel, 1);
        sfx('place');
        B.lock = 0.4; // 연달아 누른 두 번째 입력이 방금 놓은 가구를 거두지 않게
        if (!G.inv.has(B.sel)) B.sel = null;
        fillTray();
        refreshHUD();
      } else {
        sfx('error');
        B.shake = 0.25;
        setNote('여기엔 놓을 수 없어요');
      }
    } else if (B.pick) {
      if (B.lock > 0) return;
      const o = B.pick;
      let ok = false;
      try { ok = !!(W.unplace && W.unplace(o)); } catch (e) { console.error('[ui] unplace', e); }
      if (ok) {
        G.inv.add(o.id, 1, true);
        sfx('pickup');
        setNote((G.FURN[o.id] ? G.FURN[o.id].name : '가구') + josa(G.FURN[o.id] ? G.FURN[o.id].name : '가구', '을', '를') + ' 거뒀어요');
        fillTray();
        refreshHUD();
      } else sfx('error');
    }
  }
  function tickBuild(dt) {
    const a = G.input.axis();
    if (a.x || a.y) B.usePtr = false; // 걸으면 다시 앞 칸 기준
    if (B.shake > 0) B.shake -= dt;
    if (B.lock > 0) B.lock -= dt;
    B.insetT -= dt;
    if (B.insetT <= 0) { B.insetT = 0.5; syncInset(); }
    if (B.noteT > 0) { B.noteT -= dt; if (B.noteT <= 0) B.note = ''; }
    if (B.dirty) fillTray();
    computeTarget();
    // 안내 줄
    let text, cls = '';
    const d = B.sel ? G.FURN[B.sel] : null;
    if (B.note) { text = B.note; cls = 'warn'; }
    else if (d) { text = d.name + ' · ' + (B.ok ? '놓을 수 있어요' : '여기엔 놓을 수 없어요'); cls = B.ok ? 'ok' : 'bad'; }
    else if (B.pick && G.FURN[B.pick.id]) { text = G.FURN[B.pick.id].name + ' · 거둘 수 있어요'; cls = 'ok'; }
    else text = touch ? '가구를 고르고 놓을 칸을 톡 눌러요. 놓인 가구를 누르면 거둬요.' : '가구를 고르고 놓을 칸을 가리켜요. 놓인 가구는 거둘 수 있어요.';
    const key = cls + '|' + text;
    if (B.info !== key) { B.info = key; E.buildInfo.className = 'b-info ' + cls; setText(E.buildInfo, text); }
    // 설명 줄: 고른 가구가 바뀔 때만 다시 쓴다(줄 높이가 바뀌므로 카메라 여백도 다시 잰다)
    const desc = (d && d.desc) || '';
    if (B.desc !== desc) { B.desc = desc; setText(E.buildDesc, desc); E.buildDesc.hidden = !desc; syncInset(); }
    setText(E.buildCozy, cozy());
  }
  /* 월드 좌표에 유령 가구와 칸 테두리를 그린다(월드가 y정렬 목록에 넣어 줌) */
  function cellFrame(ctx, x, y, w, h, col, fill) {
    const pulse = Math.floor(clock * 3) % 2;
    const pa = ctx.globalAlpha;
    if (fill) {
      // 칸을 밝게 띄우고 색을 살짝 입힌다(풀밭 위의 초록도 보이게)
      ctx.globalAlpha = pa * 0.22; ctx.fillStyle = G.PAL.white; ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = pa * 0.3; ctx.fillStyle = col; ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = pa;
    }
    // 네 귀퉁이 꺾쇠: 어두운 외곽선 위에 두 줄 굵기의 색
    const n = 6, o = -2 - pulse;
    const corners = (c, g) => {
      ctx.fillStyle = c;
      const x0 = x + o - g, y0 = y + o - g, x1 = x + w - o + g, y1 = y + h - o + g, t = 2 + g * 2, l = n + g * 2;
      ctx.fillRect(x0, y0, l, t); ctx.fillRect(x0, y0, t, l);
      ctx.fillRect(x1 - l, y0, l, t); ctx.fillRect(x1 - t, y0, t, l);
      ctx.fillRect(x0, y1 - t, l, t); ctx.fillRect(x0, y1 - l, t, l);
      ctx.fillRect(x1 - l, y1 - t, l, t); ctx.fillRect(x1 - t, y1 - l, t, l);
    };
    corners(G.PAL.outline, 1);
    corners(col, 0);
  }
  ui.draw = function (push) {
    if (!inited || G.mode !== 'build' || !B.tgt || typeof push !== 'function') return;
    const t = B.tgt;
    const d = B.sel ? G.FURN[B.sel] : null;
    if (d) {
      const sx = B.shake > 0 ? (Math.floor(B.shake * 40) % 2 ? 1 : -1) : 0;
      const ok = B.ok, id = B.sel;
      push(1e6, (ctx) => {
        cellFrame(ctx, t.tx * TILE, t.ty * TILE, d.w * TILE, d.h * TILE, ok ? G.PAL.lgreen : G.PAL.red, true);
        S.draw(ctx, 'f_' + id, t.tx * TILE + sx, (t.ty + d.h) * TILE, 0, false, 0.6);
      });
    } else if (B.pick && G.FURN[B.pick.id]) {
      const o = B.pick, fdn = G.FURN[o.id];
      push(1e6, (ctx) => cellFrame(ctx, o.tx * TILE, o.ty * TILE, fdn.w * TILE, fdn.h * TILE, G.PAL.yellow, true));
    } else {
      push(1e6, (ctx) => cellFrame(ctx, t.tx * TILE, t.ty * TILE, TILE, TILE, G.PAL.cream, false));
    }
  };
  /* 화면 좌표 덧그림: 글자는 전부 DOM 이라 캔버스에는 그릴 것이 없다 */
  ui.renderOverlay = function () {};

  /* ═════════ 터치 조작 ═════════ */
  const stick = { id: null, ox: 0, oy: 0 };
  const STICK_R = 44;
  function resetStick() {
    stick.id = null;
    if (E.stickBase) { E.stickBase.classList.remove('live'); E.stickBase.style.transform = ''; E.stickKnob.style.transform = ''; }
    G.input.setStick(0, 0);
    G.input.release('act');
    G.input.release('tool');
  }
  function buildTouch() {
    E.stickKnob = el('i', 'stick-knob');
    E.stickBase = el('div', 'stick-base', E.stickKnob);
    const zone = el('div', 'stick-zone', { 'aria-hidden': 'true' }, E.stickBase);
    const move = (e) => {
      let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > STICK_R) { dx = (dx / l) * STICK_R; dy = (dy / l) * STICK_R; }
      E.stickKnob.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
      const nx = dx / STICK_R, ny = dy / STICK_R;
      if (Math.hypot(nx, ny) < 0.2) G.input.setStick(0, 0); else G.input.setStick(nx, ny);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (stick.id != null) return;
      e.preventDefault();
      stick.id = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      // 누른 자리가 조이스틱 중심이 된다
      const r = E.stickBase.getBoundingClientRect();
      const zr = zone.getBoundingClientRect();
      const half = r.width / 2;
      const cx = U.clamp(e.clientX, zr.left + half + 4, zr.right - half - 4);
      const cy = U.clamp(e.clientY, zr.top + half + 4, zr.bottom - half - 4);
      const bx = parseFloat(E.stickBase.dataset.bx || '0'), by = parseFloat(E.stickBase.dataset.by || '0');
      const nbx = bx + (cx - (r.left + half)), nby = by + (cy - (r.top + half));
      E.stickBase.dataset.bx = nbx; E.stickBase.dataset.by = nby;
      E.stickBase.style.transform = 'translate(' + Math.round(nbx) + 'px,' + Math.round(nby) + 'px)';
      E.stickBase.classList.add('live');
      stick.ox = cx; stick.oy = cy;
      move(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) { e.preventDefault(); move(e); } });
    const end = (e) => {
      if (e.pointerId !== stick.id) return;
      stick.id = null;
      E.stickBase.dataset.bx = 0; E.stickBase.dataset.by = 0;
      E.stickBase.style.transform = '';
      E.stickBase.classList.remove('live');
      E.stickKnob.style.transform = '';
      G.input.setStick(0, 0);
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);

    const tb = (cls, label, action, aria) => {
      const b = el('button', 'tb ' + cls, { type: 'button', 'aria-label': aria }, el('span', null, label));
      const down = (e) => { e.preventDefault(); b.classList.add('down'); G.input.press(action); };
      const up = () => { b.classList.remove('down'); G.input.release(action); };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      return b;
    };
    E.tbA = tb('tb-a', 'A', 'act', '행동');
    E.tbB = tb('tb-b', 'B', 'tool', '활 쏘기');
    E.tbB.hidden = true;
    E.touch = el('div', 'touch', zone, el('div', 'tbs', E.tbB, E.tbA));
    root.appendChild(E.touch);
  }
  function setTouch(on) {
    if (touch === on) return;
    touch = on;
    if (root) root.classList.toggle('is-touch', on);
    syncInset();
  }

  /* 캔버스 가리키기(꾸미기 모드) */
  function bindPointer() {
    const cv = (G.view && G.view.screen) || document.getElementById('game');
    if (!cv) return;
    const setPtr = (e) => { B.ptr = G.view.toWorld(e.clientX, e.clientY); B.usePtr = true; };
    cv.addEventListener('pointermove', (e) => {
      if (G.mode !== 'build' || e.pointerType === 'touch') return;
      setPtr(e);
    });
    cv.addEventListener('pointerdown', (e) => {
      if (G.mode !== 'build' || !inited) return;
      if (e.button != null && e.button > 0) return;
      e.preventDefault();
      setPtr(e);
      buildAct();
    });
    window.addEventListener('touchstart', () => setTouch(true), { passive: true });
    window.addEventListener('pointerdown', (e) => {
      if (root) root.classList.remove('kbd');
      if (e.pointerType === 'touch') setTouch(true);
    }, { passive: true });
    root.addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
    // 입력칸에 포커스가 있으면 core 가 키를 무시하므로 Esc 는 여기서 직접 받는다
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if (e.key === 'Escape' && t && t.tagName === 'INPUT' && t.type === 'range') {
        t.blur();
        if (cf) closeConfirm(false); else if (P.name) closePanel();
        else if (G.mode === 'title' && T.step === 'opts') titleStep('home');
      }
    });
  }

  /* ═════════ 키보드: 단축키 + 방향키 포커스 이동 ═════════ */
  const NV = { px: 0, py: 0, rep: 0 };
  function focusables(layer) {
    return Array.from(layer.querySelectorAll('button, input')).filter((e) => !e.disabled && e.getClientRects().length);
  }
  function focusFirst(layer) {
    const list = focusables(layer);
    const d = layer.querySelector('[data-default]') || layer.querySelector('.slot.on') || layer.querySelector('.rc.can .btn') || layer.querySelector('.subtab.on') || layer.querySelector('.p-tab.on') || list[0];
    if (d && !d.disabled) d.focus();
  }
  function moveFocus(layer, dx, dy) {
    root.classList.add('kbd');
    const list = focusables(layer);
    if (!list.length) return;
    const cur = document.activeElement;
    if (!cur || cur === document.body || !layer.contains(cur)) { focusFirst(layer); return; }
    const r = cur.getBoundingClientRect();
    let best = null, bs = Infinity;
    for (const e of list) {
      if (e === cur) continue;
      const q = e.getBoundingClientRect();
      let along, across;
      if (dx) {
        along = dx > 0 ? q.left - r.right : r.left - q.right;
        across = Math.max(0, Math.max(q.top - r.bottom, r.top - q.bottom));
        if ((dx > 0 ? q.left + q.width / 2 <= r.left + r.width / 2 : q.left + q.width / 2 >= r.left + r.width / 2)) continue;
      } else {
        along = dy > 0 ? q.top - r.bottom : r.top - q.bottom;
        across = Math.max(0, Math.max(q.left - r.right, r.left - q.right));
        if ((dy > 0 ? q.top + q.height / 2 <= r.top + r.height / 2 : q.top + q.height / 2 >= r.top + r.height / 2)) continue;
      }
      // 같은 줄(겹치는 것)을 우선, 그다음 가까운 것. 겹치는 것끼리는 중심이 가까운 쪽
      const center = dx ? Math.abs((q.top + q.height / 2) - (r.top + r.height / 2)) : Math.abs((q.left + q.width / 2) - (r.left + r.width / 2));
      const score = Math.max(0, along) + across * 4 + center * 0.3;
      if (score < bs) { bs = score; best = e; }
    }
    if (best) {
      best.focus();
      if (best.scrollIntoView) best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function nav(layer, dt) {
    const a = G.input.axis();
    let x = a.x > 0.5 ? 1 : a.x < -0.5 ? -1 : 0;
    const y = a.y > 0.5 ? 1 : a.y < -0.5 ? -1 : 0;
    if (y) x = 0;
    if (!x && !y) { NV.px = NV.py = 0; return; }
    let fire = false;
    if (x !== NV.px || y !== NV.py) { fire = true; NV.rep = 0.36; }
    else { NV.rep -= dt; if (NV.rep <= 0) { fire = true; NV.rep = 0.12; } }
    NV.px = x; NV.py = y;
    if (fire) moveFocus(layer, x, y);
  }
  function activate(layer, defSel) {
    const a = document.activeElement;
    if (a && a !== document.body && layer.contains(a) && !a.disabled) {
      if (a.tagName === 'INPUT') return;
      root.classList.add('kbd');
      if (typeof a._act === 'function') a._act(); else a.click();
      return;
    }
    const d = defSel && layer.querySelector(defSel);
    if (d && !d.disabled) { root.classList.add('kbd'); d.focus(); d.click(); }
  }

  function handleInput(dt) {
    const I = G.input;
    if (fd.on) return;
    if (cf) {
      cf.t += dt;
      nav(E.confirm, dt);
      if (cf.t > 0.25) {
        if (I.hit('cancel')) { I.consume('cancel'); closeConfirm(false); }
        else if (I.hit('act')) { I.consume('act'); activate(E.confirm, cf.o.danger ? '.cf-no' : '.cf-yes'); }
      }
      return;
    }
    const mode = G.mode;
    if (mode === 'title') {
      nav(E.title, dt);
      if (I.hit('act')) { I.consume('act'); activate(E.title, '[data-default]'); }
      if (I.hit('cancel')) { I.consume('cancel'); if (T.step === 'pet') titleStep('look'); else if (T.step === 'look' || T.step === 'opts') titleStep('home'); }
      return;
    }
    if (mode === 'panel' && P.name) {
      P.t += dt;
      if (I.hit('cancel')) { I.consume('cancel'); closePanel(); return; }
      for (const [a, name] of [['inv', 'bag'], ['craft', 'craft'], ['journal', 'journal']]) {
        if (I.hit(a)) { I.consume(a); if (P.name === name) closePanel(); else openPanel(name); return; }
      }
      if (I.hit('build')) { I.consume('build'); closePanel(); enterBuild(); return; }
      nav(E.panel, dt);
      if (I.hit('act') && P.t > 0.2) { I.consume('act'); activate(E.panel, null); }
      return;
    }
    if (mode === 'play') {
      if (I.hit('inv')) { I.consume('inv'); openPanel('bag'); }
      else if (I.hit('craft')) { I.consume('craft'); openPanel('craft'); }
      else if (I.hit('journal')) { I.consume('journal'); openPanel('journal'); }
      else if (I.hit('build')) { I.consume('build'); enterBuild(); }
      else if (I.hit('cancel')) { I.consume('cancel'); openPanel('settings'); }
      return;
    }
    if (mode === 'build') {
      if (I.hit('cancel') || I.hit('build')) { I.consume('cancel'); I.consume('build'); exitBuild(); return; }
      if (I.hit('inv')) { I.consume('inv'); openPanel('bag'); return; }
      if (I.hit('craft')) { I.consume('craft'); openPanel('craft'); return; }
      if (I.hit('journal')) { I.consume('journal'); openPanel('journal'); return; }
      if (I.hit('tool')) { I.consume('tool'); cycleSel(1); }
      if (I.hit('act')) { I.consume('act'); buildAct(); }
    }
  }

  /* ═════════ 모드 전환 반영 ═════════ */
  function applyMode(m) {
    if (!root) return;
    root.dataset.mode = m;
    if (m !== 'panel' && P.name) hidePanel();       // 바깥에서 모드를 바꾼 경우
    if (m !== 'panel' && cf && cf.setMode) { cf = null; E.confirm.hidden = true; }
    if (m !== 'build' && E.build && !E.build.hidden) { E.build.hidden = true; B.sel = null; B.tgt = null; }
    if (m === 'build' && E.build && E.build.hidden) { E.build.hidden = false; fillTray(); }
    syncInset();
    if (m === 'title') { T.step = 'home'; if (E.title) renderTitle(); if (E.tip) { E.tip.hidden = true; tip.t = 0; } setHint(null); }
    if (m === 'panel' || m === 'cut' || m === 'title') { G.input.clear(); resetStick(); }
    if (m !== 'play' && m !== 'fishing') { if (E.hint) E.hint.dataset.off = '1'; } else if (E.hint) delete E.hint.dataset.off;
    refreshHUD();
  }

  /* ═════════ 조립 ═════════ */
  ui.init = function () {
    root = document.getElementById('ui');
    if (!root) return;
    clear(root);
    root.classList.add('ui');
    touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (('ontouchstart' in window) && navigator.maxTouchPoints > 0 && window.innerWidth < 900);
    root.classList.toggle('is-touch', touch);

    buildHUD();
    E.side = el('div', 'toasts-side', { 'aria-live': 'polite' });
    E.banner = el('div', 'toasts-top', { 'aria-live': 'polite' });
    E.tip = el('div', 'patch tip', { hidden: true });
    root.appendChild(E.side);
    root.appendChild(E.tip);
    buildTouch();

    // 꾸미기 줄
    E.tray = el('div', 'tray scroll-x');
    E.buildInfo = el('span', 'b-info');
    E.buildCozy = el('b');
    E.buildDesc = el('p', 'b-desc', { hidden: true }); // 고른 가구의 설명(어디에 놓으면 좋은지)
    E.build = el('div', 'build patch', { hidden: true },
      el('span', 'b-tag', '꾸미기'),
      el('div', 'b-tray', E.tray),
      el('div', 'b-side', E.buildInfo,
        el('p', 'b-keys', keyLine([[['Space'], '놓기·거두기'], [['F'], '다음'], [['B'], '끝내기']]))),
      el('span', 'b-cozy', sprImg('ui_cozy', 1), E.buildCozy),
      button('btn b-end', '끝내기', () => exitBuild()),
      E.buildDesc);
    // 스크롤 막대가 없어도 휠로 가구 칸을 넘길 수 있게
    E.tray.addEventListener('wheel', (e) => { E.tray.scrollLeft += e.deltaY || e.deltaX; e.preventDefault(); }, { passive: false });
    root.appendChild(E.build);

    // 패널
    E.scrim = el('div', 'scrim', { hidden: true });
    E.scrim.addEventListener('pointerdown', (e) => { e.preventDefault(); closePanel(); });
    E.panel = el('div', 'panel patch stitch', { hidden: true, role: 'dialog', 'aria-modal': 'true' });
    root.appendChild(E.scrim);
    root.appendChild(E.panel);
    root.appendChild(E.banner);

    // 확인 대화상자
    E.cfBox = el('div', 'cf patch stitch', { role: 'alertdialog', 'aria-modal': 'true' });
    E.confirm = el('div', 'confirm', { hidden: true }, E.cfBox);
    E.confirm.addEventListener('pointerdown', (e) => { if (e.target === E.confirm) { e.preventDefault(); closeConfirm(false); } });
    root.appendChild(E.confirm);

    // 타이틀
    E.title = el('div', 'title');
    root.appendChild(E.title);

    // 페이드
    E.fadeT = el('p', 'fade-t');
    E.fade = el('div', 'fade', { hidden: true }, E.fadeT);
    root.appendChild(E.fade);

    bindPointer();
    const bus = G.bus;
    bus.on('mode', (d) => applyMode(d.mode));
    bus.on('toast', (d) => { if (d) flash(d.text, d.icon); });
    bus.on('item:get', itemToast);
    bus.on('quest:done', (q) => { questToast(q); refreshHUD(); });
    bus.on('fish:caught', fishToast);
    bus.on('blueprint:found', (b) => { blueprintToast(b); refreshHUD(); });
    for (const ev of ['smoke:change', 'smoke:done', 'fire:fed', 'fire:out']) bus.on(ev, () => { P.dirty = true; });
    bus.on('hint', setHint);
    bus.on('inv', () => { P.dirty = true; B.dirty = true; });
    bus.on('placed', () => { P.dirty = true; B.dirty = true; });
    bus.on('unplaced', () => { P.dirty = true; B.dirty = true; });
    bus.on('home:upgrade', () => { P.dirty = true; });
    bus.on('eat', () => refreshHUD());
    bus.on('pet:fed', () => { hc.lv = -1; refreshHUD(); });
    bus.on('day:new', () => { refreshHUD(); P.dirty = true; });
    bus.on('ui:open', (d) => {
      const name = typeof d === 'string' ? d : d && (d.panel || d.name);
      if (name && G.mode !== 'build') openPanel(name, typeof d === 'object' ? d : null);
    });
    bus.on('ui:confirm', askConfirm);
    bus.on('game:started', (d) => {
      for (const k in hc) delete hc[k];
      E.gHunger._v = E.gEnergy._v = -1;
      refreshHUD();
      if (d && d.isNew) showTip(12);
    });
    bus.on('saved', () => { /* 조용히 저장 */ });
    // 클라우드에서 더 최근 저장을 받아오면 타이틀 첫 화면에 [이어하기]가 나타나게 다시 그린다
    bus.on('save:restored', () => { if (G.mode === 'title' && T.step === 'home' && !cf && !fd.on) renderTitle(); });
    bus.on('resize', () => syncInset());
    window.addEventListener('resize', () => syncInset());

    inited = true;
    applyMode(G.mode);
  };

  /* 은신처에 숨어 있는 동안 화면 아래 안내 */
  function tickHide() {
    let hid = false;
    try { hid = (G.mode === 'play' || G.mode === 'fishing') && !!(G.game && G.game.hiddenIn); } catch (e) { hid = false; }
    if (hc.hid !== hid) {
      hc.hid = hid;
      E.hide.hidden = !hid;
      root.classList.toggle('hiding', hid); // 숨는 동안 아이템 알림을 안내 막대 위로 올린다(css)
      if (hid && tip.t > 0) { tip.t = 0; E.tip.hidden = true; } // 첫 조작 안내와 자리가 겹치지 않게
    }
    if (!hid) return;
    // 활쏘기 안내: 활(과, 화살이 따로 있는 판이라면 화살)이 있어야 쏠 수 있다
    const bow = G.inv.has('bow');
    const noArrow = bow && !!(G.ITEMS && G.ITEMS.arrow) && !G.inv.has('arrow');
    const sig = (bow ? 1 : 0) + (noArrow ? 2 : 0) + (touch ? 4 : 0);
    if (hc.hideSig === sig) return;
    hc.hideSig = sig;
    const can = bow && !noArrow;
    E.hideBow.hidden = !can;
    E.hideNo.hidden = can;
    setText(E.hideKey, touch ? 'B' : 'F');
    setText(E.hideNoT, noArrow ? '화살이 없어요' : '활이 없어요');
  }

  let poll = 0;
  ui.update = function (dt) {
    if (!inited) return;
    tickAnims(dt);
    tickToasts(dt);
    tickTip(dt);
    tickFade(dt);
    handleInput(dt);
    if (G.mode === 'build') tickBuild(dt);
    poll += dt;
    if (poll >= 0.25) { poll = 0; refreshHUD(); livePanel(); }
    tickPanelNotes(dt);
    tickHide();
    if (P.dirty) { P.dirty = false; if (P.name) refreshPanel(); }
  };

  /* ═════════ 검수용 훅 ═════════ */
  G.debug.ui = {
    open: (name, opts) => openPanel(name, opts),
    close: () => { closePanel(); if (cf) closeConfirm(false); },
    panel: () => P.name,
    tab(tab) { if (P.name === 'craft') { P.craftTab = tab; renderPanel(); } else if (P.name === 'journal') { P.journalTab = tab; renderPanel(); } },
    title: (step) => titleStep(step || 'home'),
    build: (sel) => enterBuild(sel),
    endBuild: () => exitBuild(),
    buildState: () => ({ sel: B.sel, tgt: B.tgt, ok: B.ok, pick: B.pick && B.pick.id, usePtr: B.usePtr }),
    buildAct: () => buildAct(),
    select(id) { B.sel = id; fillTray(); },
    point(tx, ty) { B.ptr = { x: tx * TILE + 8, y: ty * TILE + 8 }; B.usePtr = true; computeTarget(); return { tgt: B.tgt, ok: B.ok }; },
    toast: (t, ic) => flash(t, ic),
    item: (id, n) => itemToast({ id, n: n || 1 }),
    quest: (id) => questToast(G.QUESTS.find((q) => q.id === id) || G.QUESTS[2]),
    blueprint: (id) => blueprintToast((G.BLUEPRINTS || []).find((b) => b.id === id) || (G.BLUEPRINTS || [])[0]),
    banners: () => ({ shown: toasts.filter((t) => t.box === E.banner && isCard(t)).length, queued: bannerQ.length }),
    fish: (id, size, isNew, isBest) => fishToast({ id: id || 'seabream', size: size || 52, isNew: isNew !== false, isBest: !!isBest }),
    hint: (t, key) => setHint(t ? { text: t, key } : null),
    confirm: (o) => askConfirm(o || { text: '침낭에 누워 잠을 잘까요?', yes: '잠자기', no: '아직이요' }),
    tip: () => showTip(60),
    touch: (on) => setTouch(on !== false),
    fading: () => fd.on,
    icons() {
      const box = el('div', 'dbg-icons patch');
      for (const k of Object.keys(S.map).filter((n) => n.indexOf('ui_') === 0)) box.appendChild(el('span', null, sprImg(k, 4), el('small', null, k)));
      root.appendChild(box);
    },
  };
})();
