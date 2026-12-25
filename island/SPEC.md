# 모닥불 섬 — 섹터 간 계약서 (SPEC)

무인도에 표류해 텐트 하나로 시작하는 **캠핑 감성 생존 힐링게임**. 반려동물(강아지/고양이) 선택,
나무 베기·채집·낚시·사냥으로 살아가며 캠프와 집을 꾸민다. 죽지 않는다(힐링). 도트(픽셀) 그래픽.
완전히 오리지널 디자인이어야 한다 — 기존 게임의 캐릭터·아트·UI를 따라 그리지 않는다.

## 0. 공통 규칙 (모든 섹터)

- 순수 JS(빌드 없음), 클래식 `<script>` + IIFE + `'use strict'`. 외부 라이브러리 금지. 전역은 `window.G` 하나.
- **자기 섹터 파일만 수정**한다. `js/core.js`, `js/data.js`, `js/main.js`, `index.html`, 다른 섹터 파일은 읽기 전용.
  계약(이 문서·core·data)이 부족하거나 틀렸으면 고치지 말고 **최종 보고에 적는다**(임시로는 자기 파일 안에서 방어 코드로 우회).
- `js/core.js`, `js/data.js`를 **먼저 끝까지 읽는다**. 상태 구조(G.state), 인벤토리(G.inv), 제작(G.craft), 시간(G.time),
  수첩(G.quests), 스프라이트 레지스트리(G.sprites), 입력(G.input), 화면(G.view), 버스(G.bus)는 거기 정의돼 있다.
- **캔버스에 글자를 그리지 않는다.** 모든 글자는 DOM(UI 섹터). 캔버스는 정수 좌표 픽셀만.
- 색은 `G.PAL`만 쓴다(그림자·빛용 rgba 예외). 타일 16px. 좌표는 월드 px, 엔티티 (x,y)=발밑 중앙.
- `alert/confirm/prompt` 금지. `localStorage`는 try/catch. 오디오는 사용자 제스처 뒤에만.
- 다른 섹터 모듈이 아직 없을 수 있다 → `if (G.world && G.world.x)` 식으로 방어. 없는 스프라이트는 core가 자홍색 상자로 그려 주고 `G.sprites.missing()`에 기록한다.
- 한국어 문구는 짧고 다정하게(해요체). 코드 주석은 한국어로 간단히.
- 테스트: `node tools/shot.mjs <out.png> [--w 1280 --h 720] [--mobile] [--js "<평가할 JS>"] [--wait ms]`
  (Playwright 내장. 콘솔 에러·누락 스프라이트를 출력). 스크린샷은 `shots/<섹터>-*.png`로 저장하고 **직접 이미지를 열어 눈으로 확인**한다.
  `G.debug.start({petKind:'dog'})`로 타이틀을 건너뛰고 바로 시작할 수 있다.

## 1. 파일과 담당

| 파일 | 담당 섹터 |
|---|---|
| `js/core.js`, `js/data.js`, `js/main.js`, `index.html` | 총괄(core) |
| `js/sprites_chars.js` | 도트 A — 캐릭터·반려동물·동물·이펙트 |
| `js/sprites_objs.js` | 도트 B — 자연물·집·가구·아이템 아이콘 |
| `js/world.js` | 월드 — 섬 생성, 지형 렌더, 카메라, 충돌, 배치, 조명, 날씨, 파티클 |
| `js/game.js` | 게임플레이 — 플레이어, 채집, 낚시, 사냥, 동물·반려동물 AI, 생존 수치, 수면 |
| `js/ui.js`, `css/ui.css` | UI — 타이틀, HUD, 패널(가방·제작·요리·수첩·설정), 꾸미기 모드, 터치 조작 |
| `js/audio.js` | 사운드 — WebAudio 절차 생성 환경음·효과음·음악 |

스크립트 로드 순서: core → data → sprites_chars → sprites_objs → audio → world → game → ui → main.

## 2. 프레임 루프 (main.js)

```
update: if (mode !== 'title') G.game.update(dt);  G.world.update(dt);  G.ui.update(dt);
render: G.world.render(ctx);  G.game.renderOverlay(ctx);  G.ui.renderOverlay(ctx);  G.view.present();  G.input.endFrame();
```
- `ctx` = `G.view.ctx` (저해상도 버퍼, 크기 `G.view.w × G.view.h`, 화면에는 `G.view.scale`배 확대). 폰 세로(약 195×420)와 데스크톱(약 320×180~480×270) 모두 대응.
- `renderOverlay`는 **화면 좌표계**(버퍼 px). 월드→화면: `sx = wx - G.world.cam.x`.
- 모드(`G.mode`, `G.setMode`): `title` / `play`(조작) / `panel`(UI 열림, 시간 정지) / `build`(꾸미기) / `fishing` / `cut`(전환 연출).
  - 시간(`G.time.advance`)·생존 수치는 `play`, `fishing`, `build`에서만 흐른다(게임플레이 담당).
  - 타이틀에서도 `G.world`는 살아 있다(배경으로 섬이 보임). `G.state`는 타이틀 동안 임시 상태.
