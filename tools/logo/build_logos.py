"""세무회계 민 로고 시안 생성기 (검은 글자).

참고한 기법: 글자 '한 곳'을 그림으로 바꿔서, 글자만으로 뜻을 보여 준다.
글자색은 검은색 한 가지만 쓴다.

    01 편지 무      '무'의 ㅁ → 편지 봉투           먼저 알려 드립니다
    02 체크 민      '민'의 ㄴ → 체크 표시           확인 끝
    03 연필 민      '민'의 ㅣ → 줄을 긋는 연필      장부를 대신 써 드립니다
    04 시계 회      '회'의 ㅎ → 시계                신고 기한 전에
    05 영수증 민    '민'의 ㅁ → 영수증              증빙을 챙깁니다
    06 사람 세      '세'의 ㅅ → 사람                세무는 사람이 직접
    07 미소 민      '민'의 ㄴ → 웃는 입             끝나면 웃게
    08 편지와 시계  01과 04를 함께(두 곳)            신고 전에 먼저 알려 드립니다

사용법:
    pip install fonttools uharfbuzz skia-pathops
    ./fetch_fonts.sh
    python build_logos.py            # assets/logo-candidates/ 에 SVG 생성
    python build_logos.py --png      # PNG까지(Playwright가 설치된 node 필요)
    python build_logos.py --white    # 어두운 바탕에 쓸 흰색 판(-white)도 같이 만든다

글꼴은 Pretendard Medium(SIL OFL 1.1). 결과 SVG는 모두 윤곽선이라 글꼴 없이 열린다.
"""
import math
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from logolib import (arc_points, both, bounds, circle, contours, font, frame, minus, move, num, path_d,  # noqa: E402
                     poly, rect, ring, rotate, scale, stroke, text, union)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'logo-candidates'))

BLACK = '#000000'
WHITE = '#FFFFFF'

F = font('Pretendard-Medium.otf')
NAME = '세무회계 민'
ADV = 864.0        # 한 글자 폭(1em = 1000)
TRACK = 20.0       # 자간
SPACE = 260.0      # '계'와 '민' 사이
VW, HW = 91.0, 75.0   # 세로획·가로획 굵기

# Pretendard Medium 1.3.9에서 잰 획 자리 (왼쪽, 위, 오른쪽, 아래). 기준선 y = 0, 위쪽이 −.
GLYPH_BOX = {'세': (21, -792, 785, 83), '무': (31, -745, 832, 82), '회': (37, -792, 756, 83),
             '계': (27, -792, 784, 83), '민': (78, -791, 784, 57)}
MIN_BOX = (78.0, -717.0, 494.0, -306.0)       # 민: ㅁ 바깥
MIN_HOLE = (168.0, -642.0, 402.0, -380.0)     # 민: ㅁ 안쪽
MIN_STEM = (665.0, -791.0, 757.0, -164.0)     # 민: ㅣ
MIN_NV = (185.0, -224.0, 279.0, 56.0)         # 민: ㄴ의 세로획
MIN_NB = (185.0, -19.0, 784.0, 56.0)          # 민: ㄴ의 가로획
MU_BOX = (131.0, -745.0, 731.0, -401.0)       # 무: ㅁ 바깥
MU_BAR = (31.0, -290.0, 832.0, -214.0)        # 무: ㅜ의 가로획
MU_STEM = (383.0, -214.0, 474.0, 82.0)        # 무: ㅜ의 세로획
HOE_TICK = (277.0, -790.0, 370.0, -687.0)     # 회: ㅎ의 꼭지
HOE_BAR = (55.0, -687.0, 589.0, -613.0)       # 회: ㅎ의 가로획
HOE_RING = (323.0, -569.0, 214.0)             # 회: ㅎ의 동그라미 (가운데 x, 맨 위 y, 반지름)
HOE_O = (37.0, 616.0, 277.0, 369.0)           # 회: ㅗ (가로획 왼쪽·오른쪽, 기둥 왼쪽·오른쪽)
HOE_STEM = (663.0, -791.0, 755.0, 83.0)       # 회: ㅣ


