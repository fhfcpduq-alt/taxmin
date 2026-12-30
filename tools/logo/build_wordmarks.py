"""세무회계 민 글자 로고(워드마크) 생성기 — 검은 글자.

그림을 끼워 넣지 않는다. 얇은 글자를 그대로 두고, 작은 변화 한 곳만 둔다.
'민'은 대표 세무사의 성(姓)이므로 '민' 한 글자를 주인공으로 삼는다.

    01 곧은 민    '민'의 ㅣ를 위로 조금 더 올림       곧고 바르게
    02 도장 민    이름 뒤에 작은 네모 하나             이름을 걸고 찍는 도장이자 마침표
    03 두 줄 민   '민' 아래에 장부 마감의 두 줄        끝까지 맞춘 숫자

세 시안 모두 '세무회계'는 가늘게(Light), '민'은 한 단계 굵게(Regular) 써서 이름이 먼저 읽히게 했다.

사용법:
    pip install fonttools uharfbuzz skia-pathops
    ./fetch_fonts.sh
    python build_wordmarks.py            # assets/logo-candidates/wordmark/ 에 SVG 생성
    python build_wordmarks.py --png      # PNG까지(Playwright가 설치된 node 필요)
    python build_wordmarks.py --white    # 어두운 바탕에 쓸 흰색 판(-white)도 같이 만든다

글꼴은 Pretendard Light·Regular(01·03)와 Noto Serif KR Light·Regular(02). 모두 SIL OFL 1.1.
결과 SVG는 모두 윤곽선이라 글꼴 없이 열린다.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from logolib import (both, bounds, contours, fit_tile, font, minus, move, rect, scale, text,  # noqa: E402
                     to_svg, union, write_files)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'assets', 'logo-candidates', 'wordmark'))

BLACK = '#000000'
WHITE = '#FFFFFF'

GOTHIC_LIGHT = 'Pretendard-Light.otf'        # '세무회계' (01·03)
GOTHIC = 'Pretendard-Regular.otf'            # '민' (01·03)
SERIF_LIGHT = 'NotoSerifKR-Light.woff'       # '세무회계' (02)
SERIF = 'NotoSerifKR-Regular.woff'           # '민' (02)

TRACK = 50.0       # '세무회계'의 자간 (1em = 1000)
GAP = 330.0        # '계'와 '민' 사이에 더 띄우는 간격

# 치수를 잰 글꼴에서 '민'이 차지하는 범위 (왼쪽, 위, 오른쪽, 아래). 기준선 y = 0, 위쪽이 −.
MIN_BOX = {GOTHIC_LIGHT: (84, -785, 774, 44), GOTHIC: (81, -788, 779, 50),
           SERIF_LIGHT: (73, -852, 877, 68), SERIF: (70, -853, 880, 70)}


def check_font():
    """치수를 잰 글꼴과 다른 파일이 들어오면 모양이 어긋나므로 바로 멈춘다."""
    for file, want in MIN_BOX.items():
        got = bounds(text(font(file), '민')[0])
        if any(abs(a - b) > 2 for a, b in zip(got, want)):
            raise SystemExit(f"글꼴이 다릅니다: {file}의 '민' 크기 {[round(v) for v in got]} (기대 {list(want)}). "
                             'fetch_fonts.sh로 받은 파일을 쓰세요.')


# ---------------------------------------------------------------- '민' 한 글자
def min_glyph(file):
    """'민' → (윤곽선, ㅣ의 범위, ㄴ의 범위)."""
    g = text(font(file), '민')[0]
    parts = contours(g)
    stem = min(parts, key=lambda c: (bounds(c)[2] - bounds(c)[0]) / (bounds(c)[3] - bounds(c)[1]))    # 가장 길쭉한 조각 = ㅣ
    nieun = max(parts, key=lambda c: bounds(c)[3])                                                    # 가장 아래 조각 = ㄴ
    return g, bounds(stem), bounds(nieun)


def tall_min(file=GOTHIC, up=230.0):
    """01 곧은 민 — ㅣ의 가운데를 잘라 윗부분을 up만큼 올리고 사이를 같은 굵기로 잇는다."""
    g, st, _ = min_glyph(file)
    box = rect(st[0] - 1, st[1] - 1, st[2] + 1, st[3] + 1)
    stem, rest = both(g, box), minus(g, box)
    cut = (st[1] + st[3]) / 2
    at_cut = bounds(both(stem, rect(st[0] - 5, cut, st[2] + 5, cut + 2)))
    upper = move(both(stem, rect(st[0] - 5, st[1] - 5, st[2] + 5, cut)), 0, -up)
    lower = both(stem, rect(st[0] - 5, cut, st[2] + 5, st[3] + 5))
    return union(rest, upper, lower, rect(at_cut[0], cut - up - 1, at_cut[2], cut + 1))


def seal_min(file=SERIF, size=180.0, gap=120.0):
    """02 도장 민 — '민' 뒤, 받침 ㄴ의 바닥에 맞춰 작은 네모 하나(도장이자 마침표)."""
    g, _, _ = min_glyph(file)
    _, _, r, b = bounds(g)
    return union(g, rect(r + gap, b - size, r + gap + size, b))


def ruled_min(file=GOTHIC, gap=140.0, thick=32.0, between=52.0):
    """03 두 줄 민 — '민'의 폭만큼, 아래에 가는 줄 두 개(합계 아래에 긋는 마감 두 줄)."""
    g, _, _ = min_glyph(file)
    l, _, r, b = bounds(g)
    y = b + gap
    return union(g, rect(l, y, r, y + thick), rect(l, y + thick + between, r, y + 2 * thick + between))


# ---------------------------------------------------------------- 배치
def one_line(file, mark):
    """'세무회계 민' 한 줄."""
    word, end = text(font(file), '세무회계', tracking=TRACK)
    return union(word, move(mark, end + GAP, 0))


def stacked(file, mark, ratio=0.27, tracking=170.0, gap=190.0):
    """두 줄 배치 — 위에 작은 '세무회계', 아래에 큰 '민'. 두 줄의 가운데를 맞춘다."""
    word = scale(text(font(file), '세무회계', tracking=tracking)[0], ratio)
    wl, _, wr, wb = bounds(word)
    ml, top, mr, _ = bounds(mark)
    return union(move(word, (ml + mr) / 2 - (wl + wr) / 2, top - gap - wb), mark)


# 시안마다: 번호, 폴더·파일 이름, 시안 이름, 바꾼 곳, 담은 뜻,
#          word = 한 줄의 '세무회계' 글꼴, small = 두 줄 배치의 작은 '세무회계' 글꼴(작게 줄이므로 한 단계 굵게),
#          min = '민' 글꼴, make = '민'을 만드는 함수
CANDIDATES = [
    dict(no='01', slug='tall', name='곧은 민', change="'민'의 ㅣ를 위로 조금 더", meaning='곧고 바르게',
         word=GOTHIC_LIGHT, small=GOTHIC, min=GOTHIC, make=tall_min),
    dict(no='02', slug='seal', name='도장 민', change='이름 뒤에 작은 네모 하나', meaning='이름을 걸고 찍는 도장이자 마침표',
         word=SERIF_LIGHT, small=SERIF, min=SERIF, make=seal_min),
    dict(no='03', slug='double', name='두 줄 민', change="'민' 아래에 장부 마감의 두 줄", meaning='끝까지 맞춘 숫자',
         word=GOTHIC_LIGHT, small=GOTHIC, min=GOTHIC, make=ruled_min),
]


def mark_of(c):
    """바꾼 '민' 한 글자."""
    return c['make'](c['min'])


def logo_of(c):
    return one_line(c['word'], mark_of(c))


def stack_of(c):
    return stacked(c['small'], mark_of(c))


def catalog(white=False):
    """(폴더, 파일 이름, SVG 문자열, PNG 가로 픽셀) 목록."""
    jobs = []
    for c in CANDIDATES:
        folder, slug, title = f"{c['no']}-{c['slug']}", c['slug'], f"세무회계 민 ({c['name']})"
        shapes = [('logo', logo_of(c), '', 2400), ('stack', stack_of(c), ' 두 줄', 1400), ('mark', mark_of(c), ' 마크', 1024)]
        for kind, p, extra, px in shapes:
            jobs.append((folder, f'{slug}-{kind}', to_svg(p, BLACK, title + extra), px))
            if white:
                jobs.append((folder, f'{slug}-{kind}-white', to_svg(p, WHITE, title + extra), px))
        jobs.append((folder, f'{slug}-icon', to_svg(fit_tile(mark_of(c), room=0.5), BLACK, f'{title} 아이콘', height=512.0, tile=1000.0), 1024))
    return jobs


def build(png=False, white=False):
    check_font()
    write_files(OUT, catalog(white), png)


if __name__ == '__main__':
    build(png='--png' in sys.argv, white='--white' in sys.argv)
