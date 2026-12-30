"""로고 생성 공용 도구.

글꼴 글리프를 윤곽선(Path)으로 꺼내고, 도형을 만들고, 합치기/빼기(불리언) 한 뒤 SVG로 내보낸다.
좌표계는 SVG와 같다(y가 아래로 +, 글자 기준선 y=0).

필요 패키지: fonttools, uharfbuzz, skia-pathops
"""
import io
import math
import os

import uharfbuzz as hb
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from pathops import LineCap, LineJoin, Path, PathOp, PathPen, PathVerb, op

FONT_DIR = os.environ.get('LOGO_FONT_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts'))
_fonts = {}


class Font:
    def __init__(self, file):
        tt = TTFont(os.path.join(FONT_DIR, file))
        tt.flavor = None                      # WOFF로 받은 글꼴은 포장을 벗겨야 HarfBuzz가 읽는다
        self.tt = tt
        self.upm = tt['head'].unitsPerEm
        self.gs = tt.getGlyphSet()
        self.order = tt.getGlyphOrder()
        buf = io.BytesIO()
        tt.save(buf)
        self.hbfont = hb.Font(hb.Face(buf.getvalue()))


def font(file):
    if file not in _fonts:
        _fonts[file] = Font(file)
    return _fonts[file]


def shape(f, text):
    """HarfBuzz로 글자 배치(글꼴에 들어 있는 자간 보정 포함)."""
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(f.hbfont, buf, {'kern': True, 'liga': False})
    return [dict(name=f.order[i.codepoint], adv=p.x_advance, dx=p.x_offset, dy=p.y_offset)
            for i, p in zip(buf.glyph_infos, buf.glyph_positions)]


def clean(p):
    """겹친 윤곽선을 하나로 정리."""
    q = Path()
    q.addPath(p)
    q.simplify(fix_winding=True, keep_starting_points=False)
    return q


def text(f, s, size=1000.0, tracking=0.0):
    """문자열 → (윤곽선 Path, 끝 x좌표). size = 1em의 크기, tracking = 자간(1/1000em)."""
    k = size / f.upm
    out = Path()
    x = 0.0
    for g in shape(f, s):
        gp = Path()
        f.gs[g['name']].draw(TransformPen(PathPen(gp, glyphSet=f.gs), (k, 0, 0, -k, x + g['dx'] * k, -g['dy'] * k)))
        out.addPath(gp)
        x += g['adv'] * k + tracking * size / 1000.0
    return clean(out), x - tracking * size / 1000.0


def advance(f, ch, size=1000.0):
    return shape(f, ch)[0]['adv'] * size / f.upm


# ---------------- 도형 ----------------
KAPPA = 0.5522847498307936


def circle(cx, cy, r):
    p = Path()
    k = KAPPA * r
    p.moveTo(cx + r, cy)
    p.cubicTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r)
    p.cubicTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy)
    p.cubicTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r)
    p.cubicTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy)
    p.close()
    return p


def poly(pts):
    p = Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    return p


def rect(l, t, r, b):
    return poly([(l, t), (r, t), (r, b), (l, b)])


def frame(l, t, r, b, side, top):
    """네모 테두리. side = 좌우 벽 굵기, top = 위아래 벽 굵기."""
    return minus(rect(l, t, r, b), rect(l + side, t + top, r - side, b - top))


def ring(cx, cy, r_out, r_in):
    return minus(circle(cx, cy, r_out), circle(cx, cy, r_in))


def rrect(x, y, w, h, r):
    k = KAPPA * r
    p = Path()
    p.moveTo(x + r, y)
    p.lineTo(x + w - r, y)
    p.cubicTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r)
    p.lineTo(x + w, y + h - r)
    p.cubicTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h)
    p.lineTo(x + r, y + h)
    p.cubicTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r)
    p.lineTo(x, y + r)
    p.cubicTo(x, y + r - k, x + r - k, y, x + r, y)
    p.close()
    return p


def stroke(pts, width, round_ends=False):
    """꺾은선을 굵기 있는 면으로(끝은 직각, 모서리는 뾰족하게). round_ends=True면 양 끝만 둥글게."""
    p = Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.stroke(width, LineCap.BUTT_CAP, LineJoin.MITER_JOIN, 10.0)
    out = clean(p)                                 # 꺾이는 곳에서 겹친 면을 하나로(겹치면 구멍처럼 보인다)
    if round_ends:
        out = union(out, circle(pts[0][0], pts[0][1], width / 2), circle(pts[-1][0], pts[-1][1], width / 2))
    return out