def glyph(ch):
    return text(F, ch)[0]


def check_font():
    """치수를 잰 글꼴과 다른 파일이 들어오면 그림이 어긋나므로 바로 멈춘다."""
    for ch, want in GLYPH_BOX.items():
        got = bounds(glyph(ch))
        if any(abs(a - b) > 2 for a, b in zip(got, want)):
            raise SystemExit(f'글꼴이 다릅니다: {ch!r} 크기 {[round(v) for v in got]} (기대 {list(want)}). fetch_fonts.sh로 받은 Pretendard-Medium.otf를 쓰세요.')


# ---------------------------------------------------------------- '민'의 부품
def mieum():
    return minus(rect(*MIN_BOX), rect(*MIN_HOLE))


def stem(bottom=None):
    l, t, r, b = MIN_STEM
    return rect(l, t, r, b if bottom is None else bottom)


def nieun(right=None):
    l, t, r, b = MIN_NB
    return union(rect(*MIN_NV), rect(l, t, r if right is None else right, b))


# ---------------------------------------------------------------- 바꾼 글자 7가지: (윤곽선, 글자 폭)
def mu_letter(grow=70.0, depth=0.60, flap=58.0):
    """01 편지 무 — ㅁ을 아래로 조금 키워 봉투로 만들고, 안에 뚜껑 선(V)을 넣는다."""
    l, t, r, b = MU_BOX
    b += grow
    il, it, ir, ib = l + VW, t + HW, r - VW, b - HW
    lid = stroke([(il - flap * 0.3, it - flap * 0.2), ((l + r) / 2, it + (ib - it) * depth), (ir + flap * 0.3, it - flap * 0.2)], flap)
    lid = both(lid, rect(l + 1, t + 1, r - 1, b - 1))
    bl, bt, br, bb = MU_BAR
    sl, st, sr, sb = MU_STEM
    return union(frame(l, t, r, b, VW, HW), lid, rect(bl, bt + grow, br, bb + grow), rect(sl, st + grow, sr, sb)), ADV


def min_check(angle=34.0, short=236.0, long=610.0, weight=84.0, stem_bottom=-330.0, vx=396.0, vy=0.0):
    """02 체크 민 — ㄴ을 angle만큼 돌려 체크 표시로. 긴 획이 지나갈 자리를 내주려고 ㅣ를 짧게 한다."""
    a = math.radians(angle)
    tip = (vx + long * math.cos(a), vy - long * math.sin(a))
    start = (vx - short * math.sin(a), vy - short * math.cos(a))
    return union(mieum(), stem(stem_bottom), stroke([start, (vx, vy), tip], weight)), ADV


def min_pencil(tilt=14.0, shoulder=-150.0):
    """03 연필 민 — ㅣ를 연필로 바꿔 기울이고, 연필 끝이 ㄴ의 가로줄 끝에 닿게 한다(줄을 긋는 중)."""
    l, t, r, _ = MIN_STEM
    cx, tip_y = (l + r) / 2, MIN_NB[1]
    body = union(rect(l, t, r, shoulder), poly([(l, shoulder), (r, shoulder), (cx, tip_y)]))
    body = minus(body, rect(l - 5, t + 62, r + 5, t + 78))        # 지우개와 쇠테 사이
    body = minus(body, rect(l - 5, t + 100, r + 5, t + 112))      # 쇠테와 몸통 사이
    return union(mieum(), rotate(body, tilt, cx, tip_y), nieun(right=cx + 14)), ADV


