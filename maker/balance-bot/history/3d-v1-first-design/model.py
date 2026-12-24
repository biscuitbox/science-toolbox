"""JGB37 밸런싱 로봇 바디 - 윗부분 (바닥판 위쪽)

좌표계(조립 상태): X = 좌우(바퀴 축 방향), Y = 앞뒤(+Y 앞), Z = 위
z = 0 : 바닥판 윗면 (바닥판은 브라켓 치수를 받은 뒤 설계)
단위 mm
"""
import math, os, json
import numpy as np
import trimesh
from manifold3d import Manifold, CrossSection

SEG = 48

# ---------------- 공통 치수 ----------------
INNER_W = 110.0       # 측판 사이 안쪽 폭
PT = 6.0              # 측판 두께
DEPTH = 90.0          # 앞뒤 깊이
WALL_H = 145.0        # 측판 높이 (바닥판 윗면부터)
CLR = 0.3

DECK_W = INNER_W - 2 * CLR
DECK_T = 4.0
RIB_H = 8.0
TAB_H = 18.0
TAB_T = 4.0
TAB_Y0, TAB_Y1 = 25.0, 39.0
BOLT_Y = 32.0
BOLT_Z = 11.0
M3 = 3.4

# 데크 바닥면 높이 (D3 상판은 뒤집어서 윗면이 WALL_H)
DECK_Z = {"D1": 24.0, "D2": 100.0}
BASE_BOLT_Z = BOLT_Z                      # 바닥판 탭 볼트 높이 (바닥판 설계 때 같은 값 사용)
BOLT_ZS = [BASE_BOLT_Z, DECK_Z["D1"] + BOLT_Z, DECK_Z["D2"] + BOLT_Z, WALL_H - BOLT_Z]

# 아두이노 UNO (68.58 x 53.34), 고정 구멍 (보드 왼쪽 아래 기준)
UNO_L, UNO_W = 68.58, 53.34
UNO_HOLES = [(13.97, 2.54), (15.24, 50.8), (66.04, 7.62), (66.04, 35.56)]
UNO_X0 = -INNER_W / 2 + 2.5     # USB 쪽 가장자리를 -X 측판 가까이
UNO_Y0 = -20.0
STANDOFF_H = 6.0

# MPU6050 (GY-521 21 x 16)
MPU_X, MPU_Y = 2.0, -31.0

# 배터리 3S 21700 팩 71 x 65 x 25
BAT_L, BAT_W, BAT_H = 71.0, 65.0, 25.0


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl_z(r, z0, z1, x=0, y=0):
    return Manifold.cylinder(z1 - z0, r, r, SEG).translate([x, y, z0])


def cyl_x(r, x0, x1, y, z):
    return Manifold.cylinder(x1 - x0, r, r, SEG).rotate([0, 90, 0]).translate([x0, y, z])


def rrect(cx, cy, w, h, r):
    r = min(r, w / 2 - 0.01, h / 2 - 0.01)
    pts = [CrossSection.circle(r, SEG).translate([cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)])
           for sx in (-1, 1) for sy in (-1, 1)]
    return CrossSection.batch_hull(pts)


def prism(cs, z0, z1):
    return cs.extrude(z1 - z0).translate([0, 0, z0])


def hex_pocket(x, y, z0, z1, flat=5.8):
    r = flat / 2 / math.cos(math.pi / 6)
    return Manifold.cylinder(z1 - z0, r, r, 6).translate([x, y, z0])


def U(*parts):
    out = parts[0]
    for p in parts[1:]:
        out = out + p
    return out


# =========================================================
# 측판 (2장 동일). 출력 좌표: u = 앞뒤(Y), v = 높이(Z), w = 두께 (w=0 안쪽 면)
# =========================================================
def side_plate():
    body = prism(rrect(0, WALL_H / 2, DEPTH, WALL_H, 6), 0, PT)
    cuts = []
    for z in BOLT_ZS:
        for s in (-1, 1):
            cuts.append(cyl_z(M3 / 2, -1, PT + 1, x=s * BOLT_Y, y=z))
    # USB·전원잭 창 (UNO 쪽)
    cuts.append(prism(rrect(2.0, 46.0, 44.0, 22.0, 4), -1, PT + 1))
    # 배선·경량 창
    cuts.append(prism(rrect(0, 76.0, 44.0, 26.0, 6), -1, PT + 1))
    cuts.append(prism(rrect(0, 125.0, 40.0, 12.0, 5), -1, PT + 1))
    return body - U(*cuts)


