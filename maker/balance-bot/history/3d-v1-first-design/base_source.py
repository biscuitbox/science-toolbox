"""JGB37 밸런싱 로봇 - 바닥판 + 전체 조립 확인

전체 좌표계: 바퀴 축 중심 z = 0, X = 좌우, Y = 앞뒤(+Y 앞)
브라켓 측정값 (사용자 실측)
  - 브라켓 바닥면 ~ 축 중심 27mm
  - 바닥면 구멍 4개: 축 방향 간격 24, 축에 수직 방향 간격 29, 모터 면에서 첫 구멍까지 9
  - 모터 길이 (브라켓에 붙는 면 ~ 엔코더 끝) 58
"""
import os, sys, json, math
import numpy as np
import trimesh
from manifold3d import Manifold, CrossSection
import model as M

sys.path.insert(0, "adapter")
import adapter as A

# ---------------- 측정값 ----------------
SHAFT_H = 27.0          # 브라켓 바닥면 ~ 축 중심
HOLE_DX = 24.0          # 축 방향 구멍 간격
HOLE_DY = 29.0          # 축에 수직 방향 구멍 간격
HOLE_FIRST = 9.0        # 모터가 붙는 면 ~ 첫 구멍
MOTOR_L = 58.0          # 모터 길이 (엔코더 포함)
BR_T = 2.0              # 브라켓 두께 (가정)

# ---------------- 배치 ----------------
FACE_X = 68.0           # 브라켓 모터 면(안쪽 면) 위치 → 엔코더 끝은 ±10, 가운데 20mm 배선 공간
BASE_T = 6.0
BASE_TOP = SHAFT_H + BASE_T     # 축 중심 기준 바닥판 윗면 높이
BASE_HX = FACE_X + BR_T + 2.0   # 바닥판 반폭 (브라켓 바깥보다 2mm 더)
WHEEL_R = 32.5                  # TT 바퀴 지름 65
WHEEL_W = 26.0
ADAPTER_GAP = 1.0               # 어댑터와 브라켓 사이 띄움


def bracket_holes():
    pts = []
    for s in (-1, 1):
        for dx in (HOLE_FIRST, HOLE_FIRST + HOLE_DX):
            for sy in (-1, 1):
                pts.append((s * (FACE_X - dx), sy * HOLE_DY / 2))
    return pts


def base_plate():
    """출력 좌표 = 조립 좌표에서 z를 바닥판 윗면 기준(0)으로 한 것. 바닥면(z=-BASE_T)이 베드."""
    hd = M.DEPTH / 2
    plate = M.prism(M.rrect(0, 0, 2 * BASE_HX, M.DEPTH, 6), -BASE_T, 0)
    # 앞뒤 보강 리브: 측판 사이 + 측판 바깥 양쪽
    ribs = []
    inner = M.DECK_W / 2
    wall_out = M.INNER_W / 2 + M.PT + 0.3
    for sy in (-1, 1):
        y0, y1 = (hd - 3, hd) if sy > 0 else (-hd, -hd + 3)
        ribs.append(M.box(-inner, inner, y0, y1, 0, 8))
        ribs.append(M.box(wall_out, BASE_HX - 2, y0, y1, 0, 6))
        ribs.append(M.box(-BASE_HX + 2, -wall_out, y0, y1, 0, 6))
    # 측판 체결 탭 (데크와 같은 구조, 볼트 높이 BASE_BOLT_Z)
    tabs, holes = [], []
    for sx in (-1, 1):
        x0, x1 = (inner - M.TAB_T, inner) if sx > 0 else (-inner, -inner + M.TAB_T)
        for sy in (-1, 1):
            y0, y1 = (M.TAB_Y0, M.TAB_Y1) if sy > 0 else (-M.TAB_Y1, -M.TAB_Y0)
            tabs.append(M.box(x0, x1, y0, y1, -1, M.TAB_H))
            holes.append(M.cyl_x(M.M3 / 2, x0 - 1, x1 + 1, sy * M.BOLT_Y, M.BASE_BOLT_Z))
    body = plate + M.U(*ribs) + M.U(*tabs)
    cuts = list(holes)
    # 브라켓 볼트 구멍 + 머리 자리 (측판 아래에 오는 구멍도 있어서 모두 묻히게)
    for x, y in bracket_holes():
        cuts.append(M.cyl_z(M.M3 / 2, -BASE_T - 1, 1, x, y))
        cuts.append(M.cyl_z(3.3, -3.2, 10, x, y))
    # 배선 구멍 (엔코더 끝 사이) 과 경량 창
    cuts.append(M.prism(M.rrect(0, 0, 30, 16, 6), -BASE_T - 1, 1))
    for sy in (-1, 1):
        cuts.append(M.prism(M.rrect(0, sy * 31.0, 70, 10, 4), -BASE_T - 1, 1))
    return body - M.U(*cuts)


