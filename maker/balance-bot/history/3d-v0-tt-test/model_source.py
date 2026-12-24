"""TT 모터 밸런싱 로봇 바디 (ESP32 + L298N + MPU6050 + 18650 2S)

좌표계(조립 상태): X = 좌우(바퀴 축 방향), Y = 앞뒤(+Y가 앞), Z = 위, 바퀴 축 = Z 0
부품은 출력 방향(바닥에 눕힌 상태)으로 모델링하고, 조립 미리보기용으로만 이동시킨다.
단위: mm
"""
import math
import numpy as np
import trimesh
from manifold3d import Manifold, CrossSection

SEG = 48

# ---------------- 공통 치수 ----------------
INNER_W = 90.0        # 측판 사이 안쪽 폭
PT = 6.0              # 측판 두께
DEPTH = 60.0          # 앞뒤 깊이
PLATE_ZMIN, PLATE_ZMAX = -22.0, 150.0
CLR = 0.3             # 데크와 측판 사이 유격(한쪽)

DECK_W = INNER_W - 2 * CLR   # 89.4
DECK_T = 4.0
RIB_H = 8.0                  # 데크 윗면 위로 올라오는 앞뒤 보강 리브
TAB_H = 18.0                 # 체결 탭 높이(데크 바닥 기준)
TAB_T = 4.0
TAB_Y0, TAB_Y1 = 16.0, 30.0
BOLT_Y = 23.0
BOLT_Z = 11.0                # 데크 바닥 기준 볼트 높이
M3 = 3.4                     # M3 관통 구멍

# 데크 위치(조립 상태, 데크 바닥면 z). D4(상판)는 뒤집어서 윗면이 PLATE_ZMAX에 맞음
DECK_Z = {"D1": -16.0, "D2": 42.0, "D3": 98.0}
BOLT_ZS = [DECK_Z["D1"] + BOLT_Z, DECK_Z["D2"] + BOLT_Z, DECK_Z["D3"] + BOLT_Z,
           PLATE_ZMAX - BOLT_Z]

# TT 모터 (1:48, 70 x 22.5 x 18.8)
TT_W = 22.5
TT_T = 18.8
TT_HOLE_SPACING = 17.5
SHAFT_HOLE_D = 13.0


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl_z(r, z0, z1, x=0, y=0):
    return Manifold.cylinder(z1 - z0, r, r, SEG).translate([x, y, z0])


def cyl_x(r, x0, x1, y, z):
    return Manifold.cylinder(x1 - x0, r, r, SEG).rotate([0, 90, 0]).translate([x0, y, z])


def rrect(cx, cy, w, h, r):
    r = min(r, w / 2 - 0.01, h / 2 - 0.01)
    pts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            pts.append(CrossSection.circle(r, SEG).translate([cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)]))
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
# 측판 (2장 동일). 출력 좌표: u = 앞뒤(Y), v = 높이(Z), w = 두께
# w = 0 : 안쪽 면(베드에 닿는 면), w = PT : 바깥 면(모터가 붙는 면)
# =========================================================
def side_plate():
    body = prism(rrect(0, (PLATE_ZMIN + PLATE_ZMAX) / 2, DEPTH,
                       PLATE_ZMAX - PLATE_ZMIN, 6), 0, PT)

    # 모터 기어박스를 잡아주는 레일 (바깥 면)
    rail_in = TT_W / 2 + 0.25
    rails = U(box(rail_in, rail_in + 3, -10, 24, PT, PT + 5),
              box(-rail_in - 3, -rail_in, -10, 24, PT, PT + 5))
    body = body + rails

    cuts = []
    # 축 관통 구멍
    cuts.append(cyl_z(SHAFT_HOLE_D / 2, -1, PT + 6))
    # 모터 고정 슬롯 (축에서 16~28mm, 구멍 위치 편차 흡수) + 안쪽 면 너트 홈
    for s in (-1, 1):
        u = s * TT_HOLE_SPACING / 2
        cuts.append(prism(rrect(u, 22, M3, 12 + M3, M3 / 2 - 0.01), -1, PT + 6))
        cuts.append(box(u - 2.95, u + 2.95, 13, 31, -1, 2.6))
    # 데크 체결 구멍
    for z in BOLT_ZS:
        for s in (-1, 1):
            cuts.append(cyl_z(M3 / 2, -1, PT + 1, x=s * BOLT_Y, y=z))
    # 배선 창 (모터 위쪽)
    cuts.append(prism(rrect(0, 79, 24, 26, 5), -1, PT + 1))
    return body - U(*cuts)


