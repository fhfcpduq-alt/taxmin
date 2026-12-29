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
from pathops import LineCap, LineJoin, Path, PathOp, PathPen, op

FONT_DIR = os.environ.get('LOGO_FONT_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts'))
_fonts = {}


class Font:
    def __init__(self, file):
        tt = TTFont(os.path.join(FONT_DIR, file))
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


def stroke(pts, width):
    """꺾은선을 굵기 있는 면으로(끝은 직각, 모서리는 뾰족하게)."""
    p = Path()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.stroke(width, LineCap.BUTT_CAP, LineJoin.MITER_JOIN, 10.0)
    return p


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


# ---------------- 가위 ----------------
def scissors(H, a, b, R, r, wp, wn, tw, pv=0.0, os_=0.0, flip=False):
    """벌린 가위. 가운데 x=0, 고리 바닥 y=0, 날 끝선 y=-H.

    a: 날 끝선에서 팔 중심선의 x       b: 손잡이 고리 중심의 x
    R, r: 고리 바깥/구멍 반지름        wp: 축(교차점)에서의 팔 굵기
    wn: 고리 쪽 목 굵기                tw: 날 끝의 평평한 폭
    pv: 축 나사 구멍 반지름            os_: 고리가 바닥선 아래로 넘치는 양
    flip: 위아래 뒤집기(고리가 위, 날이 아래)
    """
    parts, holes, piv = [], [], None
    for sgn in (1, -1):
        c0 = (-sgn * b, -R + os_)
        ux, uy = sgn * a - c0[0], -H - c0[1]
        ln = math.hypot(ux, uy)
        ux, uy = ux / ln, uy / ln
        piv = (0.0, c0[1] + uy * (-c0[0] / ux))
        nx, ny = uy, -ux
        if ny > 0:
            nx, ny = -nx, -ny                      # 안쪽(자르는 쪽) 법선
        pin = (piv[0] + nx * wp / 2, piv[1] + ny * wp / 2)
        pout = (piv[0] - nx * wp / 2, piv[1] - ny * wp / 2)
        tip_in = (pin[0] + ux * ((-H - pin[1]) / uy), -H)
        tip_out = (tip_in[0] + sgn * tw, -H)
        nin = (c0[0] + nx * wn / 2, c0[1] + ny * wn / 2)
        nout = (c0[0] - nx * wn / 2, c0[1] - ny * wn / 2)
        parts += [poly([tip_in, tip_out, pout, nout, nin, pin]), circle(c0[0], c0[1], R)]
        holes.append(circle(c0[0], c0[1], r))
    g = union(*parts)
    for h in holes:
        g = minus(g, h)
    if pv > 0:
        g = minus(g, circle(piv[0], piv[1], pv))
    if flip:
        g = g.transform(1, 0, 0, -1, 0, -H)
    return g


# ---------------- SVG ----------------
def num(v):
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def path_d(p):
    out = []
    for verb, pts in p.segments:
        if verb == 'moveTo':
            out.append('M' + ' '.join(num(c) for c in pts[0]))
        elif verb == 'lineTo':
            out.append('L' + ' '.join(num(c) for c in pts[0]))
        elif verb == 'curveTo':
            out.append('C' + ' '.join(num(c) for pt in pts for c in pt))
        elif verb == 'qCurveTo':
            ctrl, end = list(pts[:-1]), pts[-1]
            for i, cpt in enumerate(ctrl):
                if i < len(ctrl) - 1:
                    nxt = ctrl[i + 1]
                    to = ((cpt[0] + nxt[0]) / 2, (cpt[1] + nxt[1]) / 2)
                else:
                    to = end
                out.append('Q' + ' '.join(num(c) for pt in (cpt, to) for c in pt))
        elif verb == 'closePath':
            out.append('Z')
    return ''.join(out)
