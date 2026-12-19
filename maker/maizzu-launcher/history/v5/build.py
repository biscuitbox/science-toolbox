"""마이쭈 솔레노이드 발사기 - PLA 3D 모델 생성 (단위 mm)
기준 솔레노이드: JF-0826B 12V 2A 20N (열린 프레임 26x25x22, 전체 길이 약 57, 플런저 약 Ø7.4, 스트로크 10)
치수는 판매처 표기값(26x25x22, 23x26, 57)이라 실물을 재서 SOL_L/SOL_W/SOL_H/NUB_EXPOSE를 맞출 것.
실물 사진: 위쪽=스프링+가로 구멍이 있는 당김 쪽, 아래쪽=짧은 돌기(미는 쪽).
2026-12-18: 마이쭈 대용량(낱개 약 4g) 포장째 걸리지 않게 사탕 길을 1.5배로 키움(폭 26->39, 길이 36->54).
2026-12-19: 사거리를 늘리려고 1:3 지렛대를 넣음. 솔레노이드를 채널 옆(-y)으로 옮기고, 바닥에 눕힌 지렛대(세로 M3 볼트 축)를
돌기가 축에서 LEV_A 떨어진 곳을 밀면, 축에서 3*LEV_A 떨어진 채널 가운데에서 밀대 뒤 기둥을 약 3배 거리(약 32mm)로 민다.
돌기는 지렛대 뒤 반원기둥 받이를, 지렛대 곧은 앞면은 밀대 뒤 기둥을 민다. 이동 비는 처음 3에서 끝 약 5.2까지 커지고,
돌기 10mm에 지렛대 34.4도, 밀대 약 36mm (돌기 끝이 둥글면 약 35mm).
밀대는 경사 때문에 무게로 내려와 지렛대를 돌기 쪽으로 되돌린다.
"""
import json, sys
import numpy as np
import trimesh
from manifold3d import Manifold

# ---------------- 파라미터 ----------------
SOL_L, SOL_W, SOL_H = 26.0, 25.0, 22.0   # 솔레노이드 프레임 (축 방향 길이, 폭, 높이) - 넓은 면 25가 옆으로
PLUNGER_D = 7.4
SPRING_D = 16.0       # 뒤쪽 스프링 바깥지름 (사진 추정) - 뒤 받침벽 홈 폭에 사용
TAIL_L = 27.0         # 프레임 뒷면에서 당김 쪽 플런저 끝까지 (전체 57 - 프레임 26 - 돌기 4)
AXIS_Z = SOL_H / 2                        # 바닥면 기준 플런저 중심 높이
CLR = 0.6                                 # 끼움 여유 (축 방향)
SOL_SIDE_CLR = 1.0                        # 솔레노이드 옆 여유 (판매처 폭 표기 25~26이 섞여 있어 넉넉히)

CANDY_CH_W = 39.0      # 사탕 채널 안쪽 폭 (이전 26mm의 1.5배, 포장 낱개 폭 + 여유)
SLOT_L = 54.0          # 깔때기 아래 사탕 자리 길이 (이전 36mm의 1.5배)
WALL = 3.0             # 채널 벽 두께
CH_H = 24.0            # 채널 벽 높이 (바닥 위) - 깔때기 밑 통로 높이
BASE_T = 5.0           # 바닥판 두께 (키 홈 아래 1.5mm 남김)
BASE_W = CANDY_CH_W + 2 * WALL + 8.0   # 53

FUN_H = 45.0           # 깔때기 높이
FUN_T = 3.0            # 깔때기 벽 두께
COLLAR_H = 8.0         # 깔때기 밑단 보강 테두리 높이
COLLAR_M = 3.5         # 테두리가 깔때기 뒤로 나오는 길이 (밀대를 위에서 수직으로 내려놓을 수 있게 6 -> 3.5)
COLLAR_T = 6.0         # 밑단 테두리 벽 두께 (수평, 깔때기 벽 3mm의 두 배)
FUN_SIDE_ANG = 60.0    # 깔때기 좌우 벽 각도 (수평 기준)
FUN_FRONT_ANG = 55.0   # 깔때기 앞 벽 각도 (기울이면 더 가팔라짐)

TILT = 35.0            # 발사 각도 (거치대 경사)