- 새 게임: `G.start({petKind, petVariant, petName, look, playerName})`, 이어하기: `G.continue()`, 저장 있음?: `G.hasSave()` (main 제공).

## 3. 스프라이트 계약 (도트 A·B)

`G.sprites.grid(name, frames, legend, opts)` 또는 `G.sprites.canvas(w,h)`로 직접 그려 `G.sprites.define(name, canvas, {fw, fh, anchor})`.
파일 로드 시점에 즉시 등록한다. 프레임은 가로 나열. 팔레트 스왑(색 변형)은 legend만 바꿔 재생성.

품질 기준: 1px 진한 외곽선(`PAL.outline` 계열), 위-왼쪽 광원, 2~3단 명암, 귀엽고 둥근 비례(머리 큼). 접촉 시트(contact sheet)를
스크린샷으로 뽑아 **직접 보고 고친다**(최소 2회 반복). 어색하면 다시 그린다.

### 도트 A (`sprites_chars.js`) — anchor 모두 'bc'(발밑 중앙)
- 플레이어 `p{L}_...` (L=0..3, 머리·옷 색 변형. 0 갈색머리+주황 조끼, 1 검은머리+초록 후드, 2 금발+파란 셔츠, 3 붉은머리+노란 우비), 프레임 16×24
  - `p{L}_down`, `p{L}_up`, `p{L}_side`(오른쪽을 봄, 왼쪽은 flip) — 4프레임 걷기(0=서 있기, 1·3=발 내딛기, 2=서 있기 변형)
  - `p{L}_act_down|up|side` — 3프레임 도구 휘두르기(팔 동작만, 도구는 별도 오버레이)
  - `p{L}_sit` — 1프레임(정면으로 앉은 모습), `p{L}_hold_side|down|up` — 1프레임(낚싯대·활 들고 선 자세)
- 도구 오버레이 16×16 anchor 'c': `tool_axe`, `tool_pickaxe`, `tool_rod`(길쭉), `tool_bow`
- 강아지 `dog{V}_...` / 고양이 `cat{V}_...` (V=0..2). 프레임 16×16
  - 강아지 0 누렁이(황갈색, 말린 꼬리), 1 흰둥이, 2 검둥이(검정+황갈 포인트). 고양이 0 치즈, 1 고등어(회색 줄무늬), 2 턱시도
  - `_down`, `_up`, `_side` 4프레임 걷기 / `_sit` 1 / `_sleep` 2(숨쉬기) / `_happy` 2(꼬리 흔들기·폴짝)
- 동물: `rabbit_side` 4f + `rabbit_idle` 2f (16×16) / `boar_side` 4f + `boar_idle` 2f (24×16) / `pheasant_side` 4f + `pheasant_idle` 2f (16×16) / `crab` 2f (16×16)
  - 분위기용: `butterfly` 2f (8×8, anchor 'c'), `seagull` 2f (16×16, 'c'), `fishshadow` 2f (16×8, 'c')
- 이펙트(anchor 'c'): `fx_heart` 8×8, `fx_zzz` 8×8, `fx_note` 8×8, `fx_sparkle` 2f 8×8, `fx_puff` 4f 16×16, `fx_splash` 4f 16×16,
  `fx_leaf` 2f 8×8, `fx_chip`(나무 조각) 4×4, `fx_stonechip` 4×4, `fx_ember` 2×2 2f, `fx_bang`(느낌표 말풍선) 10×12, `fx_question` 10×12,
  `bobber` 2f 8×8, `arrow` 12×5(오른쪽을 향함), `shadow` 16×6(반투명 타원 그림자), `shadow_s` 10×4

### 도트 B (`sprites_objs.js`)
- 자연물(anchor 'bc', 밑동이 타일 중앙 아래에 오도록): `tree_pine` 32×48, `tree_broad` 32×48, `tree_palm` 32×48(코코넛 달림), `tree_palm_empty` 32×48,
  `stump` 16×16, `rock` 16×16, `ore` 16×16(철 반점), `bush` 16×16, `bush_berry` 16×16, `mushroom` 16×16, `flower` 3f(색 변형) 16×16,
  `tallgrass` 2f(흔들림) 16×16, `branch` 16×16, `pebble` 16×16, `driftwood` 16×16, `shell` 2f(변형) 16×16, `crate` 16×16
- 집 외관(anchor 'bc', 문이 아래 가운데): `home0` 작은 A형 텐트 48×40, `home1` 벨 텐트 64×56, `home2` 통나무 오두막 80×72(굴뚝)
- 가구 `f_<id>` — `G.FURN`의 **모든 id**. anchor 'bl'(차지 칸의 왼쪽 아래 모서리). 폭 = w×16, 높이 = h×16 이상(위로 튀어나와도 됨, 최대 +24).
  `frames`가 있는 것(campfire 4, fireplace 4, lantern_post 2, string_lights 2)은 그 수만큼 프레임. `kind:'floor'`는 정확히 w×16 × h×16 평면.
  `kind:'wall'`(shelf, picture, shell_mobile)은 16×16, 벽면에 걸린 모습.
