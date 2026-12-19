"""마이쭈 솔레노이드 발사기 - PLA 3D 모델 생성 (단위 mm)
기준 솔레노이드: JF-0530B (본체 30x13x15, 플런저 Ø6, 스트로크 10)
"""
import json, sys
import numpy as np
import trimesh
from manifold3d import Manifold

# ---------------- 파라미터 ----------------
SOL_L, SOL_W, SOL_H = 30.0, 13.0, 15.0   # 솔레노이드 본체 (길이, 폭, 높이)
PLUNGER_D = 6.0
AXIS_Z = SOL_H / 2                        # 바닥면 기준 플런저 중심 높이
CLR = 0.6                                 # 끼움 여유

CANDY_CH_W = 26.0      # 사탕 채널 안쪽 폭 (마이쭈 폭 + 여유)
SLOT_L = 36.0          # 깔때기 아래 사탕 자리 길이 (마이쭈 길이 + 여유)
WALL = 3.0             # 채널 벽 두께
CH_H = 20.0            # 채널 벽 높이 (바닥 위)
BASE_T = 4.0           # 바닥판 두께
BASE_W = 36.0

FUN_H = 35.0           # 깔때기 높이
FUN_T = 2.4            # 깔때기 벽 두께
FUN_SIDE_ANG = 60.0    # 깔때기 좌우 벽 각도 (수평 기준)
FUN_FRONT_ANG = 55.0   # 깔때기 앞 벽 각도 (기울이면 더 가팔라짐)

TILT = 35.0            # 발사 각도 (거치대 경사)

PUSH_W = CANDY_CH_W - 0.8
PUSH_L = 14.0
PUSH_H = 15.0
PUSH_BORE_D = PLUNGER_D + 0.4
PUSH_BORE_DEPTH = 11.0
STROKE = 10.0

# x 배치 (앞쪽이 +x)
X_SOL0 = 3.0
X_SOL1 = X_SOL0 + SOL_L + CLR             # 33.6
X_FW1 = X_SOL1 + 3.0                      # 앞 받침벽 끝 36.6
X_PUSH0 = X_SOL1 + 12.0                   # 정지 상태 밀대 뒷면 (플런저 노출 12mm 가정)
X_PUSH1 = X_PUSH0 + PUSH_L                # 밀대 앞면 = 사탕 뒤끝
X_SLOT1 = X_PUSH1 + SLOT_L
BASE_L = X_SLOT1 + 15.0                   # 앞쪽 발사 레일 15mm


def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def hull(points):
    return Manifold.hull_points([list(map(float, p)) for p in points])


def rect_pts(x0, x1, y0, y1, z):
    return [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]


def cyl_x(d, length, x0, y, z, seg=48):
    c = Manifold.cylinder(length, d / 2, d / 2, seg)
    return c.rotate([0, 90, 0]).translate([x0, y, z])


def cyl_z(d, h, x, y, z0, seg=48):
    return Manifold.cylinder(h, d / 2, d / 2, seg).translate([x, y, z0])


# ---------------- 본체 ----------------
def make_body():
    floor = BASE_T
    hw = BASE_W / 2
    body = box(0, BASE_L, -hw, hw, 0, floor)

    # 솔레노이드 받침: 좌우 벽
    sw = SOL_W / 2 + CLR / 2
    for s in (-1, 1):
        y0, y1 = (sw, sw + 2.5) if s > 0 else (-sw - 2.5, -sw)
        body += box(X_SOL0, X_SOL1, y0, y1, floor, floor + 8)
    # 뒤 받침벽 / 앞 받침벽 (플런저·스프링 통과용 U홈)
    notch_w = 11.0
    for (xa, xb) in ((0, X_SOL0), (X_SOL1, X_FW1)):
        wall = box(xa, xb, -sw - 2.5, sw + 2.5, floor, floor + 12)
        wall -= box(xa - 1, xb + 1, -notch_w / 2, notch_w / 2, floor + 1.5, floor + 20)
        body += wall

    # 사탕/밀대 채널 좌우 벽
    cw = CANDY_CH_W / 2
    for s in (-1, 1):
        y0, y1 = (cw, cw + WALL) if s > 0 else (-cw - WALL, -cw)
        body += box(X_SOL1, BASE_L, y0, y1, floor, floor + CH_H)

    # 깔때기
    zb = floor + CH_H
    zt = zb + FUN_H
    side_run = FUN_H / np.tan(np.radians(FUN_SIDE_ANG))
    front_run = FUN_H / np.tan(np.radians(FUN_FRONT_ANG))
    ix0, ix1 = X_PUSH1, X_SLOT1
    iy = cw
    inner = hull(rect_pts(ix0, ix1, -iy, iy, zb - 0.01) +
                 rect_pts(ix0, ix1 + front_run, -iy - side_run, iy + side_run, zt + 0.01))
    inner_ext = hull(rect_pts(ix0, ix1, -iy, iy, zb - 5) +
                     rect_pts(ix0, ix1 + front_run, -iy - side_run, iy + side_run, zt + 5))
    t = FUN_T
    outer = hull(rect_pts(ix0 - t, ix1 + t, -iy - t, iy + t, zb) +
                 rect_pts(ix0 - t, ix1 + front_run + t, -iy - side_run - t, iy + side_run + t, zt))
    funnel = outer - inner_ext
    body += funnel
    _ = inner

    # 아래로 채널 안쪽은 비움 (깔때기 벽이 채널 안으로 내려오지 않게)
    body -= box(X_SOL1 + 0.01, BASE_L + 1, -cw, cw, floor, zb)

    # 케이블타이 구멍 (솔레노이드 고정, 2줄)
    for xc in (X_SOL0 + 7, X_SOL1 - 7):
        for s in (-1, 1):
            yc = s * (sw + 2.5 + 2.2)
            body -= box(xc - 2.5, xc + 2.5, yc - 1.5, yc + 1.5, -1, floor + 1)

    # 적외선 LED/수광부 구멍 (투과형 감지, 양쪽 벽)
    xs = (X_PUSH1 + X_SLOT1) / 2 + 4
    body -= cyl_z(0.1, 0.1, 0, 0, 0)  # no-op placeholder
    hole = Manifold.cylinder(BASE_W + 20, 2.6, 2.6, 32).rotate([90, 0, 0]).translate([xs, (BASE_W + 20) / 2, floor + 6])
    body -= hole

    # 바닥 아래 모서리 모따기 대신 앞쪽 레일 끝을 살짝 깎음 (사탕 걸림 방지)
    return body, dict(sensor_x=xs)