PUSH_W = CANDY_CH_W - 0.8
PUSH_L = 36.0          # 밀대 길이 - 끝까지 밀려도 밀대 윗판이 깔때기 입구를 막아 다음 사탕이 밀대 뒤로 떨어지지 않게
PUSH_H = CH_H - 1.5    # 깔때기 밑 브리지와 1.5mm 틈
NUB_EXPOSE = 4.0       # 정지 상태에서 미는 쪽 돌기가 본체 앞면 밖으로 나온 길이 (사진 추정, 실측 권장)
KEY_W, KEY_H, KEY_L = 6.0, 3.0, 10.0   # 밀대 아래 키 (바닥 홈에서 움직여 튀어나가지 않게)
KEY_X = 3.0            # 밀대 뒷면에서 키 시작까지
SLOT_EXTRA = 1.5
PUSH_STROKE = 36.0     # 밀대가 밀리는 거리 (지렛대로 약 35 + 여유) - 바닥 홈 길이에 씀
STROKE = 10.0          # 솔레노이드 돌기 행정

# 지렛대 (위에서 볼 때 y 방향으로 누운 막대, 세로 축 = M3 볼트)
LEV_A = 17.0           # 축 ~ 솔레노이드 축(돌기) 거리
LEV_R = 3 * LEV_A      # 축 ~ 채널 가운데(밀대 기둥) 거리 = 51
LEV_T = 4.5            # 지렛대 두께 (x)
LEV_H = 8.0            # 지렛대 높이 (z)
LEV_Z0 = AXIS_Z - LEV_H / 2   # 채널 바닥 위 지렛대 밑면 높이 (돌기 중심이 지렛대 높이 가운데)
LEV_Y1 = 69.0          # 축에서 지렛대 끝까지 (밀대 기둥이 끝까지 밀릴 때 닿는 자리 약 65.4 + 여유)
BUMP_R = 3.0           # 지렛대 뒷면 돌기 받이(세로 반원기둥) 반지름 - 솔레노이드 돌기 끝 모양(평평/둥긂)과 상관없이 같은 자리에서 닿게
LEV_RING_D = 11.0      # 축 둘레 고리 지름
PIVOT_D = 3.5          # 축 구멍 (M3 볼트가 돌아가게)
RIB_D = 6.0            # 밀대 뒤 기둥 지름 (지렛대 앞면에 닿는 부분)
RIB_BACK = 4.5         # 기둥이 밀대 뒷면보다 뒤로 나온 길이
Y_SOL = -2 * LEV_A     # 솔레노이드 축 y (채널 가운데 y=0)
Y_PIV = -3 * LEV_A     # 지렛대 축 y

# x 배치 (앞쪽이 +x)
X_SOL0 = 3.0
X_SOL1 = X_SOL0 + SOL_L + CLR             # 33.6
X_FW1 = X_SOL1 + 3.0                      # 앞 받침벽 끝 36.6
X_NUB = X_SOL0 + SOL_L + NUB_EXPOSE      # 돌기 끝 (정지)
X_PIV = X_NUB + LEV_T / 2 + BUMP_R        # 지렛대 축 x (정지 때 지렛대 뒤 받이가 돌기 끝에 닿음)
X_RIB0 = X_PIV + LEV_T / 2 + RIB_D / 2    # 정지 상태 밀대 기둥 중심 x
X_PUSH0 = X_RIB0 + RIB_BACK - RIB_D / 2   # 정지 상태 밀대 본체 뒷면
X_PUSH1 = X_PUSH0 + PUSH_L                # 밀대 앞면 = 사탕 뒤끝
FUN_SHIFT = 4.0        # 깔때기를 밀대 앞면보다 4mm 앞에서 시작 - 밀대를 위에서 수직으로 넣을 수 있게
X_SLOT1 = X_PUSH1 + FUN_SHIFT + SLOT_L
SENSOR_X = X_PUSH1 + 20.0   # 센서 LED 중심 x (사탕은 경사로 밀대 앞면에 붙어 있음 → 27mm 이상 사탕이면 LED 두 개를 모두 덮음)
BASE_L = X_SLOT1 + 15.0                   # 앞쪽 발사 레일 15mm
# 적외선 센서 모듈(FC-51형)을 LED를 떼지 않고 그대로 씀 (반사형): 한쪽 벽(+y)에 송신·수신 LED 구멍 2개를 나란히(x 방향) 뚫고,
# 벽 바깥 받침판에 모듈 기판을 눕혀 놓음. 사탕이 LED 앞을 지나며 빛을 되돌려 보내면 감지.
# 맞은편 벽(−y)에는 빈 채널일 때 빛이 되돌아오지 않게 빛 빠짐 창을 뚫음.
MOD_LED_D = 5.6        # LED 구멍 (가로 구멍은 윗부분이 조금 처지므로 5.0 LED보다 0.6 크게). 3mm LED면 3.6, LED_LEN도 약 5.3으로
MOD_LED_PITCH = 7.5    # 두 LED 중심 간격 (실물이 다르면 LED 다리를 살짝 구부려 맞춤, 또는 이 값을 바꿔 다시 만들기)
LED_Z = 9.0            # LED 중심의 채널 바닥 위 높이 (받침판이 거치대 옆 턱(6mm)보다 위에 오게)
LED_LEN = 8.7          # LED 테두리부터 끝까지 길이 (5mm LED)
MOD_LED_PROTRUDE = 8.7 # 모듈 기판 앞 끝에서 LED 끝까지 길이(실측). LED_LEN보다 짧으면 기판이 먼저 닿으므로 기판이 들어갈 홈을 팜
LED_RECESS = 0.8       # LED 끝이 안쪽 벽면보다 들어가는 깊이 (사탕 걸림 방지)
MOD_BOARD_W = 14.2     # 모듈 기판 폭 (FC-51 31.3 x 14.2)
MOD_BOARD_L = 31.3
MOD_UNDER = 5.0        # LED 중심에서 받침판 윗면까지 (기판 두께 1.6 + LED 반지름 2.5 + 납땜 여유. 뜨면 양면 폼테이프로 맞춤)
SHELF_T = 2.0
WIN_W, WIN_H = 18.0, 10.0   # 맞은편 빛 빠짐 창 (x 폭, 높이)
Y_LO = -61.0           # 본체 바닥판 -y 끝 (솔레노이드·지렛대 자리)
X_BAY1 = 70.0          # 넓은 바닥판이 끝나는 x
SCREWS = [(16.0, -55.0), (16.0, 16.0), (X_SLOT1 - 10.0, 0.0)]   # 본체 기준 나사 위치 (뒤 2개는 솔레노이드 바깥쪽 바닥 1개 + 채널 뒤쪽 반대편(+y) 바닥 1개, 앞 1개는 깔때기 바로 아래 바닥 - 깔때기 위에서 드라이버가 닿음)