- 아이템 아이콘 `i_<id>` 16×16 anchor 'tl' — `G.ITEMS` 중 cat이 furn이 **아닌 모든 것**(도구·재료·음식·물고기 10종) + `i_fish_any`.
  물고기는 종마다 실루엣·색이 달라야 한다. (가구 아이콘은 core가 `f_<id>`를 축소해 쓰므로 불필요)

## 4. 월드 계약 (`js/world.js` → `G.world`)

### 맵
- `init(state)`: `state.seed`로 섬을 **결정적** 생성. `DEFAULT_SEED`(예쁘게 나오는 검증된 시드) 제공.
  - 섬 맵 약 72×56칸. 바깥은 DEEP→SEA→SAND(해변 띠)→GRASS, 내부에 FOREST(숲), ROCK(바위 언덕), POND(연못 1~2개), 꽃 들판.
  - 캠프 터: 남쪽 해변 근처 풀밭 공터. `state.home.tx/ty`(= **문 앞 타일**, 걸을 수 있음)가 null이면 정해 저장. 쉼터는 문 타일 바로 위에 `G.HOMES[tier].fw×fh` 칸(가로 가운데 정렬)을 차지하고 통과 불가.
    캠프 주변 반경 4칸은 자원 없음(꾸밀 공간). 문 타일 아래쪽은 트여 있어야 한다.
  - `state.player.x/y`가 null이면 문 앞 2칸 아래로, `state.pet.x/y`도 근처로 설정.
  - 자원 노드(`G.NODES` 종류)를 지형에 맞게 배치: 숲=소나무·참나무·버섯·나뭇가지, 풀밭=긴 풀·들꽃·산딸기 덤불·나뭇가지·조약돌·드문 나무,
    바위 언덕=바위·철광석 바위·조약돌, 해변=야자나무·유목·조개·조약돌. **첫날 캠프 가까이(12칸 안)에 나뭇가지 6+, 조약돌 5+, 긴 풀 8+, 산딸기 덤불 2+가 반드시 있어야 한다.**
  - `state.res`(채집으로 사라진 자원 기록, 형식은 월드 담당 자유)를 반영해 복원.
- 실내 맵 `home`: 크기 `(room.w+2) × (room.h+3)`. 바닥 tx∈[1, room.w], ty∈[2, room.h+1]. 벽면 ty=0,1(ty=1 줄에 `kind:'wall'` 가구), 좌우·아래는 벽.
  출구 매트 타일 = `(1+floor(room.w/2), room.h+2)` (걸을 수 있음). 바닥/벽 무늬는 `state.home.floor`/`wall`(`G.FLOORS`/`G.WALLS` 인덱스, 각 4종)을 직접 그림. 창문 하나쯤 있으면 좋다.
  뷰보다 맵이 작으면 화면 가운데 정렬, 바깥은 어두운 색.
- `cur`('island'|'home'), `map`({id,w,h,tiles}), `setMap(id)`(전환. 플레이어 위치는 호출자가 정함), `rebuildHome()`(집 단계·무늬 변경 후).
- `tile(tx,ty)`→`G.T` 값(범위 밖 VOID), `isWater(tx,ty)`, `waterKind(tx,ty)`→'sea'|'pond'|null, `waterDist(px,py)`→가까운 물까지 px(6칸 넘으면 Infinity).
- `homeDoor()`→{tx,ty}, `homeExit()`→{tx,ty}, `homeRect()`→{tx,ty,w,h}(섬에서 쉼터가 차지하는 칸).

### 충돌·이동
- `blocked(cx, cy, r)`→bool: 정사각형 [cx±r, cy±r]가 물·벽·VOID·solid 노드·solid 가구·쉼터와 겹치나.
- `move(ent, dx, dy, r)`: ent.x/ent.y를 축별로 미끄러지며 이동. 충돌 상자 중심은 (ent.x, ent.y − r). 반환 {hitX, hitY}.
- `facingTile(px, py, dir)`→{tx,ty}: 발밑 기준 바라보는 앞 칸.
- `spawnPoint(habitatKeys, avoidPx, minDist)`→{x,y}|null: 해당 지형의 빈 곳(예: ['GRASS','FOREST']), avoidPx에서 minDist px 이상 떨어진 곳.

