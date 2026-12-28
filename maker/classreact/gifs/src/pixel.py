"""픽셀 그림 도구: 160×120 작은 화면에 그리고, 마지막에 5배로 키운다."""
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, ZOOM = 160, 120, 5
FRAME_MS = 80  # 초당 12.5장
FONT = Path(__file__).with_name("Jua-subset.ttf")

INK = "#1b1a35"
WHITE = "#fffaf0"
SEAL = ("#5f83b5", "#8db4dc", "#43598c")   # 바탕, 밝은 쪽, 그늘
PUP = ("#9aa7c4", "#c8d3e6", "#6c779c")
CREAM = ("#f3e3cf", "#fffaf0", "#d2b9a8")
GOLD = ("#ffc83d", "#fff0a0", "#d9822b")
ORANGE = ("#f0813a", "#ffb765", "#b84a2c")
PINK = "#f08a9b"
RED = "#e4483f"
CONFETTI = ("#ffd23f", "#ef5b6c", "#3fc1a5", "#5a9cf0", "#fffaf0", "#b277e0")


@lru_cache(None)
def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def new(color):
    return np.full((H, W, 3), rgb(color), np.uint8)


def mask(draw_fn):
    im = Image.new("L", (W, H), 0)
    draw_fn(ImageDraw.Draw(im))
    return np.asarray(im) > 0


def shift(m, dx, dy):
    out = np.zeros_like(m)
    h, w = m.shape
    if abs(dx) >= w or abs(dy) >= h:
        return out
    out[max(dy, 0):h + min(dy, 0), max(dx, 0):w + min(dx, 0)] = \
        m[max(-dy, 0):h + min(-dy, 0), max(-dx, 0):w + min(-dx, 0)]
    return out


def grow(m, n=1):
    for _ in range(n):
        m = m | shift(m, 1, 0) | shift(m, -1, 0) | shift(m, 0, 1) | shift(m, 0, -1)
    return m


def fill(cv, m, color):
    cv[m] = rgb(color)


def solid(cv, m, ramp, shade=2, line=True):
    """덩어리 하나: 어두운 테두리, 왼쪽 위에서 오는 빛, 오른쪽 아래 그늘."""
    base, light, dark = ramp
    if line:
        fill(cv, grow(m), INK)
    fill(cv, m, base)
    if shade:
        fill(cv, m & ~shift(m, -shade, -shade), dark)
        fill(cv, m & ~shift(m, 1, 1), light)


def ellipse(cx, cy, rx, ry):
    return mask(lambda d: d.ellipse((round(cx - rx), round(cy - ry), round(cx + rx), round(cy + ry)), fill=255))


def poly(pts):
    return mask(lambda d: d.polygon([(round(x), round(y)) for x, y in pts], fill=255))


def rect(cv, x0, y0, x1, y1, color):
    x0, y0, x1, y1 = (round(v) for v in (x0, y0, x1, y1))
    cv[max(y0, 0):max(y1, 0), max(x0, 0):max(x1, 0)] = rgb(color)


def limb(x0, y0, x1, y1, r0, r1, elbow=None):
    """어깨에서 손끝까지 굵어지는 지느러미. elbow 를 주면 그쪽으로 휜다."""
    ex, ey = elbow or ((x0 + x1) / 2, (y0 + y1) / 2)
    def go(d):
        for i in range(17):
            u = i / 16
            v = 1 - u
            x = x0 * v * v + 2 * ex * u * v + x1 * u * u
            y = y0 * v * v + 2 * ey * u * v + y1 * u * u
            r = r0 + (r1 - r0) * u
            d.ellipse((round(x - r), round(y - r), round(x + r), round(y + r)), fill=255)
    return mask(go)


# --- 움직임 ---------------------------------------------------------------
def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def ramp(t, a, b):
    return clamp((t - a) / (b - a))


def ease(u):
    return u * u * (3 - 2 * u)


def back(u):
    u = clamp(u) - 1
    return 1 + 2.7 * u ** 3 + 1.7 * u ** 2


def lerp(a, b, u):
    return a + (b - a) * u


def mix(p, q, u):
    return tuple(lerp(a, b, u) for a, b in zip(p, q))


# --- 글자 -----------------------------------------------------------------
@lru_cache(None)
def glyph(ch, size):
    font = ImageFont.truetype(str(FONT), size)
    im = Image.new("L", (size + 14, size + 14), 0)
    ImageDraw.Draw(im).text((6, 4), ch, font=font, fill=255)
    return np.asarray(im) > 120, round(font.getlength(ch))