def lever_theta(d):
    """돌기가 d(mm) 나왔을 때 지렛대 각도(rad). 돌기 끝이 지렛대 뒤 받이(반지름 BUMP_R 반원기둥)를 민다: d = A sin + t(1-cos)"""
    t = LEV_T / 2
    lo, hi = -0.5, 0.9
    for _ in range(80):
        m = (lo + hi) / 2
        if LEV_A * np.sin(m) + t * (1 - np.cos(m)) < d:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def rib_x(th):
    """지렛대 각도 th에서 밀대 기둥 중심 x (기둥이 지렛대 앞면에 닿음)"""
    return X_PIV + (LEV_T / 2 + RIB_D / 2) / np.cos(th) + LEV_R * np.tan(th)


TH_MAX = lever_theta(STROKE)
TH_STOP = TH_MAX + np.radians(4.5)     # 지렛대 멈춤 기둥 각도 (밀대가 떠난 뒤 더 돌지 않게)
PUSH_TRAVEL = rib_x(TH_MAX) - rib_x(0.0)
STOP_YL = 30.0         # 멈춤 기둥이 닿는 지렛대 위치 (축에서)
STOP_D = 8.0


def lever_xform(m, th):
    """지렛대 부품 좌표(축=원점, 막대는 +y, 바닥 z=0) -> 본체 좌표, 각도 th (위에서 볼 때 시계 방향, 끝이 +x로)"""
    return m.rotate([0, 0, -np.degrees(th)]).translate([X_PIV, Y_PIV, BASE_T + LEV_Z0])