### 자원 노드
- `nodes`(현재 섬의 노드 배열): `{type, tx, ty, hp, empty}`. `nodeAt(tx,ty)`.
- `hitNode(node)`: 흔들림 연출+파티클만(hp는 게임플레이가 깎음). `harvestNode(node)`: 제거(또는 `keep`이면 empty=true), `after` 스프라이트(그루터기)를 다시 자랄 때까지 표시, `state.res`에 기록. 드롭 지급은 게임플레이 담당.
- `newDay()`: (버스 `day:new`에 스스로 구독) 다시 자랄 때가 된 노드 복원(가구·플레이어와 겹치면 미룸), `state.time.day >= state.crateDay`면 해변에 `crate` 1개 생성하고 `crateDay += 3`.

### 가구 배치 (상태는 `state.placed[mapId] = [{id, tx, ty}]`, tx/ty = 차지 칸의 왼쪽 위)
- `canPlace(furnId, tx, ty)`: 현재 맵에서 가능한가. where(out=섬, in=실내, both) 일치, 모든 칸이 걸을 수 있는 지형(섬: SAND/GRASS/FOREST/ROCK, 실내: FLOOR),
  노드·다른 가구·쉼터·문 타일·출구 매트와 안 겹침, 플레이어/반려동물이 서 있지 않음(solid일 때). `kind:'wall'`은 실내 ty=1 벽면 칸에만. `kind:'floor'` 위에는 다른 가구를 겹쳐 놓을 수 없다(단순화).
- `place(furnId, tx, ty)`→obj|null: 상태에 추가, `G.bus.emit('placed', obj)`, `G.stat('place')`, `G.quests.check()`. 인벤토리 차감은 호출자(UI).
- `unplace(obj)`→bool, `placedAt(tx,ty)`→obj|null(해당 칸을 차지한 가구), `nearFurn(id, px, py, radiusTiles)`→bool,
  `furnOfKind(kind)`→현재 맵의 [{obj, def, cx, cy}] (cx,cy=가구 중심 px), `nearestOfKind(kind, px, py)`→{obj, def, dist}|null.

### 렌더
- `update(dt)`, `render(ctx)`: 지형(물 애니메이션, 해안 포말, 지형 경계는 부드럽게 — 계단식 사각 타일 티 나지 않게) → 바닥 가구 → **y정렬 드로어블**(노드, 가구, 쉼터 + `G.game.draw(push)`, `G.ui.draw(push)`가 넣는 것) → 파티클 → 조명 → 날씨.
  - `push(sortY, fn)`: fn(ctx)는 **월드 좌표계**(카메라 변환 적용된 ctx)에서 그린다.
- 카메라: `cam {x,y}`(정수), `setCameraTarget(x, y, snap)`. 맵 경계 클램프.
- 조명: `G.time.darkness()`로 밤을 남색으로 덮고 `light` 있는 가구·(인벤토리에 handlamp가 있으면)플레이어 주변을 따뜻하게 밝힘. 노을(`G.time.sunset()`)은 주황빛. 실내는 덜 어둡다. 모닥불 빛은 살짝 일렁임.
- 날씨: `state.time.weather` — clear / cloudy(약간 흐림) / rain(빗줄기·물 튐. 실내에서는 그리지 않음).
- 파티클: `fx.spawn(type, x, y, opts)` — type: leaf, chip, stonechip, dust, splash, heart, puff, sparkle, zzz, note, ember, smoke. 모닥불(가구 kind fire)은 월드가 알아서 불티·연기를 낸다.
- 분위기: 낮에 나비, 해변에 갈매기, 물속 물고기 그림자, 밤에 반딧불 — 여유 되면.
- `shake(amount)` 약한 화면 흔들림.

## 5. 게임플레이 계약 (`js/game.js` → `G.game`)

- `init(state)`, `update(dt)`, `draw(push)`(플레이어·반려동물·동물·찌·화살을 y정렬 드로어블로), `renderOverlay(ctx)`(낚시 게이지 등, 글자 없이).
- 조작: `G.input.axis()` 이동(속도 약 62px/s, 배고프면 느려짐). `act` = 앞의 대상에 맞는 행동 자동 선택, `tool` = 활 쏘기(활 있을 때).
  - 앞 칸 우선순위: 반려동물(쓰다듬기) → 가구(fire: `G.bus.emit('ui:open','cook')` / seat: 앉기(불 근처면 불멍) / bed: 잠자기 확인 / nap: 낮잠) → 문·출구(집 드나들기) →
    자원 노드(도구 없으면 안내 토스트) → 맨손 동물(게) → 물(낚싯대 있으면 낚시).
  - 현재 가능한 행동을 `G.bus.emit('hint', {text, key:'act'})`(바뀔 때만, 없으면 null)로 알림 → UI가 표시.
