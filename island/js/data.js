/* 모닥불 섬 — data.js
 * 게임 데이터 정의: 아이템, 물고기, 자원(노드), 동물, 가구, 집, 제작법, 수첩.
 * 숫자 밸런스는 여기만 고치면 된다. core 담당만 수정한다.
 */
(function () {
  'use strict';
  const G = window.G;

  /* ───────── 아이템 ─────────
   * cat: tool 도구 / food 음식 / fish 물고기 / mat 재료 / furn 가구(아래에서 자동 생성) / misc
   * food: {hunger, energy} 먹으면 회복. pet: 반려동물에게 주면 오르는 친밀도.
   * 아이콘 스프라이트 이름은 'i_' + id
   */
  const I = (G.ITEMS = {
    // 도구
    axe: { name: '손도끼', cat: 'tool', desc: '나무를 벨 수 있어요.' },
    pickaxe: { name: '곡괭이', cat: 'tool', desc: '바위를 깰 수 있어요.' },
    rod: { name: '낚싯대', cat: 'tool', desc: '물가에서 낚시를 할 수 있어요.' },
    bow: { name: '나무 활', cat: 'tool', desc: '멀리 있는 동물을 사냥해요. 화살은 넉넉해요.' },
    pot: { name: '냄비', cat: 'tool', desc: '모닥불에 걸면 탕 요리를 할 수 있어요.' },
    handlamp: { name: '손 랜턴', cat: 'tool', desc: '밤길을 밝혀 줘요.' },
    // 재료
    wood: { name: '나무', cat: 'mat', desc: '나무를 베어 얻은 통나무.' },
    branch: { name: '나뭇가지', cat: 'mat', desc: '바닥에서 주운 잔가지.' },
    stone: { name: '돌', cat: 'mat', desc: '단단한 돌멩이.' },
    fiber: { name: '풀줄기', cat: 'mat', desc: '질긴 풀. 밧줄이나 천을 만들어요.' },
    shell: { name: '조개껍데기', cat: 'mat', desc: '파도에 밀려온 예쁜 껍데기.' },
    flower: { name: '들꽃', cat: 'mat', desc: '섬에 핀 작은 꽃.' },
    iron: { name: '철광석', cat: 'mat', desc: '언덕 바위에서 나오는 광석.' },
    hide: { name: '가죽', cat: 'mat', desc: '사냥으로 얻은 가죽.' },
    feather: { name: '깃털', cat: 'mat', desc: '폭신한 깃털.' },
    rope: { name: '밧줄', cat: 'mat', desc: '풀줄기를 꼬아 만든 밧줄.' },
    plank: { name: '판자', cat: 'mat', desc: '반듯하게 켠 나무.' },
    cloth: { name: '천', cat: 'mat', desc: '풀줄기로 짠 튼튼한 천.' },
    // 날것
    berry: { name: '산딸기', cat: 'food', desc: '새콤달콤한 열매.', food: { hunger: 8, energy: 2 } },
    mushroom: { name: '버섯', cat: 'food', desc: '숲에서 자란 버섯. 구우면 더 맛있어요.', food: { hunger: 5, energy: 0 } },
    coconut: { name: '코코넛', cat: 'food', desc: '시원한 물이 가득.', food: { hunger: 12, energy: 6 } },
    meat_raw: { name: '생고기', cat: 'food', desc: '구워서 먹어야 해요.', pet: 5 },
    crab: { name: '게', cat: 'food', desc: '모래밭에서 잡은 게. 구워서 먹어요.', pet: 3 },
    marshmallow: { name: '마시멜로', cat: 'food', desc: '표류 상자에서 나온 귀한 간식.', food: { hunger: 4, energy: 4 } },
    cocoa: { name: '코코아 가루', cat: 'food', desc: '따뜻한 물에 타 마셔요.' },
    // 요리
    grilled_fish: { name: '생선구이', cat: 'food', desc: '모닥불에 노릇하게 구웠어요.', food: { hunger: 30, energy: 10 }, pet: 6 },
    skewer: { name: '고기 꼬치', cat: 'food', desc: '캠핑의 꽃.', food: { hunger: 40, energy: 15 }, pet: 7 },
    grilled_mushroom: { name: '버섯구이', cat: 'food', desc: '향긋해요.', food: { hunger: 16, energy: 5 } },
    grilled_crab: { name: '게구이', cat: 'food', desc: '짭조름한 바다의 맛.', food: { hunger: 25, energy: 8 } },
    seafood_stew: { name: '해물탕', cat: 'food', desc: '속이 든든해지는 한 냄비.', food: { hunger: 60, energy: 30 } },
    roasted_marshmallow: { name: '구운 마시멜로', cat: 'food', desc: '겉은 바삭, 속은 말랑.', food: { hunger: 8, energy: 18 } },
    hot_cocoa: { name: '핫초코', cat: 'food', desc: '밤공기에 딱 어울려요.', food: { hunger: 6, energy: 35 } },
    berry_tea: { name: '산딸기차', cat: 'food', desc: '은은하게 달콤한 차.', food: { hunger: 10, energy: 25 } },
    smoked_fish: { name: '훈제 생선', cat: 'food', desc: '훈제소에서 천천히 익힌 생선. 든든하고 오래가요.', food: { hunger: 38, energy: 14 }, pet: 7 },
    jerky: { name: '육포', cat: 'food', desc: '쫄깃하게 말린 고기. 들고 다니기 좋아요.', food: { hunger: 34, energy: 20 }, pet: 8 },
    antler: { name: '사슴뿔', cat: 'mat', desc: '숲에서 얻은 멋진 뿔. 벽에 걸면 근사해요.' },
    // 와일드카드(제작 재료 표기용, 인벤토리에는 들어가지 않음)
    '@fish': { name: '물고기 아무거나', cat: 'misc', pseudo: true, desc: '' },
  });

  /* ───────── 물고기 ─────────
   * where: sea 바다 / pond 연못. time: any|day|night. w: 잘 잡히는 정도. diff 1(쉬움)..5. size: cm 범위
   */
  G.FISH = {
    horse_mackerel: { name: '전갱이', where: 'sea', time: 'any', w: 30, diff: 1, size: [12, 25] },
    mackerel: { name: '고등어', where: 'sea', time: 'any', w: 22, diff: 2, size: [20, 40] },
    flounder: { name: '광어', where: 'sea', time: 'day', w: 12, diff: 3, size: [30, 70] },
    squid: { name: '오징어', where: 'sea', time: 'night', w: 16, diff: 2, size: [15, 35] },
    seabream: { name: '참돔', where: 'sea', time: 'any', w: 6, diff: 4, size: [30, 80] },
    crucian: { name: '붕어', where: 'pond', time: 'any', w: 30, diff: 1, size: [10, 30] },
    sweetfish: { name: '은어', where: 'pond', time: 'day', w: 18, diff: 2, size: [12, 25] },
    carp: { name: '잉어', where: 'pond', time: 'any', w: 14, diff: 3, size: [30, 80] },
    catfish: { name: '메기', where: 'pond', time: 'night', w: 12, diff: 3, size: [30, 90], rain: 3 },
    rockfish: { name: '우럭', where: 'sea', time: 'any', w: 18, diff: 2, size: [20, 45] },
    puffer: { name: '복어', where: 'sea', time: 'day', w: 8, diff: 2, size: [15, 35] },
    seabass: { name: '농어', where: 'sea', time: 'day', w: 9, diff: 3, size: [40, 90] },
    octopus: { name: '문어', where: 'sea', time: 'night', w: 8, diff: 3, size: [30, 60] },
    trout: { name: '송어', where: 'pond', time: 'day', w: 12, diff: 3, size: [25, 60], rain: 2 },
    eel: { name: '뱀장어', where: 'pond', time: 'night', w: 7, diff: 4, size: [40, 90], rain: 2 },
    goldcarp: { name: '황금잉어', where: 'pond', time: 'any', w: 2, diff: 5, size: [40, 90], rain: 2 },
  };
  for (const id in G.FISH) {
    const f = G.FISH[id];
    I[id] = { name: f.name, cat: 'fish', desc: (f.where === 'sea' ? '바다' : '연못') + '에서 잡히는 물고기.', pet: 4, rarity: 40 - f.w };
  }

  /* ───────── 자원 노드 ─────────
   * tool: 필요한 도구(없으면 맨손 채집). hp: 몇 번 쳐야 하나. solid: 길을 막나.
   * keep: 채집해도 사라지지 않고 '빈 상태'가 됨(emptySprite). respawn: 다시 자라는 일수.
   * drops: [{id, min, max, p}]  p=나올 확률(기본 1)
   * 스프라이트 이름 = sprite
   */
  G.NODES = {
    tree_pine: { name: '소나무', tool: 'axe', hp: 4, solid: true, respawn: 4, sprite: 'tree_pine', after: 'stump', stat: 'chop', drops: [{ id: 'wood', min: 2, max: 3 }, { id: 'branch', min: 0, max: 1 }] },
    tree_broad: { name: '참나무', tool: 'axe', hp: 5, solid: true, respawn: 5, sprite: 'tree_broad', after: 'stump', stat: 'chop', drops: [{ id: 'wood', min: 3, max: 4 }, { id: 'branch', min: 1, max: 2 }] },
    tree_palm: { name: '야자나무', tool: null, hp: 1, solid: true, keep: true, respawn: 2, sprite: 'tree_palm', emptySprite: 'tree_palm_empty', stat: 'forage', drops: [{ id: 'coconut', min: 1, max: 2 }] },
    rock: { name: '바위', tool: 'pickaxe', hp: 4, solid: true, respawn: 5, sprite: 'rock', stat: 'mine', drops: [{ id: 'stone', min: 2, max: 3 }, { id: 'iron', min: 1, max: 1, p: 0.12 }] },
    ore: { name: '철광석 바위', tool: 'pickaxe', hp: 6, solid: true, respawn: 4, sprite: 'ore', stat: 'mine', drops: [{ id: 'iron', min: 1, max: 2 }, { id: 'stone', min: 1, max: 2 }] },
    bush_berry: { name: '산딸기 덤불', tool: null, hp: 1, solid: true, keep: true, respawn: 2, sprite: 'bush_berry', emptySprite: 'bush', stat: 'forage', drops: [{ id: 'berry', min: 2, max: 3 }] },
    mushroom: { name: '버섯', tool: null, hp: 1, solid: false, respawn: 2, sprite: 'mushroom', stat: 'forage', drops: [{ id: 'mushroom', min: 1, max: 1 }] },
    flower: { name: '들꽃', tool: null, hp: 1, solid: false, respawn: 2, sprite: 'flower', stat: 'forage', drops: [{ id: 'flower', min: 1, max: 1 }] },
    tallgrass: { name: '긴 풀', tool: null, hp: 1, solid: false, respawn: 1, sprite: 'tallgrass', stat: 'forage', drops: [{ id: 'fiber', min: 1, max: 2 }] },
    branch: { name: '나뭇가지', tool: null, hp: 1, solid: false, respawn: 1, sprite: 'branch', stat: 'forage', drops: [{ id: 'branch', min: 1, max: 1 }] },
    pebble: { name: '조약돌', tool: null, hp: 1, solid: false, respawn: 1, sprite: 'pebble', stat: 'forage', drops: [{ id: 'stone', min: 1, max: 1 }] },
    driftwood: { name: '유목', tool: null, hp: 1, solid: false, respawn: 2, sprite: 'driftwood', stat: 'forage', drops: [{ id: 'branch', min: 1, max: 2 }, { id: 'wood', min: 1, max: 1, p: 0.5 }] },
    shell: { name: '조개껍데기', tool: null, hp: 1, solid: false, respawn: 1, sprite: 'shell', stat: 'forage', drops: [{ id: 'shell', min: 1, max: 1 }] },
    // respawn -1 = 한 번 주우면 다시 생기지 않음. special 'blueprint' = 주우면 G.blueprints.find() 호출(드롭 없음)
    bottle: { name: '유리병 편지', tool: null, hp: 1, solid: false, respawn: -1, sprite: 'bottle', stat: 'bottle', special: 'blueprint', drops: [] },
    crate: { name: '표류 상자', tool: null, hp: 1, solid: true, respawn: 0, sprite: 'crate', stat: 'crate', drops: [{ id: 'marshmallow', min: 2, max: 3 }, { id: 'cocoa', min: 1, max: 2 }, { id: 'cloth', min: 1, max: 2 }, { id: 'rope', min: 0, max: 1 }] },
  };

  /* ───────── 동물 ─────────
   * hp: 화살 몇 대. speed: 평소/도망 속도(px/s). sense: 플레이어를 알아채는 거리(px)
   * habitat: 사는 지형(G.T 키). max: 섬에 동시에 있는 최대 수. hand: 맨손으로 잡는 동물
   */
  G.ANIMALS = {
    rabbit: { name: '토끼', hp: 1, speed: 26, flee: 78, sense: 44, habitat: ['GRASS', 'FOREST'], max: 5, sprite: 'rabbit', drops: [{ id: 'meat_raw', min: 1, max: 1 }, { id: 'hide', min: 1, max: 1, p: 0.5 }] },
    pheasant: { name: '꿩', hp: 1, speed: 22, flee: 70, sense: 52, habitat: ['GRASS'], max: 3, sprite: 'pheasant', drops: [{ id: 'meat_raw', min: 1, max: 1 }, { id: 'feather', min: 2, max: 3 }] },
    boar: { name: '멧돼지', hp: 3, speed: 18, flee: 64, sense: 36, habitat: ['FOREST'], max: 2, sprite: 'boar', drops: [{ id: 'meat_raw', min: 2, max: 3 }, { id: 'hide', min: 1, max: 2 }] },
    // nearPond: 연못가에만 산다. night: 밤에만 나타난다. hostile: 불빛을 피하고, 플레이어에게 닿으면 놀라게만 하고 달아난다(평화 모드면 안 나옴)
    deer: { name: '사슴', hp: 2, speed: 24, flee: 92, sense: 72, habitat: ['FOREST', 'GRASS'], max: 2, sprite: 'deer', drops: [{ id: 'meat_raw', min: 2, max: 2 }, { id: 'hide', min: 1, max: 2 }, { id: 'antler', min: 1, max: 1, p: 0.45 }] },
    duck: { name: '오리', hp: 1, speed: 18, flee: 62, sense: 42, habitat: ['GRASS', 'SAND'], nearPond: true, max: 3, sprite: 'duck', drops: [{ id: 'meat_raw', min: 1, max: 1 }, { id: 'feather', min: 1, max: 2 }] },
    wolf: { name: '늑대', hp: 3, speed: 30, flee: 96, sense: 120, habitat: ['FOREST'], night: true, hostile: true, max: 1, sprite: 'wolf', drops: [{ id: 'hide', min: 2, max: 2 }] },
    crab: { name: '게', hp: 1, speed: 20, flee: 46, sense: 30, habitat: ['SAND'], max: 4, sprite: 'crab', hand: true, drops: [{ id: 'crab', min: 1, max: 1 }] },
  };

  /* ───────── 가구 ─────────
   * w,h: 차지하는 칸. where: out(야외) / in(실내) / both
   * kind: fire(요리·불멍) seat(앉기) bed(잠자기) nap(낮잠) station(작업대) floor(바닥 장식, 밟고 지나감)
   *       wall(실내 벽에 거는 것) decor(장식)
   * solid: 길을 막나. light: 밤에 밝히는 반경(px). frames: 애니메이션 프레임 수. cozy: 아늑함 점수
   * 스프라이트 이름 = 'f_' + id (가로 w*16 px, 세로는 h*16 이상 — 바닥선에 맞춰 그림)
   */
  const F = (G.FURN = {
    // 캠핑용품(야외)
    campfire: { name: '모닥불', w: 1, h: 1, where: 'out', kind: 'fire', solid: true, light: 76, frames: 4, cozy: 8, desc: '요리도 하고, 불멍도 하고.' },
    log_seat: { name: '통나무 의자', w: 1, h: 1, where: 'both', kind: 'seat', solid: true, cozy: 3, desc: '앉아서 쉬면 기력이 차올라요.' },
    workbench: { name: '작업대', w: 2, h: 1, where: 'out', kind: 'station', solid: true, cozy: 4, desc: '더 정교한 물건을 만들 수 있어요.' },
    camp_chair: { name: '캠핑 의자', w: 1, h: 1, where: 'both', kind: 'seat', solid: true, cozy: 6, desc: '푹 꺼지는 접이식 의자.' },
    camp_table: { name: '캠핑 테이블', w: 2, h: 1, where: 'both', kind: 'decor', solid: true, cozy: 6, desc: '롤 테이블. 컵 하나 올려 두면 완성.' },
    lantern_post: { name: '랜턴 걸이', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, light: 64, frames: 2, cozy: 7, desc: '밤의 캠프를 따뜻하게 밝혀요.' },
    hammock: { name: '해먹', w: 2, h: 1, where: 'out', kind: 'nap', solid: true, cozy: 9, desc: '누우면 낮잠이 솔솔.' },
    fence: { name: '나무 울타리', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 1, desc: '캠프의 경계를 정해요.' },
    flowerbed: { name: '꽃밭', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 4, desc: '들꽃을 모아 심었어요.' },
    stone_path: { name: '디딤돌', w: 1, h: 1, where: 'out', kind: 'floor', solid: false, cozy: 1, desc: '밟고 다니는 돌길.' },
    wood_deck: { name: '나무 데크', w: 1, h: 1, where: 'out', kind: 'floor', solid: false, cozy: 1, desc: '텐트 앞에 깔면 근사해요.' },
    signpost: { name: '나무 표지판', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 2, desc: '우리 캠프 이름을 새겼어요.' },
    string_lights: { name: '조개 전구 줄', w: 2, h: 1, where: 'out', kind: 'decor', solid: true, light: 52, frames: 2, cozy: 10, desc: '반짝반짝, 캠핑 감성의 완성.' },
    drying_rack: { name: '생선 건조대', w: 2, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 5, desc: '바닷바람에 생선이 꾸덕꾸덕.' },
    firewood_rack: { name: '장작 더미', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 3, desc: '불 가까이(2칸 안) 두면 장작이 절반만 들어요.' },
    chest: { name: '나무 상자', w: 1, h: 1, where: 'both', kind: 'decor', solid: true, cozy: 3, desc: '캠핑 짐을 넣어 둔 상자.' },
    pet_house: { name: '반려동물 집', w: 1, h: 1, where: 'out', kind: 'decor', solid: true, cozy: 8, desc: '작은 친구의 보금자리.' },
    // 2차 확장 — kind: trap(덫) smoker(훈제소) hide(사냥 은신처). 상태에 따라 모습이 바뀌는 가구는 core의 G.furnLook(obj) 참고
    snare: { name: '상자 덫', w: 1, h: 1, where: 'out', kind: 'trap', solid: true, frames: 2, stateFrames: true, cozy: 0, desc: '텐트에서 멀찍이(8칸 넘게) 놓아 두면 다음 날 작은 동물이 들어와 있어요.' },
    smokehouse: { name: '훈제소', w: 2, h: 1, where: 'out', kind: 'smoker', solid: true, frames: 2, cozy: 10, desc: '생선과 고기를 넣어 두면 몇 시간 뒤 훈제가 돼요.' },
    hunting_hide: { name: '사냥 은신처', w: 1, h: 1, where: 'out', kind: 'hide', solid: true, frames: 2, stateFrames: true, cozy: 3, desc: '숨어 있으면 동물들이 알아채지 못해요.' },
    stone_oven: { name: '돌 화덕', w: 1, h: 1, where: 'out', kind: 'fire', solid: true, light: 60, frames: 4, cozy: 12, desc: '돌이 열을 품어 장작이 천천히 타요. 요리도 하고 불도 쬐어요.' },
    swing: { name: '나무 그네', w: 2, h: 1, where: 'out', kind: 'seat', solid: true, cozy: 9, desc: '흔들흔들, 바람 쐬기 좋은 자리.' },
    log_bench: { name: '통나무 벤치', w: 2, h: 1, where: 'both', kind: 'seat', solid: true, cozy: 6, desc: '둘이 나란히 앉는 긴 의자.' },
    // 실내 가구
    antler_mount: { name: '사슴뿔 장식', w: 1, h: 1, where: 'in', kind: 'wall', solid: false, cozy: 7, desc: '오두막 벽에 잘 어울려요.' },
    sleeping_bag: { name: '침낭', w: 1, h: 2, where: 'in', kind: 'bed', solid: false, cozy: 2, desc: '오늘 하루를 마무리해요.' },
    bed: { name: '나무 침대', w: 1, h: 2, where: 'in', kind: 'bed', solid: true, cozy: 10, desc: '푹신한 진짜 침대.' },
    rug: { name: '러그', w: 2, h: 2, where: 'in', kind: 'floor', solid: false, cozy: 5, desc: '바닥이 한결 포근해져요.' },
    shelf: { name: '벽 선반', w: 1, h: 1, where: 'in', kind: 'wall', solid: false, cozy: 4, desc: '벽에 거는 작은 선반.' },
    picture: { name: '꽃 액자', w: 1, h: 1, where: 'in', kind: 'wall', solid: false, cozy: 4, desc: '말린 들꽃을 넣은 액자.' },
    desk: { name: '나무 책상', w: 2, h: 1, where: 'in', kind: 'decor', solid: true, cozy: 6, desc: '수첩을 쓰기 좋은 책상.' },
    stool: { name: '스툴', w: 1, h: 1, where: 'both', kind: 'seat', solid: true, cozy: 2, desc: '작고 단단한 의자.' },
    plant_pot: { name: '화분', w: 1, h: 1, where: 'both', kind: 'decor', solid: true, cozy: 4, desc: '초록이 있으면 마음이 편해요.' },
    table_lamp: { name: '스탠드 조명', w: 1, h: 1, where: 'in', kind: 'decor', solid: true, light: 56, cozy: 6, desc: '은은한 불빛.' },
    fireplace: { name: '벽난로', w: 2, h: 1, where: 'in', kind: 'fire', solid: true, light: 80, frames: 4, cozy: 16, desc: '오두막의 심장. 요리도 할 수 있어요.' },
    pet_bed: { name: '반려동물 방석', w: 1, h: 1, where: 'in', kind: 'decor', solid: false, cozy: 6, desc: '작은 친구가 여기서 자요.' },
    bookshelf: { name: '책장', w: 2, h: 1, where: 'in', kind: 'decor', solid: true, cozy: 8, desc: '떠내려온 책들을 꽂아 뒀어요.' },
    shell_mobile: { name: '조개 모빌', w: 1, h: 1, where: 'in', kind: 'wall', solid: false, cozy: 5, desc: '바람이 불면 달그락.' },
  });
  // 가구도 인벤토리 아이템으로 등록
  for (const id in F) {
    F[id].id = id;
    F[id].sprite = 'f_' + id;
    I[id] = { name: F[id].name, cat: 'furn', desc: F[id].desc, furn: true };
  }
  for (const id in I) I[id].id = id;

  /* ───────── 집(쉼터) ─────────
   * fw,fh: 섬에서 차지하는 칸(문 타일 바로 위쪽에 가로 가운데 정렬). room: 실내 바닥 크기(칸)
   */
  G.HOMES = [
    { name: '작은 텐트', sprite: 'home0', fw: 3, fh: 2, room: { w: 6, h: 5 }, cozy: 5 },
    { name: '벨 텐트', sprite: 'home1', fw: 4, fh: 3, room: { w: 8, h: 6 }, cozy: 20, needCozy: 40, cost: { cloth: 6, rope: 4, wood: 10 } },
    { name: '통나무 오두막', sprite: 'home2', fw: 5, fh: 3, room: { w: 11, h: 8 }, cozy: 50, needCozy: 110, cost: { plank: 30, stone: 20, iron: 5, rope: 6 } },
  ];
  G.FLOORS = [{ name: '캔버스 바닥' }, { name: '원목 마루' }, { name: '돗자리' }, { name: '체크 매트' }];
  G.WALLS = [{ name: '텐트 천' }, { name: '통나무 벽' }, { name: '크림 벽지' }, { name: '숲색 벽지' }];

  /* ───────── 제작법 ─────────
   * tab: tool 도구 / mat 재료 / camp 캠핑용품 / furn 실내 가구 / cook 요리
   * station: 'workbench'(작업대 근처) | 'fire'(모닥불·벽난로 근처) | 없음(어디서나)
   * tool: 가지고 있어야 하는 도구(소모 안 됨). need: 해금 조건 {cozy} {home}
   * cost 의 '@fish' = 물고기 아무거나
   */
  const R = (id, out, tab, cost, extra) => Object.assign({ id, out, n: 1, tab, cost }, extra || {});
  G.RECIPES = [
    // 재료
    R('rope', 'rope', 'mat', { fiber: 2 }),
    R('plank', 'plank', 'mat', { wood: 2 }, { station: 'workbench' }),
    R('cloth', 'cloth', 'mat', { fiber: 4 }, { station: 'workbench' }),
    // 도구
    R('rod', 'rod', 'tool', { branch: 3, rope: 2 }),
    R('pickaxe', 'pickaxe', 'tool', { branch: 3, stone: 3, rope: 1 }),
    R('bow', 'bow', 'tool', { branch: 4, rope: 2 }, { station: 'workbench' }),
    R('pot', 'pot', 'tool', { iron: 3 }, { station: 'workbench' }),
    R('handlamp', 'handlamp', 'tool', { iron: 2, rope: 1 }, { station: 'workbench' }),
    // 캠핑용품
    R('campfire', 'campfire', 'camp', { branch: 5, stone: 4 }),
    R('log_seat', 'log_seat', 'camp', { wood: 3 }),
    R('workbench', 'workbench', 'camp', { wood: 8, stone: 2, rope: 1 }),
    R('camp_chair', 'camp_chair', 'camp', { branch: 4, cloth: 1 }, { station: 'workbench' }),
    R('camp_table', 'camp_table', 'camp', { plank: 4, branch: 2 }, { station: 'workbench' }),
    R('lantern_post', 'lantern_post', 'camp', { branch: 3, iron: 1, rope: 1 }, { station: 'workbench' }),
    R('hammock', 'hammock', 'camp', { cloth: 2, rope: 3 }, { station: 'workbench' }),
    R('firewood_rack', 'firewood_rack', 'camp', { wood: 6 }),
    R('signpost', 'signpost', 'camp', { wood: 2, branch: 1 }),
    R('fence', 'fence', 'camp', { branch: 3 }, { n: 2 }),
    R('stone_path', 'stone_path', 'camp', { stone: 2 }, { n: 2 }),
    R('wood_deck', 'wood_deck', 'camp', { plank: 1 }, { n: 2, station: 'workbench' }),
    R('flowerbed', 'flowerbed', 'camp', { flower: 4, wood: 2 }),
    R('drying_rack', 'drying_rack', 'camp', { branch: 5, rope: 2 }),
    R('chest', 'chest', 'camp', { plank: 4, iron: 1 }, { station: 'workbench' }),
    R('string_lights', 'string_lights', 'camp', { rope: 2, shell: 3, iron: 1 }, { station: 'workbench', need: { cozy: 30 } }),
    R('pet_house', 'pet_house', 'camp', { plank: 6, cloth: 1 }, { station: 'workbench', need: { cozy: 40 } }),
    R('snare', 'snare', 'camp', { branch: 4, rope: 1 }),
    R('log_bench', 'log_bench', 'camp', { wood: 6 }, { need: { blueprint: 'wood' } }),
    R('swing', 'swing', 'camp', { plank: 3, rope: 4 }, { station: 'workbench', need: { blueprint: 'wood' } }),
    R('hunting_hide', 'hunting_hide', 'camp', { branch: 8, fiber: 6, rope: 2 }, { station: 'workbench', need: { blueprint: 'hunt' } }),
    R('smokehouse', 'smokehouse', 'camp', { plank: 8, stone: 6, iron: 1 }, { station: 'workbench', need: { blueprint: 'smoke' } }),
    R('stone_oven', 'stone_oven', 'camp', { stone: 14, iron: 1 }, { need: { blueprint: 'stone' } }),
    // 실내 가구
    R('antler_mount', 'antler_mount', 'furn', { antler: 1, plank: 1 }, { station: 'workbench' }),
    R('stool', 'stool', 'furn', { wood: 2 }),
    R('plant_pot', 'plant_pot', 'furn', { stone: 2, flower: 2 }),
    R('picture', 'picture', 'furn', { branch: 2, flower: 1 }),
    R('shell_mobile', 'shell_mobile', 'furn', { shell: 5, rope: 1 }),
    R('rug', 'rug', 'furn', { cloth: 2 }, { station: 'workbench' }),
    R('pet_bed', 'pet_bed', 'furn', { cloth: 2, fiber: 3 }, { station: 'workbench' }),
    R('shelf', 'shelf', 'furn', { plank: 3 }, { station: 'workbench' }),
    R('table_lamp', 'table_lamp', 'furn', { iron: 1, cloth: 1 }, { station: 'workbench' }),
    R('desk', 'desk', 'furn', { plank: 5 }, { station: 'workbench' }),
    R('bed', 'bed', 'furn', { plank: 6, cloth: 2 }, { station: 'workbench', need: { home: 1 } }),
    R('bookshelf', 'bookshelf', 'furn', { plank: 8 }, { station: 'workbench', need: { home: 1 } }),
    R('fireplace', 'fireplace', 'furn', { stone: 20, iron: 2 }, { station: 'workbench', need: { home: 2 } }),
    // 요리 (모닥불·벽난로 근처)
    R('grilled_fish', 'grilled_fish', 'cook', { '@fish': 1 }, { station: 'fire' }),
    R('grilled_mushroom', 'grilled_mushroom', 'cook', { mushroom: 2 }, { station: 'fire' }),
    R('grilled_crab', 'grilled_crab', 'cook', { crab: 1 }, { station: 'fire' }),
    R('skewer', 'skewer', 'cook', { meat_raw: 1, branch: 1 }, { station: 'fire' }),
    R('roasted_marshmallow', 'roasted_marshmallow', 'cook', { marshmallow: 1, branch: 1 }, { station: 'fire' }),
    R('berry_tea', 'berry_tea', 'cook', { berry: 3 }, { station: 'fire' }),
    R('hot_cocoa', 'hot_cocoa', 'cook', { cocoa: 1 }, { station: 'fire' }),
    R('seafood_stew', 'seafood_stew', 'cook', { '@fish': 1, crab: 1, mushroom: 1 }, { station: 'fire', tool: 'pot' }),
  ];
  /* ───────── 설계도(유리병 편지) ─────────
   * 섬 끝자락 4곳의 유리병을 주우면 순서대로 하나씩 얻는다. need: {blueprint: id} 인 제작법이 열린다.
   */
  G.BLUEPRINTS = [
    { id: 'hunt', name: '사냥꾼의 쪽지', desc: '풀숲에 숨어 기다리는 법이 적혀 있어요.', unlocks: ['hunting_hide'] },
    { id: 'smoke', name: '훈제소 설계도', desc: '연기로 음식을 오래 두고 먹는 법.', unlocks: ['smokehouse'] },
    { id: 'wood', name: '목수의 도안', desc: '그네와 긴 의자를 짜는 법.', unlocks: ['swing', 'log_bench'] },
    { id: 'stone', name: '돌 쌓는 법', desc: '장작이 천천히 타는 화덕 만들기.', unlocks: ['stone_oven'] },
  ];
  /* 훈제: 넣는 것 → 나오는 것, 걸리는 게임 시간(분). '@fish' = 물고기 아무거나 */
  G.SMOKE = { '@fish': { out: 'smoked_fish', min: 180 }, meat_raw: { out: 'jerky', min: 240 } };

  G.TABS = [
    { id: 'tool', name: '도구' }, { id: 'mat', name: '재료' }, { id: 'camp', name: '캠핑용품' }, { id: 'furn', name: '실내 가구' },
  ];

  /* ───────── 캠핑 수첩(목표) ─────────
   * goal.type: stat(누적 통계 key) / have(아이템 보유) / placed(가구 설치) / home(집 단계) / cozy / fishdex(도감 종 수) / affection / blueprint(찾은 설계도 수)
   * 통계 key: chop 나무 베기, mine 바위 깨기, forage 채집, fish 낚시, hunt 사냥, cook 요리, craft 제작,
   *          eat 식사, petpet 쓰다듬기, petfeed 먹이 주기, sleep 잠자기, place 가구 놓기, sit 불멍(초)
   */
  const Q = (id, title, desc, goal, reward) => ({ id, title, desc, goal, reward: reward || null });
  G.QUESTS = [
    Q('branch', '나뭇가지 줍기', '바닥에 떨어진 나뭇가지를 5개 모아요.', { type: 'have', item: 'branch', n: 5 }),
    Q('stone', '조약돌 줍기', '모닥불 둘레에 놓을 돌을 4개 주워요.', { type: 'have', item: 'stone', n: 4 }),
    Q('fire', '모닥불 피우기', '제작에서 모닥불을 만들고, 꾸미기로 텐트 앞에 놓아요.', { type: 'placed', furn: 'campfire', n: 1 }, { marshmallow: 2 }),
    Q('rope', '밧줄 꼬기', '긴 풀에서 풀줄기를 모아 밧줄 2개를 만들어요.', { type: 'have', item: 'rope', n: 2 }),
    Q('rod', '낚싯대 만들기', '나뭇가지와 밧줄로 낚싯대를 만들어요.', { type: 'have', item: 'rod', n: 1 }),
    Q('fish', '첫 물고기', '물가에 서서 낚시를 해요.', { type: 'stat', key: 'fish', n: 1 }),
    Q('cook', '불에 구워 먹기', '모닥불 앞에서 요리를 해요.', { type: 'stat', key: 'cook', n: 1 }),
    Q('pet', '쓰다듬어 주기', '반려동물을 3번 쓰다듬어요.', { type: 'stat', key: 'petpet', n: 3 }),
    Q('seat', '불멍 자리', '통나무 의자를 만들어 모닥불 곁에 놓아요.', { type: 'placed', furn: 'log_seat', n: 1 }),
    Q('chop', '장작 패기', '나무를 5그루 베어요.', { type: 'stat', key: 'chop', n: 5 }),
    Q('sleep', '텐트에서 하룻밤', '텐트에 들어가 침낭에서 잠을 자요.', { type: 'stat', key: 'sleep', n: 1 }, { cocoa: 1 }),
    Q('bench', '작업대 놓기', '작업대가 있으면 만들 수 있는 게 훨씬 많아져요.', { type: 'placed', furn: 'workbench', n: 1 }),
    Q('pick', '곡괭이 만들기', '바위를 깨서 돌과 철광석을 얻어요.', { type: 'have', item: 'pickaxe', n: 1 }),
    Q('chair', '캠핑 의자 놓기', '천으로 캠핑 의자를 만들어 놓아요.', { type: 'placed', furn: 'camp_chair', n: 1 }),
    Q('bow', '활 만들기', '작업대에서 나무 활을 만들어요.', { type: 'have', item: 'bow', n: 1 }),
    Q('hunt', '첫 사냥', '활로 동물을 사냥해요.', { type: 'stat', key: 'hunt', n: 1 }),
    Q('trap', '덫 놓기', '상자 덫을 만들어 캠프에서 멀찍이 놓아 두어요.', { type: 'placed', furn: 'snare', n: 1 }),
    Q('trapget', '덫 확인하기', '하룻밤 지난 뒤 덫을 살펴봐요.', { type: 'stat', key: 'trap', n: 1 }),
    Q('cozy1', '아늑한 캠프', '캠프를 꾸며 아늑함 40을 채워요.', { type: 'cozy', n: 40 }),
    Q('home1', '벨 텐트로 넓히기', '제작의 집 탭에서 텐트를 넓혀요.', { type: 'home', n: 1 }),
    Q('bottle', '유리병 편지', '섬 끝자락 어딘가에 유리병이 떠밀려 와 있대요.', { type: 'blueprint', n: 1 }),
    Q('dex1', '낚시꾼', '물고기를 5종류 잡아요.', { type: 'fishdex', n: 5 }),
    Q('friend', '단짝', '반려동물과 친밀도 50을 쌓아요.', { type: 'affection', n: 50 }),
    Q('bottle2', '두 번째 편지', '유리병을 하나 더 찾아요. 섬의 다른 끝을 살펴봐요.', { type: 'blueprint', n: 2 }),
    Q('smoke', '훈제 만들기', '훈제소를 짓고 생선이나 고기를 훈제해요.', { type: 'stat', key: 'smoke', n: 1 }),
    Q('cozy2', '소문난 캠핑장', '아늑함 110을 채워요.', { type: 'cozy', n: 110 }),
    Q('home2', '통나무 오두막', '진짜 집을 지어요.', { type: 'home', n: 2 }),
    Q('bottles', '섬의 비밀', '유리병 편지 4개를 모두 찾아요.', { type: 'blueprint', n: 4 }),
    Q('dex2', '물고기 박사', '물고기 16종류를 모두 잡아요.', { type: 'fishdex', n: 16 }),
    Q('family', '가족', '반려동물과 친밀도 100을 쌓아요.', { type: 'affection', n: 100 }),
  ];
})();