def box(x0, x1, y0, y1, z0, z1):
    x0, x1 = min(x0, x1), max(x0, x1)
    y0, y1 = min(y0, y1), max(y0, y1)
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
    # 솔레노이드·지렛대 자리 넓은 바닥판 (-y), 앞쪽은 45도로 좁아짐
    body += hull(rect_pts(0, X_BAY1, Y_LO, -hw + 0.01, 0) + rect_pts(0, X_BAY1, Y_LO, -hw + 0.01, floor) +
                 rect_pts(0, X_BAY1 + (-hw - Y_LO), -hw - 0.5, -hw + 0.01, 0) +
                 rect_pts(0, X_BAY1 + (-hw - Y_LO), -hw - 0.5, -hw + 0.01, floor))

    # 솔레노이드 받침 (축 y = Y_SOL): 좌우 벽 (앞쪽은 지렛대 고리와 떨어지게 1.5mm 짧게)
    ys = Y_SOL
    sw = SOL_W / 2 + SOL_SIDE_CLR / 2
    for s in (-1, 1):
        y0, y1 = (ys + sw, ys + sw + 2.5) if s > 0 else (ys - sw - 2.5, ys - sw)
        body += box(X_SOL0, X_SOL1 - 1.5, y0, y1, floor, floor + 10)
    # 뒤 받침벽 (스프링 통과용 U홈)
    wall = box(0, X_SOL0, ys - sw - 2.5, ys + sw + 2.5, floor, floor + 14)
    wall -= box(-1, X_SOL0 + 1, ys - (SPRING_D + 2.0) / 2, ys + (SPRING_D + 2.0) / 2, floor, floor + 30)
    body += wall
    # 앞 낮은 턱 (솔레노이드가 앞으로 밀리지 않게, 지렛대는 그 위로 지나감)
    body += box(X_SOL1, X_FW1, ys - sw - 2.5, -CANDY_CH_W / 2 - WALL - 1.0, floor, floor + LEV_Z0 - 0.6)

    # 지렛대 축 받침 (M3 볼트를 바닥 아래에서 위로: 머리는 바닥 아래 홈, 지렛대 위에 와셔 + 나일론 너트)
    body += cyl_z(9.0, LEV_Z0 - 0.5, X_PIV, Y_PIV, floor - 0.01)
    body -= cyl_z(3.4, 40, X_PIV, Y_PIV, -1)
    body -= cyl_z(6.4, 4.7, X_PIV, Y_PIV, -1)                        # 볼트 머리 홈 깊이 3.7 (렌치볼트 머리 3.0도 쏙 들어감)
    # 지렛대 멈춤 기둥 (밀대가 떠난 뒤 지렛대가 더 돌지 않게)
    stop_l = Manifold.cylinder(LEV_H + LEV_Z0 + 0.01, STOP_D / 2, STOP_D / 2, 32).translate([LEV_T / 2 + STOP_D / 2, STOP_YL, 0])
    stop = stop_l.rotate([0, 0, -np.degrees(TH_STOP)]).translate([X_PIV, Y_PIV, floor - 0.01])
    body += stop

    # 사탕/밀대 채널 좌우 벽
    cw = CANDY_CH_W / 2
    for s in (-1, 1):
        y0, y1 = (cw, cw + WALL) if s > 0 else (-cw - WALL, -cw)
        body += box(X_SOL1, BASE_L, y0, y1, floor, floor + CH_H)
    # -y 벽은 지렛대가 지나가는 구간(멈춤 각도까지 + 여유)을 비움 - 그 앞부터 벽 시작
    x_lev_wall = X_PIV + (-cw - Y_PIV) * np.tan(TH_STOP) + (LEV_T / 2) / np.cos(TH_STOP) + 2.0
    body -= box(X_SOL1 - 1, x_lev_wall, -cw - WALL - 1, -cw + 0.01, floor, floor + CH_H + 1)

    # 깔때기
    zb = floor + CH_H
    zt = zb + FUN_H
    side_run = FUN_H / np.tan(np.radians(FUN_SIDE_ANG))
    front_run = FUN_H / np.tan(np.radians(FUN_FRONT_ANG))
    ix0, ix1 = X_PUSH1 + FUN_SHIFT, X_SLOT1
    iy = cw
    inner = hull(rect_pts(ix0, ix1, -iy, iy, zb - 0.01) +
                 rect_pts(ix0, ix1 + front_run, -iy - side_run, iy + side_run, zt + 0.01))
    # 같은 기울기로 위아래 5mm 연장한 절단체 (벽 두께가 밑단에서 얇아지지 않게)
    ks, kf = side_run / FUN_H, front_run / FUN_H
    inner_ext = hull(rect_pts(ix0, ix1 - 5 * kf, -iy + 5 * ks, iy - 5 * ks, zb - 5) +
                     rect_pts(ix0, ix1 + front_run + 5 * kf, -iy - side_run - 5 * ks, iy + side_run + 5 * ks, zt + 5))
    t = FUN_T
    outer = hull(rect_pts(ix0 - t, ix1 + t, -iy - t, iy + t, zb) +
                 rect_pts(ix0 - t, ix1 + front_run + t, -iy - side_run - t, iy + side_run + t, zt))
    funnel = outer - inner_ext
    # 밑단 보강 테두리: 채널 벽 위에 두꺼운 고리를 두르고 깔때기와 한 덩어리로
    yo = cw + COLLAR_T
    zc = zb + COLLAR_H
    collar = hull(rect_pts(ix0 - COLLAR_M, ix1 + COLLAR_T, -yo, yo, zb - 0.01) +
                  rect_pts(ix0 - COLLAR_M, ix1 + COLLAR_T + COLLAR_H * kf,
                           -yo - COLLAR_H * ks, yo + COLLAR_H * ks, zc)) - inner_ext
    # 테두리 아래 채널 벽을 바깥으로 1mm 두껍게 (바닥부터 테두리까지 이어지게)
    for s in (-1, 1):
        y0, y1 = (cw, yo) if s > 0 else (-yo, -cw)
        body += box(ix0 - COLLAR_M, ix1 + COLLAR_T, y0, y1, floor, zb)
    body += funnel + collar
    _ = inner

    # 아래로 채널 안쪽은 비움 (깔때기 벽이 채널 안으로 내려오지 않게)
    body -= box(X_SOL1 + 0.01, BASE_L + 1, -cw, cw, floor, zb)

    # 밀대 키가 움직이는 바닥 홈 (뒤로는 돌기가 짧을 때 여유, 앞으로는 스트로크+여유에서 멈춤)
    kx0 = X_PUSH0 + KEY_X - 4.5   # 밀대를 앞 받침벽에 붙여 내려도 키가 홈에 들어가게 1.5mm 더 뒤로
    kx1 = X_PUSH0 + KEY_X + KEY_L + PUSH_STROKE + SLOT_EXTRA
    body -= box(kx0, kx1, -KEY_W / 2 - 0.4, KEY_W / 2 + 0.4, floor - KEY_H - 0.5, floor + 1)

    # 케이블타이 구멍 (솔레노이드 고정, 2줄)
    for xc in (X_SOL0 + 7, X_SOL1 - 7):
        for s in (-1, 1):
            yc = ys + s * (sw + 2.5 + 2.0)
            body -= box(xc - 2.5, xc + 2.5, yc - 1.5, yc + 1.5, -1, floor + 1)
        # 바닥 아래 케이블타이 홈 (본체가 거치대에서 들뜨지 않게)
        body -= box(xc - 2.5, xc + 2.5, ys - (sw + 2.5 + 3.7), ys + sw + 2.5 + 3.7, -1, 1.5)

    # 거치대 고정 볼트 구멍 (M3 x 14 볼트 3개, 거치대 밑면 너트 홈의 너트로 조임)
    for (sx, sy) in SCREWS:
        body -= cyl_z(3.4, floor + 2, sx, sy, -1)
    # 앞쪽 나사는 사탕 길 바닥이라 접시머리용으로 파서 머리가 바닥과 같은 높이
    fx, fy = SCREWS[-1]
    body -= Manifold.cylinder(1.8, 1.7, 3.5, 32).translate([fx, fy, floor - 1.79])

    # 적외선 센서 모듈 받침 (반사형, +y 벽). 모듈 LED를 떼지 않고 구멍 2개에 그대로 끼움
    xs = SENSOR_X
    yo = cw + COLLAR_T                      # 센서 자리 벽 바깥면 (보강 테두리 구간, 벽 6mm)
    zc = floor + LED_Z                      # LED 중심 높이
    y_stop = cw + LED_RECESS + LED_LEN      # LED 테두리가 닿는 면 (여기서 LED 끝이 안쪽 벽면보다 0.8mm 들어감)
    y_board = cw + LED_RECESS + min(MOD_LED_PROTRUDE, LED_LEN)   # 기판 앞 끝이 오는 자리
    half = MOD_LED_PITCH / 2 + MOD_LED_D / 2 + 2.5
    # LED 앞 덩어리: 벽 바깥면 ~ 테두리 닿는 면, LED 두 개를 감싸고 바닥까지 채움
    body += box(xs - half, xs + half, yo - 0.5, y_stop, zc - MOD_UNDER - SHELF_T, zc + MOD_LED_D / 2 + 2.5)   # 아래는 거치대 옆 턱(6mm) 위로 띄움
    # 받침판: 테두리 닿는 면에서 바깥으로, 기판이 놓일 자리 + 양옆 낮은 턱 + 바깥 끝 다리 2개(출력·강도용)
    zs_top = zc - MOD_UNDER
    y_end = y_stop + MOD_BOARD_L + 3.0
    bw = MOD_BOARD_W / 2 + 0.4             # 기판 자리 반폭 (여유 0.4)
    sw_ = bw + 3.0                          # 받침판 반폭 (케이블타이 구멍 바깥 벽 1.2mm)
    shelf = box(xs - sw_, xs + sw_, y_stop - 0.01, y_end, zs_top - SHELF_T, zs_top)
    for sx in (-1, 1):                      # 양옆 턱 (기판이 옆으로 밀리지 않게)
        x0 = xs + sx * bw
        shelf += box(x0, x0 + sx * 3.0, y_stop - 0.01, y_end, zs_top - 0.01, zs_top + 1.5)
    shelf += box(xs - sw_, xs + sw_, y_end - 2.5, y_end, 0, zs_top)   # 바깥 끝 다리 (판 전체 폭, 바닥까지)
    # 케이블타이 구멍 2줄 (기판을 받침판에 묶음)
    for yy in (y_stop + 8.0, y_end - 9.0):
        for sx in (-1, 1):
            shelf -= box(xs + sx * bw, xs + sx * (bw + 1.8), yy - 2.0, yy + 2.0, zs_top - SHELF_T - 1, zs_top + 2)
    body += shelf
    if y_board < y_stop - 0.01:             # LED가 기판 끝에서 짧게 나온 모듈: 기판 앞부분이 들어갈 홈
        body -= box(xs - bw, xs + bw, y_board, y_stop + 0.01, zs_top, zs_top + 1.6 + 0.3)
    # LED 구멍 2개 (벽 + 앞 덩어리 관통)
    for sx in (-1, 1):
        body -= Manifold.cylinder(40, MOD_LED_D / 2, MOD_LED_D / 2, 32).rotate([-90, 0, 0]).translate([xs + sx * MOD_LED_PITCH / 2, cw - 1, zc])
    # 맞은편(−y) 벽 빛 빠짐 창. 사탕이 걸리지 않게 안쪽 앞뒤 모서리를 45° 모따기
    win = box(xs - WIN_W / 2, xs + WIN_W / 2, -yo - 1, -cw + 0.01, zc - WIN_H / 2, zc + WIN_H / 2)
    ch = 3.0
    win += hull([(xs - WIN_W / 2 - ch, -cw + 0.01, zc - WIN_H / 2), (xs - WIN_W / 2, -cw - ch, zc - WIN_H / 2),
                 (xs - WIN_W / 2 - ch, -cw + 0.01, zc + WIN_H / 2), (xs - WIN_W / 2, -cw - ch, zc + WIN_H / 2),
                 (xs - WIN_W / 2, -cw + 0.01, zc - WIN_H / 2), (xs - WIN_W / 2, -cw + 0.01, zc + WIN_H / 2)])
    win += hull([(xs + WIN_W / 2 + ch, -cw + 0.01, zc - WIN_H / 2), (xs + WIN_W / 2, -cw - ch, zc - WIN_H / 2),
                 (xs + WIN_W / 2 + ch, -cw + 0.01, zc + WIN_H / 2), (xs + WIN_W / 2, -cw - ch, zc + WIN_H / 2),
                 (xs + WIN_W / 2, -cw + 0.01, zc - WIN_H / 2), (xs + WIN_W / 2, -cw + 0.01, zc + WIN_H / 2)])
    body -= win

    # 바닥 아래 모서리 모따기 대신 앞쪽 레일 끝을 살짝 깎음 (사탕 걸림 방지)
    return body, dict(sensor_x=xs, led_z=LED_Z, y_stop=y_stop, y_end=y_end, zs_top=zs_top, x_lev_wall=x_lev_wall)