# ---------------- 밀대 ----------------
def make_pusher():
    hw = PUSH_W / 2
    p = box(0, PUSH_L, -hw, hw, 0, PUSH_H)
    # 플런저 구멍 (뒤에서)
    p -= cyl_x(PUSH_BORE_D, PUSH_BORE_DEPTH + 0.01, -0.01, 0, AXIS_Z)
    # 고정나사 구멍 M3 (위에서 플런저 구멍까지, PLA에 직접 체결)
    p -= cyl_z(2.6, PUSH_H, 5.5, 0, AXIS_Z)
    # 경량화 포켓 (위쪽 좌우)
    for s in (-1, 1):
        y0, y1 = (5.0, hw - 2.0) if s > 0 else (-hw + 2.0, -5.0)
        p -= box(2.0, PUSH_L - 3.0, y0, y1, 4.0, PUSH_H + 1)
    return p


# ---------------- 경사 거치대 ----------------
def make_stand(body_len):
    th = np.radians(TILT)
    clr = 0.5
    lip = 3.0
    w = BASE_W + 2 * (clr + lip)
    deck_len = body_len + 6.0          # 경사면 길이
    run = deck_len * np.cos(th)
    rise = deck_len * np.sin(th)
    t = 4.0                            # 경사판 아래 최소 두께
    # 옆에서 본 단면 (x, z): 바닥 → 경사면
    prof = [(0, 0), (run, 0), (run, rise + t / np.cos(th)), (0, t / np.cos(th))]
    pts = []
    for (x, z) in prof:
        pts += [(x, -w / 2, z), (x, w / 2, z)]
    stand = hull(pts)
    # 경사면 좌표계: 원점 = 경사면 뒤끝, u = 경사 방향
    def on_slope(m, u, h):
        # 국부 좌표(경사면 위)에서 만든 m을 거치대에 붙임
        return m.rotate([0, -TILT, 0]).translate([0, 0, t / np.cos(th)])
    # 옆 턱 + 뒤 턱 (본체가 미끄러지지 않게)
    lips = box(0, deck_len, -w / 2, -w / 2 + lip, 0, 6) + box(0, deck_len, w / 2 - lip, w / 2, 0, 6)
    lips += box(0, 6.0, -w / 2, w / 2, 0, 12)   # 뒤 턱 (반동 받침)
    # 뒤 턱 안쪽에 솔레노이드 꼬리 여유 홈
    lips -= box(-1, 7, -7, 7, 3, 20)
    stand += on_slope(lips, 0, 0)
    # 고정용 날개 + 나사구멍 (뒤쪽 좌우)
    for s in (-1, 1):
        tab = box(0, 18, -w / 2 - 14 if s < 0 else w / 2, -w / 2 if s < 0 else w / 2 + 14, 0, 4)
        tab -= cyl_z(4.5, 10, 9, s * (w / 2 + 7), -1)
        stand += tab
    # 경량화: 아래에서 큰 삼각 공간을 비우지 않고(지지력), 출력 시 채움 15% 권장
    return stand, dict(deck_offset=6.0, t=t, w=w)


def to_trimesh(m):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]
    f = np.asarray(mesh.tri_verts)
    return trimesh.Trimesh(vertices=v, faces=f, process=True)


if __name__ == "__main__":
    out = sys.argv[1]
    body, binfo = make_body()
    pusher = make_pusher()
    stand, sinfo = make_stand(BASE_L)
    parts = {"body": body, "pusher": pusher, "stand": stand}
    meta = {}
    for name, m in parts.items():
        tm = to_trimesh(m)
        # 출력 방향: 바닥이 z=0
        tm.apply_translation([0, 0, -tm.bounds[0][2]])
        tm.export(f"{out}/{name}.stl")
        meta[name] = dict(watertight=bool(tm.is_watertight), volume_cm3=round(tm.volume / 1000, 2),
                          extents=[round(e, 1) for e in tm.extents], tris=len(tm.faces))
    meta["params"] = dict(BASE_L=BASE_L, BASE_T=BASE_T, X_PUSH0=X_PUSH0, X_PUSH1=X_PUSH1, X_SLOT1=X_SLOT1,
                          X_SOL0=X_SOL0, X_SOL1=X_SOL1, TILT=TILT, AXIS_Z=AXIS_Z, SOL_L=SOL_L, SOL_W=SOL_W,
                          SOL_H=SOL_H, CANDY_CH_W=CANDY_CH_W, SLOT_L=SLOT_L, CH_H=CH_H, STROKE=STROKE,
                          deck_offset=sinfo["deck_offset"], stand_t=sinfo["t"], sensor_x=binfo["sensor_x"])
    json.dump(meta, open(f"{out}/meta.json", "w"), indent=1, ensure_ascii=False)
    print(json.dumps(meta, indent=1, ensure_ascii=False))