- 채집: 노드 hp를 깎고(`G.world.hitNode`), 0이면 `harvestNode` + `G.NODES[type].drops` 지급(`G.inv.add`) + `G.stat(def.stat)`. 기력 소모(나무 1.2/타, 바위 1.5/타, 맨손 0.3).
- 낚시(`mode 'fishing'`): 던지기 → 기다림(2~6초, 고양이 친밀도 2단계↑면 30% 단축) → 입질(느낌표, 0.9초 안에 act) → 줄다리기(누르고 있으면 올라가고 떼면 내려가는 표시를
  움직이는 초록 칸에 맞춰 게이지를 채움. diff가 높을수록 칸이 좁고 빠름. 너무 어렵지 않게) → 성공 시 `G.FISH`에서 장소·시간·날씨 가중 추첨, 크기 cm 결정,
  `state.fishdex[id] = {n, best}` 갱신, `G.inv.add`, `G.stat('fish')`, `G.bus.emit('fish:caught', {id, size, isNew, isBest})`. `cancel`로 중단.
- 사냥: `tool`로 활 쏘기(바라보는 방향, 근처 동물 쪽으로 살짝 자동 조준, 사거리 약 110px, 재장전 0.6초). 맞으면 hp−1, 0이면 연기(puff)와 함께 사라지고 드롭 지급, `G.stat('hunt')`. 피·시체 표현 없음.
- 동물 AI(`G.ANIMALS`): 지형별 서식, 어슬렁/멈춤, 플레이어가 sense 안에 들어오면 도망, 화면 밖 멀리서 리스폰, 밤에는 수가 줄어듦. 게는 `act`로 맨손 포획.
- 반려동물: 따라다니기(1.5칸 뒤, 멀어지면 달려오고 10칸 넘게 벌어지면 곁으로 순간이동), 주인이 멈추면 앉기, 밤에 주인이 앉거나 불 근처면 잠(zzz).
  쓰다듬기: 하트, 하루 5번까지 친밀도 +2(`state.pet.pettedToday`), `G.stat('petpet')`, 효과음 bark/meow. 집 드나들 때 함께 이동.
  선물: 90~150초마다(친밀도 단계가 높을수록 자주) 아이템을 찾아 물고 옴(강아지: branch, stone, shell, mushroom, 드물게 iron / 고양이: feather, flower, horse_mackerel, shell) → 느낌표 말풍선 → 쓰다듬으면 받음.
- 생존: 포만감은 하루(06~24시)에 약 55 감소. 0이면 이동이 느려지고 기력이 서서히 줄어듦. 기력 0 또는 `time:late`(새벽 2시) → 기절/곯아떨어짐: 페이드 후 집 안 침낭 옆에서 아침 8시에 깸(기력 60, 물건 손실 없음).
- 앉기/불멍: 앉아 있으면 기력 +1.5/초, 모닥불 3칸 안이면 +3/초 & 가끔 하트·음표, `G.stat('sit', 초)`. 이동 입력으로 일어남.
- 잠자기: `G.bus.emit('ui:confirm', {text, yes, no, onYes})`로 확인 → `G.ui.fade(text, midFn)`(없으면 즉시) 안에서 `G.time.nextDay(7*60)`, 기력 100, `G.stat('sleep')`, `G.save()`. 18시 이전에는 "아직 잘 시간이 아니에요" 대신 낮잠(2시간 경과, 기력 +40) 제안.
- 효과음은 `G.sfx(name)`. 아이템 획득 알림은 core의 `item:get` 이벤트로 UI가 표시하므로 따로 토스트하지 않는다.

## 6. UI 계약 (`js/ui.js` + `css/ui.css` → `G.ui`)

- DOM은 `#ui` 안에 전부 JS로 생성. `init()`, `update(dt)`, `renderOverlay(ctx)`, `draw(push)`(꾸미기 유령 가구 등), `fade(text, midFn)`(암전→midFn→복귀, mode 'cut').
- 톤: 캠핑 수첩·와펜(자수 패치) 느낌. 짙은 솔숲색 패널 + 캔버스 천(카키) 글자 + 모닥불 주황 포인트. 계단식 픽셀 테두리(둥근 모서리 CSS 금지, box-shadow 픽셀 테두리).
  폰트 `Galmuri11`(index.html에 선언됨). 아이콘은 `G.sprites.iconURL(id, scale)`을 `<img>`로(`image-rendering: pixelated`). 이모지 금지.
  CSS 토큰은 `css/ui.css`의 `:root`에 정의. 폰 세로 360px 폭에서도 깨지지 않게. 버튼 터치 영역 44px 이상.
