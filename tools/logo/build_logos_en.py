"""세무회계 민 영문 로고 시안 생성기 (검은 글자).

누리집 주소 taxmin을 영문 이름으로 삼아, 글자 '한 곳'을 그림으로 바꿔 글자만으로 뜻을 보여 준다.
글자색은 검은색 한 가지만 쓴다.

    01 퍼센트      X → %                     세금은 결국 퍼센트
    02 종          A → 종                    신고 전에 먼저 알려 드립니다
    03 편지        M → 편지 봉투              안내문을 먼저 보내 드립니다
    04 동전        I → 동전 더미              차곡차곡
    05 영수증      I → 영수증                 증빙을 챙깁니다
    06 모래시계    X → 모래시계               신고 기한 전에
    07 연필        i → 연필                   장부를 대신 써 드립니다
    08 점점 작게   글자가 뒤로 갈수록 작아짐   min = 가장 작게

사용법:
    pip install fonttools uharfbuzz skia-pathops
    ./fetch_fonts.sh
    python build_logos_en.py            # assets/logo-candidates/english/ 에 SVG 생성
    python build_logos_en.py --png      # PNG까지(Playwright가 설치된 node 필요)
    python build_logos_en.py --white    # 어두운 바탕에 쓸 흰색 판(-white)도 같이 만든다

글꼴은 Urbanist Medium(SIL OFL 1.1). 결과 SVG는 모두 윤곽선이라 글꼴 없이 열린다.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from logolib import (arc_points, bezier_points, both, bounds, circle, contours, fit_tile, font, frame, minus,  # noqa: E402
                     move, poly, rect, ring, rrect, scale, shape, stroke, text, to_svg, union, write_files)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'logo-candidates', 'english'))

BLACK = '#000000'
WHITE = '#FFFFFF'

F = font('Urbanist-Medium.woff')
S = 84.0                   # 획 굵기 (1em = 1000)
XH, CAP = 500.0, 700.0     # 소문자 높이, 대문자 높이. 기준선 y = 0, 위쪽이 −.

# Urbanist Medium(@fontsource/urbanist 5.2.7)에서 잰 글자 크기 (왼쪽, 위, 오른쪽, 아래)
GLYPH_BOX = {'T': (40, -700, 590, 0), 'A': (40, -700, 650, 0), 'X': (30, -700, 646, 0), 'M': (60, -700, 838, 0),
             'I': (75, -700, 159, 0), 'N': (60, -700, 584, 0), 'x': (40, -501, 510, 0), 'i': (56, -672, 149, 0)}
A_MID = 345.0              # A의 가운데
X_MID = 338.0              # X의 가운데 (두 획이 만나는 곳은 y = −352)
I_MID = 102.0              # 소문자 i의 가운데


def glyph(ch):
    return text(F, ch)[0]


def check_font():
    """치수를 잰 글꼴과 다른 파일이 들어오면 그림이 어긋나므로 바로 멈춘다."""
    for ch, want in GLYPH_BOX.items():
        got = bounds(glyph(ch))
        if any(abs(a - b) > 2 for a, b in zip(got, want)):
            raise SystemExit(f'글꼴이 다릅니다: {ch!r} 크기 {[round(v) for v in got]} (기대 {list(want)}). fetch_fonts.sh로 받은 Urbanist-Medium.woff를 쓰세요.')


# ---------------------------------------------------------------- 바꾼 글자: (윤곽선, 글자 폭 — None이면 원래 폭)
def percent_X(radius=126.0, wall=66.0):
    """01 퍼센트 — X의 '/' 획은 그대로 두고, '\\' 획의 양 끝 자리에 고리를 놓는다."""
    slash = poly([(30, 0), (134, 0), (644, -CAP), (540, -CAP)])
    return union(slash, ring(30 + radius, -CAP + radius + 8, radius, radius - wall),
                 ring(646 - radius, -radius - 8, radius, radius - wall)), None


def percent_x(radius=104.0, wall=64.0):
    """01 퍼센트의 소문자 판 — 소문자 x를 같은 방법으로."""
    slash = poly([(40, 0), (144, 0), (508, -XH), (405, -XH)])
    return union(slash, ring(26 + radius, -XH + radius, radius, radius - wall),
                 ring(524 - radius, -radius, radius, radius - wall)), None


def bell_A(dome=118.0, mouth=226.0, knob=56.0, clapper=62.0):
    """02 종 — 꼭지·둥근 몸통·아래로 벌어지는 입·추. 몸통은 글자와 같은 굵기의 선 하나로 긋는다."""
    top = -CAP + knob                                   # 몸통 꼭대기
    cy = top + S / 2 + dome                             # 둥근 부분의 중심
    right = bezier_points((A_MID + dome, cy), (A_MID + dome, cy + 210), (A_MID + dome + 34, -S - 120), (A_MID + mouth, -S * 0.55))
    left = [(2 * A_MID - x, y) for x, y in right][::-1]
    body = stroke(left + arc_points(A_MID, cy, dome, 180, 360, 36)[1:-1] + right, S)
    half = mouth + S / 2 + 44
    rim = rect(A_MID - half, -S, A_MID + half, 0)
    weight = both(circle(A_MID, 6, clapper), rect(A_MID - 200, 6, A_MID + 200, 300))
    return union(body, rim, weight, rect(A_MID - S / 2, -CAP, A_MID + S / 2, top + S * 0.6)), None


def envelope_M(width=800.0, depth=0.58, flap=72.0):
    """03 편지 — M의 두 기둥과 가운데 V는 살리고, 위아래를 막아 봉투로 만든다."""
    l, r = 60.0, 60.0 + width
    lid = stroke([(l + S * 0.2, -CAP + S * 0.15), ((l + r) / 2, -CAP + CAP * depth), (r - S * 0.2, -CAP + S * 0.15)], flap)
    return union(frame(l, -CAP, r, 0, S, S), both(lid, rect(l + 1, -CAP + 1, r - 1, -1))), width + 120.0


def coins_I(width=210.0, count=6, gap=22.0, shift=(0.0, 14.0, -8.0, 10.0, -12.0, 6.0)):
    """04 동전 — I를 동전 여섯 닢을 쌓은 더미로. shift = 한 닢씩 좌우로 어긋난 정도."""
    h = (CAP - gap * (count - 1)) / count
    return union(*[rrect(54.0 + shift[k % len(shift)], -CAP + k * (h + gap), width, h, 26.0) for k in range(count)]), width + 108.0


def receipt_I(width=250.0, teeth=3, depth=54.0, wall=60.0):
    """05 영수증 — I를 길쭉한 영수증으로. 아랫변은 톱니, 안에는 글줄 네 개."""
    l, r = 40.0, 40.0 + width
    step = width / teeth
    pts = [(l, -CAP), (r, -CAP), (r, -depth)]
    for k in range(teeth):
        x = r - step * k
        pts += [(x - step / 2, 0.0), (x - step, -depth)]
    il, ir, it, ib = l + wall, r - wall, -CAP + wall, -depth - wall * 0.9
    paper = minus(poly(pts), rect(il, it, ir, ib))
    tl, tr = il + 22, ir - 22
    lines = [rect(tl, it + y, tr - (tr - tl) * cut, it + y + 40) for y, cut in ((60, 0.0), (150, 0.34), (240, 0.0), (330, 0.5))]
    return union(paper, *lines), width + 80.0


def hourglass_X():
    """06 모래시계 — X의 위아래를 막고, 위에는 남은 모래, 아래에는 쌓인 모래."""
    sand = poly([(X_MID - 74, -582), (X_MID + 74, -582), (X_MID, -480)])
    mound = poly([(X_MID - 95, -S + 2), (X_MID + 95, -S + 2), (X_MID, -185)])
    return union(glyph('X'), rect(30, -CAP, 646, -CAP + S), rect(30, -S, 646, 0), sand, mound), None


def pencil_i(width=98.0):
    """07 연필 — 소문자 i의 기둥을 연필로(끝이 아래). 점은 그대로 둔다."""
    l, r = I_MID - width / 2, I_MID + width / 2
    shoulder = -width * 1.55
    body = union(rect(l, -XH, r, shoulder), poly([(l, shoulder), (r, shoulder), (I_MID, 0.0)]))
    for a, b in ((60.0, 78.0), (100.0, 113.0)):                    # 지우개 | 쇠테 | 몸통을 나누는 흰 띠
        body = minus(body, rect(l - 5, -XH + a, r + 5, -XH + b))
    lead = shoulder * 0.42
    body = minus(body, rect(l - 5, lead - 12, r + 5, lead))        # 나무와 심 사이
    dot = [c for c in contours(glyph('i')) if bounds(c)[1] < -550][0]
    grow = width - S
    return move(union(body, dot), grow / 2, 0), 204.0 + grow


# ---------------------------------------------------------------- 배치
def layout(word):
    """글자별 폭(글꼴에 들어 있는 자간 보정 포함). 1em = 1000."""
    k = 1000.0 / F.upm
    return [(ch, g['adv'] * k) for ch, g in zip(word, shape(F, word))]


def nominal(ch):
    return shape(F, ch)[0]['adv'] * 1000.0 / F.upm


def compose(word, swaps=None, tracking=0.0):
    """한 줄 단어. swaps = {글자 위치(0부터): 만드는 함수}에 있는 글자만 바꾼다."""
    out, x = [], 0.0
    for i, (ch, adv) in enumerate(layout(word)):
        if swaps and i in swaps:
            p, own = swaps[i]()
            if own is not None:
                adv += own - nominal(ch)
        else:
            p = glyph(ch)
        out.append(move(p, x, 0))
        x += adv + tracking
    return union(*out)


def width_of(p):
    l, _, r, _ = bounds(p)
    return r - l


def stacked(word, swaps=None, gap=150.0):
    """두 줄 배치(앞 세 글자 / 뒤 세 글자). 좁은 줄의 자간을 벌려 두 줄의 폭을 맞춘다."""
    swaps = swaps or {}
    halves = [(word[:3], {i: f for i, f in swaps.items() if i < 3}), (word[3:], {i - 3: f for i, f in swaps.items() if i >= 3})]
    widths = [width_of(compose(w, s)) for w, s in halves]
    lines = []
    for (w, s), own in zip(halves, widths):
        p = compose(w, s, tracking=(max(widths) - own) / (len(w) - 1))
        lines.append(move(p, -bounds(p)[0], 0))
    return union(lines[0], move(lines[1], 0, CAP + gap))


def shrinking(word='TAXMIN', factors=(1.0, 0.88, 0.76, 0.64, 0.52, 0.40)):
    """08 점점 작게 — 글자가 뒤로 갈수록 작아진다(기준선은 그대로)."""
    out, x = [], 0.0
    for (ch, adv), k in zip(layout(word), factors):
        out.append(move(scale(glyph(ch), k), x, 0))
        x += adv * k
    return union(*out)


# (번호, 폴더·파일 이름, 시안 이름, 바꾼 곳, 담은 뜻, 단어, {글자 위치: 만드는 함수} — None이면 따로 만드는 시안)
CANDIDATES = [
    ('01', 'percent', '퍼센트', 'X → %', '세금은 결국 퍼센트', 'TAXMIN', {2: percent_X}),
    ('02', 'bell', '종', 'A → 종', '신고 전에 먼저 알려 드립니다', 'TAXMIN', {1: bell_A}),
    ('03', 'letter', '편지', 'M → 편지 봉투', '안내문을 먼저 보내 드립니다', 'TAXMIN', {3: envelope_M}),
    ('04', 'coins', '동전', 'I → 동전 더미', '차곡차곡', 'TAXMIN', {4: coins_I}),
    ('05', 'receipt', '영수증', 'I → 영수증', '증빙을 챙깁니다', 'TAXMIN', {4: receipt_I}),
    ('06', 'hourglass', '모래시계', 'X → 모래시계', '신고 기한 전에', 'TAXMIN', {2: hourglass_X}),
    ('07', 'pencil', '연필', 'i → 연필', '장부를 대신 써 드립니다', 'taxmin', {4: pencil_i}),
    ('08', 'shrink', '점점 작게', '글자가 뒤로 갈수록 작아짐', 'min = 가장 작게', 'TAXMIN', None),
]


def logo_of(word, swaps):
    return shrinking(word) if swaps is None else compose(word, swaps)


def catalog(white=False):
    """(폴더, 파일 이름, SVG 문자열, PNG 가로 픽셀) 목록."""
    jobs = []
    for no, slug, name, _, _, word, swaps in CANDIDATES:
        folder, title = f'{no}-{slug}', f'taxmin ({name})'
        shapes = [('logo', logo_of(word, swaps), '', 2400)]
        if slug == 'percent':                                       # 누리집 주소처럼 소문자로 쓴 판
            shapes.append(('logo-lower', compose('taxmin', {2: percent_x}), ' 소문자', 2400))
        if swaps is not None:                                       # 두 줄 배치는 한 글자를 바꾼 시안에만 있다
            shapes.append(('stack', stacked(word, swaps), ' 두 줄', 1600))
        for kind, p, extra, px in shapes:
            jobs.append((folder, f'{slug}-{kind}', to_svg(p, BLACK, title + extra), px))
            if white:
                jobs.append((folder, f'{slug}-{kind}-white', to_svg(p, WHITE, title + extra), px))
        if swaps is not None:
            tile = fit_tile(stacked(word, swaps), room=0.62)
            jobs.append((folder, f'{slug}-icon', to_svg(tile, BLACK, f'{title} 아이콘', height=512.0, tile=1000.0), 1024))
    return jobs


def build(png=False, white=False):
    check_font()
    write_files(OUT, catalog(white), png)


if __name__ == '__main__':
    build(png='--png' in sys.argv, white='--white' in sys.argv)
