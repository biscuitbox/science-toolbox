"""KEY색을 투명하게 바꾸고, 등불 둘레에 은은한 빛무리를 얹고, PNG로 저장한다."""
import sys
from PIL import Image
src, dst, names = sys.argv[1], sys.argv[2], sys.argv[3:]
for n in names:
    im = Image.open(f'{src}/{n}.png').convert('RGBA'); px = im.load(); w, h = im.size
    bulbs = [(x, y) for y in range(h) for x in range(w) if px[x, y][:3] == (255, 228, 154)]
    for y in range(h):
        for x in range(w):
            if px[x, y][:3] == (255, 0, 255): px[x, y] = (0, 0, 0, 0)
    for x, y in bulbs:                      # 전구색 점마다 한 번만: 왼쪽 위 점을 대표로 삼는다
        if (x - 1, y) in bulbs or (x, y - 1) in bulbs or (x + 1, y - 1) in bulbs: continue
        for j in range(-9, 12):
            for i in range(-10, 11):
                d = i * i + (j - 1) ** 2; X = (x + i) % w; Y = y + j
                if d <= 90 and 0 <= Y < h and px[X, Y][3] < 255: px[X, Y] = (255, 200, 120, 110 if d <= 34 else max(50, px[X, Y][3]))
    im.save(f'{dst}/{n}.png', optimize=True)