- 타이틀: 게임 로고(글자), [새로 시작] [이어하기(저장 있을 때)]. 새로 시작 → 캐릭터 색 4종 선택(스프라이트 미리보기) → **반려동물 선택(강아지/고양이, 각 3가지 무늬, 미리보기 애니메이션)과 이름 입력** → `G.start(opts)`.
- HUD: 포만감·기력 게이지, 날짜·시각·날씨, 아늑함 점수, 반려동물 이름·친밀도 하트, 진행 중인 수첩 목표 1개(누르면 수첩), 메뉴 버튼(가방·제작·꾸미기·수첩·설정), 행동 힌트(`hint` 이벤트).
- 토스트: `toast` 이벤트, `item:get`(아이콘+이름+수량, 같은 아이템은 합쳐서), `quest:done`(수첩 달성 배너+보상), `fish:caught`(물고기 카드: 이름·cm·새 물고기/최고 기록).
- 패널(열리면 `G.setMode('panel')`, 닫히면 'play'; `cancel`/바깥 터치로 닫힘; 단축키 inv/craft/build/journal):
  - 가방: 분류별 그리드. 선택 시 설명 + [먹기](`G.eat`) [반려동물에게 주기](`G.feedPet`) [놓기](가구 → 꾸미기 모드로).
  - 제작: `G.TABS` 탭 + '집' 탭(`G.home.next/why/upgrade`, 실내에 있을 때 바닥·벽 무늬 변경 → `state.home.floor/wall` 수정 후 `G.world.rebuildHome()`).
    레시피마다 재료(보유/필요), 만들 수 없는 이유(`G.craft.why`), [만들기](`G.craft.make`). 잠긴 것은 조건 표시.
  - 요리: `ui:open 'cook'` 이벤트로 열림. tab 'cook' 레시피.
  - 수첩: 목표 목록(완료/진행), 물고기 도감(잡은 종/미발견은 실루엣), 반려동물 정보.
  - 설정: 효과음·음악 볼륨(`state.settings` → `G.audio.setVolume`), 저장하기, 조작법, 처음부터 다시(확인 후 `G.clearSave()` + 새로고침 대신 타이틀로).
- `ui:confirm` 이벤트 → 확인 대화상자. 
- 꾸미기 모드(`mode 'build'`): 아래쪽에 보유 가구 트레이. 가구 선택 → 유령 가구가 플레이어 앞 칸(키보드) 또는 가리킨/터치한 칸(`G.view.toWorld`)에 표시, 가능=초록/불가=빨강(`G.world.canPlace`).
  `act`/터치로 설치(`G.world.place` 성공 시 `G.inv.remove`, `G.sfx('place')`). 선택 없이 가구를 가리키고 `act`/터치 → 회수(`G.world.unplace` + `G.inv.add`). 플레이어는 이 모드에서도 걸어 다닐 수 있다(이동은 게임플레이가 build 모드에서도 처리).
- 터치 조작(터치 기기에서만 표시): 왼쪽 가상 조이스틱(`G.input.setStick`), 오른쪽 A(act)·B(tool, 활 있을 때) 버튼(`G.input.press/release`).
- 화면 전환 중·패널 열림 중에는 조이스틱 입력을 끊는다(`G.input.clear()`).

## 7. 사운드 계약 (`js/audio.js` → `G.audio`)

- `init()`(리스너 등록만), `unlock()`(첫 제스처에서 main이 호출 → AudioContext 생성/재개), `setVolume(sfx 0..1, music 0..1)`, `update(dt)`.
- `setScene({night 0..1, rain bool, fire 0..1, water 0..1, indoors bool, title bool})` — main이 0.25초마다 호출. 환경음 층을 부드럽게 크로스페이드:
  파도(물 가까울수록), 낮 새소리, 밤 풀벌레, 모닥불 타닥임(fire), 빗소리, 실내면 전체가 먹먹하게.
- 버스 `sfx` 이벤트 `{name}` 구독. 이름: step(풀), chop, treefall, mine, rockbreak, pick, splash, cast, bite, reel, catch, bow, hit, puff,
  craft, cook, eat, place, pickup, build, ui, open, close, error, quest, sleep, wake, bark, meow, purr, heart, door. 모르는 이름은 무시.
- 음악: 느리고 듬성듬성한 생성형 선율(펜타토닉, 통기타/칼림바 같은 뜯는 음색 + 따뜻한 패드). 낮/밤 분위기 다르게. 반복 피로 없게 쉼을 길게. 전체적으로 작고 부드럽게, 클리핑 금지(마스터 리미터/컴프레서).
- 탭이 숨겨지면 음소거(`visibilitychange`).

## 8. 버스 이벤트 요약

`toast {text, icon}` · `sfx {name}` · `inv {id,n}` · `item:get {id,n}` · `quest:done quest` · `day:new {day,weather}` · `time:late` · `mode {mode,prev}` ·
`placed obj` · `unplaced obj` · `home:upgrade {tier}` · `eat {id}` · `pet:fed {id}` · `fish:caught {id,size,isNew,isBest}` · `hint {text}|null` ·
`ui:open 'cook'` · `ui:confirm {text, yes, no, onYes, onNo}` · `saved state` · `resize view` · `game:started`

## 9. 통합 검수 이후 추가된 계약

