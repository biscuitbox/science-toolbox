"""수업 리액션 리모컨에 넣을 픽셀아트 움짤 3개를 만든다.

    pip install pillow numpy
    python make_gifs.py            # 전부
    python make_gifs.py clap       # 하나만 (clap / oops / combo)
"""
import math
import sys
from pathlib import Path

from pixel import *  # noqa: F403

OUT = Path(__file__).resolve().parent.parent

YELLOW_T = ("#ffe066", "#ffb52e")
WHITE_T = ("#fffaf0", "#ffd9a8")
CORAL_T = ("#ff8f7a", "#e4483f")
SKY_T = ("#9fe0ff", "#5a9cf0")


def drop_in(t, start, end, height=46):
    """글자가 위에서 떨어져 통통 → 끝나면 위로 빠짐. 안 보일 때는 None."""
    if t < start or t >= end + 5:
        return None
    if t >= end:
        return -height * ((t - end + 1) / 5) ** 2
    return -height * (1 - back((t - start + 1) / 5))


# ---------------------------------------------------------------- 박수 ----
def clap_background():
    cv = new("#5a1f3d")
    for x in range(0, W, 10):  # 커튼 주름
        rect(cv, x, 0, x + 4, H, "#6e2746")
        rect(cv, x + 7, 0, x + 10, H, "#48183a")
    beam = poly([(58, 0), (102, 0), (146, 100), (14, 100)])
    fill(cv, beam, "#8a3a50")
    inner = poly([(68, 0), (92, 0), (122, 100), (38, 100)])
    fill(cv, inner, "#a94f58")
    rect(cv, 0, 94, W, H, "#a8643f")
    for y in (100, 108):
        rect(cv, 0, y, W, y + 1, "#8a4a35")
    for i, x in enumerate(range(-6, W, 26)):
        rect(cv, x, 94, x + 1, 100, "#8a4a35")
        rect(cv, x + 13, 101, x + 14, 108, "#8a4a35")
    rect(cv, 0, 94, W, 95, "#d08a55")
    pool = ellipse(80, 107, 62, 9)
    fill(cv, pool, "#d08a55")
    fill(cv, ellipse(80, 107, 46, 6), "#eab070")
    for x in range(0, W, 16):  # 위쪽 장식 천
        m = ellipse(x + 8, 0, 9, 9)
        solid(cv, m, ("#c23b4e", "#e4685f", "#8f2745"), shade=2)
        rect(cv, x + 7, 9, x + 9, 12, GOLD[0])
    return cv


CLAP_OPEN = ((-31, -38), (31, -38))
CLAP_MID = ((-17, -33), (17, -33))
CLAP_SHUT = ((-4, -31), (4, -31))


def clap_hands(phase, period):
    """period 장에 한 번 손뼉. 돌려주는 값: 손 위치, 닿은 순간인지."""
    p = phase % period
    if p == period - 1:
        return CLAP_SHUT, True
    if p in (0, period - 2):
        return CLAP_MID, False
    return CLAP_OPEN, False


