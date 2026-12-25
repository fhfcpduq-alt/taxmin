/* 모닥불 섬 — sprites_chars.js (도트 A)
 * 캐릭터·반려동물·동물·이펙트 스프라이트. 모두 문자 격자로 그리고, 색 변형은 legend만 바꿔 찍어낸다.
 * 격자에는 "속 색"만 그린다 → 바깥 1px 외곽선은 mk()가 자동으로 두른다(안쪽 선은 'o'로 직접).
 */
(function () {
  'use strict';
  const G = window.G;
  if (!G || !G.sprites) return;
  const S = G.sprites;
  const lint = [];
  if (G.debug) G.debug.charsLint = lint;

  /* ───────── 격자 도구 ───────── */
  const blank = (w) => '.'.repeat(w);
  const E16 = blank(16);

  /** 행 배열의 (r, c) 위치에 문자열 덮어쓰기. list: [[r, c, 'str'], ...] */
  function puts(rows, list) {
    const out = rows.slice();
    for (const [r, c, str] of list) {
      const row = out[r];
      out[r] = row.slice(0, c) + str + row.slice(c + str.length);
    }
    return out;
  }
  /** 행 통째로 바꾸기. map: {행번호: '새 행'} */
  function rep(rows, map) {
    const out = rows.slice();
    for (const k in map) out[+k] = map[k];
    return out;
  }
  /** 평행 이동(밀려난 곳은 투명) */
  function shift(rows, dx, dy) {
    const h = rows.length, w = rows[0].length;
    const out = [];
    for (let j = 0; j < h; j++) {
      const src = rows[j - dy];
      let line = '';
      for (let i = 0; i < w; i++) {
        const ch = src ? src[i - dx] : undefined;
        line += ch === undefined ? '.' : ch;
      }
      out.push(line);
    }
    return out;
  }

  /** 자동 외곽선: 색 칸과 맞닿은(상하좌우) 투명 칸을 'o'로. soft에 든 문자는 외곽선을 만들지 않는다 */
  function outline(rows, soft) {
    const h = rows.length, w = rows[0].length;
    const solid = (i, j) => {
      if (j < 0 || j >= h || i < 0 || i >= w) return false;
      const ch = rows[j][i];
      return ch !== '.' && ch !== 'o' && soft.indexOf(ch) < 0;
    };
    const out = [];
    for (let j = 0; j < h; j++) {
      let line = '';
      for (let i = 0; i < w; i++) {
        const ch = rows[j][i];
        if (ch === '.' && (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1))) line += 'o';
        else line += ch;
      }
      out.push(line);
    }
    return out;
  }

  /** 스프라이트 등록. opts: {anchor, ol:false(외곽선 끔), olColor, soft:'문자들', w, h(검증용 규격)} */
  function mk(name, frames, legend, opts) {
    opts = opts || {};
    if (typeof frames[0] === 'string') frames = [frames];
    const fh = opts.h || frames[0].length, fw = opts.w || frames[0][0].length;
    const lg = Object.assign({ o: opts.olColor || 'outline' }, legend);
    const done = frames.map((rows, f) => {
      if (rows.length !== fh) lint.push(name + '#' + f + ' 행 수 ' + rows.length + '≠' + fh);
      let fixed = [];
      for (let j = 0; j < fh; j++) {
        let row = rows[j] || blank(fw);
        if (row.length !== fw) {
          lint.push(name + '#' + f + ' ' + j + '행 폭 ' + row.length + '≠' + fw);
          row = (row + blank(fw)).slice(0, fw);
        }
        // legend에 없는 문자는 투명(변형마다 켜고 끄는 선택 픽셀)
        let line = '';
        for (let i = 0; i < fw; i++) line += row[i] === '.' || lg[row[i]] ? row[i] : '.';
        fixed.push(line);
      }
      if (opts.ol !== false) fixed = outline(fixed, opts.soft || '');
      return fixed;
    });
    return S.grid(name, done, lg, { anchor: opts.anchor || 'bc' });
  }

  /* ═════════ 플레이어 (16×24) ═════════
   * h/H/d 머리카락, s/S 살, e 눈, c 볼, t/T/u 윗옷, a/A 소매, n 깃, z 가슴 가운데, y 배 가운데,
   * p/P 바지, b/B 신발, k/K/j 배낭, q 긴 머리(선택), x 삐친 머리(선택), v 앞머리 틈
   */
  const HEAD_D = [
    '................',
    '.......x........',
    '.....hHHhhh.....',
    '...hHHHhhhhhd...',
    '..hHHhhhhhhhhd..',
    '..hHhhhhhhhhhd..',
    '..hhhhvhhvhhhd..',
    '..hhssssssssdd..',
    '..hssessssessd..',
    '..dssessssessd..',
    '..qscsssssscsq..',
    '..q.sSssssSs.q..',
    '....oooooooo....',
  ];
  const HEAD_S = [
    '................',
    '......x.........',
    '.....hHHhhh.....',
    '...hHHHhhhhhh...',
    '..hHHhhhhhhhhh..',
    '..dhhhhhhhhhhh..',
    '..dhhhhhhhhvhh..',
    '..ddhhhhhsssss..',
    '..ddhhhSsssess..',
    '..ddhhhSsssess..',
    '..qddhhsssssc...',
    '..qqddssssss....',
    '....oooooooo....',
  ];
  const HEAD_U = [
    '................',
    '........x.......',
    '.....hHHhhh.....',
    '...hHHHhhhhhd...',
    '..hHHhhhhhhhhd..',
    '..hHhhhhhhhhhd..',
    '..hhhhhhhhhhhd..',
    '..hhhhhhhhhhdd..',
    '..hhhhhhhhhhdd..',
    '..dhhdhhhdhddd..',
    '..qddhhdhhdddq..',
    '..qqdddssdddqq..',
    '....oooooooo....',
  ];

  // 몸통(서 있기 11행 / 발 내딛기 10행: 머리가 1px 내려앉는다)
  const BD = [
    '....aTtnntua....',
    '...aATtzztuaA...',
    '...aAttzztuaA...',
    '...aAttyytuaA...',
    '...sSttyytusS...',
    '.....ttttuu.....',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbB..bbB....',
    '....bbb..bbb....',
    E16,
  ];
  const BD_A = [
    '....aTtnntua....',
    '...aATtzztuaA...',
    '...aAttzztuaA...',
    '...sSttyytuaA...',
    '.....ttyyuusS...',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbB..bbB....',
    '....bbb.........',
    E16,
  ];
  const BD_B = [
    '....aTtnntua....',
    '...aATtzztuaA...',
    '...aAttzztuaA...',
    '...aAttyytusS...',
    '...sSttyyuu.....',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbB..bbB....',
    '.........bbb....',
    E16,
  ];
  const BU = [
    '....aKKKkkja....',
    '...aAKKkkkjaA...',
    '...aAjjjjjjaA...',
    '...aAkKkkkjaA...',
    '...sSkkkkjjsS...',
    '.....ttttuu.....',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbb..bbb....',
    '....bbb..bbb....',
    E16,
  ];
  const BU_A = [
    '....aKKKkkja....',
    '...aAKKkkkjaA...',
    '...aAjjjjjjaA...',
    '...sSkKkkkjaA...',
    '.....kkkkjjsS...',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbb..bbb....',
    '....bbb.........',
    E16,
  ];
  const BU_B = [
    '....aKKKkkja....',
    '...aAKKkkkjaA...',
    '...aAjjjjjjaA...',
    '...aAkKkkkjsS...',
    '...sSkkkkjj.....',
    '.....ppppPP.....',
    '.....pp..PP.....',
    '....bbb..bbb....',
    '.........bbb....',
    E16,
  ];
  const BS = [
    '....Kkttttnn....',
    '...KkjTtaatu....',
    '...KkjttaAtu....',
    '...kkjttaAtu....',
    '...kjjttsStu....',
    '....jjttttuu....',
    '......pppPP.....',
    '......pppPP.....',
    '......bbbbbB....',
    '......bbbbbb....',
    E16,
  ];
  const BS_A = [
    '....Kkttttnn....',
    '...KkjTttaau....',
    '...KkjttttaA....',
    '...kjjttttusS...',
    '....jjttttuu....',
    '......pppPP.....',
    '.....ppp.PPP....',
    '....bbb...bbbB..',
    '..........bbbb..',
    E16,
  ];
  const BS_B = [
    '....Kkttttnn....',
    '...KkjTaattu....',
    '...KkjaAtttu....',
    '...kjsSttttu....',
    '....jjttttuu....',
    '......PPppp.....',
    '.....PPP.ppp....',
    '....bbb...bbbb..',
    '..........bbbb..',
    E16,
  ];
  const B_SIT = [
    '....aTtnntua....',
    '...aATtzztuaA...',
    '...aAttyytuaA...',
    '...sSttyytusS...',
    '....ppppPPPP....',
    '...bbB....bbB...',
    '...bbb....bbb...',
    E16,
  ];

  /** 머리 + 몸통 합치기. bob = 머리가 내려앉는 px */
  function P(head, body, bob) {
    const rows = [];
    for (let i = 0; i < (bob || 0); i++) rows.push(E16);
    return rows.concat(head, body);
  }

  const PD = P(HEAD_D, BD), PU = P(HEAD_U, BU), PS = P(HEAD_S, BS);
  const P_FRAMES = {
    down: [PD, P(HEAD_D, BD_A, 1), PD, P(HEAD_D, BD_B, 1)],
    up: [PU, P(HEAD_U, BU_A, 1), PU, P(HEAD_U, BU_B, 1)],
    side: [PS, P(HEAD_S, BS_A, 1), PS, P(HEAD_S, BS_B, 1)],
    // 휘두르기: 0 치켜들기 → 1 내리치는 중 → 2 끝까지 내림
    act_down: [
      puts(PD, [[10, 1, 'sS'], [11, 1, 'sS'], [12, 2, 'aA'], [13, 3, 'a'], [14, 3, '..'], [15, 3, '..'], [16, 3, '..'], [17, 3, '..']]),
      puts(PD, [[13, 3, 'a'], [14, 2, 'aA.'], [15, 1, 'sS..'], [16, 1, 'sS..'], [17, 3, '..']]),
      puts(PD, [[15, 3, '.aA'], [16, 3, '..aA'], [17, 3, '..tsS']]),
    ],
    act_up: [
      puts(PU, [[10, 13, 'sS'], [11, 13, 'sS'], [12, 12, 'aA'], [13, 12, 'a'], [14, 11, '..'], [15, 11, '..'], [16, 11, '..'], [17, 11, '..']]),
      puts(PU, [[13, 12, 'A'], [14, 11, '.aA'], [15, 11, '..sS'], [16, 11, '..sS'], [17, 11, '..']]),
      puts(PU, [[16, 11, 'A.'], [17, 11, '..']]),
    ],
    act_side: [
      puts(PS, [[11, 13, 'sS'], [12, 13, 'sS'], [13, 0, '....KkttttaaA...'], [14, 0, '...KkjTttaau....'], [15, 0, '...Kkjtttttu....'], [16, 0, '...kkjtttttu....'], [17, 0, '...kjjtttttu....']]),
      puts(PS, [[14, 0, '...KkjTtaaaasS..'], [15, 0, '...KkjttAAAAsS..'], [16, 0, '...kkjtttttu....'], [17, 0, '...kjjtttttu....']]),
      puts(PS, [[15, 0, '...KkjtttaAu....'], [16, 0, '...kkjttttaA....'], [17, 0, '...kjjttttuAsS..'], [18, 0, '....jjttttuusS..']]),
    ],
    sit: [P(HEAD_D, B_SIT, 3)],
    hold_side: [puts(PS, [[13, 0, '....Kkttttnn.sS.'], [14, 0, '...KkjTtaaaaasS.'], [15, 0, '...KkjttAAAu....'], [16, 0, '...kkjtttttu....'], [17, 0, '...kjjtttttu....']])],
    hold_down: [puts(PD, [[16, 0, '....aAtsStaA....'], [17, 0, '.....ttsStu.....']])],
    hold_up: [puts(PU, [[16, 0, '....AkKkkkja....'], [17, 0, '.....kkkkjj.....']])],
  };

  const P_LOOKS = [
    { // 0 갈색 머리 + 주황 조끼(크림 셔츠) + 초록 배낭
      h: 'brown', H: 'tan', d: 'dbrown', v: 'skin',
      s: 'skin', S: 'skin2', e: 'ink', c: 'pink',
      t: 'orange', T: 'glow', u: 'red', a: 'cream', A: 'khaki', n: 'cream', z: 'cream', y: 'orange',
      p: 'deep', P: 'abyss', b: 'brown', B: 'tan', k: 'mgreen', K: 'green', j: 'dgreen',
    },
    { // 1 검은 머리(삐친 머리) + 초록 후드 + 주황 배낭
      h: 'night', H: 'ddstone', d: 'ink', v: 'skin2', x: 'night',
      s: 'skin2', S: 'tan', e: 'ink', c: 'red',
      t: 'mgreen', T: 'green', u: 'dgreen', a: 'mgreen', A: 'dgreen', n: 'dgreen', z: 'lgreen', y: 'dgreen',
      p: 'khaki', P: 'tan', b: 'dbrown', B: 'brown', k: 'orange', K: 'yellow', j: 'red',
    },
    { // 2 금발(단발) + 파란 셔츠 + 빨간 스카프 + 갈색 배낭
      h: 'yellow', H: 'lyellow', d: 'orange', v: 'skin', q: 'orange',
      s: 'skin', S: 'skin2', e: 'ink', c: 'pink',
      t: 'blue', T: 'lblue', u: 'dsea', a: 'blue', A: 'dsea', n: 'red', z: 'red', y: 'blue',
      p: 'cream', P: 'khaki', b: 'dbrown', B: 'brown', k: 'brown', K: 'tan', j: 'dbrown',
    },
    { // 3 붉은 머리(일자 앞머리) + 노란 우비 + 파란 장화·배낭
      h: 'red', H: 'orange', d: 'dred', v: 'red',
      s: 'skin', S: 'skin2', e: 'ink', c: 'pink',
      t: 'yellow', T: 'lyellow', u: 'orange', a: 'yellow', A: 'orange', n: 'lyellow', z: 'yellow', y: 'orange',
      p: 'dstone', P: 'ddstone', b: 'dsea', B: 'sea', k: 'blue', K: 'lblue', j: 'deep',
    },
  ];
  P_LOOKS.forEach((lg, L) => {
    for (const key in P_FRAMES) mk('p' + L + '_' + key, P_FRAMES[key], lg, { w: 16, h: 24 });
  });

  /* ═════════ 도구 오버레이 (16×16, 가운데 앵커, 오른쪽 위를 향함) ═════════ */
  mk('tool_axe', [
    E16,
    E16,
    '.........LL.....',
    '........tLLs....',
    '.......tTLLLs...',
    '......tT.sLLs...',
    '.....tT...ss....',
    '....tT..........',
    '...tT...........',
    '..tT............',
    '..t.............',
    E16, E16, E16, E16, E16,
  ], { t: 'brown', T: 'tan', L: 'lstone', s: 'stone' }, { anchor: 'c' });
  mk('tool_pickaxe', [
    E16,
    '.....LL.........',
    '......LLs.......',
    '.......sLL......',
    '........tLLs....',
    '.......tT.LLs...',
    '......tT...Ls...',
    '.....tT.....s...',
    '....tT..........',
    '...tT...........',
    '..tT............',
    '..t.............',
    E16, E16, E16, E16,
  ], { t: 'brown', T: 'tan', L: 'lstone', s: 'stone' }, { anchor: 'c' });
  mk('tool_rod', [
    '..............k.',
    '.............k..',
    '............k...',
    '...........k....',
    '..........k.....',
    '.........Tk.....',
    '........Tk......',
    '.......Tk.......',
    '......Tk........',
    '.....Tk.........',
    '....Tk..........',
    '...TTk..........',
    '..rrk...........',
    '.rrk............',
    '.kk.............',
    E16,
  ], { T: 'tan', k: 'bark', r: 'red' }, { anchor: 'c', ol: false });
  mk('tool_bow', [
    E16,
    '......tt........',
    '......sTt.......',
    '......s.Tt......',
    '......s..Tt.....',
    '......s...t.....',
    '......s...Tt....',
    '......s....t....',
    '......s....t....',
    '......s...Tt....',
    '......s...t.....',
    '......s..Tt.....',
    '......s.Tt......',
    '......sTt.......',
    '......tt........',
    E16,
  ], { t: 'brown', T: 'tan', s: 'lstone' }, { anchor: 'c', soft: 's' });

  /* ═════════ 강아지 (16×16) ═════════
   * F/f/g 털(밝음/중간/그늘), E/G 귀, w/W 주둥이·가슴·발, n 코, e 눈, b 눈썹 점, c 목줄, y 이름표, p 혀, t 말린 꼬리(뒷모습)
   */
  const DOG_S = [
    E16,
    E16,
    '........FFFf....',
    '.......EEFFff...',
    '..FF...EEEfbff..',
    '.Frf...EEEfefnn.',
    '.Fff...GEEffwww.',
    '..ffFFffGGffwww.',
    '..ffffffccgfww..',
    '..fffffffffg....',
    '..fffffffffg....',
    '..gffwwwwffg....',
    '..ffg....ffg....',
    '..ffg....ffg....',
    '..wwg....wwg....',
    E16,
  ];
  const DOG_D = [
    E16,
    E16,
    '...EE.FFff.EE...',
    '..EEEFFfffgEEE..',
    '..EEFbffffbgEG..',
    '..EGfeffffefEG..',
    '..GGffwwwwfgGG..',
    '...GfwwnnwwgG...',
    '....fwwwwwwg....',
    '....cccyyccc....',
    '...fFfwwwwffg...',
    '...fffwwwwffg...',
    '...fffwwwwfgg...',
    '...ffg....ffg...',
    '...www....www...',
    E16,
  ];
  const DOG_U = [
    E16,
    E16,
    '...EE.FFff.EE...',
    '..EEEFFfffgEEE..',
    '..EEFFfffffgEG..',
    '..EGFfffffffEG..',
    '..GGffffffggGG..',
    '...GffffffggG...',
    '....ffffffgg....',
    '....cccccccc....',
    '...ffttttffgg...',
    '...fftggtffgg...',
    '...fffttffggg...',
    '...ffg....ffg...',
    '...www....www...',
    E16,
  ];
  const DOG_SIT = rep(DOG_D, {
    11: '..ffffwwwwffgg..',
    12: '..fffwwwwwwfgg..',
    13: '..ffgww..wwgfg..',
    14: '..ww.ww..ww.ww..',
  });
  const DOG_HAPPY_BASE = puts(DOG_SIT, [[5, 4, 'ee'], [5, 10, 'ee'], [8, 7, 'pp']]);
  const DOG_HAPPY = puts(DOG_HAPPY_BASE, [[8, 14, 'F'], [9, 14, 'F'], [10, 14, 'f'], [11, 14, 'f']]);
  const DOG_HAPPY2 = shift(puts(DOG_HAPPY_BASE, [[8, 1, 'F'], [9, 1, 'F'], [10, 1, 'f'], [11, 1, 'f']]), 0, -1);
  const DOG_SLEEP = [
    E16, E16, E16, E16, E16, E16,
    E16,
    '......FFFFF.....',
    '...FFFffffffg...',
    '..FffffffFFfff..',
    '.FffffffEEFffff.',
    '.FfffffEEEfeeff.',
    '.gffgggEEEffwnn.',
    '.ggfFFFfGgfwwww.',
    '..gggggggggww...',
    E16,
  ];
  const DOG_FRAMES = {
    side: [
      DOG_S,
      rep(shift(DOG_S, 0, 1), { 13: '..ff.g..g.ff....', 14: '.ww...g.g..ww...', 15: E16 }),
      DOG_S,
      rep(shift(DOG_S, 0, 1), { 13: '..gff...ffg.....', 14: '.g..ww.ww..g....', 15: E16 }),
    ],
    down: [
      DOG_D,
      rep(shift(DOG_D, 0, 1), { 14: '...www....ffg...', 15: E16 }),
      DOG_D,
      rep(shift(DOG_D, 0, 1), { 14: '...ffg....www...', 15: E16 }),
    ],
    up: [
      DOG_U,
      rep(shift(DOG_U, 0, 1), { 14: '...www....ffg...', 15: E16 }),
      DOG_U,
      rep(shift(DOG_U, 0, 1), { 14: '...ffg....www...', 15: E16 }),
    ],
    sit: [DOG_SIT],
    sleep: [DOG_SLEEP, rep(DOG_SLEEP, { 6: '.......FFF......', 7: '.....FFFffff....' })],
    happy: [DOG_HAPPY, DOG_HAPPY2],
  };
  const DOG_LOOKS = [
    { // 누렁이
      F: 'skin', f: 'skin2', g: 'tan', E: 'brown', G: 'dbrown', w: 'white', W: 'cream', n: 'ink', e: 'ink',
      b: 'skin2', c: 'red', y: 'yellow', p: 'pink', t: 'skin', r: 'brown',
    },
    { // 흰둥이
      F: 'white', f: 'white', g: 'cream', E: 'cream', G: 'khaki', w: 'white', W: 'cream', n: 'ink', e: 'ink',
      b: 'white', c: 'blue', y: 'yellow', p: 'pink', t: 'cream', r: 'khaki',
    },
    { // 검둥이 (검정 + 황갈 포인트)
      F: 'dstone', f: 'ddstone', g: 'night', E: 'night', G: 'ink', w: 'skin2', W: 'tan', n: 'ink', e: 'ink',
      b: 'skin2', c: 'red', y: 'yellow', p: 'pink', t: 'dstone', r: 'ink',
    },
  ];
  DOG_LOOKS.forEach((lg, V) => {
    for (const key in DOG_FRAMES) mk('dog' + V + '_' + key, DOG_FRAMES[key], lg, { w: 16, h: 16 });
  });

  /* ═════════ 고양이 (16×16) ═════════
   * F/f/g 털, m 줄무늬, w 주둥이·가슴·발, p 귀 안쪽·코, e 눈, c 목줄, y 방울, t 꼬리, M 꼬리 줄무늬, T 꼬리 끝
   */
  const CAT_S = [
    E16,
    '..T.............',
    '.TT......f..f...',
    '.t......fpf.ff..',
    '.M......FFfffff.',
    '.t......Ffffeff.',
    '.M......ffffefp.',
    '.tt.....gffwwww.',
    '..tFmFFmfccwww..',
    '..ffmffmffww....',
    '..fffffffffw....',
    '..gffwwwwff.....',
    '..fg.....gf.....',
    '..fg.....gf.....',
    '..wg.....gw.....',
    E16,
  ];
  const CAT_D = [
    E16,
    '....f......f....',
    '....ff....ff....',
    '....fpFffgpg....',
    '....FFfffffg....',
    '...Ffeffffefg...',
    '...ffeffffefg...',
    '....fwwppwwg....',
    '.....wwwwww...T.',
    '.....ccyycc..TT.',
    '....Fffwwffg.tt.',
    '....fffwwffg.MM.',
    '....ffwwwwfgtt..',
    '....gff..ffgt...',
    '.....ww..ww.....',
    E16,
  ];
  const CAT_U = [
    E16,
    '....f......f....',
    '....ff....ff....',
    '....ffFffgfg....',
    '....FFfmmffg....',
    '...Fffffffffg...',
    '...fffffffffg...',
    '....ffffffgg....',
    '.T...ffffgg.....',
    '.TT..cccccc.....',
    '.tt.Fmffmffg....',
    '.MM.fffffffg....',
    '..ttfmffmfgg....',
    '...tgff..ffg....',
    '.....ww..ww.....',
    E16,
  ];
  const CAT_SIT = rep(CAT_D, {
    8: '.....wwwwww.....',
    9: '.....ccyycc.....',
    10: '....Fffwwffg....',
    11: '...ffffwwfffg...',
    12: '...fffwwwwffg...',
    13: '...fffwwwwffgt..',
    14: '....gfww.Ttttt..',
  });
  const CAT_HAPPY_BASE = puts(CAT_SIT, [[5, 4, 'ee'], [6, 5, 'f'], [5, 10, 'ee'], [6, 10, 'f'], [14, 8, '.ww....']]);
  const CAT_HAPPY = puts(CAT_HAPPY_BASE, [[8, 14, 'T'], [9, 13, 'TT'], [10, 13, 'tt'], [11, 13, 'M'], [12, 13, 't']]);
  const CAT_HAPPY2 = shift(puts(CAT_HAPPY_BASE, [[7, 13, 'TT'], [8, 14, 'T'], [9, 14, 't'], [10, 13, 'tt'], [11, 13, 'M'], [12, 13, 't']]), 0, -1);
  const CAT_SLEEP = [
    E16, E16, E16, E16, E16, E16,
    E16,
    '.........f..f...',
    '....FFFFfpf.ff..',
    '..FFmffmFffffff.',
    '.FfmffmfFffffff.',
    '.ffffffffffeefp.',
    '.gfffffffgfwwww.',
    '.TtMttMttgwwww..',
    '..ggggggggg.....',
    E16,
  ];
  const CAT_FRAMES = {
    side: [
      CAT_S,
      rep(shift(CAT_S, 0, 1), { 13: '..f.g...g.f.....', 14: '.w..g...g..w....', 15: E16 }),
      CAT_S,
      rep(shift(rep(CAT_S, { 1: '.T..............', 2: '.T.......f..f...' }), 0, 1), { 13: '..gf.....fg.....', 14: '.g..w...w..g....', 15: E16 }),
    ],
    down: [
      CAT_D,
      rep(shift(CAT_D, 0, 1), { 14: '....gww..ff.t...', 15: E16 }),
      CAT_D,
      rep(shift(CAT_D, 0, 1), { 14: '.....ff..wwgt...', 15: E16 }),
    ],
    up: [
      CAT_U,
      rep(shift(CAT_U, 0, 1), { 14: '...tgww..ff.....', 15: E16 }),
      CAT_U,
      rep(shift(CAT_U, 0, 1), { 14: '...t.ff..wwg....', 15: E16 }),
    ],
    sit: [CAT_SIT],
    sleep: [CAT_SLEEP, rep(CAT_SLEEP, { 7: '....FFFF.f..f...', 8: '...FFmfmfpf.ff..' })],
    happy: [CAT_HAPPY, CAT_HAPPY2],
  };
  const CAT_LOOKS = [
    { // 치즈
      F: 'glow', f: 'orange', g: 'red', m: 'red', w: 'white', W: 'cream', p: 'pink', e: 'ink',
      c: 'sea', y: 'yellow', t: 'orange', M: 'red', T: 'white',
    },
    { // 고등어 (회색 줄무늬)
      F: 'lstone', f: 'stone', g: 'dstone', m: 'ddstone', w: 'white', W: 'lstone', p: 'pink', e: 'ink',
      c: 'red', y: 'yellow', t: 'stone', M: 'ddstone', T: 'stone',
    },
    { // 턱시도
      F: 'dstone', f: 'ddstone', g: 'night', m: 'ddstone', w: 'white', W: 'lstone', p: 'pink', e: 'ink',
      c: 'red', y: 'yellow', t: 'ddstone', M: 'ddstone', T: 'white',
    },
  ];
  CAT_LOOKS.forEach((lg, V) => {
    for (const key in CAT_FRAMES) mk('cat' + V + '_' + key, CAT_FRAMES[key], lg, { w: 16, h: 16 });
  });

  /* ═════════ 들짐승 ═════════ */
  // 토끼
  const RAB = [
    E16, E16, E16,
    '........ff......',
    '........fpf.....',
    '.........fpf....',
    '.........fpf....',
    '.........FFff...',
    '....FFFf.Ffeff..',
    '..FFffffffffffp.',
    '.wFfffffffgfww..',
    '.wffffffffgg....',
    '..gfffffwwff....',
    '..gffff..ff.....',
    '..wwww...ww.....',
    E16,
  ];
  const RAB_AIR = rep(RAB, { 13: '.gfff.....ff....', 14: '.www......ww....' });
  const RAB_LG = { F: 'khaki', f: 'tan', g: 'brown', w: 'white', p: 'pink', e: 'ink' };
  mk('rabbit_side', [RAB, shift(RAB_AIR, 0, -2), shift(RAB_AIR, 0, -3), shift(RAB, 0, -1)], RAB_LG, { w: 16, h: 16 });
  mk('rabbit_idle', [RAB, rep(RAB, { 3: '.......ff.......', 4: '.......fpf......', 5: '........fpf.....' })], RAB_LG, { w: 16, h: 16 });

  // 멧돼지 (24×16)
  const E24 = blank(24);
  const BOAR = [
    E24, E24,
    '............mmmm........',
    '.........mmmMmMmm.E.....',
    '......mmmFFFFFFFmmEE....',
    '...FFFFFffffffffffEEF...',
    '.tFFfffffffffffffgFFFF..',
    '.tfffffffffffffffgFeFFF.',
    '..fffffffffffffffgffwss.',
    '..gfffffffffffffggfwwss.',
    '..ggffffffffffgggfff....',
    '...gggfffffggggg........',
    '...gff.gg...gff.gg......',
    '...gff.gg...gff.gg......',
    '...kkk.kk...kkk.kk......',
    E24,
  ];
  const BOAR_LG = { F: 'brown', f: 'dbrown', g: 'bark', m: 'bark', M: 'tan', E: 'dbrown', s: 'skin2', w: 'white', e: 'ink', k: 'ink', t: 'dbrown' };
  mk('boar_side', [
    BOAR,
    rep(BOAR, { 12: '...gff..gg.gff..gg......', 13: '..gff....gggff...gg.....', 14: '..kkk....kkkkk...kk.....' }),
    BOAR,
    rep(BOAR, { 12: '...gff.gg...gff.gg......', 13: '....gffgg....gffgg......', 14: '....kkkkk....kkkkk......' }),
  ], BOAR_LG, { w: 24, h: 16 });
  // 가만히: 꼬리를 탁 치고 귀를 쫑긋
  mk('boar_idle', [BOAR, rep(BOAR, { 3: '.........mmmMmMmm..E....', 5: 't..FFFFFffffffffffEEF...', 6: '.tFFfffffffffffffgFFFF..', 7: '..fffffffffffffffgFeFFF.' })], BOAR_LG, { w: 24, h: 16 });

  // 꿩 (수컷)
  const PHE = [
    E16, E16, E16,
    '..........GG....',
    '.........GGGG...',
    '.........GrerY..',
    '..........GG....',
    '......OOOwww....',
    '....tOOObOOOO...',
    '...tTOObOObOO...',
    '..tT..gOOOOOg...',
    '.tT....gggg.....',
    '........y.y.....',
    '........y.y.....',
    '.......yy.yy....',
    E16,
  ];
  const PHE_LG = { G: 'dgreen', r: 'red', e: 'ink', Y: 'lyellow', w: 'white', O: 'orange', b: 'brown', g: 'dred', t: 'tan', T: 'brown', y: 'dbrown' };
  const PHE_OPT = { w: 16, h: 16, soft: 'y' };
  mk('pheasant_side', [
    PHE,
    rep(PHE, { 12: '.......y..y.....', 13: '......y....y....', 14: '.....yy....yy...' }),
    PHE,
    rep(PHE, { 12: '........yy......', 13: '........yy......', 14: '.......yyyy.....' }),
  ], PHE_LG, PHE_OPT);
  mk('pheasant_idle', [PHE, rep(PHE, { 3: '...........GG...', 4: '..........GGGG..', 5: '..........GrerY.' })], PHE_LG, PHE_OPT);

  // 게
  const CRAB = [
    E16, E16, E16, E16, E16,
    '.RR..........RR.',
    '.Rr...e..e...rR.',
    '.rr...r..r...rr.',
    '..r.RRRRRRRR.r..',
    '..rRRrrrrrrrrr..',
    '...RrrrrrrrrD...',
    '...rrrrrrrrDD...',
    '....DDDDDDDD....',
    '..D.D......D.D..',
    '.D..D......D..D.',
    E16,
  ];
  const CRAB_LG = { R: 'orange', r: 'red', D: 'dred', e: 'ink' };
  mk('crab', [CRAB, rep(CRAB, { 5: E16, 6: '.RR...e..e...RR.', 7: '.Rr...r..r...rR.', 13: '.D..D......D..D.', 14: '..D.D......D.D..' })], CRAB_LG, { w: 16, h: 16 });

  /* ═════════ 분위기용 ═════════ */
  mk('butterfly', [
    [
      '........',
      'yy...yy.',
      'yWy.yWy.',
      '.yykyy..',
      '.yWkWy..',
      '.yy.yy..',
      '........',
      '........',
    ],
    [
      '........',
      '.y...y..',
      '.yy.yy..',
      '..yky...',
      '..yky...',
      '..y.y...',
      '........',
      '........',
    ],
  ], { y: 'yellow', W: 'lyellow', k: 'outline' }, { anchor: 'c', ol: false });
  mk('seagull', [
    [
      E16, E16, E16, E16,
      '.Kw..........wK.',
      '..www......www..',
      '...Wwww..wwwW...',
      '.....wwwwww.....',
      '......wyyw......',
      '.......WW.......',
      E16, E16, E16, E16, E16, E16,
    ],
    [
      E16, E16, E16, E16, E16, E16,
      '.....wwwwww.....',
      '...wwwwyywwww...',
      '..WwW..WW..WwW..',
      '.Kw..........wK.',
      E16, E16, E16, E16, E16, E16,
    ],
  ], { w: 'white', W: 'lstone', K: 'ddstone', y: 'yellow' }, { anchor: 'c' });
  mk('fishshadow', [
    [
      E16,
      '......xxxxx.....',
      '.x..xxxxxxxxx...',
      '.xxxxxxxxxxxxx..',
      '.xxxxxxxxxxxxx..',
      '.x..xxxxxxxxx...',
      '......xxxxx.....',
      E16,
    ],
    [
      E16,
      '......xxxxx.....',
      '....xxxxxxxxx...',
      '.x.xxxxxxxxxxx..',
      '.xxxxxxxxxxxxx..',
      '.xx.xxxxxxxxx...',
      '.x....xxxxx.....',
      E16,
    ],
  ], { x: 'rgba(22,44,84,0.42)' }, { anchor: 'c', ol: false });

  /* ═════════ 이펙트 ═════════ */
  mk('fx_heart', [
    '........',
    '........',
    '.PR.RR..',
    '.RRRRR..',
    '..RRR...',
    '...R....',
    '........',
    '........',
  ], { R: 'red', P: 'pink' }, { anchor: 'c' });
  mk('fx_zzz', [
    '........',
    '.wwwww..',
    '....w...',
    '...w....',
    '..w.....',
    '.wwwww..',
    '........',
    '........',
  ], { w: 'white' }, { anchor: 'c', olColor: 'deep' });
  mk('fx_note', [
    '........',
    '....ww..',
    '....w.w.',
    '....w...',
    '....w...',
    '..www...',
    '..ww....',
    '........',
  ], { w: 'white' }, { anchor: 'c' });
  mk('fx_sparkle', [
    [
      '........',
      '...y....',
      '...y....',
      '.yyWyy..',
      '...y....',
      '...y....',
      '........',
      '........',
    ],
    [
      '........',
      '........',
      '...y....',
      '..yWy...',
      '...y....',
      '........',
      '........',
      '........',
    ],
  ], { y: 'yellow', W: 'white' }, { anchor: 'c', ol: false });
  mk('fx_puff', [
    [
      E16, E16, E16, E16, E16, E16,
      '......ww........',
      '.....wwww.ww....',
      '.....wwwWwww....',
      '......wWWWW.....',
      E16, E16, E16, E16, E16, E16,
    ],
    [
      E16, E16, E16, E16,
      '.....www........',
      '....wwwww.ww....',
      '...wwwwwwwwww...',
      '...wwwwwwwwwW...',
      '..wwwwwwwwwWW...',
      '..wwwWwwwWWW....',
      '...WWW.WWW......',
      E16, E16, E16, E16, E16,
    ],
    [
      E16, E16,
      '....ww....www...',
      '...wwww..wwwww..',
      '...wwwW...wwWW..',
      '.ww..W......W...',
      '.www.......ww...',
      '.wwW.......wwW..',
      '..W..ww...wwW...',
      '....wwww..WW....',
      '....wwWW........',
      '.....WW.........',
      E16, E16, E16, E16,
    ],
    [
      E16, E16,
      '....w......w....',
      '...ww.......w...',
      E16,
      '.w..............',
      '.............w..',
      E16,
      '..w.........w...',
      E16,
      '.....w..........',
      '......w...w.....',
      E16, E16, E16, E16,
    ],
  ], { w: 'white', W: 'lstone' }, { anchor: 'c', olColor: 'stone' });
  mk('fx_splash', [
    [
      E16, E16, E16, E16, E16, E16, E16, E16, E16,
      '.......ff.......',
      '......fWWf......',
      '......WWWW......',
      '.....fWWWWf.....',
      E16, E16, E16,
    ],
    [
      E16, E16, E16, E16, E16,
      '.......W........',
      '...W...W...W....',
      '....W.WWW.W.....',
      '....WWWWWWW.....',
      '.....WWfWW......',
      '....fWWfWWf.....',
      '...ffWWWWWff....',
      '....fffffff.....',
      E16, E16, E16,
    ],
    [
      E16, E16, E16,
      '.......W........',
      '..W.........W...',
      E16,
      '....W.....W.....',
      E16,
      '......f.f.......',
      E16,
      '...fff...fff....',
      '..ff.......ff...',
      '...fffffffff....',
      E16, E16, E16,
    ],
    [
      E16, E16, E16, E16, E16, E16, E16, E16, E16, E16,
      '....ff...ff.....',
      '.ff.........ff..',
      '...ff.....ff....',
      E16, E16, E16,
    ],
  ], { W: 'white', f: 'foam' }, { anchor: 'c', olColor: 'sea' });
  mk('fx_leaf', [
    [
      '........',
      '....gg..',
      '...gGg..',
      '..gGgg..',
      '..ggg...',
      '.d......',
      '........',
      '........',
    ],
    [
      '........',
      '..gg....',
      '..gGg...',
      '..ggGg..',
      '...ggg..',
      '......d.',
      '........',
      '........',
    ],
  ], { g: 'green', G: 'lgreen', d: 'mgreen' }, { anchor: 'c', olColor: 'pine' });
  mk('fx_chip', ['.tt.', 'tTtb', 'bttb', '.bb.'], { t: 'tan', T: 'cream', b: 'brown' }, { anchor: 'c', ol: false });
  mk('fx_stonechip', ['.ss.', 'sSsd', 'dssd', '.dd.'], { s: 'stone', S: 'lstone', d: 'dstone' }, { anchor: 'c', ol: false });
  mk('fx_ember', [['yo', 'oe'], ['.y', 'e.']], { y: 'yellow', o: 'orange', e: 'ember' }, { anchor: 'c', ol: false });
  mk('fx_bang', [
    '..........',
    '..wwwwww..',
    '.wwwrrwww.',
    '.wwwrrwww.',
    '.wwwrrwww.',
    '.wwwrrwww.',
    '.wwwwwwww.',
    '.wwwrrwww.',
    '..wwwwww..',
    '...www....',
    '....w.....',
    '..........',
  ], { w: 'white', r: 'red' }, { anchor: 'c' });
  mk('fx_question', [
    '..........',
    '..wwwwww..',
    '.wwwbbwww.',
    '.wwbwwbww.',
    '.wwwwwbww.',
    '.wwwwbwww.',
    '.wwwwwwww.',
    '.wwwwbwww.',
    '..wwwwww..',
    '...www....',
    '....w.....',
    '..........',
  ], { w: 'white', b: 'dsea' }, { anchor: 'c' });
  mk('bobber', [
    [
      '........',
      '...k....',
      '..Rrr...',
      '..rrr...',
      '..www...',
      '..wwW...',
      '........',
      '........',
    ],
    [
      '........',
      '........',
      '........',
      '...k....',
      '..Rrr...',
      '..rrr...',
      'ff.....f',
      '..fffff.',
    ],
  ], { R: 'pink', r: 'red', w: 'white', W: 'lstone', k: 'outline', f: 'foam' }, { anchor: 'c', soft: 'kf' });
  mk('arrow', [
    '............',
    '.rr.....s...',
    '.wttttttsss.',
    '.rr.....s...',
    '............',
  ], { r: 'red', w: 'white', t: 'tan', s: 'lstone' }, { anchor: 'c' });

  // 그림자: 반투명 타원 (그림자는 rgba 예외)
  function shadow(name, w, h, spans) {
    const [c, x] = S.canvas(w, h);
    x.fillStyle = 'rgba(27,26,38,0.28)';
    spans.forEach((sp, j) => x.fillRect(sp[0], j, sp[1] - sp[0] + 1, 1));
    S.define(name, c, { fw: w, fh: h, anchor: 'c' });
  }
  shadow('shadow', 16, 6, [[4, 11], [2, 13], [1, 14], [1, 14], [2, 13], [4, 11]]);
  shadow('shadow_s', 10, 4, [[2, 7], [0, 9], [0, 9], [2, 7]]);

  /* ═════════ 2차 확장: 사슴·오리·늑대·발자국 (SPEC 10.5) ═════════ */
  // 사슴 (24×24) — F/f/g 털, w 흰 반점·엉덩이, W 배·턱, a/A 뿔(가늘게: 바깥쪽 외곽선만 손으로 찍음), E 귀, p 귀 안쪽, e 눈, n 코, k 발굽
  const DEER = [
    '...............o.o..o...',
    '..............oa.a..ao..',
    '...............oaa.ao...',
    '................oa.ao...',
    '.................A.A....',
    '............EE.FFFFf....',
    '............EpEFFFfff...',
    '.............EFffefff...',
    '..............fffeffffn.',
    '..............FfffgWWW..',
    '.............Fffg.......',
    '............Fffg........',
    '..FFFFFFFFFFFffg........',
    '.wFfwfffwffffffg........',
    '.wwfffwfffwffffg........',
    '..wgffffwffffffg........',
    '....ggWWWWWgggfg........',
    '...gf.g.....gf.g........',
    '....f.g......f.g........',
    '...f.g.......f.g........',
    '...f.g.......f.g........',
    '...f.g.......f.g........',
    '...k.k.......k.k........',
    E24,
  ];
  const DEER_LG = { F: 'tan', f: 'brown', g: 'dbrown', w: 'white', W: 'cream', a: 'cream', A: 'khaki', E: 'brown', p: 'pink', e: 'ink', n: 'ink', k: 'bark' };
  const DEER_OPT = { w: 24, h: 24, soft: 'aA' };
  mk('deer_side', [
    DEER,
    // 뒷다리(가까운 쪽) 뒤로, 앞다리(가까운 쪽) 앞으로 — 몸이 1px 내려앉는다
    rep(shift(DEER, 0, 1), {
      18: '...gf.g.....gf.g........',
      19: '...f...g....g.f.........',
      20: '..f....g...g...f........',
      21: '..f.....g..g...f........',
      22: '..k.....k..k....k.......',
      23: E24,
    }),
    DEER,
    rep(shift(DEER, 0, 1), {
      18: '...gf.g.....gf.g........',
      19: '...g.f......f...g.......',
      20: '..g...f.....f...g.......',
      21: '..g...f....f.....g......',
      22: '..k....k...k.....k......',
      23: E24,
    }),
  ], DEER_LG, DEER_OPT);
  // 가만히: 귀를 쫑긋 세우고 흰 꼬리를 든다
  mk('deer_idle', [DEER, rep(DEER, {
    4: '.............E...A.A....',
    5: '.............EpFFFFf....',
    6: '.............EEFFFfff...',
    7: '..............Fffefff...',
    11: '.w..........Fffg........',
    12: '.wFFFFFFFFFFFffg........',
  })], DEER_LG, DEER_OPT);

  // 청둥오리 (16×16) — G/H/g 초록 머리, Y/y 부리, w 목 고리·배, b/B 가슴, L/s/d 몸, u 날개 파란 깃, k 꽁지, O 발
  const DUCK = [
    E16, E16, E16,
    '.........HGG....',
    '........HGGGg...',
    '........GGGegYY.',
    '........gGGggyy.',
    '.........wwww...',
    '..k......bbbB...',
    '.kkSSSSSbbbbbB..',
    '..dLLLLsssbbbB..',
    '..dsLuussssbb...',
    '...ddsssswwww...',
    '.......O..O.....',
    '......OO.OO.....',
    E16,
  ];
  const DUCK_LG = { G: 'mgreen', H: 'green', g: 'dgreen', e: 'ink', Y: 'yellow', y: 'orange', w: 'white', b: 'brown', B: 'dbrown', S: 'lstone', L: 'lstone', s: 'stone', d: 'dstone', u: 'blue', k: 'ddstone', O: 'orange' };
  const DUCK_OPT = { w: 16, h: 16 };
  mk('duck_side', [
    DUCK,
    rep(DUCK, { 8: '.kk......bbbB...', 9: '..kSSSSSbbbbbB..', 13: '......O....O....', 14: '.....OO...OO....' }),
    DUCK,
    rep(shift(DUCK, 0, 1), { 14: '.......OO.O.....', 15: E16 }),
  ], DUCK_LG, DUCK_OPT);
  // 가만히: 고개를 까딱 숙이고 꽁지를 턴다
  mk('duck_idle', [DUCK, rep(DUCK, {
    3: E16,
    4: '.........HGG....',
    5: '........HGGGg...',
    6: '........GGGegYY.',
    7: '........wGGggyy.',
    8: '.kk......bbbB...',
    9: '..kSSSSSbbbbbB..',
  })], DUCK_LG, DUCK_OPT);

  // 늑대 (24×16) — F/f/g 털, d 등줄기, w 주둥이·가슴·발, E 귀, y 눈, n 코, t/T 처진 꼬리
  const WOLF = [
    E24,
    '................E..E....',
    '...............EE.EE....',
    '..............FFFFFFf...',
    '.......ddddd.FFFffyff...',
    '..dddddFFFFFdFFfffffffn.',
    '.ttFFFFfffffffffffgwww..',
    '.ttfffffffffffffgww.....',
    '.tt.fffffffffffgwww.....',
    '.tt.gffffffffffgww......',
    '.tt..gffgggggffgg.......',
    '.tT..gf.g....gf.g.......',
    '..T..gf.g....gf.g.......',
    '.....gf.g....gf.g.......',
    '.....ww.g....ww.g.......',
    E24,
  ];
  const WOLF_LG = { F: 'stone', f: 'dstone', g: 'ddstone', d: 'ddstone', w: 'lstone', E: 'ddstone', y: 'glow', n: 'ink', t: 'stone', T: 'ddstone' };
  const WOLF_OPT = { w: 24, h: 16 };
  mk('wolf_side', [
    WOLF,
    rep(WOLF, { 12: '....gf...g..g..gf.......', 13: '...gf....g..g...gf......', 14: '...ww.....g.g...ww......' }),
    WOLF,
    rep(WOLF, { 12: '......gfg.....gfg.......', 13: '......gfg.....gfg.......', 14: '......wwg.....wwg.......' }),
  ], WOLF_LG, WOLF_OPT);
  // 가만히: 귀를 기울이고 꼬리 끝을 살짝 흔든다
  mk('wolf_idle', [WOLF, rep(WOLF, {
    1: '...............E..E.....',
    11: '.Tt..gf.g....gf.g.......',
    12: '.T...gf.g....gf.g.......',
  })], WOLF_LG, WOLF_OPT);

  // 발자국 (6×6, 가운데 앵커): 0 발바닥 / 1 발굽. 팔레트 bark를 반투명으로 찍는다
  const palA = (key, a) => {
    const h = G.PAL[key];
    return 'rgba(' + parseInt(h.slice(1, 3), 16) + ',' + parseInt(h.slice(3, 5), 16) + ',' + parseInt(h.slice(5, 7), 16) + ',' + a + ')';
  };
  mk('fx_track', [
    [
      'x.xx.x',
      'x.xx.x',
      '......',
      '.xXXx.',
      'xXXXXx',
      '.xxxx.',
    ],
    [
      '..x.x.',
      '.xX.Xx',
      '.xX.Xx',
      '.xx.xx',
      '.x...x',
      '......',
    ],
  ], { x: palA('bark', 0.55), X: palA('bark', 0.75) }, { anchor: 'c', ol: false });
})();