def hoe_clock(hands=(0.0, 120.0), wall=80.0, hand=38.0):
    """04 시계 회 — ㅎ의 동그라미를 정원으로 키워 시곗바늘을 넣는다. 꼭지와 가로획은 그대로라 초시계처럼 보인다."""
    cx, top, radius = HOE_RING
    cy = top + radius
    face = circle(cx, cy, hand * 0.6)
    for deg, length in zip(hands, ((radius - wall) * 0.80, (radius - wall) * 0.58)):
        a = math.radians(deg - 90)
        face = union(face, stroke([(cx, cy), (cx + length * math.cos(a), cy + length * math.sin(a))], hand, round_ends=True))
    bottom = cy + radius
    ol, o_r, pl, pr = HOE_O
    return union(rect(*HOE_TICK), rect(*HOE_BAR), ring(cx, cy, radius, radius - wall), face,
                 rect(pl, bottom - 12, pr, bottom + 34), rect(ol, bottom + 34, o_r, bottom + 34 + HW), rect(*HOE_STEM)), ADV


def min_receipt(bottom=-262.0, teeth=4, depth=44.0, floor=56.0):
    """05 영수증 민 — ㅁ의 아랫변을 톱니로 자르고, 안에 글줄 두 개를 넣는다."""
    l, t, r, _ = MIN_BOX
    step = (r - l) / teeth
    pts = [(l, t), (r, t), (r, bottom - depth)]
    for k in range(teeth):
        x = r - step * k
        pts += [(x - step / 2, bottom), (x - step, bottom - depth)]
    paper = minus(poly(pts), rect(l + VW, t + HW, r - VW, bottom - depth - floor))
    il, ir = l + VW, r - VW
    lines = union(rect(il + 44, t + HW + 50, ir - 44, t + HW + 90), rect(il + 44, t + HW + 128, ir - 100, t + HW + 168))
    return union(paper, lines, stem(), nieun()), ADV


def se_person(head=52.0, neck=26.0, cut=-640.0):
    """06 사람 세 — ㅅ의 꼭대기를 조금 잘라 내고 그 위에 머리(동그라미)를 얹는다."""
    parts = [(bounds(c), c) for c in contours(glyph('세'))]
    siot = [c for box, c in parts if box[0] < 100][0]
    rest = union(*[c for box, c in parts if box[0] >= 100])
    sl, st, sr, sb = bounds(siot)
    body = minus(siot, rect(sl - 10, st - 10, sr + 10, cut))
    cx = 253.0                                                    # ㅅ 꼭대기 기둥의 가운데
    return union(body, circle(cx, cut - neck - head, head), rest), ADV


def min_smile(radius=340.0, cy=-300.0, weight=80.0, stem_bottom=-300.0):
    """07 미소 민 — ㄴ을 웃는 입 모양 호로 바꾼다. ㅁ과 ㅣ가 두 눈이 된다."""
    cx = ((MIN_BOX[0] + MIN_BOX[2]) / 2 + (MIN_STEM[0] + MIN_STEM[2]) / 2) / 2      # 두 눈의 한가운데
    return union(mieum(), stem(stem_bottom), stroke(arc_points(cx, cy, radius, 150.0, 30.0), weight, round_ends=True)), ADV


# (번호, 폴더·파일 이름, 시안 이름, 바꾼 곳, 담은 뜻, {바꾼 글자: 만드는 함수})
CANDIDATES = [
    ('01', 'letter-mu', '편지 무', '‘무’의 ㅁ → 편지 봉투', '먼저 알려 드립니다', {'무': mu_letter}),
    ('02', 'check-min', '체크 민', '‘민’의 ㄴ → 체크 표시', '확인 끝', {'민': min_check}),
    ('03', 'pencil-min', '연필 민', '‘민’의 ㅣ → 줄을 긋는 연필', '장부를 대신 써 드립니다', {'민': min_pencil}),
    ('04', 'clock-hoe', '시계 회', '‘회’의 ㅎ → 시계', '신고 기한 전에', {'회': hoe_clock}),
    ('05', 'receipt-min', '영수증 민', '‘민’의 ㅁ → 영수증', '증빙을 챙깁니다', {'민': min_receipt}),
    ('06', 'person-se', '사람 세', '‘세’의 ㅅ → 사람', '세무는 사람이 직접', {'세': se_person}),
    ('07', 'smile-min', '미소 민', '‘민’의 ㄴ → 웃는 입', '끝나면 웃게', {'민': min_smile}),
    ('08', 'letter-clock', '편지와 시계', '‘무’의 ㅁ → 편지 봉투, ‘회’의 ㅎ → 시계', '신고 전에 먼저 알려 드립니다',
     {'무': mu_letter, '회': hoe_clock}),
]


