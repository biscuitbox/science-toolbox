/* 밸런싱 로봇 가상 실험
   BotPlant    : 2륜 도립진자 + JGB37 모터 + 기어 유격 + MPU6050 물리 모델
   FirmwareV2  : balance_uno_auto.ino v2의 제어·자동 튜닝을 자바스크립트로 옮긴 것 (같은 명령, 같은 메시지)
   FirmwareV1  : 이전 펌웨어의 각도·속도·위치 제어 (비교용)
   무게와 모터 값은 부품 무게로 추정한 값이라 실제 로봇과 숫자가 똑같지는 않아요. */
(function (root) {
'use strict';
const D = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function gauss() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); }

class BotPlant {
  constructor(o = {}) {
    const p = Object.assign({ mass: 1.15, com: .071, inertia: .0125, vbat: 11.7, play: 1, mount: 0, mismatch: .05, floor: 0 }, o);
    this.p = p;
    const r = this.r = .0325, mw = .03, g = 9.81, tpv = .045;
    this.ke = .334; this.R = 5.2; this.kt = tpv * this.R; this.L = .003;
    this.Fr = tpv * .28; this.Fs = tpv * .8;
    const Iwh = this.Iwh = .5 * mw * r * r, bm = p.mass - 2 * mw, bl = p.mass * p.com / bm;
    const Jb = Math.max(.0005, p.inertia - bm * bl * bl - 2 * Iwh);
    this.Jr = tpv * this.ke * .085 - Iwh;
    this.Rm = p.mass * r * r + 2 * Iwh; this.C = bm * r * bl; this.G = bm * g * bl; this.P = bm * bl * bl + Jb;
    this.K = this.Jr * (2 * Math.PI * 80) ** 2; this.Cd = .6 * Math.sqrt(this.K * this.Jr);
    this.gap = p.play * D / 2; this.track = .2; this.Jyaw = .0056;
    this.mis = [1 + p.mismatch, 1 - p.mismatch];
    this.T = 4 * 4096 / 25e6;              // PWM 한 주기 (약 0.66ms)
    this.reset(0);
  }
  reset(deg) {
    this.th = deg * D; this.om = 0; this.yaw = 0; this.wy = 0;
    this.w = [0, 0]; this.ww = [0, 0]; this.ro = [0, 0]; this.wr = [0, 0]; this.I = [0, 0];
    this.xdd = 0; this.thdd = 0; this.held = false; this.air = false; this.push = 0; this.x0 = 0;
    this.f = null; this.x0 = this.x();
  }
  place(deg) { this.th = deg * D; this.air = false; this.held = true; this.ww = [0, 0]; this.wr = [0, 0]; this.x0 = this.x(); }   // 손으로 바닥에 세움
  x() { return this.r * ((this.w[0] + this.w[1]) / 2 + this.th); }
  dist() { return this.x() - this.x0; }
  gear(i) {
    const a = this.ro[i] - this.w[i], d = this.wr[i] - this.ww[i];
    return a > this.gap ? this.K * (a - this.gap) + this.Cd * d : a < -this.gap ? this.K * (a + this.gap) + this.Cd * d : 0;
  }
  // 한 PWM 주기 동안의 평균 전류. duty -1~1, null이면 모터를 풀어 둠
  current(i, duty, slow) {
    const e = this.ke * this.wr[i], tau = this.L / this.R, Vb = this.p.vbat;
    let I = this.I[i], q = 0;
    const seg = (V, t) => { const F = (V - e) / this.R, k = Math.exp(-t / tau), n = F + (I - F) * k; q += F * t + (I - F) * tau * (1 - k); I = n; };
    const coast = t => {                  // 고속 감쇠: 전류가 0이 될 때까지만 전원 쪽으로 되돌아감
      if (Math.abs(I) < 1e-6) { I = 0; return; }
      const V = I > 0 ? -(Vb + 1.4) : Vb + 1.4, F = (V - e) / this.R, z = -tau * Math.log(F / (F - I));
      if (z > 0 && z < t) { seg(V, z); I = 0; } else seg(V, t);
    };
    const d = duty === null ? 0 : Math.abs(duty), on = d * this.T;
    if (d > 0) seg(Math.sign(duty) * Vb, on);
    if (on < this.T) { if (duty !== null && slow) seg(0, this.T - on); else coast(this.T - on); }
    this.I[i] = clamp(I, -2.5, 2.5);
    return clamp(q / this.T, -2.5, 2.5);
  }
  // 0.66ms 진행. left/right: -1~1 (앞이 +) 또는 null
  step(left, right, slow) {
    const cur = [this.current(0, left, slow), this.current(1, right, slow)], N = 4, h = this.T / N;
    for (let s = 0; s < N; s++) {
      const gt = [this.gear(0), this.gear(1)];
      for (let i = 0; i < 2; i++) {
        const net = this.kt * this.mis[i] * cur[i] - gt[i];
        if (Math.abs(this.wr[i]) < .05 && Math.abs(net) <= this.Fs) this.wr[i] = 0;
        else { const n = this.wr[i] + (net - Math.sign(this.wr[i] || net) * this.Fr) / this.Jr * h; this.wr[i] = n * this.wr[i] < 0 ? 0 : n; }
      }
      if (this.air) { for (let i = 0; i < 2; i++) { this.ww[i] = this.wr[i]; this.w[i] = this.ro[i]; } this.om = this.wy = this.xdd = this.thdd = 0; }
      else if (this.held) { this.ww[0] = this.ww[1] = 0; this.om = this.wy = this.xdd = this.thdd = 0; }
      else {
        const c = Math.cos(this.th), sn = Math.sin(this.th), h11 = this.Rm + 2 * this.C * c + this.P, h12 = this.Rm + this.C * c, h22 = this.Rm;
        const cf = this.C * sn * this.om * this.om, a = sn * this.G + cf + this.push, b = gt[0] + gt[1] + cf, det = h11 * h22 - h12 * h12;
        const ta = (a * h22 - h12 * b) / det, pa = (h11 * b - h12 * a) / det;
        const ya = ((gt[1] - gt[0]) / this.r * this.track / 2 - .01 * this.wy) / this.Jyaw, lat = ya * this.track / 2 / this.r;
        this.ww[0] += (pa - lat) * h; this.ww[1] += (pa + lat) * h;
        this.om += ta * h; this.th += this.om * h; this.wy += ya * h; this.yaw += this.wy * h;
        this.thdd = ta; this.xdd = this.r * (pa + ta);
        if (Math.abs(this.th) > 65 * D) { this.th = Math.sign(this.th) * 65 * D; this.om = 0; }
      }
      for (let i = 0; i < 2; i++) { this.w[i] += this.ww[i] * h; this.ro[i] += this.wr[i] * h; }
    }
    // 센서: 약 2.4ms 늦게 따라가는 저역 필터 + 잡음
    const s = Math.sin(this.th), c = Math.cos(this.th), m = this.p.mount * D;
    const ax = this.xdd / 9.81 * c + .055 * this.thdd / 9.81 - s, az = c + this.xdd / 9.81 * s;
    const inp = [ax * Math.cos(m) - az * Math.sin(m), az * Math.cos(m) + ax * Math.sin(m), this.om / D, this.wy / D];
    if (!this.f) this.f = inp.slice(); else for (let i = 0; i < 4; i++) this.f[i] += (inp[i] - this.f[i]) * .24;
  }
  sense() {
    const f = this.f || [0, 1, 0, 0];
    return { acc: Math.atan2(-(f[0] + gauss() * .01), f[1] + gauss() * .01) / D, gy: f[2] + gauss() * .12, gz: f[3] + gauss() * .12,
      eL: Math.floor(this.ro[0] / (2 * Math.PI) * 1320), eR: Math.floor(this.ro[1] / (2 * Math.PI) * 1320) };
  }
}