def text_width(text, size, gap=1):
    return sum(glyph(c, size)[1] + gap for c in text) - gap


def stamp(cv, m, x, y, color):
    h, w = m.shape
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
    if x0 < x1 and y0 < y1:
        cv[y0:y1, x0:x1][m[y0 - y:y1 - y, x0 - x:x1 - x]] = rgb(color)


def title(cv, text, cx, y, size, colors, offsets=None, gap=1):
    """두꺼운 제목 글자. offsets 는 글자마다 세로 움직임(None 이면 아직 안 보임)."""
    x = round(cx - text_width(text, size, gap) / 2)
    items = []
    for i, ch in enumerate(text):
        g, adv = glyph(ch, size)
        off = offsets[i] if offsets else 0
        if off is not None and ch != " ":
            items.append((g, x - 6, round(y + off) - 4, colors[i % len(colors)]))
        x += adv + gap
    for g, gx, gy, _ in items:
        o = grow(g, 2)
        stamp(cv, grow(o), gx, gy, WHITE)
        stamp(cv, shift(o, 0, 2), gx, gy, INK)
        stamp(cv, o, gx, gy, INK)
    for g, gx, gy, (top, bottom) in items:
        stamp(cv, o_shadow(g), gx, gy, INK)
        stamp(cv, g, gx, gy, top)
        low = g.copy()
        low[: 4 + round(size * 0.62)] = False
        stamp(cv, low, gx, gy, bottom)


def o_shadow(g):
    return grow(g, 1)


# --- 물개 -----------------------------------------------------------------
def seal(cv, cx, base, k=1.0, s=1.0, hands=((-24, -26), (24, -26)), eyes="open", mouth="smile",
         look=(0, 0), head=(0, 0), fur=SEAL, elbow=None, arms_behind=False):
    """앞을 보는 물개. (cx, base)=바닥 가운데, k=크기, s=세로 눌림, hands=손끝 위치."""
    kx, ky = k * (2 - s), k * s

    def P(x, y):
        return cx + x * kx, base + y * ky

    def E(x, y, rx, ry):
        return ellipse(*P(x, y), rx * kx, ry * ky)

    def arms():
        for side, (hx, hy) in zip((-1, 1), hands):
            m = limb(*P(side * 17, -30), *P(hx, hy), 4 * k, 5.5 * k,
                     elbow and P(side * elbow[0], elbow[1]))
            solid(cv, m, fur, shade=max(1, round(1.6 * k)))

    hx, hy = head
    for side in (-1, 1):
        solid(cv, E(side * 14, -3, 11, 4), fur, shade=1)
    if arms_behind:
        arms()
    body = E(0, -21, 21, 21) | E(hx, -51 + hy, 20, 17)
    body |= poly([P(-15 + hx, -44 + hy), P(15 + hx, -44 + hy), P(19, -26), P(-19, -26)])
    solid(cv, body, fur, shade=max(1, round(3 * k)))
    belly = E(0, -17, 14, 15)
    fill(cv, belly, CREAM[0])
    fill(cv, belly & ~shift(belly, -2, -2), CREAM[2])
    # 얼굴
    lx, ly = look
    fx, fy = hx + lx, hy + ly
    big = k > 0.55
    for side in (-1, 1):
        ex, ey = P(side * 9 + fx, -54 + fy)
        ex, ey = round(ex), round(ey)
        if eyes in ("open", "wide", "sad"):
            r = 3.6 if eyes == "wide" else 3
            eye = ellipse(ex, ey, r * k, (r + 0.8) * k)
            if eyes == "wide":
                fill(cv, grow(eye, 1), WHITE)
            fill(cv, eye, INK)
            rect(cv, ex - 1, ey - 2, ex + (1 if big else 0), ey - (0 if big else 1), WHITE)
            if eyes == "sad":  # 처진 눈썹
                n = round(4 * k)
                for i in range(-n, n + 1):
                    yy = ey - round(6.5 * k) + round(i * side * 0.45)
                    rect(cv, ex + i, yy, ex + i + 1, yy + 1 + big, INK)
        else:  # 웃는 눈 ^ ^ / 꼭 감은 눈
            n = max(2, round(4 * k))
            for i in range(-n, n + 1):
                bend = abs(i) * 0.75 if eyes == "happy" else -abs(i) * 0.4
                yy = ey - 1 + round(bend)
                rect(cv, ex + i, yy, ex + i + 1, yy + 1 + big, INK)
        cheek = E(side * 14 + fx, -46.5 + fy, 2.6, 1.6) & body
        fill(cv, cheek, PINK)
    # 입
    mx, my = P(fx, -40.5 + fy)
    if mouth == "open":
        m = ellipse(mx, my, 4.6 * k, 4.6 * k)
        fill(cv, grow(m), INK)
        fill(cv, m, "#a02c4a")
        fill(cv, m & shift(m, 0, round(4 * k)), PINK)
    elif mouth == "o":
        fill(cv, ellipse(mx, my + 1, 2.4 * k, 2.8 * k), INK)
    muzzle = E(-4.6 + fx, -45 + fy, 5.6, 4.2) | E(4.6 + fx, -45 + fy, 5.6, 4.2)
    fill(cv, muzzle, CREAM[1])
    fill(cv, muzzle & ~shift(muzzle, 0, -1), CREAM[2])
    if mouth == "frown":
        n = max(2, round(3 * k))
        for i in range(-n, n + 1):
            yy = round(my) - 1 + round(abs(i) * 0.7)
            rect(cv, round(mx) + i, yy, round(mx) + i + 1, yy + 1, INK)
    fill(cv, E(fx, -48.5 + fy, 3, 2), INK)
    if big:
        nx, ny = P(fx, -47 + fy)
        rect(cv, round(nx), ny, round(nx) + 1, ny + 3, INK)
        for side in (-1, 1):
            for j in (0, 3):
                wx, wy = P(side * 6 + fx, -45.5 + j + fy)
                rect(cv, round(wx), wy, round(wx) + 1, wy + 1, INK)
    if not arms_behind:
        arms()