# =========================================================
# 데크 공통 (바닥판도 나중에 같은 탭 구조를 사용)
# =========================================================
def deck_base():
    hw, hd = DECK_W / 2, DEPTH / 2
    plate = prism(rrect(0, 0, DECK_W, DEPTH, 3), 0, DECK_T)
    ribs = U(box(-hw, hw, hd - 3, hd, 0, DECK_T + RIB_H),
             box(-hw, hw, -hd, -hd + 3, 0, DECK_T + RIB_H))
    tabs, holes = [], []
    for sx in (-1, 1):
        x0, x1 = (hw - TAB_T, hw) if sx > 0 else (-hw, -hw + TAB_T)
        for sy in (-1, 1):
            y0, y1 = (TAB_Y0, TAB_Y1) if sy > 0 else (-TAB_Y1, -TAB_Y0)
            tabs.append(box(x0, x1, y0, y1, 0, TAB_H))
            holes.append(cyl_x(M3 / 2, x0 - 1, x1 + 1, sy * BOLT_Y, BOLT_Z))
    return plate + ribs + U(*tabs) - U(*holes)


def deck1_uno():
    d = deck_base()
    bosses, cuts = [], []
    for hx, hy in UNO_HOLES:
        x, y = UNO_X0 + hx, UNO_Y0 + hy
        bosses.append(cyl_z(3.2, 0, DECK_T + STANDOFF_H, x, y))
        cuts.append(cyl_z(1.4, -1, 30, x, y))           # M3 나사가 박히는 구멍 (셀프태핑 또는 탭)
        cuts.append(hex_pocket(x, y, -1, 2.5))           # 아래에서 너트를 넣을 수도 있음
    # MPU6050 패드 + 앞 방향 화살표
    pad = box(MPU_X - 11, MPU_X + 11, MPU_Y - 8.5, MPU_Y + 8.5, 0, DECK_T + 2)
    d = d + U(*bosses) + pad
    arrow = CrossSection([[(-1.5, -6), (1.5, -6), (1.5, 1), (4, 1), (0, 7), (-4, 1), (-1.5, 1)]])
    cuts.append(prism(arrow.translate([MPU_X, MPU_Y]), DECK_T + 1.4, DECK_T + 3))
    # 모터·전원 배선 구멍과 경량 창
    cuts.append(prism(rrect(-INNER_W / 2 + 14, 37.0, 18, 10, 4), -1, 10))
    cuts.append(prism(rrect(INNER_W / 2 - 14, 37.0, 18, 10, 4), -1, 10))
    cuts.append(prism(rrect(INNER_W / 2 - 12, 0.0, 14, 34, 5), -1, 10))
    cuts.append(prism(rrect(-14.0, 6.0, 40, 26, 6), -1, 10))
    return d - U(*cuts)


def deck2_battery():
    d = deck_base()
    hx, hy = BAT_L / 2 + 0.5, BAT_W / 2 + 0.5
    walls = U(box(-hx - 2, hx + 2, hy, hy + 2, 0, DECK_T + 5),
              box(-hx - 2, hx + 2, -hy - 2, -hy, 0, DECK_T + 5),
              box(-hx - 2, -hx, -hy, hy, 0, DECK_T + 5))
    d = d + walls
    cuts = []
    for sx in (-1, 1):
        # 벨크로 스트랩 슬롯 (폭 20mm까지), 배터리 앞뒤 바깥
        cuts.append(box(sx * 20 - 10.5, sx * 20 + 10.5, hy + 2.5, hy + 5.5, -1, 20))
        cuts.append(box(sx * 20 - 10.5, sx * 20 + 10.5, -hy - 5.5, -hy - 2.5, -1, 20))
    cuts.append(prism(rrect(0, 0, 44, 30, 8), -1, 10))                  # 경량 창
    cuts.append(prism(rrect(hx + 6, 0, 8, 26, 3.5), -1, 20))            # 배터리 선 구멍 (+X 쪽, 단자대 방향)
    return d - U(*cuts)


def deck3_top():
    d = deck_base()
    cuts = [prism(rrect(0, 0, 56, 24, 10), -1, 20),          # 손잡이 창
            prism(rrect(-38, 0, 12, 30, 5), -1, 20),
            prism(rrect(38, 0, 12, 30, 5), -1, 20)]
    return d - U(*cuts)


# ---------------- 조립 배치 ----------------
def place_plate(p, side):
    if side > 0:
        m = np.array([[0, 0, 1, INNER_W / 2], [1, 0, 0, 0], [0, 1, 0, 0]], float)
    else:
        m = np.array([[0, 0, -1, -INNER_W / 2], [-1, 0, 0, 0], [0, 1, 0, 0]], float)
    return p.transform(m)


def place_deck(d, name):
    if name == "D3":
        return d.rotate([180, 0, 0]).translate([0, 0, WALL_H])
    return d.translate([0, 0, DECK_Z[name]])


