"""택스컷 · 세무회계 민 로고 시안 생성기.

참고한 기법: 단어에서 글자 '한 곳'만 바꿔 그 단어의 뜻을 보여 준다.

    01 가위표 X   TAXCUT   X → 벌린 가위 (X표 = '가위표')
    02 가위 ㅅ    택스컷   '스'의 ㅅ → 아래로 벌린 가위
    03 잘린 획    택스컷   '스'의 가로획을 사선으로 자르고 토막만 초록
    04 TAX min    세무회계 민   min을 아래첨자(최솟값 표기)로
    05 체크 민    세무회계 민   '민'의 ㅁ → 체크박스

사용법:
    pip install fonttools uharfbuzz skia-pathops
    ./fetch_fonts.sh
    python build_logos.py            # assets/logo-candidates/ 에 SVG 생성
    python build_logos.py --png      # PNG까지(Playwright가 설치된 node 필요)

글꼴은 Paperlogy(SIL OFL 1.1). 결과 SVG는 모두 윤곽선이라 글꼴 없이 열린다.
"""
import math
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from logolib import (advance, both, bounds, circle, contours, font, minus, move, num, path_d, poly,  # noqa: E402
                     rotate, rrect, scale, scissors, stroke, text, union)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'logo-candidates'))

NAVY, WHITE = '#0B1526', '#FFFFFF'
THEMES = {
    'light': dict(ink=NAVY, accent='#1FB86A', bg=NAVY),     # 밝은 배경용
    'dark': dict(ink=WHITE, accent='#3DDC84', bg=NAVY),     # 어두운 배경용
    'mono': dict(ink=NAVY, accent=NAVY, bg=NAVY),           # 한 가지 색(도장·팩스·각인)
}

S = 1000.0                                   # 1em = 1000 단위로 그린다
F8 = font('Paperlogy-8ExtraBold.ttf')
F7 = font('Paperlogy-7Bold.ttf')
CAP = -bounds(text(F8, 'T')[0])[1]           # 대문자 높이
C7 = CAP / 700.0                             # '대문자 높이 700' 기준 치수 → 실제 단위
FIRM = '세무회계 민'


# ---------------------------------------------------------------- 01 가위표 X
def scissors_x():
    """대문자 X 자리에 들어가는 가위. 치수는 대문자 높이 700 기준."""
    dims = dict(a=305, b=226, R=120, r=52, wp=180, wn=112, tw=46, pv=20, os_=6)
    return scissors(CAP, **{k: v * C7 for k, v in dims.items()})


def logo01():
    ta, _ = text(F8, 'TA')
    x = scissors_x()
    x = move(x, bounds(ta)[2] + 24 * C7 - bounds(x)[0], 0)
    cut, _ = text(F8, 'CUT')
    cut = move(cut, bounds(x)[2] + 22 * C7 - bounds(cut)[0], 0)
    return [(union(ta, cut), 'ink'), (x, 'accent')]


# ---------------------------------------------------------------- 02 가위 ㅅ
def _seu_parts():
    """'스' 글자를 ㅅ과 ㅡ로 나눈다."""
    g, _ = text(F8, '스')
    siot, eu = sorted(contours(g), key=lambda q: bounds(q)[1])
    return siot, eu


def logo02(over=85):
    """over: 가위 손잡이가 한글 윗선 위로 솟는 높이."""
    taek, e1 = text(F8, '택')
    keot, _ = text(F8, '컷')
    siot, eu = _seu_parts()
    l, t, r, b = bounds(siot)
    sc = scissors((b - t) + over, a=455, b=150, R=92, r=38, wp=188, wn=104, tw=76, pv=17, flip=True)
    sc = move(sc, (l + r) / 2 + e1, b)
    ink = union(taek, move(eu, e1, 0), move(keot, e1 + advance(F8, '스'), 0))
    return [(ink, 'ink'), (sc, 'accent')]


# ---------------------------------------------------------------- 03 잘린 획
def logo03(split=0.6, angle=62, gap=34, drop=28, tilt=8, shift=6):
    """'스'의 가로획을 split 지점에서 angle 각도로 자르고, 오른쪽 토막을 살짝 떨어뜨린다."""
    taek, e1 = text(F8, '택')
    keot, _ = text(F8, '컷')
    siot, eu = _seu_parts()
    l, t, r, b = bounds(eu)
    cx, cy = l + (r - l) * split, (t + b) / 2
    a = math.radians(angle)
    dx, dy = math.cos(a), -math.sin(a)
    nx, ny = -dy, dx
    if nx < 0:
        nx, ny = -nx, -ny
    far = 3000

    def half(sign, off):
        ox, oy = cx + nx * off, cy + ny * off
        p1, p2 = (ox - dx * far, oy - dy * far), (ox + dx * far, oy + dy * far)
        return poly([p1, p2, (p2[0] + sign * nx * far, p2[1] + sign * ny * far),
                     (p1[0] + sign * nx * far, p1[1] + sign * ny * far)])

    left, piece = both(eu, half(-1, -gap / 2)), both(eu, half(1, gap / 2))
    pl, pt, pr, pb = bounds(piece)
    piece = move(rotate(piece, tilt, pl, (pt + pb) / 2), shift, drop)
    ink = union(taek, move(siot, e1, 0), move(left, e1, 0), move(keot, e1 + advance(F8, '스'), 0))
    return [(ink, 'ink'), (move(piece, e1, 0), 'accent')]