# =========================================================
# 데크 공통: 바닥판 + 앞뒤 리브 + 네 모서리 체결 탭
# 출력 좌표 = 조립 좌표(데크 바닥면 z = 0), 리브와 탭이 위로 올라옴
# =========================================================
def deck_base():
    hw = DECK_W / 2
    hd = DEPTH / 2
    plate = prism(rrect(0, 0, DECK_W, DEPTH, 3), 0, DECK_T)
    ribs = U(box(-hw, hw, hd - 3, hd, 0, DECK_T + RIB_H),
             box(-hw, hw, -hd, -hd + 3, 0, DECK_T + RIB_H))
    tabs = []
    holes = []
    for sx in (-1, 1):
        x0, x1 = (hw - TAB_T, hw) if sx > 0 else (-hw, -hw + TAB_T)
        for sy in (-1, 1):
            y0, y1 = (TAB_Y0, TAB_Y1) if sy > 0 else (-TAB_Y1, -TAB_Y0)
            tabs.append(box(x0, x1, y0, y1, 0, TAB_H))
            holes.append(cyl_x(M3 / 2, x0 - 1, x1 + 1, sy * BOLT_Y, BOLT_Z))
    return plate + U(*ribs.decompose(), *tabs) - U(*holes)


def deck1_l298n():
    d = deck_base()
    s = 37.0 / 2  # L298N 고정 구멍 간격 37mm
    bosses, cuts = [], []
    for sx in (-1, 1):
        for sy in (-1, 1):
            bosses.append(cyl_z(3.6, 0, DECK_T + 4, sx * s, sy * s))
            cuts.append(cyl_z(M3 / 2, -1, 20, sx * s, sy * s))
            cuts.append(hex_pocket(sx * s, sy * s, -1, 2.5))
    d = d + U(*bosses)
    cuts.append(prism(rrect(0, 0, 24, 24, 4), -1, 10))           # 방열·경량 창
    for sx in (-1, 1):
        cuts.append(prism(rrect(sx * 33, 0, 7, 18, 3.4), -1, 10))  # 배선 구멍
    return d - U(*cuts)


ESP_X = -18.0
PED_H = 22.0


def deck2_esp32_mpu():
    d = deck_base()
    top = DECK_T + PED_H
    ped = box(ESP_X - 5, ESP_X + 5, -23, 23, 0, top)
    pad = box(12, 32, -10, 10, 0, DECK_T + 2)
    d = d + ped + pad
    cuts = []
    # 케이블타이 터널 (ESP32를 받침대에 묶음)
    for sy in (-1, 1):
        cuts.append(box(ESP_X - 6, ESP_X + 6, sy * 17 - 2.5, sy * 17 + 2.5, top - 6, top - 3))
    # MPU6050 패드의 앞 방향 화살표 (보드 X축 화살표를 이 방향에 맞춤)
    arrow = CrossSection([[(-1.5, -6), (1.5, -6), (1.5, 1), (4, 1), (0, 7), (-4, 1), (-1.5, 1)]])
    cuts.append(prism(arrow.translate([22, 0]), DECK_T + 1.4, DECK_T + 3))
    # 배선 구멍
    cuts.append(prism(rrect(0, 0, 8, 22, 4), -1, 10))
    cuts.append(prism(rrect(-34, 0, 8, 18, 4), -1, 10))
    cuts.append(prism(rrect(37, 0, 6, 18, 3), -1, 10))
    return d - U(*cuts)


def deck3_battery():
    d = deck_base()
    walls = U(box(-36, 36, 21, 23, 0, DECK_T + 4), box(-36, 36, -23, -21, 0, DECK_T + 4))
    d = d + walls
    cuts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            # 벨크로·케이블타이 슬롯 (폭 16mm 스트랩까지)
            cuts.append(box(sx * 18 - 8.5, sx * 18 + 8.5, sy * 25.1 - 1.5, sy * 25.1 + 1.5, -1, 20))
    cuts.append(prism(rrect(0, 0, 44, 22, 6), -1, 10))           # 경량 창
    for sx in (-1, 1):
        cuts.append(prism(rrect(sx * 36.5, 0, 5, 14, 2.4), -1, 10))  # 배터리 선 구멍
    return d - U(*cuts)


def deck4_top():
    d = deck_base()
    cuts = []
    cuts.append(prism(rrect(-10, 0, 40, 22, 8), -1, 20))          # 손잡이 겸 배선 창
    # 소형 로커 스위치(KCD11) 자리: 19.2 x 13 구멍, 판 두께 2mm로 얇게
    cuts.append(box(24, 37, -9.6, 9.6, -1, 20))
    cuts.append(box(21.5, 39.5, -12.5, 12.5, 2, 20))
    return d - U(*cuts)


# ---------------- 조립 배치 ----------------
def place_plate(p, side):
    # 출력 좌표 (u, v, w) -> 조립 좌표
    if side > 0:
        m = np.array([[0, 0, 1, INNER_W / 2], [1, 0, 0, 0], [0, 1, 0, 0]], float)
    else:
        m = np.array([[0, 0, -1, -INNER_W / 2], [-1, 0, 0, 0], [0, 1, 0, 0]], float)
    return p.transform(m)