# ---------------------------------------------------------------- 배치
def wordmark(swaps=None):
    """'세무회계 민' 한 줄. swaps = {글자: 만드는 함수}에 있는 글자만 바꾼다(없으면 원래 글자)."""
    out, x = [], 0.0
    for ch in NAME:
        if ch == ' ':
            x += SPACE
            continue
        shape, adv = swaps[ch]() if swaps and ch in swaps else (glyph(ch), ADV)
        out.append(move(shape, x, 0))
        x += adv + TRACK
    return union(*out)


def icon(mark, tile=1000.0, room=0.56):
    """프로필 사진용 정사각형: 흰 바탕 한가운데에 '민' 한 글자. room = 바탕 한 변 대비 글자가 차지하는 최대 비율."""
    l, t, r, b = bounds(mark)
    k = tile * room / max(r - l, b - t)
    return move(scale(mark, k), tile / 2 - (l + r) / 2 * k, tile / 2 - (t + b) / 2 * k)


def to_svg(shape, fill, title, height=240.0, pad_ratio=0.1, tile=None):
    """윤곽선 → SVG 문자열. tile이 있으면 그 크기의 흰 정사각형 바탕을 깔고, 없으면 배경은 투명."""
    if tile:
        vb, back = (0.0, 0.0, tile, tile), f'<rect width="{num(tile)}" height="{num(tile)}" fill="{WHITE}"/>'
    else:
        l, t, r, b = bounds(shape)
        pad = (b - t) * pad_ratio
        vb, back = (l - pad, t - pad, (r - l) + 2 * pad, (b - t) + 2 * pad), ''
    return '\n'.join([
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(num(v) for v in vb)}" '
        f'width="{num(height * vb[2] / vb[3])}" height="{num(height)}" role="img" aria-label="{title}">',
        f'<title>{title}</title>',
        f'{back}<path fill="{fill}" fill-rule="evenodd" d="{path_d(shape)}"/>',
        '</svg>'])


def catalog(white=False):
    """(폴더, 파일 이름, SVG 문자열, PNG 가로 픽셀) 목록."""
    jobs = []
    for no, slug, name, _, _, swaps in CANDIDATES:
        folder, title = f'{no}-{slug}', f'세무회계 민 ({name})'
        logo = wordmark(swaps)
        jobs.append((folder, f'{slug}-logo', to_svg(logo, BLACK, title), 2400))
        if white:
            jobs.append((folder, f'{slug}-logo-white', to_svg(logo, WHITE, title), 2400))
        if list(swaps) == ['민']:                                   # '민' 한 곳만 바꾼 시안에만 한 글자 마크가 있다
            mark = swaps['민']()[0]
            jobs.append((folder, f'{slug}-mark', to_svg(mark, BLACK, f'{title} 마크'), 1024))
            jobs.append((folder, f'{slug}-icon', to_svg(icon(mark), BLACK, f'{title} 아이콘', height=512.0, tile=1000.0), 1024))
    return jobs


def build(png=False, white=False):
    check_font()
    renders = []
    for folder, name, svg, png_w in catalog(white):
        os.makedirs(os.path.join(OUT, folder, 'png'), exist_ok=True)
        svg_path = os.path.join(OUT, folder, f'{name}.svg')
        with open(svg_path, 'w', encoding='utf-8') as fh:
            fh.write(svg + '\n')
        renders += [svg_path, os.path.join(OUT, folder, 'png', f'{name}.png'), str(png_w)]
        print('svg', os.path.relpath(svg_path, OUT))
    if png:
        subprocess.run(['node', os.path.join(HERE, 'render_png.cjs')] + renders, check=True)
        print('png', len(renders) // 3, 'files')


if __name__ == '__main__':
    build(png='--png' in sys.argv, white='--white' in sys.argv)