def arc_points(cx, cy, r, a0, a1, n=48):
    """원호 위의 점들. 각도는 도 단위, 0 = 오른쪽, 90 = 아래(화면 기준)."""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
             cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def bezier_points(p0, p1, p2, p3, n=40):
    """3차 베지어 곡선 위의 점들(p0 → p3, 조절점 p1·p2)."""
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def union(*paths):
    r = None
    for q in paths:
        r = q if r is None else op(r, q, PathOp.UNION, fix_winding=True, keep_starting_points=False)
    return r


def minus(a, b):
    return op(a, b, PathOp.DIFFERENCE, fix_winding=True, keep_starting_points=False)


def both(a, b):
    return op(a, b, PathOp.INTERSECTION, fix_winding=True, keep_starting_points=False)


def move(p, dx, dy):
    return p.transform(1, 0, 0, 1, dx, dy)


def scale(p, s):
    return p.transform(s, 0, 0, s, 0, 0)


def rotate(p, deg, cx, cy):
    t = math.radians(deg)
    c, s = math.cos(t), math.sin(t)
    return p.transform(c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy)


def bounds(p):
    """(왼쪽, 위, 오른쪽, 아래)"""
    return p.bounds


def contours(p):
    out = []
    for c in p.contours:
        q = Path()
        q.addPath(c)
        out.append(q)
    return out


# ---------------- SVG ----------------
def num(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def path_d(p):
    """Path → SVG path의 d 값. 3차 곡선(OTF)과 2차 곡선(트루타입) 모두 그대로 적는다."""
    out = []
    for verb, pts in p:
        if verb == PathVerb.MOVE:
            out.append('M' + ' '.join(num(c) for c in pts[0]))
        elif verb == PathVerb.LINE:
            out.append('L' + ' '.join(num(c) for c in pts[0]))
        elif verb == PathVerb.QUAD:
            out.append('Q' + ' '.join(num(c) for pt in pts for c in pt))
        elif verb == PathVerb.CUBIC:
            out.append('C' + ' '.join(num(c) for pt in pts for c in pt))
        elif verb == PathVerb.CLOSE:
            out.append('Z')
        else:
            raise ValueError(f'SVG로 옮길 수 없는 선분: {verb}')
    return ''.join(out)


def to_svg(shape_, fill, title, height=240.0, pad_ratio=0.1, tile=None, tile_fill='#FFFFFF'):
    """윤곽선 → SVG 문자열. tile이 있으면 그 크기의 정사각형 바탕을 깔고, 없으면 배경은 투명."""
    if tile:
        vb, back = (0.0, 0.0, tile, tile), f'<rect width="{num(tile)}" height="{num(tile)}" fill="{tile_fill}"/>'
    else:
        l, t, r, b = bounds(shape_)
        pad = (b - t) * pad_ratio
        vb, back = (l - pad, t - pad, (r - l) + 2 * pad, (b - t) + 2 * pad), ''
    return '\n'.join([
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(num(v) for v in vb)}" '
        f'width="{num(height * vb[2] / vb[3])}" height="{num(height)}" role="img" aria-label="{title}">',
        f'<title>{title}</title>',
        f'{back}<path fill="{fill}" fill-rule="evenodd" d="{path_d(shape_)}"/>',
        '</svg>'])


def fit_tile(mark, tile=1000.0, room=0.56):
    """정사각형 바탕 한가운데에 맞춰 넣는다. room = 바탕 한 변 대비 그림이 차지하는 최대 비율."""
    l, t, r, b = bounds(mark)
    k = tile * room / max(r - l, b - t)
    return move(scale(mark, k), tile / 2 - (l + r) / 2 * k, tile / 2 - (t + b) / 2 * k)


def write_files(out_dir, jobs, png=False):
    """jobs = [(폴더, 파일 이름, SVG 문자열, PNG 가로 픽셀)] 을 out_dir 아래에 쓴다. png=True면 PNG도 만든다."""
    import subprocess
    renders = []
    for folder, name, svg, png_w in jobs:
        os.makedirs(os.path.join(out_dir, folder, 'png'), exist_ok=True)
        svg_path = os.path.join(out_dir, folder, f'{name}.svg')
        with open(svg_path, 'w', encoding='utf-8') as fh:
            fh.write(svg + '\n')
        renders += [svg_path, os.path.join(out_dir, folder, 'png', f'{name}.png'), str(png_w)]
        print('svg', os.path.relpath(svg_path, out_dir))
    if png:
        here = os.path.dirname(os.path.abspath(__file__))
        subprocess.run(['node', os.path.join(here, 'render_png.cjs')] + renders, check=True)
        print('png', len(renders) // 3, 'files')