def place_deck(d, name):
    if name == "D4":
        return d.rotate([180, 0, 0]).translate([0, 0, PLATE_ZMAX])
    return d.translate([0, 0, DECK_Z[name]])


# ---------------- 비교용 더미 부품 ----------------
def dummies():
    x_out = INNER_W / 2 + PT
    parts = {}
    mot, whl = [], []
    for s in (-1, 1):
        x0 = x_out if s > 0 else -x_out - TT_T
        gb = box(x0, x0 + TT_T, -TT_W / 2, TT_W / 2, -11, 26)
        can = cyl_z(9.2, 26, 59, x=x0 + TT_T / 2)
        mot.append(gb + can)
        wx0 = x0 + TT_T + 2 if s > 0 else x0 - 2 - 26
        whl.append(cyl_x(32.5, wx0, wx0 + 26, 0, 0))
    parts["motor"] = U(*mot)
    parts["wheel"] = U(*whl)
    z1 = DECK_Z["D1"] + DECK_T + 4
    parts["l298n"] = box(-21.5, 21.5, -21.5, 21.5, z1, z1 + 27)
    z2 = DECK_Z["D2"] + DECK_T + PED_H
    parts["esp32"] = box(ESP_X - 14, ESP_X + 14, -25.75, 25.75, z2, z2 + 6) + \
        box(ESP_X - 14, ESP_X + 14, -25.75, 25.75, z2 - 22, z2).translate([0, 0, 0]) - \
        box(ESP_X - 10.5, ESP_X + 10.5, -30, 30, z2 - 23, z2 + 1)   # 핀+점퍼선 영역
    zm = DECK_Z["D2"] + DECK_T + 2
    parts["mpu6050"] = box(22 - 8, 22 + 8, -10.5, 10.5, zm, zm + 3)
    z3 = DECK_Z["D3"] + DECK_T
    parts["battery"] = box(-38.5, 38.5, -20.5, 20.5, z3, z3 + 20)
    return parts


def to_trimesh(m):
    mesh = m.to_mesh()
    return trimesh.Trimesh(vertices=np.asarray(mesh.vert_properties)[:, :3],
                           faces=np.asarray(mesh.tri_verts), process=True)


if __name__ == "__main__":
    import os, json
    out = os.path.join(os.path.dirname(__file__), "out")
    os.makedirs(out, exist_ok=True)

    parts = {
        "side_plate": side_plate(),
        "D1_l298n_deck": deck1_l298n(),
        "D2_esp32_mpu_deck": deck2_esp32_mpu(),
        "D3_battery_deck": deck3_battery(),
        "D4_top_deck": deck4_top(),
    }
    report = {}
    for name, m in parts.items():
        tm = to_trimesh(m)
        tm.export(os.path.join(out, f"{name}.stl"))
        report[name] = {
            "watertight": bool(tm.is_watertight),
            "bounds": np.round(tm.bounds, 2).tolist(),
            "volume_cm3": round(tm.volume / 1000, 1),
        }

    # 조립
    asm = {
        "plate_R": place_plate(parts["side_plate"], 1),
        "plate_L": place_plate(parts["side_plate"], -1),
        "D1": place_deck(parts["D1_l298n_deck"], "D1"),
        "D2": place_deck(parts["D2_esp32_mpu_deck"], "D2"),
        "D3": place_deck(parts["D3_battery_deck"], "D3"),
        "D4": place_deck(parts["D4_top_deck"], "D4"),
    }
    dm = dummies()

    # 간섭 검사
    clashes = {}
    names = list(asm) + list(dm)
    allp = {**asm, **dm}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if a.startswith("plate") and b == "motor":
                pass
            v = (allp[a] ^ allp[b]).volume()
            if v > 0.5:
                clashes[f"{a} x {b}"] = round(v, 1)
    report["clashes_mm3"] = clashes

    # 측판 볼트 구멍과 데크 탭 구멍 정렬 검사: 조립 상태에서 볼트 막대가 부품을 관통하는지
    bolt_ok = []
    for z in BOLT_ZS:
        for y in (-BOLT_Y, BOLT_Y):
            rod = cyl_x(1.4, -INNER_W / 2 - PT - 1, -INNER_W / 2 + TAB_T + 0.5, y, z) + \
                cyl_x(1.4, INNER_W / 2 - TAB_T - 0.5, INNER_W / 2 + PT + 1, y, z)
            hit = sum((rod ^ m).volume() for m in asm.values())
            bolt_ok.append(round(hit, 2))
    report["bolt_rod_overlap_mm3"] = bolt_ok

    for k, m in asm.items():
        to_trimesh(m).export(os.path.join(out, f"asm_{k}.stl"))
    for k, m in dm.items():
        to_trimesh(m).export(os.path.join(out, f"dummy_{k}.stl"))

    print(json.dumps(report, indent=1, ensure_ascii=False))
