"""움짤과 같은 이름의 효과음(.wav)을 만든다. 외부 음원 없이 모두 계산으로 합성한다.

    pip install pillow numpy
    python make_sounds.py          # 전부 (clap / oops / combo 를 붙이면 하나만)

소리 시각은 make_gifs.py 의 장 번호에 맞춰 두었다. 움짤의 동작 시각을 바꾸면 여기도 같이 바꾼다.
"""
import sys
import wave

import numpy as np

from make_gifs import OPEN_AT, OUT, SCENES, THROWS
from pixel import FRAME_MS

RATE = 44100  # 앱이 미리 열어 두는 형식(44.1kHz 모노 16비트)과 같게
RNG = np.random.default_rng(5)
NOTE = {n + str(o): 440 * 2 ** ((i - 9) / 12 + o - 4)
        for o in range(2, 8) for i, n in enumerate("C Db D Eb E F Gb G Ab A Bb B".split())}


def at(frame):
    return frame * FRAME_MS / 1000


def times(sec):
    return np.arange(int(RATE * sec)) / RATE


def noise(sec, low, high):
    """low~high Hz 만 남긴 잡음 (부드러운 경계)."""
    n = int(RATE * sec)
    f = np.fft.rfftfreq(n, 1 / RATE)
    shape = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    out = np.fft.irfft(np.fft.rfft(RNG.standard_normal(n)) * shape, n)
    return out / np.abs(out).max()


def envelope(t, attack, decay, end=0.01):
    return np.minimum(1, t / attack) * np.exp(-decay * t) * np.minimum(1, (t[-1] - t) / end)


def sweep(f0, f1, sec, curve=1.0):
    """f0 에서 f1 로 미끄러지는 음의 위상."""
    t = times(sec)
    return t, 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** ((t / sec) ** curve)) / RATE


def chip(note, sec, decay=3.0, vibrato=0.0):
    """옛날 게임기 느낌의 부드러운 사각파."""
    t = times(sec)
    f = NOTE[note] if isinstance(note, str) else note
    ph = 2 * np.pi * f * t + vibrato * np.sin(2 * np.pi * 5.5 * t)
    return sum(np.sin(k * ph) / k for k in (1, 3, 5)) * envelope(t, 0.005, decay, 0.02)


def bell(note, sec=0.5, decay=9.0):
    t = times(sec)
    f = NOTE[note]
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 2.76 * t)) * envelope(t, 0.002, decay)


def hand_clap(size=1.0):
    """손뼉: 아주 짧은 '타닥' 뒤에 짧은 울림. size 가 작을수록 높은 소리."""
    t = times(0.16)
    body = noise(0.16, 700 / size, 3200 / size)
    env = sum(np.where(t >= d, np.exp(-(t - d) * r), 0) for d, r in ((0, 320), (0.008, 260), (0.017, 42)))
    return body * env * np.minimum(1, (0.16 - t) / 0.02)


def drum(f0, f1, sec, decay, snap=0.25):
    t, ph = sweep(f0, f1, sec, 0.4)
    return np.sin(ph) * envelope(t, 0.002, decay) + snap * noise(sec, 200, 2500) * envelope(t, 0.001, 60)


def whoosh(sec=0.35, low=400, high=2400):
    t = times(sec)
    return noise(sec, low, high) * np.sin(np.pi * t / sec) ** 2


def crowd(sec):
    """'와아' 하는 함성: 조금씩 다른 목소리 여럿을 모음 '아' 울림으로."""
    t = times(sec)
    out = np.zeros_like(t)
    for _ in range(16):
        f = RNG.uniform(230, 520)
        rise = 1 + 0.16 * np.minimum(1, t / 0.35) + 0.012 * np.sin(2 * np.pi * RNG.uniform(4, 7) * t + RNG.uniform(0, 6))
        ph = 2 * np.pi * np.cumsum(f * rise) / RATE + RNG.uniform(0, 6)
        for k in range(1, 9):
            h = f * k
            out += np.sin(k * ph) * (np.exp(-((h - 850) / 260) ** 2) + 0.7 * np.exp(-((h - 1250) / 260) ** 2) + 0.12 / k)
    out = out / np.abs(out).max() + 0.22 * noise(sec, 600, 2600)
    return out * np.minimum(1, t / 0.18) * np.minimum(1, (sec - t) / (sec * 0.55))