def dummies():
    parts = {}
    zpcb = DECK_Z["D1"] + DECK_T + STANDOFF_H
    uno = box(UNO_X0, UNO_X0 + UNO_L, UNO_Y0, UNO_Y0 + UNO_W, zpcb, zpcb + 1.6)
    usb = box(UNO_X0 - 6.2, UNO_X0 + 9.8, UNO_Y0 + 32, UNO_Y0 + 44, zpcb + 1.6, zpcb + 12.5)
    jack = box(UNO_X0 - 1.8, UNO_X0 + 12.2, UNO_Y0 + 3, UNO_Y0 + 12, zpcb + 1.6, zpcb + 12.5)
    zsh = zpcb + 1.6 + 11
    shield = box(UNO_X0, UNO_X0 + UNO_L, UNO_Y0, UNO_Y0 + UNO_W, zsh, zsh + 1.6)
    terminals = box(UNO_X0 + UNO_L - 4, UNO_X0 + UNO_L + 12, UNO_Y0 + 6, UNO_Y0 + 36, zsh + 1.6, zsh + 14)
    hc06 = box(UNO_X0 + 40, UNO_X0 + 56, UNO_Y0 + 8, UNO_Y0 + 12, zsh + 1.6, zsh + 1.6 + 45)
    parts["uno_shield"] = uno + usb + jack + shield + terminals + hc06
    zm = DECK_Z["D1"] + DECK_T + 2
    parts["mpu6050"] = box(MPU_X - 10.5, MPU_X + 10.5, MPU_Y - 8, MPU_Y + 8, zm, zm + 3)
    zb = DECK_Z["D2"] + DECK_T
    parts["battery"] = box(-BAT_L / 2, BAT_L / 2, -BAT_W / 2, BAT_W / 2, zb, zb + BAT_H)
    return parts


def to_tm(m):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]
    f = np.asarray(mesh.tri_verts)
    _, inv = np.unique(np.round(v / 1e-5).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    f2 = inv[f]
    keep = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    nv = np.zeros((inv.max() + 1, 3))
    nv[inv] = v
    return trimesh.Trimesh(nv, f2[keep], process=False)


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
    os.makedirs(out, exist_ok=True)
    parts = {
        "side_plate": side_plate(),
        "D1_uno_mpu_deck": deck1_uno(),
        "D2_battery_deck": deck2_battery(),
        "D3_top_deck": deck3_top(),
    }
    report = {}
    for name, m in parts.items():
        tm = to_tm(m)
        tm.export(os.path.join(out, f"{name}.stl"))
        re = trimesh.load(os.path.join(out, f"{name}.stl"))
        report[name] = {"watertight": bool(re.is_watertight), "bounds": np.round(tm.bounds, 1).tolist(),
                        "volume_cm3": round(tm.volume / 1000, 1)}
    asm = {
        "plate_R": place_plate(parts["side_plate"], 1),
        "plate_L": place_plate(parts["side_plate"], -1),
        "D1": place_deck(parts["D1_uno_mpu_deck"], "D1"),
        "D2": place_deck(parts["D2_battery_deck"], "D2"),
        "D3": place_deck(parts["D3_top_deck"], "D3"),
    }
    dm = dummies()
    allp = {**asm, **dm}
    names = list(allp)
    clashes = {}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            v = (allp[a] ^ allp[b]).volume()
            if v > 0.5:
                clashes[f"{a} x {b}"] = round(v, 1)
    report["clashes_mm3"] = clashes
    # 볼트 정렬
    hits = []
    for z in BOLT_ZS[1:]:
        for y in (-BOLT_Y, BOLT_Y):
            rod = cyl_x(1.4, -INNER_W / 2 - PT - 1, -INNER_W / 2 + TAB_T + 0.5, y, z) + \
                  cyl_x(1.4, INNER_W / 2 - TAB_T - 0.5, INNER_W / 2 + PT + 1, y, z)
            hits.append(round(sum((rod ^ m).volume() for m in asm.values()), 2))
    report["bolt_rod_overlap"] = hits
    # USB 플러그 경로 (UNO USB 앞, 측판 바깥 30mm까지)
    zpcb = DECK_Z["D1"] + DECK_T + STANDOFF_H
    plug = box(-INNER_W / 2 - PT - 30, UNO_X0, UNO_Y0 + 32.5, UNO_Y0 + 43.5, zpcb + 2.1, zpcb + 12)
    report["usb_plug_path_clash"] = round(sum((plug ^ m).volume() for m in asm.values()), 2)
    # 배터리 위 여유
    report["battery_top_to_D3_underside"] = round(WALL_H - DECK_T - (DECK_Z["D2"] + DECK_T + BAT_H), 1)
    report["shield_hc06_top_to_D2"] = round(DECK_Z["D2"] - dm["uno_shield"].bounding_box()[5], 1)
    for k, m in {**asm, **dm}.items():
        to_tm(m).export(os.path.join(out, f"asm_{k}.stl"))
    print(json.dumps(report, indent=1, ensure_ascii=False))