# ---------------- 밀대 ----------------
def make_pusher():
    """조립 좌표: 원점 = 밀대 본체 뒷면, 바닥면 z=0 (채널 바닥 위). 가볍게: 앞판 + 윗판(깔때기 막음) + 가운데 용골 + 뒤 기둥"""
    hw = PUSH_W / 2
    p = box(PUSH_L - 2.0, PUSH_L, -hw, hw, 0, PUSH_H)                 # 앞판 (사탕을 미는 면)
    p += box(0, PUSH_L, -hw, hw, PUSH_H - 1.2, PUSH_H)                # 윗판
    p += box(0, PUSH_L - 1.99, -1.0, 1.0, 0, PUSH_H)                  # 가운데 용골
    for yy in (-hw + 0.6, hw - 0.6):                                  # 옆 날개 (윗판 모서리 처짐 방지, 앞판과 연결)
        p += box(0, PUSH_L - 1.99, yy - 0.6, yy + 0.6, PUSH_H - 6.0, PUSH_H)
    # 뒤 기둥: 지렛대 앞면이 미는 부분 (지렛대 높이 위아래 1mm 더)
    xr = -(RIB_BACK - RIB_D / 2)
    # 기둥과 연결 웹은 윗판까지 올려 뒤집어 출력할 때 떠 있는 밑면이 없게 함
    p += cyl_z(RIB_D, PUSH_H - (LEV_Z0 - 1.0), xr, 0, LEV_Z0 - 1.0)
    p += box(xr, 0.01, -1.0, 1.0, LEV_Z0 - 1.0, PUSH_H)
    # 아래 키: 바닥 홈 안에서만 움직여 밀대가 튀어나가지 않음 (용골에서 완만하게 넓어지는 발)
    p += hull(rect_pts(KEY_X, KEY_X + KEY_L, -KEY_W / 2, KEY_W / 2, 0.0) + rect_pts(KEY_X, KEY_X + KEY_L, -1.0, 1.0, 4.0))
    p += box(KEY_X, KEY_X + KEY_L, -KEY_W / 2, KEY_W / 2, -KEY_H, 0.01)
    return p