# ---------------------------------------------------------------- 04 TAX min
def logo04(name=True):
    tax, _ = text(F8, 'TAX')
    mn, _ = text(F8, 'min', S * 0.54)
    mn = move(mn, bounds(tax)[2] + 6 - bounds(mn)[0], S * 0.2)
    ink = tax
    if name:
        ds, _ = text(F7, FIRM, S * 0.2, tracking=150)
        l, t, r, b = bounds(ds)
        ink = union(tax, move(ds, bounds(tax)[0] - l + 6, S * 0.075 - t))
    return [(ink, 'ink'), (mn, 'accent')]


# ---------------------------------------------------------------- 05 체크 민
def min_checkbox():
    """'민'을 (ㅣ·ㄴ, 체크박스가 된 ㅁ)으로 나눠 돌려준다."""
    g, _ = text(F8, '민')
    outer = [q for q in contours(g) if not q.clockwise]
    mieum = [q for q in outer if bounds(q)[2] < 600 and bounds(q)[3] < -250][0]
    rest = [q for q in outer if q is not mieum]
    l, t, r, b = bounds(mieum)
    w, h = r - l, b - t
    tick = stroke([(l + w * 0.235, t + h * 0.515), (l + w * 0.435, t + h * 0.715), (l + w * 0.775, t + h * 0.305)], w * 0.15)
    return union(*rest), minus(mieum, tick)


def logo05():
    pre, _ = text(F7, '세무회계', S * 0.62)
    body, box = min_checkbox()
    off = bounds(pre)[2] + 112 - min(bounds(body)[0], bounds(box)[0])
    bt, bb = bounds(union(body, box))[1], bounds(union(body, box))[3]
    pt, pb = bounds(pre)[1], bounds(pre)[3]
    pre = move(pre, 0, (bt + bb) / 2 - (pt + pb) / 2)          # '세무회계'를 '민'의 세로 가운데에
    return [(union(pre, move(body, off, 0)), 'ink'), (move(box, off, 0), 'accent')]


# ---------------------------------------------------------------- 파생형
def with_name(layers, size=0.21, gap=150, tracking=150):
    """워드마크 아래 왼쪽에 '세무회계 민'을 붙인 조합형."""
    ink = [p for p, role in layers if role == 'ink'][0]
    bottom = max(bounds(p)[3] for p, _ in layers)
    ds, _ = text(F7, FIRM, S * size, tracking=tracking)
    l, t, r, b = bounds(ds)
    ds = move(ds, bounds(ink)[0] - l + 4, bottom + gap - t)
    return [(union(ink, ds), 'ink')] + [(p, role) for p, role in layers if role != 'ink']


def fit(layers, cx, cy, w=None, h=None):
    box = union(*[p for p, _ in layers])
    l, t, r, b = bounds(box)
    k = (w / (r - l)) if w else (h / (b - t))
    return [(move(scale(p, k), cx - (l + r) / 2 * k, cy - (t + b) / 2 * k), role) for p, role in layers]


def badge01(d=1000.0):
    """원형 배지: TA✂ / CUT 두 줄(기존 유튜브 프로필 배지 구도를 이어받음)."""
    ta, _ = text(F8, 'TA')
    x = scissors_x()
    x = move(x, bounds(ta)[2] + 24 * C7 - bounds(x)[0], 0)
    cut, _ = text(F8, 'CUT')
    row1 = union(ta, x)
    k = (bounds(row1)[2] - bounds(row1)[0]) / (bounds(cut)[2] - bounds(cut)[0])
    cut = scale(cut, k)
    cut = move(cut, bounds(row1)[0] - bounds(cut)[0], CAP * k + CAP * 0.2)
    return [(circle(d / 2, d / 2, d / 2), 'bg')] + fit([(union(ta, cut), 'ink'), (x, 'accent')], d / 2, d / 2, w=d * 0.6)