const CPR = 1320, DTDEG = .2 / .065 / 360 * 2;   // 몸체 1도 회전에 필요한 두 바퀴 차이(회전)
const DEF = { p: 50, i: 50, d: 1, s: 0, m: 10, x: 255, v: 2.5, u: .6, k: 1, y: 0, h: 150, l: 0 };

class FirmwareV2 {
  constructor(say = () => {}, opt = {}) {
    this.say = say;
    this.S = { ...DEF, ...(opt.values || {}) }; this.saved = { ...this.S };
    this.slow = opt.slow !== false; this.tauRun = opt.tau || 2;
    this.dt = .004; this.t = 0; this.angle = null; this.rate = 0; this.yawRate = 0;
    this.on = true; this.fallen = true; this.upright = 0; this.mode = 'RUN'; this.out = 0; this.motors = false;
    this.cmd = [null, null]; this.drv = 0; this.trn = 0; this.lastJ = -9; this.printT = 0; this.pushT = 0; this.watch = null;
    this.eL = this.eR = 0; this.needTilt = false; this.spin = this.stall = 0; this.reset();
  }
  reset() {
    this.aInt = this.vInt = this.vRef = this.lean = 0; this.ph = this.pp = 0; this.dspd = this.trate = this.tspd = 0; this.driving = false;
    this.pos = this.position(); this.posRef = this.pos; this.head = this.lastDiff = this.eL - this.eR; this.spd = 0;
    this.ring = new Array(13).fill(this.eL + this.eR); this.pushT = 0; this.watch = null;
  }
  position() { return (this.eL + this.eR) / 2 / CPR + ((this.angle || 0) - this.S.s) / 360; }
  mx() { return this.mode === 'RUN' ? this.S.x : Math.min(this.S.x, 220); }
  off() { this.cmd = [null, null]; this.motors = false; this.out = 0; }
  raw(l, r) { const m = this.mx(); this.cmd = [clamp(l, -m, m) / 255, clamp(r, -m, m) / 255]; this.motors = true; }
  drive(out, turn) {
    const S = this.S, room = Math.max(0, this.mx() - S.m - Math.abs(out)), dz = o => o + S.m * clamp(o / 4, -1, 1);
    turn = clamp(turn, -room, room); this.raw(dz(out + turn), dz(out - turn));
  }
  outer(kv, ku, kx) {
    if (++this.ph < 4) return; this.ph = 0;
    const sum = this.eL + this.eR, old = this.ring.shift(); this.ring.push(sum);
    this.spd = (sum - old) / 2 / CPR / (13 * .016) + this.rate / 360;
    if (this.mode === 'RUN' && !this.driving) this.posRef = clamp(this.posRef, this.pos - 1.5, this.pos + 1.5);   // 돌아갈 자리는 1.5바퀴 안으로
    if (this.driving) this.vRef = this.dspd; else if (this.pp === 0) this.vRef = clamp(kx * (this.posRef - this.pos), -.5, .5);
    this.pp = (this.pp + 1) % 3;
    const e = this.vRef - this.spd;
    this.vInt = ku > 0 ? clamp(this.vInt + ku * e * .016, -6, 6) : 0;
    this.lean = clamp(kv * e + this.vInt, -6, 6);
  }
  inner(kp, ki, kd) {
    const m = this.mx(), err = this.angle - this.S.s - this.lean;
    this.aInt = ki > 0 ? clamp(this.aInt + ki * err * this.dt, -m, m) : 0;
    return clamp(kp * err + this.aInt + kd * this.rate, -m, m);
  }
  turn() {
    const S = this.S, diff = this.eL - this.eR, rr = this.trate * DTDEG;
    this.head += rr * CPR * this.dt; const e = clamp((diff - this.head) / CPR, -.5, .5); this.head = diff - e * CPR;
    return clamp(this.trate * .35 + S.y * this.yawRate - S.h * (e + .15 * (this.tspd - rr)), -75, 75);
  }
  hold(kp) { this.outer(2.5, .6, 1); this.out = this.inner(kp, kp, kp * .02); this.drive(this.out, this.turn()); }
  /* 4ms 마다 */
  tick(q) {
    const dt = this.dt; this.t += dt; this.eL = q.eL; this.eR = q.eR; this.rate = q.gy; this.yawRate += (q.gz - this.yawRate) * .3;
    if (this.angle === null) this.angle = q.acc;
    this.angle += this.rate * dt;
    this.angle += (q.acc - this.angle) * dt / ((this.motors ? (Math.abs(this.yawRate) > 30 && !this.driving ? Math.min(.6, this.tauRun) : this.tauRun) : .3) + dt);
    this.pos = this.position();
    const diff = this.eL - this.eR; this.tspd += ((diff - this.lastDiff) / dt / CPR - this.tspd) * .2; this.lastDiff = diff;
    if (this.mode !== 'RUN') { this.tuneStep(); return; }
    const S = this.S, tilt = this.angle - S.s;
    if (!this.fallen && Math.abs(tilt) > 25) this.fallen = true;
    if (!this.on || this.fallen) {
      this.off(); this.dspd = 0; if (Math.abs(tilt) > 10) this.needTilt = false;
      this.upright = this.on && Math.abs(tilt) < 5 && !this.needTilt && Math.abs(this.rate) < 40 ? this.upright + 1 : 0;
      if (this.upright < 50) { this.telemetry(); return; }
      this.upright = 0; this.fallen = false; this.spin = this.stall = 0; this.reset();
    }
    if (this.t - this.lastJ > .4) this.drv = this.trn = 0;
    const ramp = (a, b, s) => a + clamp(b - a, -s, s), was = this.driving;
    this.dspd = ramp(this.dspd, this.drv / 100 * 1.8, 1.5 * dt); this.trate = ramp(this.trate, this.trn / 100 * 120, 240 * dt);
    this.driving = this.drv !== 0 || this.dspd !== 0;
    if (was && !this.driving) this.posRef = this.pos;
    this.outer(S.v, S.u, S.k);
    const o = Math.abs(this.out), v = Math.abs(this.spd);
    this.spin = v > 3.5 || (o >= S.x * .9 && Math.abs(this.spd - this.vRef) > S.x / 255 * 3) ? this.spin + 1 : 0;   // 바닥에서 들려 헛돎
    this.stall = o > S.x * .6 && v < .05 ? this.stall + 1 : 0;                         // 밀어도 안 돎
    if (this.spin > 125 || this.stall > 125) { this.safeStop(this.spin > 125 ? '바퀴가 헛돌아서' : '바퀴가 안 돌아서(배터리 스위치·모터 선·막힘 확인)'); return; }
    this.out = this.inner(S.p, S.i, S.d);
    if (this.pushT > 0) { this.pushT--; this.out = clamp(this.out + 100, -S.x, S.x); }
    this.drive(this.out, this.turn());
    if (this.watch) {
      const w = this.watch, e = Math.abs(this.angle - S.s - this.vInt), el = this.t - w.t;
      w.max = Math.max(w.max, e); if (e > 1) w.back = el;
      if (el > 2.5) { this.watch = null; this.say(`밀기 시험: 최대 기울기 ${w.max.toFixed(1)}도, 회복 ${w.back.toFixed(2)}초`); }
    }
    this.telemetry();
  }
  safeStop(why) { this.off(); this.fallen = this.needTilt = true; this.say(why + ' 모터를 껐어요. 바닥에서 10도 넘게 기울였다가 똑바로 세우면 다시 시작해요.'); }
  telemetry() {
    if (this.t - this.printT < .1) return; this.printT = this.t;
    this.say(`angle:${this.angle.toFixed(2)} out:${Math.trunc(this.out)} spd:${this.spd.toFixed(2)} st:${!this.on ? 0 : !this.fallen ? 2 : this.needTilt ? 5 : 1}`);
  }
  values() {
    const S = this.S;
    this.say(`Kp=${S.p.toFixed(2)} Ki=${S.i.toFixed(2)} Kd=${S.d.toFixed(3)} s=${S.s.toFixed(2)} m=${S.m} x=${S.x} v=${S.v.toFixed(2)} k=${S.k.toFixed(2)} y=${S.y.toFixed(2)} h=${S.h.toFixed(0)} u=${S.u.toFixed(2)} l=${S.l.toFixed(1)}${this.on ? ' ON' : ' OFF'}`);
  }
  command(line) {
    const c = line[0].toLowerCase(), v = parseFloat(line.slice(1)) || 0, S = this.S;
    if (c === 'j') { if (this.mode !== 'RUN') return; const [a, b] = line.slice(1).split(','); this.drv = clamp(+a || 0, -100, 100); this.trn = clamp(+b || 0, -100, 100); this.lastJ = this.t; return; }
    if (this.mode !== 'RUN') { this.abort('명령을 받아서 멈췄어요.'); return; }
    const lim = { p: [0, 150], i: [0, 300], d: [0, 5], s: [-20, 20], m: [0, 150], x: [0, 255], v: [0, 10], u: [0, 5], k: [0, 10], y: [-5, 5], h: [0, 600], l: [-10, 10] };
    if (lim[c]) { S[c] = clamp(c === 'm' || c === 'x' ? Math.trunc(v) : v, ...lim[c]); if (c === 'i') this.aInt = 0; if (c === 'u') this.vInt = 0; }
    else if (c === 'a') { this.startTune(); return; }
    else if (c === 'q') return;
    else if (c === 'w') { this.saved = { ...S }; this.say('저장했어요.'); }
    else if (c === 'r') { this.S = { ...DEF }; this.saved = { ...DEF }; this.say('기본값으로 되돌렸어요.'); }
    else if (c === 'g') { this.on = !this.on; this.fallen = true; this.upright = 0; this.needTilt = false; }
    else if (c === 'b') { if (!this.motors) { this.say('균형을 잡고 있을 때 b를 보내세요.'); return; } this.pushT = 25; this.watch = { t: this.t, max: 0, back: 0 }; return; }
    else if (c !== '?') { this.say('a 자동튜닝  q 중단  b 밀기 시험  w 저장  r 기본값  g 모터 켜기/끄기  t 시험  ? 현재값'); return; }
    this.values();
  }
  /* ---- 자동 튜닝 ---- */
  phase(m) { this.mode = m; this.t0 = this.t; this.n = 0; this.sum = 0; }
  osc0() { this.o = { lo: 0, hi: 0, sq: 0, n: 0, side: 0, x: 0 }; }
  osc() {
    const o = this.o, e = this.angle - (this.om += (this.angle - this.om) * .008); o.lo = Math.min(o.lo, e); o.hi = Math.max(o.hi, e);
    if (this.rate > 6 && o.side !== 1) { if (o.side) o.x++; o.side = 1; } if (this.rate < -6 && o.side !== -1) { if (o.side) o.x++; o.side = -1; }
    o.sq += this.rate ** 2; o.n++;
  }
  amp() { return (this.o.hi - this.o.lo) / 2; }
  shake() { return this.o.n ? Math.sqrt(this.o.sq / this.o.n) : 0; }
  shaking() { return this.shake() > 16 || this.amp() > 2; }
  moveS(a) { this.vInt += this.S.s - a; this.S.s = a; }
  startTune() {
    this.say('[자동 튜닝] 약 40초 걸려요. 아무 키나 보내면 중단.');
    this.say('[1/5] 최소 출력 찾는 중... 실로 들어서 바퀴를 바닥에서 띄워 두세요.');
    this.on = true; this.fallen = true; this.reset(); this.dead = []; this.e0 = [this.eL, this.eR]; this.phase('DEAD');
  }
  abort(why) {
    this.off(); this.mode = 'RUN'; this.on = false; this.fallen = true; this.S = { ...this.saved };
    this.say('[자동 튜닝 중단] ' + why); this.say('모터를 껐어요. 로봇을 다시 세우고 g로 켜거나 a로 다시 시작하세요.'); this.values();
  }
  tuneStep() {
    const el = this.t - this.t0, S = this.S, say = this.say; this.n++;
    if (this.mode !== 'DEAD' && this.mode !== 'PLACE') {
      if (Math.abs(this.angle - S.s) > 25) { this.abort('크게 기울었어요. 처음 세울 때 손에 힘이 안 느껴지는 균형점에 맞춰 보세요.'); return; }
      if (Math.abs(this.pos - this.posRef) > 4) { this.abort('한쪽으로 4바퀴 넘게 굴러갔어요.'); return; }
    }
    switch (this.mode) {
      case 'DEAD': {
        if (el < .7) { this.raw(0, 0); this.n = 0; this.e0 = [this.eL, this.eR]; return; }   // 브레이크를 걸고 바퀴가 멈출 때까지 기다림
        const pwm = Math.floor(this.n / 3), sg = this.dead.length ? -1 : 1;
        if (Math.abs(this.eL - this.e0[0]) <= 8 || Math.abs(this.eR - this.e0[1]) <= 8) { this.raw(sg * pwm, sg * pwm); return; }
        this.off(); this.dead.push(pwm);
        if (this.dead.length < 2) { say('  엔코더 방향: 왼쪽 정상, 오른쪽 정상'); this.phase('DEAD'); this.e0 = [this.eL, this.eR]; return; }
        S.m = clamp(Math.trunc((this.dead[0] + this.dead[1]) / 4), 3, 100); say('  최소 출력 m = ' + S.m);
        say('[2/5] 이제 바닥에 똑바로 세워 주세요. 실은 느슨하게! 바로 서면 자동으로 시작해요.'); this.phase('PLACE'); return;
      }
      case 'PLACE':
        if (el < 3 || Math.abs(this.angle) > 15 || Math.abs(this.rate) > 15) { this.n = 0; return; }
        if (this.n < 125) return;
        S.s = this.angle; this.reset(); say('  균형 각도 찾는 중... (로봇이 제자리에서 버티게 둬요)'); this.phase('SETTLE'); return;
      case 'SETTLE': this.hold(40); if (el > 3) this.phase('SP'); return;
      case 'SP':
        this.hold(40); this.sum += this.angle;
        if (el > 4) { this.moveS(this.sum / this.n); say('  균형 각도 s = ' + S.s.toFixed(2)); say('[3/5] p 게인 찾는 중... (조금씩 떨리기 시작하면 정상이에요)'); this.kp = 20; this.om = this.angle; this.osc0(); this.phase('GAIN'); }
        return;
      case 'GAIN':
        this.hold(this.kp); this.osc(); if (el < .4) this.osc0(); if (el <= 1.2) return;
        say(`  p=${this.kp.toFixed(1)} 진폭=${this.amp().toFixed(2)} 교차=${this.o.x} 떨림=${this.shake().toFixed(0)}`);
        if (this.shaking() || this.kp >= 130) {
          S.p = clamp(.4 * this.kp, 12, 60); say(`  떨림 시작 p=${this.kp.toFixed(1)} 주기=${(this.o.x > 1 ? 1.6 / this.o.x : 0).toFixed(2)}초 → p=${S.p.toFixed(1)} d=${(S.p * .02).toFixed(3)}`);
          if (this.kp >= 130) say('  (끝까지 안 떨려서 가장 큰 값의 0.4배를 써요)');
          say('[4/5] 확인 중...'); this.tries = 0; this.osc0(); this.phase('VERIFY');
        } else { this.kp = Math.min(this.kp * 1.2, 130); this.t0 = this.t; }
        return;
      case 'VERIFY':
        this.hold(S.p); this.osc(); if (el < 1) { this.osc0(); return; } if (el <= 3) return;
        say(`  흔들림 진폭=${this.amp().toFixed(2)} 떨림=${this.shake().toFixed(0)}`);
        if (this.shaking() && this.tries++ < 3) { S.p *= .8; say(`  아직 떨려서 p=${S.p.toFixed(1)} d=${(S.p * .02).toFixed(3)}`); this.phase('VERIFY'); }
        else { say('[5/5] 새 게인으로 균형 각도 다시 확인 중...'); this.phase('FINAL'); }
        return;
      case 'FINAL':
        this.hold(S.p); if (el > 1) this.sum += this.angle; else this.n = 0;
        if (el > 4) {
          this.moveS(this.sum / this.n); S.i = S.p; S.d = S.p * .02; S.v = 2.5; S.u = .6; S.k = 1; this.saved = { ...S };
          this.mode = 'RUN'; this.fallen = false; say('[자동 튜닝 끝] 저장했어요. 이제 실을 천천히 놓아도 돼요.'); this.values();
        }
    }
  }
}