class Track:
    def __init__(self, sec):
        self.data = np.zeros(int(RATE * sec))

    def add(self, sec, sound, vol=1.0):
        a = int(round(sec * RATE))
        b = min(a + len(sound), len(self.data))
        self.data[a:b] += vol * sound[:b - a]

    def tune(self, start, notes, step, vol, **kw):
        """(음, 길이) 를 step 초 단위로 차례로. None 은 쉼."""
        for note, beats in notes:
            if note:
                self.add(start, chip(note, beats * step * 0.95, **kw), vol)
            start += beats * step


# ---------------------------------------------------------------- 박수 ----
def clap(sec):
    tr = Track(sec)
    for f in range(4, 70, 5):
        tr.add(at(f), hand_clap(), 0.9)
        if f in (4, 9, 14):  # '짝' 글자가 떨어지는 소리
            tr.add(at(f), chip(("G4", "A4", "C5")[(f - 4) // 5], 0.16, decay=14), 0.22)
        if f >= 24:  # 아기 물개 둘
            for d, size in ((0.012, 0.72), (0.027, 0.8)):
                tr.add(at(f) + d, hand_clap(size), 0.4)
        if f >= 29:  # 객석
            for _ in range(5):
                tr.add(at(f) + RNG.uniform(0, 0.07), hand_clap(RNG.uniform(0.7, 1.3)), 0.14)
    tr.add(at(26), crowd(1.9), 0.42)
    beat = at(5) / 2  # 손뼉 사이에 두 음
    tune = [("C5", 1), ("E5", 1), ("G5", 1), ("E5", 1), ("A5", 1), ("G5", 1), ("E5", 1), ("G5", 1),
            ("C5", 1), ("E5", 1), ("G5", 1), ("B5", 1), ("C6", 4)]
    tr.tune(at(29), tune, beat, 0.17)
    tr.tune(at(29), [("C3", 2), ("G3", 2), ("F3", 2), ("G3", 2), ("C3", 2), ("G3", 2), ("C3", 4)], beat, 0.24, decay=5)
    return tr


# -------------------------------------------------------------- 아쉬워 ----
def oops(sec):
    tr = Track(sec)
    tr.add(at(6), whoosh(0.4), 0.35)
    t, ph = sweep(320, 900, 0.5, 0.8)  # 날아가는 공
    tr.add(at(7), np.sin(ph) * np.sin(np.pi * t / 0.5), 0.16)

    def clank(vol):
        t = times(0.35)
        ring = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((410, 1), (873, .6), (1390, .4), (2210, .2)))
        return vol * (ring * envelope(t, 0.001, 16) + 0.5 * drum(180, 110, 0.35, 20))

    tr.add(at(17), clank(0.42))
    for i in range(10):  # 테두리를 도는 동안 두구두구, 점점 높게
        tr.add(at(18 + i), drum(150 + 9 * i, 110 + 7 * i, 0.09, 30, 0.4), 0.3 + 0.025 * i)
        tr.add(at(18 + i), chip(NOTE["C5"] * 2 ** (i / 12), 0.07, decay=12), 0.09)
    tr.add(at(28), clank(0.28))
    for note, f, length, vib in (("E4", 31, 0.32, 0.0), ("Eb4", 35, 0.32, 0.0), ("D4", 39, 0.32, 0.0), ("Db4", 43, 0.75, 0.5)):
        tr.add(at(f), chip(note, length, decay=1.2, vibrato=vib), 0.26)  # 아쉬운 가락
        tr.add(at(f), chip(NOTE[note] / 2, length, decay=1.2, vibrato=vib), 0.16)
    for f, v in ((37, 0.6), (44, 0.5)):
        tr.add(at(f), drum(230, 95, 0.22, 17), v)  # 바닥에 통
    t, ph = sweep(260, 620, 0.3, 0.7)  # 머리에 뽀용
    tr.add(at(53), np.sin(ph + 2.2 * np.sin(2 * np.pi * 17 * t)) * envelope(t, 0.004, 8), 0.5)
    tr.tune(at(56), [("G4", 1), ("C5", 1), ("E5", 1), ("G5", 3)], 0.12, 0.24)  # 다시 해 보자
    tr.add(at(56) + 0.36, bell("C6", 0.6, 7), 0.16)
    return tr


# ---------------------------------------------------------------- 대박 ----
def combo(sec):
    tr = Track(sec)
    for st, _ in THROWS:
        tr.add(at(st), whoosh(0.3, 700, 3000), 0.16)
    for i, f in enumerate(sorted({st + 6 for st, _ in THROWS})):
        tr.add(at(f), drum(210 + 45 * i, 90 + 20 * i, 0.25, 15, 0.5), 0.55 + 0.1 * i)
        tr.add(at(f), chip(("C5", "E5", "G5")[i], 0.14, decay=14), 0.16)
    roll0, roll1 = at(22), at(OPEN_AT) - 0.03  # 두구두구
    n = 13
    for i in range(n):
        tr.add(roll0 + (roll1 - roll0) * i / n, drum(170, 120, 0.09, 32, 0.8), 0.12 + 0.36 * i / n)
    boom = at(OPEN_AT)
    tr.add(boom, drum(150, 42, 0.8, 6, 0.9), 0.95)
    t = times(0.9)
    tr.add(boom, noise(0.9, 1200, 6500) * envelope(t, 0.002, 6), 0.4)
    tr.add(boom + 0.05, crowd(3.3), 0.4)
    for i, n in enumerate(("C6", "E6", "G6", "C7", "E7", "G7")):
        tr.add(boom + 0.03 + i * 0.045, bell(n), 0.16)
    s = at(OPEN_AT + 5)  # 글자와 함께 빰빰빰 빠바밤
    for chord, start, beats in (("C5 E5 G5", 0, 1), ("C5 E5 G5", 1, 1), ("C5 E5 G5", 2, 1), ("Ab4 C5 Eb5", 3, 2.6),
                                ("Bb4 D5 F5", 6, 2.6), ("C5 E5 G5 C6", 9, 9)):
        for n in chord.split():
            tr.add(s + start * 0.14, chip(n, beats * 0.133, decay=1.4 if beats > 5 else 3), 0.14)
        tr.add(s + start * 0.14, chip(NOTE[chord.split()[0]] / 4, beats * 0.133, decay=2), 0.24)
        tr.add(s + start * 0.14, drum(140, 60, 0.18, 18, 0.5), 0.3)
    for i in range(22):  # 금화 짤랑
        t0 = at(OPEN_AT + 8) + i * 0.125 + RNG.uniform(0, 0.05)
        tr.add(t0, bell(("E6", "G6", "B6", "D7")[RNG.integers(4)], 0.25, 20), 0.075)
    tr.add(at(83), drum(260, 180, 0.12, 30, 0.3), 0.22)  # 박이 다시 닫힘
    return tr


MAKE = {"clap": clap, "oops": oops, "combo": combo}
FRAMES = {"clap": 75, "oops": 75, "combo": 87}


def main():
    global RNG
    for name in sys.argv[1:] or MAKE:
        RNG = np.random.default_rng(5)  # 하나만 만들어도 전부 만들 때와 같게
        tr = MAKE[name](at(FRAMES[name]))
        x = np.tanh(1.3 * tr.data / np.quantile(np.abs(tr.data), 0.999))  # 큰 소리만 살짝 눌러 고르게
        x *= 0.85 / np.abs(x).max()
        n = int(RATE * 0.03)
        x[-n:] *= np.linspace(1, 0, n)
        path = OUT / name / f"{SCENES[name][1]}.wav"
        with wave.open(str(path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        print(f"{path.name}: {len(x) / RATE:.2f}초, rms {np.sqrt((x ** 2).mean()):.3f}, {path.stat().st_size / 1024:.0f}KB")


if __name__ == "__main__":
    main()