- `G.save()` 반환: true = 창을 닫아도 남는 곳(브라우저 저장소 또는 클라우드)에 저장됨 / false = 이번 접속 동안만 유지. `G.saveInfo = {local, cloud}`.
- `G.adoptSave(state)`, `G.validSave(state)`, 이벤트 `save:restored`(클라우드에서 더 최근 저장을 받아옴 → 타이틀 메뉴 갱신), `save:cleared`.
- 음량 설정은 세이브와 별도로 기기에 기억(`G.readSettings`/`G.writeSettings`, main이 변경 감지해 저장).
- `G.view.inset = {top, bottom}`(버퍼 px): UI가 화면 가장자리를 가리는 높이. 월드 카메라는 가려지지 않은 영역의 가운데를 본다.
- 이벤트 `pet:nudge {x, y}`: 월드가 가구 설치로 반려동물을 밀어낼 때.
- 통계 key 추가: `petfetch`(반려동물이 사냥감을 물어 옴), `petgift`.

## 10. 2차 확장 (야생 생활 요소) — 규칙은 core/data에 이미 구현됨, 섹터는 연결만

규칙 함수는 `js/core.js` 맨 아래 "2차 확장 규칙" 절, 데이터는 `js/data.js`(새 아이템·물고기 6종·동물 3종·가구 7종·설계도·수첩)에 있다. **먼저 읽을 것.**
테스트 주의: 이 작업 환경에서는 폰트 CDN(cdn.jsdelivr.net)이 막혀 있다. `tools/shot.mjs`는 로컬 폰트로 대체해 주지만, 직접 짠 Playwright 스크립트에서는 `net::ERR_TUNNEL_CONNECTION_FAILED` 2건이 뜰 수 있다 — 무시하거나 shot.mjs처럼 `page.route`로 대체하라.

### 10.1 불과 장작 (`G.fire`)
- 모닥불·벽난로·돌 화덕(kind 'fire')은 `obj.fuel`(남은 게임 분)이 있어야 탄다. 놓으면 8시간, 나무 +4시간, 나뭇가지 +1시간, 최대 16시간. 장작 더미가 2칸 안이면 절반 속도. 시간 경과에 따른 소모는 core의 `G.time.advance`가 자동 처리.
- `G.fire.isLit(obj)`, `hours(obj)`, `ratio(obj)`, `add(obj)`→'ok'|'full'|'none', `fuelItem()`, `nearest(radiusTiles, litOnly)`. 이벤트 `fire:out {obj,map}`, `fire:fed {obj, relit}`.
- 꺼진 불: 빛·불티·요리·불멍 없음. 스프라이트 `f_<id>_out`.
- 요리 가능 조건(`G.craft.nearStation`)은 core가 켜진 불만 인정.

### 10.2 가구의 상태별 모습 (`G.furnLook(obj)` → `{sprite, frame, lit, smoke}`)
- **월드는 가구를 그릴 때 `def.sprite` 대신 반드시 `G.furnLook(obj)`를 쓴다.** `frame === null`이면 기존처럼 애니메이션, 숫자면 그 프레임 고정. `lit === false`면 그 가구의 빛·불티·연기를 끈다. `smoke === true`면 굴뚝 연기 파티클.
- 덫(snare): 프레임 0 빈 덫 / 1 잡힘. 훈제소: 가동 중에만 2프레임 애니메이션. 은신처: 0 비어 있음 / 1 플레이어가 숨어 눈만 보임(`G.game.hiddenIn === obj`).

### 10.3 덫 (`G.traps`) · 훈제소 (`G.smoke`) · 설계도 (`G.blueprints`)
- 덫: 다음 날 아침 core가 굴림(`obj.catch` = 'rabbit'|'pheasant'|'duck'). 게임플레이: 앞에서 act → 잡혀 있으면 `G.traps.collect(obj)`(아이템 지급·통계 포함), 비어 있으면 안내 토스트.
- 훈제소: 게임플레이는 `G.target = obj; G.bus.emit('ui:open', 'smoke')`. UI 패널에서 `G.smoke.candidates()`, `put(obj,id)`, `slots(obj)`(각 `{in,out,left,total}`), `ready(obj)`, `take(obj)`. 이벤트 `smoke:change obj`, `smoke:done obj`.
- 요리도 같은 방식: 게임플레이가 `G.target = 불 obj` 후 `ui:open 'cook'`. UI 요리 패널 머리에 불 남은 시간 막대 + [장작 넣기](`G.fire.add(G.target)`).
- 설계도: 노드 `bottle`(유리병 편지, `special:'blueprint'`, `respawn:-1` = 다시 안 생김). 게임플레이: 줍기 → `G.world.harvestNode` 후 `G.blueprints.find()`(드롭 없음). 이벤트 `blueprint:found {id,name,desc,unlocks}` → UI 배너. 제작법의 `need.blueprint`는 core가 처리.
- 월드: 유리병 4개를 섬의 서로 먼 끝자락 4곳(북·동·서쪽 해변 끝, 바위 언덕 안쪽 등 캠프에서 먼 곳, 걸어서 갈 수 있는 곳)에 결정적으로 배치. 한 번 주우면 영구 제거(`state.res`에 영구 표시).