/* 이전 펌웨어(v1): 5ms 주기, 상보필터 0.98, 속도 누적 없음, 고속 감쇠 */
class FirmwareV1 {
  constructor(o = {}) { this.S = { p: 27.5, d: .69, s: 0, m: 90, v: 1.5, k: .8, h: 150, ...(o.values || {}) }; this.dt = .005; this.slow = false; this.angle = null; this.fallen = false; this.spd = 0; this.e = null; this.cmd = [0, 0]; this.out = 0; this.pushT = 0; }
  tick(q) {
    const S = this.S, dt = this.dt; if (this.angle === null) { this.angle = q.acc; }
    this.angle = .98 * (this.angle + q.gy * dt) + .02 * q.acc;
    if (!this.e) { this.e = [q.eL, q.eR]; this.z = [q.eL, q.eR]; this.ts = 0; }
    const sp = (q.eL - this.e[0] + q.eR - this.e[1]) / 2 / CPR / dt, ts = (q.eL - this.e[0] - q.eR + this.e[1]) / CPR / dt; this.e = [q.eL, q.eR];
    this.spd += (sp - this.spd) * .2; this.ts += (ts - this.ts) * .2;
    const pos = (q.eL - this.z[0] + q.eR - this.z[1]) / 2 / CPR, tilt = this.angle - S.s;
    if (Math.abs(tilt) > 40) this.fallen = true;
    if (this.fallen) { this.cmd = [0, 0]; this.out = 0; return; }
    let u = S.p * (tilt + clamp(S.v * this.spd + S.k * pos, -8, 8)) + S.d * q.gy; if (this.pushT > 0) { this.pushT--; u += 100; }
    this.out = clamp(u, -255, 255);
    const he = clamp((q.eL - this.z[0] - q.eR + this.z[1]) / CPR, -.5, .5), t = clamp(-S.h * (he + .15 * this.ts), -60, 60);
    const dz = o => o > .5 ? S.m + Math.trunc(o) : o < -.5 ? -S.m + Math.trunc(o) : 0;
    this.cmd = [clamp(dz(u + t), -255, 255) / 255, clamp(dz(u - t), -255, 255) / 255];
  }
}

/* 물리와 펌웨어를 함께 dt초 진행 */
function advance(plant, fw, sec) {
  plant._t = plant._t || 0; plant._n = plant._n || 0;
  const end = plant._t + sec;
  while (plant._t < end) { plant.step(fw.cmd[0], fw.cmd[1], fw.slow); plant._t += plant.T; if (plant._t >= plant._n) { plant._n += fw.dt; fw.tick(plant.sense()); } }
}
root.BalanceSim = { BotPlant, FirmwareV1, FirmwareV2, advance, DEFAULTS: DEF };
if (typeof module !== 'undefined') module.exports = root.BalanceSim;
})(typeof window !== 'undefined' ? window : globalThis);