# ---------------- 지렛대 ----------------
def make_lever():
    """부품 좌표: 축 = 원점, 막대는 +y, 바닥 z=0. 앞면(+x)이 밀대 기둥을, 뒷면(-x)이 솔레노이드 돌기에 밀림"""
    t = LEV_T / 2
    L = box(-t, t, 0, LEV_Y1 - t, 0, LEV_H)
    L += cyl_z(LEV_T, LEV_H, 0, LEV_Y1 - t, 0)                         # 둥근 끝
    L += cyl_z(LEV_RING_D, LEV_H, 0, 0, 0)                            # 축 고리
    L += cyl_z(2 * BUMP_R, LEV_H, -t, LEV_A, 0)                       # 뒤 받이 (솔레노이드 돌기가 닿는 곳)
    L -= cyl_z(PIVOT_D, LEV_H + 2, 0, 0, -1)
    return L


# ---------------- 경사 거치대 ----------------
DECK_T = 6.0           # 거치대 경사판 두께
SIDE_T = 5.0           # 옆 프레임 두께
POST_W = 10.0          # 앞 기둥 길이 방향 폭 (x)
POST_T = 9.0           # 앞 기둥 두께 (y, 옆 프레임 안쪽으로)
NUT_AF = 5.7           # M3 너트 맞변 5.5 + 여유
NUT_D = 2.8            # 너트 홈 깊이 (M3 너트 2.4)