def icon01(d=1000.0):
    """앱 아이콘·파비콘: 둥근 사각형 + 가위."""
    return [(rrect(0, 0, d, d, d * 0.22), 'bg')] + fit([(scissors_x(), 'accent')], d / 2, d / 2, h=d * 0.6)


def icon05(d=1000.0):
    body, box = min_checkbox()
    return [(rrect(0, 0, d, d, d * 0.22), 'bg')] + fit([(body, 'ink'), (box, 'accent')], d / 2, d / 2, h=d * 0.6)


# ---------------------------------------------------------------- 내보내기
def view_box(layers, pad):
    l, t, r, b = bounds(union(*[p for p, _ in layers]))
    return l - pad, t - pad, (r - l) + 2 * pad, (b - t) + 2 * pad


def to_svg(layers, theme='light', height=240.0, pad_ratio=0.1, title=''):
    """레이어 → SVG 문자열. pad_ratio: 로고 높이 대비 바깥 여백."""
    l, t, r, b = bounds(union(*[p for p, _ in layers]))
    vb = view_box(layers, (b - t) * pad_ratio)
    width = height * vb[2] / vb[3]
    cols = THEMES[theme]
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(num(v) for v in vb)}" '
           f'width="{num(width)}" height="{num(height)}" role="img" aria-label="{title}">',
           f'<title>{title}</title>']
    out += [f'<path fill="{cols[role]}" fill-rule="evenodd" d="{path_d(p)}"/>' for p, role in layers]
    out.append('</svg>')
    return '\n'.join(out)


# (폴더, 파일 이름, 만드는 함수, 설명, 테마들, PNG 가로 픽셀, 바깥 여백 비율)
CATALOG = [
    ('01-scissors-x', 'taxcut-wordmark', logo01, '택스컷 TAXCUT', ('light', 'dark', 'mono'), 2400, 0.1),
    ('01-scissors-x', 'taxcut-wordmark-with-name', lambda: with_name(logo01()), '택스컷 TAXCUT · 세무회계 민', ('light', 'dark'), 2400, 0.1),
    ('01-scissors-x', 'taxcut-badge', badge01, '택스컷 배지', ('dark',), 1024, 0.0),
    ('01-scissors-x', 'taxcut-icon', icon01, '택스컷 아이콘', ('dark',), 1024, 0.0),
    ('02-scissors-siot', 'taxcut-kr-wordmark', logo02, '택스컷', ('light', 'dark', 'mono'), 2400, 0.1),
    ('02-scissors-siot', 'taxcut-kr-wordmark-with-name', lambda: with_name(logo02()), '택스컷 · 세무회계 민', ('light', 'dark'), 2400, 0.1),
    ('03-cut-stroke', 'taxcut-kr-cut', logo03, '택스컷', ('light', 'dark', 'mono'), 2400, 0.1),
    ('03-cut-stroke', 'taxcut-kr-cut-with-name', lambda: with_name(logo03()), '택스컷 · 세무회계 민', ('light', 'dark'), 2400, 0.1),
    ('04-tax-min', 'taxmin-logo', lambda: logo04(False), 'TAX min', ('light', 'dark', 'mono'), 2400, 0.1),
    ('04-tax-min', 'taxmin-logo-with-name', lambda: logo04(True), 'TAX min · 세무회계 민', ('light', 'dark'), 2400, 0.1),
    ('05-check-min', 'min-logo', logo05, '세무회계 민', ('light', 'dark', 'mono'), 2400, 0.1),
    ('05-check-min', 'min-icon', icon05, '세무회계 민 아이콘', ('dark',), 1024, 0.0),
]


def build(png=False):
    jobs = []
    for folder, name, fn, title, themes, png_w, pad in CATALOG:
        layers = fn()
        os.makedirs(os.path.join(OUT, folder, 'png'), exist_ok=True)
        boxed = layers[0][1] == 'bg'                      # 배지·아이콘은 자체 배경이 있어 테마 접미사를 붙이지 않는다
        for theme in themes:
            suffix = '' if (theme == 'light' or boxed) else f'-{theme}'
            svg_path = os.path.join(OUT, folder, f'{name}{suffix}.svg')
            with open(svg_path, 'w', encoding='utf-8') as fh:
                fh.write(to_svg(layers, theme, height=512.0 if boxed else 240.0, pad_ratio=pad, title=title) + '\n')
            jobs += [svg_path, os.path.join(OUT, folder, 'png', f'{name}{suffix}.png'), str(png_w)]
            print('svg', os.path.relpath(svg_path, OUT))
    if png:
        subprocess.run(['node', os.path.join(HERE, 'render_png.cjs')] + jobs, check=True)
        print('png', len(jobs) // 3, 'files')


if __name__ == '__main__':
    build(png='--png' in sys.argv)