### 10.4 새 동물 (`G.ANIMALS`)
- deer 사슴(24×24, 겁 많고 빠름), duck 오리(`nearPond`: 연못에서 3칸 안에만 스폰), wolf 늑대(24×16, `night`, `hostile`).
- 늑대(게임플레이): `G.state.settings.peace`면 아예 안 나옴. 밤(`G.time.darkness() > 0.8`)의 숲에만 1마리. 켜진 불·랜턴 등 빛(light 가구)에서 7칸 안으로는 들어오지 않고, 플레이어가 손 랜턴을 갖고 있으면 4칸 안으로 못 옴. 어둠 속 플레이어를 천천히 따라오다 20px 안에 닿으면: 기력 −15, 토스트 "늑대에 깜짝 놀랐어요! 불빛 곁이 안전해요.", 반려동물이 짖고, 늑대는 달아나 사라짐(재등장 90초 이상 뒤). 물건 손실·기절 없음. 화살 3대면 달아나며 가죽을 남김. 새벽이면 사라짐. 가끔 멀리서 `G.sfx('howl')`.
- 은신처(kind 'hide'): act로 들어감(`G.game.hiddenIn = obj`, 플레이어는 그리지 않음) → 동물이 플레이어를 감지하지 못하고 평소보다 가까이 어슬렁거림. 숨은 채 `tool`로 활을 쏠 수 있음(가장 가까운 동물 쪽 자동 조준). 이동 입력으로 나옴.
- 발자국: 사슴·멧돼지·토끼·늑대가 움직이면 약 14px마다 `fx_track`(프레임 0 발바닥 / 1 발굽)을 땅에 남기고 25초에 걸쳐 흐려짐. 드로어블로 `push(-1e9, fn)`(가장 먼저 = 땅 위).
- 긴 의자(log_bench, swing: 2칸 seat): 바라본 칸 쪽에 앉는다.

### 10.5 새 스프라이트
- 도트 A: `deer_side` 4f + `deer_idle` 2f (24×24), `duck_side` 4f + `duck_idle` 2f (16×16), `wolf_side` 4f + `wolf_idle` 2f (24×16), `fx_track` 2f (6×6, anchor 'c') — 모두 기존 동물과 같은 규칙(anchor 'bc', 오른쪽을 봄).
- 도트 B: `f_snare` 2f(16×16~24), `f_smokehouse` 2f(32×40 안팎, 굴뚝), `f_hunting_hide` 2f(16×32 안팎, 풀·나뭇가지 위장), `f_stone_oven` 4f + `f_stone_oven_out` 1f, `f_campfire_out` 1f(재와 타다 남은 장작), `f_fireplace_out` 1f(32폭), `f_swing`(32×40 안팎), `f_log_bench`(32×16~24), `f_antler_mount`(16×16 벽걸이), `bottle`(16×16 anchor 'bc', 코르크 마개 유리병 안에 돌돌 만 종이),
  아이콘 `i_smoked_fish`, `i_jerky`, `i_antler`, 물고기 `i_rockfish`, `i_puffer`, `i_seabass`, `i_octopus`, `i_trout`, `i_eel`.

### 10.6 UI
- 훈제 패널('smoke'), 요리 패널의 불 상태·장작 넣기, 설계도 발견 배너, 수첩에 설계도 진행(4칸)과 물고기 도감 16종, 설정에 "평화 모드(늑대가 나오지 않아요)" 토글(`G.state.settings.peace`), 제작 목록에서 설계도 잠금 표시.
- 효과음 이름 추가: `fuel`(장작 넣기), `howl`(늑대 울음, 멀리서 작게), `quack`, `trap`.

## 11. 2차 검수 이후 추가 계약
- 불: 처음 놓을 때 12시간(`G.fire.START`). 거둬들이면 남은 연료를 `state.fuelBank[id]`에 보관했다가 다시 놓을 때 돌려준다(core). 돌 화덕은 절반 속도. 남은 시간이 1시간 아래로 내려가는 순간 `fire:low {obj,map}`.
- 낮잠: 게임플레이는 `t.minutes` 를 직접 바꾸지 말고 `G.time.nap(120)` 을 부른다(불 1/4 속도, 훈제 진행 포함).
- 덫: `G.traps.far(obj)` — 텐트에서 8칸 이상인가. 가까우면 빈 덫 안내에서 알려 준다.
- 유리병: 4개가 한꺼번에 놓이지 않고 **1·2·3·5일째 아침**에 하나씩 나타난다(문에서 가까운 자리부터). 새로 나타날 때 월드가 `bottle:arrived {tx,ty}` 를 보내고 main이 토스트를 띄운다. 옛 저장은 지난 날짜만큼 한꺼번에 나타난다.
- 반짝임 점: `G.world.pushGlint(x, y, color)` — 월드 좌표의 1px 점을 **어둠을 입힌 뒤에** 그린다(그 프레임만). 게임플레이가 밤의 늑대 눈빛에 쓴다.
- `state.flags` : 한 번만 보여 주는 안내 표시(예: `flags.wolfTip`).