def make_stand(body_len):
    """속이 빈 미끄럼틀형 거치대: 경사판 + 옆 프레임(삼각 트러스) + 앞 기둥 + 바닥 가로대.
    경사판 아래는 비어 있어 너트를 아래에서 넣는다."""
    th = np.radians(TILT)
    clr = 0.5
    lip = 3.0
    w = BASE_W + 2 * (clr + lip)
    YL = Y_LO - clr - lip               # 거치대 -y 끝 (솔레노이드·지렛대 자리까지 넓힘)
    YH = BASE_W / 2 + clr + lip
    deck_len = body_len + 6.0          # 경사면 길이
    t = 10.0                           # 뒤끝 경사면 높이 기준 (뒤로 나온 솔레노이드 꼬리가 책상에 닿지 않게)
    z0 = t / np.cos(th)                # 경사면 뒤끝 높이
    run = deck_len * np.cos(th)
    zs = lambda x: z0 + x * np.tan(th)                 # 경사면(윗면) 높이
    zu = lambda x: zs(x) - DECK_T / np.cos(th)         # 경사판 아랫면 높이

    def on_slope(m):
        return m.rotate([0, -TILT, 0]).translate([0, 0, z0])

    def side_prism(pts_xz, y0, y1):
        pts = []
        for (x, z) in pts_xz:
            pts += [(x, y0, z), (x, y1, z)]
        return hull(pts)

    # 1) 경사판
    stand = on_slope(box(0, deck_len, YL, YH, -DECK_T, 0))
    # 2) 옆 프레임: 삼각형 판에서 창을 뚫어 테두리(바닥 6, 앞 기둥, 경사판 밑 7)만 남김
    xf = run                                           # 앞 끝
    for s in (-1, 1):
        y0, y1 = (YH - SIDE_T, YH) if s > 0 else (YL, YL + SIDE_T)
        tri = side_prism([(0, 0), (xf, 0), (xf, zs(xf)), (0, zs(0))], y0, y1)
        # 창 2개 (가운데 세로 기둥 남김)
        xm = xf * 0.5
        for (xa, xb) in ((14.0, xm - 4.0), (xm + 4.0, xf - POST_W)):
            win = side_prism([(xa, 6.0), (xb, 6.0), (xb, zu(xb) - 7.0), (xa, zu(xa) - 7.0)], y0 - 1, y1 + 1)
            tri -= win
        stand += tri
        # 앞 기둥 (두껍게)
        yp0, yp1 = (YH - POST_T, YH) if s > 0 else (YL, YL + POST_T)
        stand += side_prism([(xf - POST_W, 0), (xf, 0), (xf, zu(xf) + 0.5), (xf - POST_W, zu(xf - POST_W) + 0.5)], yp0, yp1)
        # 가운데 세로 기둥
        stand += side_prism([(xm - 4, 0), (xm + 4, 0), (xm + 4, zu(xm + 4) + 0.5), (xm - 4, zu(xm - 4) + 0.5)], yp0, yp1)
    # 3) 바닥 가로대 (앞·가운데) - 좌우 프레임을 묶어 비틀림 방지
    for (xa, xb) in ((xf - POST_W, xf), (xf * 0.5 - 4, xf * 0.5 + 4)):
        stand += box(xa, xb, YL, YH, 0, 6)
    # 앞 기둥 사이 X자 대신 위 가로보 (경사판 바로 아래)
    stand += side_prism([(xf - POST_W, zu(xf - POST_W) - 8), (xf, zu(xf) - 8), (xf, zu(xf) + 0.5), (xf - POST_W, zu(xf - POST_W) + 0.5)], YL, YH)
    # 4) 경사판 아래 세로 보강 리브 2줄 (너트 자리 피해서 y=±8)
    for s in (-1, 1):
        rib = on_slope(box(-2, deck_len - 4, s * 8 - 2, s * 8 + 2, -DECK_T - 9, -DECK_T + 0.5))   # 뒤끝은 바닥에 닿아 시작
        stand += rib
    # 5) 옆 턱 + 뒤 턱 (본체가 미끄러지지 않게)
    lips = box(0, deck_len, YL, YL + lip, 0, 6) + box(0, deck_len, YH - lip, YH, 0, 6)
    lips += box(0, 6.0, YL, YH, 0, 12)   # 뒤 턱 (반동 받침)
    lips -= box(-1, 7, Y_SOL - (SPRING_D / 2 + 3), Y_SOL + SPRING_D / 2 + 3, 3, 20)   # 솔레노이드 꼬리(스프링) 여유 홈
    stand += on_slope(lips)
    # 6) 볼트 구멍 + 아래쪽 너트 홈 (본체 x -> 경사면 u = x + 6)
    for (sx, sy) in SCREWS:
        u = sx + 6.0
        stand -= on_slope(cyl_z(3.4, DECK_T + 20, u, sy, -DECK_T - 10))
        nut = Manifold.cylinder(NUT_D + 10, NUT_AF / np.sqrt(3), NUT_AF / np.sqrt(3), 6).rotate([0, 0, 30])
        stand -= on_slope(nut.translate([u, sy, -DECK_T - 10]))
    # 7) 책상 고정 날개 (뒤쪽 좌우)
    for s in (-1, 1):
        tab = box(0, 18, YL - 14 if s < 0 else YH, YL if s < 0 else YH + 14, 0, 4)
        tab -= cyl_z(4.5, 10, 9, (YH + 7) if s > 0 else (YL - 7), -1)
        stand += tab
    # 바닥 아래로 나온 부분 잘라냄
    stand = stand ^ box(-50, 400, -200, 200, 0, 400)
    return stand, dict(deck_offset=6.0, t=t, w=YH - YL, yl=YL, yh=YH)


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
    lever = make_lever()
    parts = {"body": body, "pusher": pusher, "stand": stand, "lever": lever}
    meta = {}
    for name, m in parts.items():
        tm = to_trimesh(m)
        if name == "pusher":   # 윗면을 베드에 (키가 위로) - 서포트 없이 출력
            tm.apply_transform(trimesh.transformations.rotation_matrix(np.pi, [1, 0, 0]))
        # 출력 방향: 바닥이 z=0
        tm.apply_translation([0, 0, -tm.bounds[0][2]])
        tm.export(f"{out}/{name}.stl")
        meta[name] = dict(watertight=bool(tm.is_watertight), volume_cm3=round(tm.volume / 1000, 2),
                          extents=[round(e, 1) for e in tm.extents], tris=len(tm.faces))
    meta["params"] = dict(BASE_L=BASE_L, BASE_T=BASE_T, X_PUSH0=X_PUSH0, X_PUSH1=X_PUSH1, X_SLOT1=X_SLOT1,
                          X_SOL0=X_SOL0, X_NUB=X_NUB, X_SOL1=X_SOL1, TILT=TILT, AXIS_Z=AXIS_Z, SOL_L=SOL_L, SOL_W=SOL_W,
                          SOL_H=SOL_H, Y_SOL=Y_SOL, Y_PIV=Y_PIV, X_PIV=X_PIV, LEV_Z0=LEV_Z0, LEV_A=LEV_A, LEV_R=LEV_R,
                          TH_MAX_DEG=round(float(np.degrees(TH_MAX)), 2), TH_STOP_DEG=round(float(np.degrees(TH_STOP)), 2),
                          PUSH_TRAVEL=round(float(PUSH_TRAVEL), 2), X_RIB0=X_RIB0, PUSH_L=PUSH_L, Y_LO=Y_LO, CANDY_CH_W=CANDY_CH_W, SLOT_L=SLOT_L, CH_H=CH_H, STROKE=STROKE,
                          deck_offset=sinfo["deck_offset"], stand_t=sinfo["t"], sensor_x=binfo["sensor_x"], led_z=binfo["led_z"], y_stop=binfo["y_stop"], y_end=binfo["y_end"], shelf_top=binfo["zs_top"], PUSH_H=PUSH_H, BASE_W=BASE_W, FUN_H=FUN_H)
    json.dump(meta, open(f"{out}/meta.json", "w"), indent=1, ensure_ascii=False)
    print(json.dumps(meta, indent=1, ensure_ascii=False))