def confetti_layer(seed, n, period, colors=CONFETTI):
    """돌고 도는 색종이. 끝과 처음이 이어지도록 한 바퀴에 정수 번 떨어진다."""
    r = np.random.default_rng(seed)
    bits = [(r.uniform(0, W), r.uniform(0, 1), int(r.integers(2, 4)), r.uniform(0, 6.28),
             colors[int(r.integers(len(colors)))], int(r.integers(0, 4))) for _ in range(n)]

    def draw(cv, t, amount=1.0, y0=-6, y1=H + 4, start=None):
        for i, (x, ph, turns, sway, c, spin) in enumerate(bits):
            if i >= n * amount:
                break
            cyc = t / period * turns + ph
            y = lerp(y0, y1, cyc % 1)
            if start is not None and y > y0 + (t - start) * (3 + turns):
                continue  # 막 뿌려지기 시작했을 때는 위쪽만
            xx = x + 5 * math.sin(cyc * 6.28 + sway)
            w, h = ((3, 2), (2, 3), (3, 1), (1, 3))[(int(t / 2) + spin) % 4]
            rect(cv, xx, y, xx + w, y + h, c)
    return draw


def burst_lines(cv, x, y, r0, r1, color, n=8, turn=0.0, thick=2):
    for i in range(n):
        a = turn + i * 2 * math.pi / n
        fill(cv, mask(lambda d: d.line((round(x + r0 * math.cos(a)), round(y + r0 * math.sin(a)),
                                        round(x + r1 * math.cos(a)), round(y + r1 * math.sin(a))),
                                       fill=255, width=thick)), color)


# --- 저장 -----------------------------------------------------------------
def save_gif(frames, path):
    """모든 장이 같은 색표를 쓰게 해서 색이 깜빡이지 않게 저장."""
    colors = sorted({tuple(c.tolist()) for f in frames for c in np.unique(f.reshape(-1, 3), axis=0)})
    if len(colors) > 255:
        raise ValueError(f"색이 너무 많음: {len(colors)}")
    index = {c: i for i, c in enumerate(colors)}
    table = np.zeros(1 << 24, np.uint8)
    for (r, g, b), i in index.items():
        table[r << 16 | g << 8 | b] = i
    pal = [v for c in colors for v in c] + [0] * (768 - 3 * len(colors))
    out = []
    for f in frames:
        f = f.astype(np.uint32)
        idx = table[f[..., 0] << 16 | f[..., 1] << 8 | f[..., 2]]
        im = Image.fromarray(idx.repeat(ZOOM, 0).repeat(ZOOM, 1), "P")
        im.putpalette(pal)
        out.append(im)
    out[0].save(path, save_all=True, append_images=out[1:], duration=FRAME_MS, loop=0, optimize=False, disposal=1)
    return len(colors)