# ---------------- 조립 확인용 ----------------
def side_parts(s):
    """s = +1 오른쪽, -1 왼쪽. 축 중심 z=0 기준"""
    f = s * FACE_X
    def bx(a, b, y0, y1, z0, z1):
        return M.box(min(a, b), max(a, b), y0, y1, z0, z1)
    fl0 = FACE_X - (HOLE_FIRST + HOLE_DX + 7)
    flange = bx(s * fl0, f, -18.5, 18.5, SHAFT_H - BR_T, SHAFT_H)
    face = bx(f, f + s * BR_T, -18.5, 18.5, -18.5, SHAFT_H)
    bracket = flange + face
    motor = M.cyl_x(18.5, min(f, f - s * MOTOR_L), max(f, f - s * MOTOR_L), 0, 0)
    shaft = M.cyl_x(3.0, min(f, f + s * 15.5), max(f, f + s * 15.5), 0, 0)
    ad, _ = A.build(5.3, 3.6)
    x_ad = f + s * (BR_T + ADAPTER_GAP)
    if s > 0:
        ad = ad.rotate([0, 90, 0]).translate([x_ad, 0, 0])
    else:
        ad = ad.rotate([0, -90, 0]).translate([x_ad, 0, 0])
    x_w = x_ad + s * (A.HUB_L + A.FLANGE_T)
    wheel = M.cyl_x(WHEEL_R, min(x_w, x_w + s * WHEEL_W), max(x_w, x_w + s * WHEEL_W), 0, 0)
    nuts = M.U(*[M.cyl_z(3.2, SHAFT_H - BR_T - 2.4, SHAFT_H - BR_T, x, y)
                 for x, y in bracket_holes() if x * s > 0])
    return dict(bracket=bracket, motor=motor, shaft=shaft, adapter=ad, wheel=wheel, nuts=nuts)


def upper_placed():
    z = BASE_TOP
    asm = {
        "plate_R": M.place_plate(M.side_plate(), 1),
        "plate_L": M.place_plate(M.side_plate(), -1),
        "D1": M.place_deck(M.deck1_uno(), "D1"),
        "D2": M.place_deck(M.deck2_battery(), "D2"),
        "D3": M.place_deck(M.deck3_top(), "D3"),
    }
    dm = M.dummies()
    return ({k: v.translate([0, 0, z]) for k, v in asm.items()},
            {k: v.translate([0, 0, z]) for k, v in dm.items()})


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, "out")
    bp = base_plate()
    tm = M.to_tm(bp.translate([0, 0, BASE_T]))   # 바닥면이 z=0 (출력 방향)
    tm.export(os.path.join(out, "D0_base_plate.stl"))
    re = trimesh.load(os.path.join(out, "D0_base_plate.stl"))
    rep = {"base": {"watertight": bool(re.is_watertight), "bounds": np.round(re.bounds, 1).tolist(),
                    "volume_cm3": round(re.volume / 1000, 1)}}

    base_asm = bp.translate([0, 0, BASE_TOP])
    up, dm = upper_placed()
    parts = {"base": base_asm, **up, **dm}
    for s, tag in ((1, "R"), (-1, "L")):
        for k, v in side_parts(s).items():
            parts[f"{k}_{tag}"] = v
    # 볼트 머리 (카운터보어 안)
    heads = M.U(*[M.cyl_z(2.75, BASE_TOP - 3.2, BASE_TOP - 0.2, x, y) for x, y in bracket_holes()])
    parts["bolt_heads"] = heads

    expected_touch = {frozenset(p) for p in [("shaft_R", "adapter_R"), ("shaft_L", "adapter_L"),
                                             ("shaft_R", "motor_R"), ("shaft_L", "motor_L"),
                                             ("shaft_R", "bracket_R"), ("shaft_L", "bracket_L"),
                                             ("adapter_R", "wheel_R"), ("adapter_L", "wheel_L"),
                                             ("nuts_R", "bracket_R"), ("nuts_L", "bracket_L")]}
    clashes = {}
    names = list(parts)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if frozenset((a, b)) in expected_touch:
                continue
            v = (parts[a] ^ parts[b]).volume()
            if v > 0.5:
                clashes[f"{a} x {b}"] = round(v, 1)
    rep["clashes_mm3"] = clashes
    allm = M.U(*parts.values())
    bb = allm.bounding_box()
    rep["overall_mm"] = {"width_x": round(bb[3] - bb[0], 1), "depth_y": round(bb[4] - bb[1], 1),
                         "height_from_ground": round(bb[5] + WHEEL_R, 1)}
    rep["lowest_non_wheel_above_ground"] = round(
        min(parts[k].bounding_box()[2] for k in parts if not k.startswith("wheel")) + WHEEL_R, 1)
    rep["shaft_engagement_in_adapter"] = round(15.5 - BR_T - ADAPTER_GAP, 1)
    rep["encoder_end_gap"] = round(2 * (FACE_X - MOTOR_L), 1)
    # 대략적 무게중심 높이 (배터리 기준)
    rep["battery_center_above_axle"] = round(BASE_TOP + M.DECK_Z["D2"] + M.DECK_T + M.BAT_H / 2, 1)
    for k, v in parts.items():
        M.to_tm(v).export(os.path.join(out, f"full_{k}.stl"))
    print(json.dumps(rep, indent=1, ensure_ascii=False))