def clap_frames(n=75):
    bg, paper = clap_background(), confetti_layer(3, 46, n)
    out = []
    for t in range(n):
        cv = bg.copy()
        party = 27 <= t < 69
        if t >= 27:
            paper(cv, t, amount=1 - ramp(t, 62, 73), y1=104, start=27)
        # 친구들: 양옆에서 쏙
        up = back(ramp(t, 21, 27)) * (1 - ease(ramp(t, 67, 73)))
        if up > 0.02:
            for side in (-1, 1):
                h, hit = clap_hands(t, 5)
                seal(cv, 80 + side * 56, 114 + (1 - up) * 60, 0.62, 0.95 if hit else 1.0, h,
                     eyes="happy", mouth="open", fur=PUP)
        period = 5
        h, hit = clap_hands(t, period)
        bob = -3 if party and t % 10 < 5 else 0
        seal(cv, 80, 114 + (bob if not hit else 0), 0.95, 0.94 if hit else 1.0, h,
             eyes="happy" if t >= 10 else "open", mouth="open" if t >= 5 else "smile")
        if hit or (t and t % period == 0):  # 손뼉 소리 선
            r = 0 if hit else 3
            for side in (-1, 1):
                for a in (-0.55, 0, 0.55):
                    ca, sa = math.cos(a) * side, math.sin(a)
                    x, y = 80 + side * 26 + ca * r, 79 + 13 * sa
                    line = mask(lambda d: d.line((round(x), round(y), round(x + ca * 6), round(y + sa * 6)), fill=255, width=2))
                    fill(cv, grow(line), INK)
                    fill(cv, line, "#ffe066")
        # 손뼉 칠 때마다 '짝'이 하나씩
        offs = [drop_in(t, s, 68) for s in (4, 9, 14, 14)]
        if party:
            offs = [o + (-2 if (t // 5 + i) % 2 else 0) if o is not None else None for i, o in enumerate(offs)]
        title(cv, "짝짝짝!", 80, 5, 42, (YELLOW_T, WHITE_T, YELLOW_T, CORAL_T), offs)
        out.append(cv)
    return out


# -------------------------------------------------------------- 아쉬워 ----
RIM = (124, 60)


def oops_background():
    cv = new("#ffc48a")
    for y, c in ((0, "#f58f6c"), (14, "#fba476"), (32, "#ffb880"), (52, "#ffce98"), (70, "#ffdfae")):
        rect(cv, 0, y, W, H, c)
    fill(cv, ellipse(26, 74, 13, 13), "#fff0c8")
    fill(cv, poly([(0, 84), (22, 72), (52, 82), (86, 70), (124, 82), (160, 73), (160, 100), (0, 100)]), "#c9727a")
    fill(cv, poly([(0, 92), (40, 83), (90, 90), (130, 84), (160, 90), (160, 100), (0, 100)]), "#9c5570")
    rect(cv, 0, 95, W, H, "#4f8f86")
    rect(cv, 0, 95, W, 96, "#76b8a4")
    for x0, y0, x1, y1 in ((0, 110, 160, 111),):
        rect(cv, x0, y0, x1, y1, "#d8eedd")
    # 골대
    rect(cv, 144, 40, 150, 106, INK)
    rect(cv, 145, 40, 149, 105, "#7c8aa8")
    rect(cv, 145, 40, 146, 105, "#b9c6dc")
    x, y = RIM
    rect(cv, x - 23, 28, x + 24, 59, INK)
    rect(cv, x - 22, 29, x + 23, 58, WHITE)
    rect(cv, x - 22, 55, x + 23, 58, "#cfd3e0")
    rect(cv, x - 10, 38, x + 11, 54, RED)
    rect(cv, x - 8, 40, x + 9, 52, WHITE)
    return cv


def ball(cv, x, y, spin=0, r=7):
    m = ellipse(x, y, r, r)
    solid(cv, m, ORANGE, shade=2)
    a = spin * math.pi / 8
    c, s = math.cos(a), math.sin(a)
    seam = mask(lambda d: (d.line((round(x - r * c), round(y - r * s), round(x + r * c), round(y + r * s)), fill=255),
                           d.line((round(x + r * s), round(y - r * c), round(x - r * s), round(y + r * c)), fill=255)))
    fill(cv, seam & m, INK)


def rim_back(cv):
    x, y = RIM
    ring = ellipse(x, y, 14, 4) & ~ellipse(x, y, 12, 2)
    ring[y:] = False
    fill(cv, ring, "#a8322f")


def rim_front(cv, sway=0):
    x, y = RIM
    for i in range(-2, 3):  # 그물
        for sgn in (-1, 1):
            fill(cv, mask(lambda d: d.line((x + i * 6, y + 3, round(x + (i * 0.6 + sgn * 0.8) * 5 + sway), y + 17), fill=255)),
                 "#fff0dc")
    ring = ellipse(x, y, 14, 4) & ~ellipse(x, y, 12, 2)
    ring[:y] = False
    fill(cv, grow(ring) & ~ellipse(x, y - 1, 12, 2), INK)
    fill(cv, ring, RED)


HOLD = ((-13, -74), (13, -74))
DOWN = ((-27, -22), (27, -22))
CLUTCH = ((-13, -66), (13, -66))
BEND = (36, -50)  # 머리를 감쌀 때 팔꿈치
CHEER = ((-28, -52), (28, -52))
SX, SBASE, SK = 40, 113, 0.86
HELD = (SX, SBASE - 79 * SK)


def oops_ball(t):
    """공의 위치와 상태. 던지기 → 테두리 돌기 → 바깥으로 → 튕겨서 머리 위로."""
    rx, ry = RIM
    if t < 7:
        return (*HELD, "front")
    if t < 17:
        u = (t - 6) / 11
        x, y = lerp(HELD[0], rx + 12, u), lerp(HELD[1], ry - 8, u) - 46 * 4 * u * (1 - u) * 0.62
        return x, y, "front"
    if t < 36:
        a = (t - 17) * (2 * math.pi) / 9.5
        wob = 1.2 * math.sin(t * 1.3)
        return rx + 13 * math.cos(a), ry - 8 + 3 * math.sin(a) + wob, "back" if math.sin(a) < 0 else "front"
    if t < 40:
        u = (t - 35) / 5
        return rx + 13 * math.cos(u * math.pi), ry - 8 - 2 * u, "front"
    hops = ((40, 47, (rx - 14, ry - 10), (94, 105), 3), (47, 54, (94, 105), (82, 105), 22),
            (54, 63, (82, 105), (SX, HELD[1] + 4), 32))
    for a, b, p, q, h in hops:
        if t < b:
            u = (t - a + 1) / (b - a)
            return lerp(p[0], q[0], u), lerp(p[1], q[1], u * u if h == 3 else u) - h * 4 * u * (1 - u), "front"
    if t < 65:
        return HELD[0], HELD[1] + 9, "front"
    return HELD[0], HELD[1] + 4 * (1 - ramp(t, 65, 71)), "front"


def oops_frames(n=75):
    bg = oops_background()
    out = []
    for now in range(n):
        t = now if now < 27 else now + 9  # 테두리는 한 바퀴만 (두 바퀴면 글자 읽을 시간이 모자람)
        cv = bg.copy()
        bx, by, where = oops_ball(t)
        spin = 0 if t < 7 or t >= 63 else t
        rim_back(cv)
        if 17 <= t < 40 and where == "back":
            ball(cv, bx, by, spin)
            rim_front(cv, t % 2)
        else:
            rim_front(cv, t % 2 if 17 <= t < 40 else 0)
        # 물개
        pose = dict(arms_behind=True, elbow=(34, -48), hands=HOLD, eyes="open", mouth="smile", look=(2, -1), head=(0, 0), s=1.0)
        if 4 <= t < 7:
            pose.update(s=0.92)
        elif 7 <= t < 17:
            pose.update(hands=((-18, -76), (28, -72)), s=1.06, mouth="open", look=(3, -2))
        elif 17 <= t < 40:
            shake = 1 if t % 2 else 0
            pose.update(arms_behind=False, elbow=None, hands=((-8 + shake, -34), (8 + shake, -34)), eyes="wide", mouth="o", look=(3 + shake, -1))
        elif 40 <= t < 44:
            pose.update(arms_behind=False, elbow=None, hands=((-22, -42), (22, -42)), eyes="wide", mouth="o", look=(2, 0), s=1.05)
        elif 44 <= t < 60:
            sag = ease(ramp(t, 43, 47))
            sway = 2 * math.sin((t - 44) * 0.8)
            pose.update(arms_behind=False, elbow=BEND, hands=CLUTCH, eyes="sad", mouth="frown", look=(0, 2), head=(sway, 3 * sag), s=1 - 0.08 * sag)
        elif 60 <= t < 63:
            pose.update(arms_behind=False, elbow=BEND, hands=CLUTCH, eyes="wide", mouth="o", look=(0, -2))
        elif 63 <= t < 65:
            pose.update(arms_behind=False, elbow=None, hands=DOWN, eyes="closed", mouth="o", s=0.9)
        elif t >= 65:
            u = ease(ramp(t, 65, 71))
            pose.update(hands=tuple(mix(a, b, u) for a, b in zip(DOWN, HOLD)),
                        eyes="happy" if t < 80 else "open", mouth="open" if t < 80 else "smile", look=(0, 0), arms_behind=u >= 0.5)
        fill(cv, ellipse(SX, SBASE, 26, 3), "#396f70")
        if t >= 40 and t < 63:
            fill(cv, ellipse(bx, 113, 7, 2), "#396f70")
        seal(cv, SX, SBASE, SK, **pose)
        if not (17 <= t < 40 and where == "back"):
            ball(cv, bx, by, spin)
        if 17 <= t < 40 and t % 6 < 4:  # 땀방울
            for i, (dx, dy) in enumerate(((-23, -58), (-26, -50))):
                fill(cv, ellipse(SX + dx, SBASE + dy + t % 6, 1, 2), "#d8f4ff")
        offs = [drop_in(t, 40 + i, 57, 40) for i in range(4)]
        title(cv, "아깝다!", 52, 2, 33, (WHITE_T, WHITE_T, WHITE_T, CORAL_T), offs)
        offs = [drop_in(t, 61 + i // 2, 79, 40) for i in range(5)]
        title(cv, "한 번 더", 52, 4, 30, (YELLOW_T,), offs)
        out.append(cv)
    return out


# ---------------------------------------------------------------- 대박 ----
def combo_background():
    cv = new("#7cc8f2")
    for y, c in ((0, "#4fa3e3"), (24, "#66b6ea"), (52, "#7cc8f2"), (76, "#a4dcf5")):
        rect(cv, 0, y, W, H, c)
    for x, y, r in ((20, 58, 7), (30, 55, 9), (40, 59, 6), (128, 64, 6), (138, 60, 9), (148, 64, 7)):
        fill(cv, ellipse(x, y, r, r * 0.7), WHITE)
    fill(cv, poly([(0, 92), (30, 82), (70, 90), (112, 80), (160, 90), (160, 104), (0, 104)]), "#4fae7d")
    rect(cv, 0, 97, W, H, "#e0a868")
    rect(cv, 0, 97, W, 98, "#f3cd8f")
    for y in (104, 113):
        rect(cv, 0, y, W, y + 1, "#fff0d4")
    return cv


def bunting(cv):
    for x0, x1 in ((-4, 80), (80, 164)):
        pts = [(x, 3 + 12 * (1 - ((x - (x0 + x1) / 2) / ((x1 - x0) / 2)) ** 2)) for x in range(x0, x1 + 1, 2)]
        fill(cv, mask(lambda d: d.line([(round(x), round(y)) for x, y in pts], fill=255)), INK)
        for i, (x, y) in enumerate(pts[3::6]):
            m = poly([(x - 4, y + 1), (x + 4, y + 1), (x, y + 9)])
            solid(cv, m, (CONFETTI[i % 4],) * 3, shade=0)


def gourd(cv, angle, shake=0, crack=0):
    """운동회 박. angle=0 이면 닫힘, 커지면 양쪽으로 벌어진다."""
    hx, hy, r = 80 + shake, 14, 23
    rect(cv, hx - 1, 0, hx + 1, hy, INK)
    for side in (-1, 1):
        a = math.radians(angle) * -side
        c, s = math.cos(a), math.sin(a)

        def turn(x, y):
            return hx + x * c - y * s, hy + x * s + y * c

        def half(rad):
            return [turn(side * rad * math.sin(math.pi * i / 16), r - rad * math.cos(math.pi * i / 16)) for i in range(17)]

        solid(cv, poly(half(r)), GOLD, shade=3)
        for u in (0.36, 0.72):  # 골
            line = [turn(side * r * u * math.sin(math.pi * i / 16), r - r * math.cos(math.pi * i / 16)) for i in range(17)]
            fill(cv, mask(lambda d: d.line([(round(x), round(y)) for x, y in line], fill=255)), GOLD[2])
        if angle > 8:  # 안쪽
            rim = [turn(side * 4 * math.sin(math.pi * i / 16), r - (r - 2) * math.cos(math.pi * i / 16)) for i in range(17)]
            fill(cv, poly(rim), "#b84a2c")
    if angle <= 8:
        fill(cv, mask(lambda d: d.line((hx, hy, hx, hy + 2 * r), fill=255)), INK)
        if crack:
            z = [(hx, hy + 2 * r), (hx - 4, hy + 38), (hx + 3, hy + 32), (hx - 3, hy + 25), (hx + 3, hy + 18), (hx, hy + 11)]
            z = z[: crack * 2]
            fill(cv, grow(mask(lambda d: d.line(z, fill=255, width=2))), INK)
            fill(cv, mask(lambda d: d.line(z, fill=255, width=1)), "#fff0a0")
    solid(cv, ellipse(hx, hy, 4, 2), ("#4fae7d", "#8fdca0", "#2f7d63"), shade=1)


THROWS = ((3, -1), (9, 1), (15, -1), (15, 1))  # 던지는 때, 어느 쪽 물개
OPEN_AT = 28


def coins():
    r = np.random.default_rng(8)
    return [(r.uniform(-2.6, 2.6), r.uniform(-4.2, -1.2), int(r.integers(0, 10)), int(r.integers(4))) for _ in range(26)]


COINS = coins()


def combo_frames(n=87):
    bg, paper = combo_background(), confetti_layer(11, 56, n)
    out = []
    for t in range(n):
        cv = bg.copy()
        party = ease(ramp(t, OPEN_AT, OPEN_AT + 5)) * (1 - ease(ramp(t, 76, 83)))
        if party > 0:  # 천천히 도는 햇살
            horizon = np.zeros((H, W), bool)
            horizon[:80] = True
            for i in range(10):
                a = i * math.pi / 5 + t * 0.03
                R = 150 * party
                fill(cv, poly([(80, 40), (80 + R * math.cos(a), 40 + R * math.sin(a)),
                               (80 + R * math.cos(a + 0.3), 40 + R * math.sin(a + 0.3))]) & horizon, "#ffe9a0")
        bunting(cv)
        hits = [s + 6 for s, _ in THROWS]
        since = min([t - h for h in hits if t >= h] or [99])
        shake = (3, -2, 1, 0)[since] if since < 4 else 0
        if 23 <= t < OPEN_AT:
            shake = 1 if t % 2 else -1
        if t < OPEN_AT:
            angle = 0
        elif t < 76:
            angle = 62 * back((t - OPEN_AT + 1) / 6) + 3 * math.sin(t * 0.5)
        else:
            angle = 62 * (1 - ease(ramp(t, 76, 84)))
        gourd(cv, angle, shake, crack=sum(t >= h for h in sorted(set(hits))) if t < OPEN_AT else 0)
        # 금화 분수
        for vx, vy, delay, sp in COINS:
            for wave in (0, 22):
                d = t - OPEN_AT - delay - wave
                if 0 <= d < 30:
                    x, y = 80 + vx * d, 40 + vy * d + 0.32 * d * d
                    if y < H + 6:
                        w = (4, 3, 1, 3)[(d // 2 + sp) % 4]
                        m = ellipse(x, y, w, 4)
                        solid(cv, m, GOLD, shade=1)
        # 물개 셋
        for i, (x, k, fur) in enumerate(((26, 0.62, PUP), (134, 0.62, PUP), (80, 0.7, SEAL))):
            side = -1 if i == 0 else 1
            hands, eyes, mouth, s, lift = DOWN, "open", "smile", 1.0, 0
            up, elbow = False, None
            if t < 23:
                mine = [t - st for st, sd in THROWS if sd == side and i < 2]
                near = [d for d in mine if -2 <= d < 4]
                if near:
                    d = near[0]
                    s = 0.92 if d < 0 else 1.06
                    hands = ((-22, -24), (22, -24)) if d < 0 else ((-24, -72), (24, -72))
                    up = d >= 0
                    mouth = "open" if d >= 0 else "smile"
                elif i == 2:
                    hands, mouth = (CHEER if t // 4 % 2 else DOWN), "open"
            elif t < OPEN_AT:
                hands, eyes, mouth = CLUTCH if i < 2 else ((-8, -34), (8, -34)), "wide", "o"
                elbow = BEND if i < 2 else None
            elif t < 78:
                p = (t + i * 3) % 10
                lift = 7 * math.sin(math.pi * p / 7) if p < 7 else 0
                s = 0.9 if p >= 8 else 1.04
                hands, up = ((-26, -72), (26, -72)) if p < 8 else CHEER, p < 8
                eyes, mouth = "happy", "open"
            elif t < 82:
                hands, eyes, mouth = CHEER, "happy", "open"
            fill(cv, ellipse(x, 114, 24 * k - lift * 0.4, 2), "#b87a4c")
            seal(cv, x, 114 - lift, k, s, hands, eyes, mouth, fur=fur, elbow=elbow, arms_behind=up)
        # 콩주머니
        for st, side in THROWS:
            if st <= t < st + 13:
                u = (t - st + 1) / 7
                if u <= 1:
                    x, y = lerp(80 + side * 52, 80 + side * 21, u), lerp(66, 38, u) - 10 * 4 * u * (1 - u)
                else:
                    d = t - st - 6
                    x, y = 80 + side * (21 + 2 * d), 38 + 3 * d * d
                m = poly([(x - 4, y - 3), (x + 4, y - 3), (x + 4, y + 3), (x - 4, y + 3)])
                solid(cv, m, (RED, "#ff8f7a", "#a8322f") if side < 0 else ("#4d7fe0", "#9fc4ff", "#3553a8"), shade=1)
        for st, side in THROWS:
            h = st + 6
            if 0 <= t - h < 2:
                burst_lines(cv, 80 + side * 23, 38, 3 + 2 * (t - h), 8 + 2 * (t - h), "#fff0a0", 6)
        if t >= OPEN_AT:
            paper(cv, t, amount=1 - ramp(t, 70, 84), y0=-6, start=OPEN_AT)
        offs = [drop_in(t, OPEN_AT + 5 + i * 2, 76, 86) for i in range(4)]
        if 41 <= t < 76:
            offs = [o + round(1.6 * math.sin(t * 0.45 - i * 0.9)) for i, o in enumerate(offs)]
        title(cv, "대박!!", 80, 13, 49, (YELLOW_T, YELLOW_T, CORAL_T, CORAL_T), offs, gap=2)
        out.append(cv)
    return out


SCENES = {"clap": (clap_frames, "clap_seal"), "oops": (oops_frames, "oops_seal"), "combo": (combo_frames, "combo_gourd")}
STILL = {"clap": 44, "oops": 40, "combo": 46}  # 움직임을 끈 사람에게 보여 줄 대표 장면


def main():
    for name in sys.argv[1:] or SCENES:
        make, stem = SCENES[name]
        frames = make()
        folder = OUT / name
        folder.mkdir(parents=True, exist_ok=True)
        gif = folder / f"{stem}.gif"
        n = save_gif(frames, gif)
        still = Image.fromarray(frames[STILL[name]]).resize((W * ZOOM, H * ZOOM), Image.NEAREST)
        still.quantize(255, dither=Image.Dither.NONE).save(OUT / f"{stem}.png")
        print(f"{gif.name}: {len(frames)}장 {len(frames) * FRAME_MS / 1000:.2f}초, 색 {n}개, {gif.stat().st_size / 1024:.0f}KB")


if __name__ == "__main__":
    main()
