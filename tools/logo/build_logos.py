"""세무회계 민 로고 시안 생성기.

참고한 기법: 단어에서 글자 '한 곳'만 바꿔 그 단어의 뜻을 보여 준다.
색과 글꼴은 사무실 누리집(taxmin.kr)에서 이미 쓰는 것을 그대로 따른다.

    01 체크 민      '민'의 ㅁ → 체크박스       신고 전에 한 번 더 확인
    02 알림 민      '민'의 ㅣ → 느낌표         신고 전에 먼저 알려 드림
    03 말풍선 민    '민'의 ㅁ → 말풍선         먼저 말해 주는 사무실
    04 내림 민      '민'의 ㅣ → 아래 화살표    min = 가장 낮게
    05 taxmin 체크  i의 점 → 체크              누리집 주소 그대로 쓰는 영문
    06 TAX min      min → 아래첨자             최솟값 표기

사용법:
    pip install fonttools uharfbuzz skia-pathops
    ./fetch_fonts.sh
    python build_logos.py            # assets/logo-candidates/ 에 SVG 생성
    python build_logos.py --png      # PNG까지(Playwright가 설치된 node 필요)

글꼴은 Pretendard(SIL OFL 1.1). 결과 SVG는 모두 윤곽선이라 글꼴 없이 열린다.
"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from logolib import (bounds, circle, contours, font, minus, move, num, path_d, poly, rect, rrect,  # noqa: E402
                     scale, stroke, text, union)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'logo-candidates'))

# ---------------------------------------------------------------- 색 (taxmin.kr 에서 쓰는 값)
INK = '#0E2139'      # 심볼의 남색
BLACK = '#050608'    # 누리집 어두운 바탕(theme-color)
WHITE = '#FFFFFF'
BLUE = '#2554F0'     # 대표 파랑(--blue)
MARK = '#3673F7'     # 심볼의 체크 파랑(--mc)
SKY = '#9DB8FF'      # 어두운 바탕에서 '민'에 쓰는 하늘색(--sky)
PALE = '#C2D3FF'     # 파랑 바탕 위 연한 파랑

# 레이어 역할: word = 나머지 글자, rest = '민'(영문은 min)에서 안 바꾼 부분, spot = 바꾼 한 곳, bg = 아이콘 바탕
# 이름이 곧 파일 접미사다('light'만 접미사 없음).
THEMES = {
    'light': dict(word=INK, rest=INK, spot=BLUE, ground=WHITE),         # 흰 바탕 · 한 곳만 파랑
    'allblue': dict(word=INK, rest=BLUE, spot=BLUE, ground=WHITE),      # 흰 바탕 · '민' 전체 파랑
    'dark': dict(word=WHITE, rest=WHITE, spot=MARK, ground=BLACK),      # 어두운 바탕 · 한 곳만 파랑
    'dark-sky': dict(word=WHITE, rest=SKY, spot=SKY, ground=BLACK),     # 어두운 바탕 · '민' 전체 하늘색(지금 누리집 배색)
    'onblue': dict(word=WHITE, rest=WHITE, spot=PALE, ground=BLUE),     # 파랑 바탕
    'mono': dict(word=INK, rest=INK, spot=INK, ground=WHITE),           # 한 가지 색(도장·팩스·각인)
    'white': dict(word=WHITE, rest=WHITE, spot=WHITE, ground=BLACK),    # 흰색 한 가지(사진 위)
}
ICON_THEMES = {
    'navy': dict(bg=INK, rest=WHITE, spot=MARK),                        # 지금 심볼과 같은 남색 타일
    'blue': dict(bg=BLUE, rest=WHITE, spot=PALE),
}

S = 1000.0                                   # 1em = 1000 단위로 그린다
FX = font('Pretendard-ExtraBold.otf')
FB = font('Pretendard-Bold.otf')


# ---------------------------------------------------------------- '민' 한 곳 바꾸기
def min_parts():
    """'민'을 (ㅁ 바깥, ㅁ 구멍, ㅣ, ㄴ)으로 나눈다."""
    cs = contours(text(FX, '민')[0])

    def inside(a, b):
        la, ta, ra, ba = bounds(a)
        lb, tb, rb, bb = bounds(b)
        return la > lb and ta > tb and ra < rb and ba < bb

    holes = [c for c in cs if any(inside(c, o) for o in cs if o is not c)]
    outer = [c for c in cs if not any(c is h for h in holes)]
    mieum = [o for o in outer if any(inside(h, o) for h in holes)][0]
    rest = [o for o in outer if o is not mieum]
    tall = lambda q: (bounds(q)[3] - bounds(q)[1]) / (bounds(q)[2] - bounds(q)[0])  # noqa: E731
    i_ = max(rest, key=tall)
    nieun = [o for o in rest if o is not i_][0]
    return mieum, holes[0], i_, nieun


def min_plain():
    """바꾸기 전의 '민'."""
    m, hole, i_, n = min_parts()
    return [(union(minus(m, hole), i_, n), 'rest')]


def min_check():
    """01 ㅁ → 체크박스: 네모를 채우고 체크를 파낸다."""
    m, hole, i_, n = min_parts()
    l, t, r, b = bounds(m)
    w, h = r - l, b - t
    tick = stroke([(l + w * 0.22, t + h * 0.50), (l + w * 0.43, t + h * 0.71), (l + w * 0.79, t + h * 0.29)], w * 0.17)
    return [(union(i_, n), 'rest'), (minus(m, tick), 'spot')]


def min_notice(gap=0.42):
    """02 ㅣ → 느낌표: 세로획 아래쪽을 끊어 점을 만든다. gap = 틈(획 굵기 대비)."""
    m, hole, i_, n = min_parts()
    il, it, ir, ib = bounds(i_)
    w = ir - il
    bang = union(rect(il, it, ir, ib - w - w * gap), rect(il, ib - w, ir, ib))
    return [(union(minus(m, hole), n), 'rest'), (bang, 'spot')]


def min_talk(tail=92.0):
    """03 ㅁ → 말풍선: 네모를 채워 점 셋을 파내고, 오른쪽 아래에 꼬리를 단다. tail = 꼬리 길이."""
    m, hole, i_, n = min_parts()
    l, t, r, b = bounds(m)
    w = r - l
    box = union(m, poly([(l + w * 0.52, b - 10), (l + w * 0.86, b - 10), (l + w * 0.86, b + tail)]))
    for k in (-1, 0, 1):
        box = minus(box, circle((l + r) / 2 + k * w * 0.235, (t + b) / 2, w * 0.078))
    return [(union(i_, n), 'rest'), (box, 'spot')]


def min_down(wing=0.5, head=1.05):
    """04 ㅣ → 아래 화살표: 세로획 끝에 화살촉을 단다. wing = 촉이 양옆으로 나오는 양(획 굵기 대비)."""
    m, hole, i_, n = min_parts()
    il, it, ir, ib = bounds(i_)
    w = ir - il
    cx, hw = (il + ir) / 2, w / 2 + w * wing
    hh = hw * head
    arrow = union(rect(il, it, ir, ib - hh + 1), poly([(cx - hw, ib - hh), (cx + hw, ib - hh), (cx, ib)]))
    return [(union(minus(m, hole), n), 'rest'), (arrow, 'spot')]


# ---------------------------------------------------------------- 배치
def place(layers, dx, dy=0.0):
    return [(move(p, dx, dy), role) for p, role in layers]


def line(min_layers, space=0.24):
    """한 줄형: '세무회계 민'을 같은 크기로. 지금 누리집에서 이름을 쓰는 방식과 같다."""
    pre, _ = text(FX, '세무회계')
    off = bounds(pre)[2] + S * space - bounds(text(FX, '민')[0])[0]
    return [(pre, 'word')] + place(min_layers, off)


def big(min_layers, size=0.6, gap=96.0):
    """민 강조형: '세무회계'를 작게, '민'을 크게."""
    pre, _ = text(FB, '세무회계', S * size)
    g = text(FX, '민')[0]
    off = bounds(pre)[2] + gap - bounds(g)[0]
    pre = move(pre, 0, (bounds(g)[1] + bounds(g)[3]) / 2 - (bounds(pre)[1] + bounds(pre)[3]) / 2)   # 세로 가운데 맞춤
    return [(pre, 'word')] + place(min_layers, off)


def fit(layers, cx, cy, h):
    l, t, r, b = bounds(union(*[p for p, _ in layers]))
    k = h / (b - t)
    return [(move(scale(p, k), cx - (l + r) / 2 * k, cy - (t + b) / 2 * k), role) for p, role in layers]


def icon(min_layers, d=1000.0):
    """프로필·앱 아이콘: 둥근 사각형 + 바꾼 '민'."""
    return [(rrect(0, 0, d, d, d * 0.22), 'bg')] + fit(min_layers, d / 2, d / 2, d * 0.56)


# ---------------------------------------------------------------- 영문
def taxmin_check(weight=0.8, lift=0.06):
    """05 taxmin: i의 점 → 체크. weight = 체크 굵기, lift = 원래 점보다 더 띄우는 양(둘 다 i 줄기 굵기 대비)."""
    cs = contours(text(FX, 'taxmin')[0])
    dot = min(cs, key=lambda q: bounds(q)[3])                  # 가장 위에서 끝나는 조각 = i의 점
    dl, dt, dr, db = bounds(dot)
    cx = (dl + dr) / 2
    mid = lambda q: (bounds(q)[0] + bounds(q)[2]) / 2          # noqa: E731
    stem = [q for q in cs if q is not dot and abs(mid(q) - cx) < 20][0]
    sw = bounds(stem)[2] - bounds(stem)[0]
    split = text(FX, 'tax')[1] - 30                            # 이 x부터 'min'
    tax = union(*[q for q in cs if q is not dot and mid(q) < split])
    mn = union(*[q for q in cs if q is not dot and mid(q) >= split])
    tick = stroke([(-0.80 * sw, -0.72 * sw), (0, 0), (1.45 * sw, -1.62 * sw)], weight * sw)
    low = max((pt for _, pts in tick.segments for pt in pts), key=lambda p: p[1])   # 체크의 맨 아래 꼭짓점
    tick = move(tick, cx - 0.1 * sw - low[0], db - lift * sw - bounds(tick)[3])     # 꼭짓점을 줄기 바로 위, 점이 있던 높이에
    return [(tax, 'word'), (mn, 'rest'), (tick, 'spot')]


def tax_min(size=0.56, drop=0.19):
    """06 TAX min: min을 작게 줄여 아래첨자 자리로 내린다(수학의 최솟값 표기)."""
    tax, _ = text(FX, 'TAX')
    mn, _ = text(FX, 'min', S * size)
    return [(tax, 'word'), (move(mn, bounds(tax)[2] + 14 - bounds(mn)[0], S * drop), 'spot')]


# ---------------------------------------------------------------- 내보내기
def to_svg(layers, colors, height=240.0, pad_ratio=0.1, title=''):
    """레이어 → SVG 문자열(배경 투명). pad_ratio: 로고 높이 대비 바깥 여백."""
    l, t, r, b = bounds(union(*[p for p, _ in layers]))
    pad = (b - t) * pad_ratio
    vb = (l - pad, t - pad, (r - l) + 2 * pad, (b - t) + 2 * pad)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(num(v) for v in vb)}" '
           f'width="{num(height * vb[2] / vb[3])}" height="{num(height)}" role="img" aria-label="{title}">',
           f'<title>{title}</title>']
    out += [f'<path fill="{colors[role]}" fill-rule="evenodd" d="{path_d(p)}"/>' for p, role in layers]
    out.append('</svg>')
    return '\n'.join(out)


# (번호, 폴더·파일 이름, 시안 이름, 바꾼 곳, 만드는 함수)
HANGUL = [
    ('01', 'check-min', '체크 민', '‘민’의 ㅁ을 체크박스로', min_check),
    ('02', 'notice-min', '알림 민', '‘민’의 ㅣ를 느낌표로', min_notice),
    ('03', 'talk-min', '말풍선 민', '‘민’의 ㅁ을 말풍선으로', min_talk),
    ('04', 'down-min', '내림 민', '‘민’의 ㅣ를 아래 화살표로', min_down),
]
LATIN = [
    ('05', 'taxmin-check', 'taxmin 체크', 'i의 점을 체크로', taxmin_check, tuple(THEMES)),
    ('06', 'tax-min', 'TAX min', 'min을 아래첨자로', tax_min, ('light', 'dark', 'dark-sky', 'onblue', 'mono', 'white')),
]


def catalog():
    """(폴더, 파일 이름, 레이어, 색, 제목, PNG 가로 픽셀, 바깥 여백 비율) 목록."""
    jobs = []

    def sfx(theme, base='light'):
        return '' if theme == base else f'-{theme}'

    for no, slug, name, _, fn in HANGUL:
        folder, title = f'{no}-{slug}', f'세무회계 민 ({name})'
        for theme in THEMES:
            jobs.append((folder, f'{slug}-logo{sfx(theme)}', line(fn()), THEMES[theme], title, 2400, 0.1))
        for theme in ('light', 'dark'):
            jobs.append((folder, f'{slug}-logo-big{sfx(theme)}', big(fn()), THEMES[theme], title, 2400, 0.1))
        for theme in ICON_THEMES:
            jobs.append((folder, f'{slug}-icon{sfx(theme, "navy")}', icon(fn()), ICON_THEMES[theme], f'{title} 아이콘', 1024, 0.0))
    for no, slug, name, _, fn, themes in LATIN:
        for theme in themes:
            jobs.append((f'{no}-{slug}', f'{slug}-logo{sfx(theme)}', fn(), THEMES[theme], name, 2400, 0.1))
    return jobs


def build(png=False):
    renders = []
    for folder, name, layers, colors, title, png_w, pad in catalog():
        os.makedirs(os.path.join(OUT, folder, 'png'), exist_ok=True)
        svg_path = os.path.join(OUT, folder, f'{name}.svg')
        with open(svg_path, 'w', encoding='utf-8') as fh:
            fh.write(to_svg(layers, colors, height=512.0 if layers[0][1] == 'bg' else 240.0, pad_ratio=pad, title=title) + '\n')
        renders += [svg_path, os.path.join(OUT, folder, 'png', f'{name}.png'), str(png_w)]
        print('svg', os.path.relpath(svg_path, OUT))
    if png:
        subprocess.run(['node', os.path.join(HERE, 'render_png.cjs')] + renders, check=True)
        print('png', len(renders) // 3, 'files')


if __name__ == '__main__':
    build(png='--png' in sys.argv)
