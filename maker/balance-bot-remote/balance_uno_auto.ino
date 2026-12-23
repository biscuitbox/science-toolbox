// 밸런싱 로봇 - 자동 튜닝판 v2 (3단 제어)
// Arduino UNO + MOEBIUS UNO Motor&Servo 쉴드 + JGB37-520 엔코더 모터 2개 + MPU6050 + HC-05/06
//
// 제어 구조는 build-mode-ak/esp32-brushed-balancer-public (BSD Zero Clause)을 참고해 UNO에 맞게 다시 썼어요.
//
//     위치 루프 (약 21Hz)      속도 루프 (약 63Hz)          각도 루프 (250Hz)
//   제자리 → [ P: k ] → 목표 속도 → [ PI: v, u ] → 기울일 각도 + s → [ PID: p, i, d ] → 모터 출력
//
//   바퀴 모터로는 몸체를 직접 세울 수 없어서, 멈추고 싶으면 먼저 몸을 뒤로 기울이고 각도 루프가 바퀴를 따라 굴려요.
//   속도 루프의 누적(u)이 s의 오차를 스스로 메워서, 바닥이 바뀌거나 s가 1~3° 틀려도 한쪽으로 달려가지 않아요.
//   s 값 자체는 바꾸지 않아요. u0 을 보내면 이 보정이 꺼져요.
//
// 자동 튜닝(a 명령)
//   0) 켠 뒤 로봇을 1초쯤 가만히 두기 (자이로 영점을 잡음)
//   1) 실로 로봇을 들어 바퀴를 바닥에서 띄운 채 a 전송 → 바퀴가 앞뒤로 돌며 최소 출력(m)을 잼
//   2) "바닥에 똑바로 세워 주세요" 메시지가 나오면 세우고, 실은 느슨하게(넘어질 때만 잡도록)
//   3) 로봇이 스스로 균형 각도(s) → p·d·i 게인을 찾고 EEPROM에 저장한 뒤 그대로 균형을 잡음
//   4) "자동 튜닝 끝" 이 나오면 실을 천천히 놓기
//
// 연결 (이전 버전과 같아요)
//  - 왼쪽 모터 M1 (PCA9685 6·7번, 엔코더 A=D3 B=D2) / 오른쪽 모터 M2 (4·5번, A=D6 B=D4)
//  - MPU6050 IIC 단자, 보드는 납작하게 X축 화살표가 앞쪽
//  - HC-05/06 UART 단자 (코드 올릴 때는 뽑기)
//
// 명령 (9600bps, 줄바꿈 전송)
//   a 자동 튜닝 시작   q 자동 튜닝 중단
//   p i d s m x : 각도 제어   v u k : 속도·속도 누적·위치 제어   h y : 방향 잡기   l : 센서 좌우 기울기 보정
//   b 밀기 시험   w 저장   r 기본값으로   g 모터 켜기/끄기   t 모터·엔코더 시험   ? 현재 값
//   j앞뒤,회전 : 조종 (각각 -100~100, 예: j60,-20). 0.4초 동안 안 오면 멈춤. 폰 웹앱 조이스틱이 보내는 명령
//
// 폰 웹앱: 과학 도구상자 → 메이커 → 밸런싱 봇 리모컨 (안드로이드 크롬)

#include <Wire.h>
#include <EEPROM.h>

// ===== 바퀴 종류 =====
const bool MECANUM = false;  // 메카넘휠이면 true, 일반 고무바퀴면 false

// ===== 방향 보정 (t 명령으로 확인) =====
const int ANGLE_SIGN = 1;
const int LEFT_DIR   = 1;
const int RIGHT_DIR  = -1;
// 엔코더 방향은 자동 튜닝 1단계나 t 시험에서 스스로 확인해 저장해요 (S.encL, S.encR)
const int YAW_SIGN   = 1;

// ===== 모터 PWM 방식 =====
// true : 저속 감쇠. PWM이 꺼진 사이 모터를 단락(브레이크)시켜요. 작은 출력에도 힘이 고르게 나와요.
// false: 고속 감쇠. 꺼진 사이 모터를 풀어 줘요(이전 버전). 작은 출력에서는 거의 힘이 안 나요.
const bool SLOW_DECAY = true;

// ===== 튜닝 값 (자동 튜닝 결과가 여기 덮어써짐) =====
struct Settings {
  uint16_t magic;
  float Kp, Ki, Kd, sp;   // 각도 루프: PWM/도, PWM/(도·초), PWM/(도/초), 도
  float Kv, Kvi, Kx;      // 속도 루프: 도/(회전/초), 도/회전   위치 루프: (회전/초)/회전
  float Ky, Kh;           // 회전 흔들림 잡기, 방향 잡기 (PWM/회전)
  float roll;             // 센서가 좌우로 기울어 붙은 각도 (도)
  int16_t minPwm, maxPwm;
  int8_t encL, encR;      // 엔코더 방향 (+1/-1)
  uint8_t encOk;          // 엔코더 방향을 확인했으면 1
};
const uint16_t MAGIC = 0xB420;
Settings S;

void defaults() {
  S.magic = MAGIC;
  S.Kp = MECANUM ? 35.0 : 50.0;
  S.Ki = S.Kp;
  S.Kd = S.Kp * 0.02;
  S.sp = 0.0;
  S.Kv = 2.5;
  S.Kvi = 0.6;
  S.Kx = 1.0;
  S.Ky = 0.0;
  S.Kh = 150.0;
  S.roll = 0.0;
  S.minPwm = 10;
  S.maxPwm = 255;
  S.encL = 1;
  S.encR = -1;
  S.encOk = 0;
}

// ===== 고정 상수 =====
const unsigned long LOOP_US = 4000;      // 각도 루프 250Hz
const uint8_t SPEED_EVERY = 4;           // 속도 루프: 4번에 한 번
const uint8_t POS_EVERY = 3;             // 위치 루프: 속도 루프 3번에 한 번
const float SPEED_DT = SPEED_EVERY * LOOP_US * 1e-6;

const float FALL_ANGLE = 25.0;           // 이보다 기울면 넘어진 것으로 보고 모터를 끔
const float START_ANGLE = 5.0;           // 이 안에서
const uint8_t START_TICKS = 50;          // 0.2초 동안 세워 두면 균형 시작
const float LEAN_MAX = 6.0;              // 속도 루프가 몸을 기울일 수 있는 최대 각도
const float BACK_SPEED_MAX = 0.5;        // 제자리로 돌아올 때 최고 속도 (회전/초, 약 0.1m/s)

const float TAU_RUN = 2.0;               // 상보필터 시정수(초). 달릴 때의 가속이 기울기로 잘못 보이지 않게 길게
const float LIFT_SPEED = 3.5;            // 바퀴가 이보다 빨리(회전/초) 계속 돌면 들린 것으로 봄 (조종 최고 속도는 1.8)
const float REARM_ANGLE = 10.0;          // 안전 정지 뒤에는 이만큼 기울였다 세워야 다시 시작
const float POS_LEASH = 1.5;             // 제자리에서 이만큼(바퀴 회전) 넘게 벗어나면 돌아갈 자리를 당겨 옴
const float TAU_TURN = 0.6;              // 제자리에서 도는 동안
const float TAU_REST = 0.3;              // 모터가 꺼져 있을 때는 짧게 (손으로 균형 각도를 찾기 쉽게)

const long BAUD = 9600;
const float COUNTS_PER_REV = 11.0 * 30.0 * 4.0;
const float D_FILTER = MECANUM ? 0.4 : 1.0;
const uint8_t MPU_DLPF = MECANUM ? 4 : 2;   // 2: 94Hz(지연 3ms), 4: 20Hz(지연 8ms)
const float DEAD_BAND = 4.0;             // 최소 출력 m을 이 폭에 걸쳐 부드럽게 더함

const float WHEEL_DIA_M = 0.065, TRACK_M = 0.200;   // 바퀴 지름, 두 바퀴 접지점 사이 거리
const float REV_PER_DEG = TRACK_M / WHEEL_DIA_M / 360.0;   // 몸체 1도 회전에 필요한 두 바퀴 회전 차이
const float DRIVE_SPEED_MAX = 1.8;       // 조종 최고 속도 (회전/초, 65mm 바퀴면 약 0.37m/s)
const float DRIVE_ACCEL = 1.5;           // 속도를 바꾸는 빠르기 (회전/초²)
const float TURN_RATE_MAX = 120.0;       // 회전 최고 빠르기 (도/초)
const float TURN_ACCEL = 240.0;          // 도/초²
const float TURN_FF = 0.35;              // 회전 앞먹임 (PWM / (도/초))
const int   TURN_PWM_MAX = 75;           // 방향 잡기·회전에 쓰는 최대 출력

const int PUSH_PWM = 100;                // 밀기 시험 세기
const uint8_t PUSH_TICKS = 25;           // 밀기 시험 길이 (0.1초)

const float TUNE_ABORT_ANGLE = 25.0;     // 자동 튜닝 중 이 각도를 넘으면 실이 잡은 것으로 보고 중단
const int   TUNE_MAXPWM = 220;           // 튜닝 중 최대 출력 제한
const float TUNE_KP0 = 40.0;             // 균형 각도를 찾는 동안 쓰는 p
const float TUNE_KP_MAX = 130.0;         // p를 이 값까지만 올려 봄
const float TUNE_SHAKE = 16.0;           // 몸체가 이보다 빠르게(도/초) 떨면 떨림으로 봄
const float KI_RATIO = 1.0, KD_RATIO = 0.02;   // i = p×1.0, d = p×0.02
const float TUNE_KV = 2.5, TUNE_KVI = 0.6, TUNE_KX = 1.0;

const uint8_t PCA_ADDR = 0x40, PCA_FIRST_CH = 4, MPU_ADDR = 0x68;
const float GYRO_LSB = 65.5, ACC_LSB = 8192.0;   // ±500도/초, ±4g

// ===== 직렬 출력 대기열 =====
// Serial.print는 64바이트 버퍼가 차면 다 나갈 때까지 멈춰요. 9600bps에서 한글 한 줄이면 0.1초 넘게 제어가 끊겨서
// 넘어지는 원인이 돼요. 그래서 메시지를 여기 쌓아 두고, 제어 주기마다 보낼 수 있는 만큼만 보내요.
bool motorsOn = false;
class TxQueue : public Print {
  char buf[420];
  uint16_t head = 0, count = 0;
public:
  void pump() {
    while (count && Serial.availableForWrite() > 0) {
      Serial.write(buf[head]);
      if (++head >= sizeof(buf)) head = 0;
      count--;
    }
  }
  uint16_t room() { return sizeof(buf) - count; }
  virtual size_t write(uint8_t c) {
    if (count >= sizeof(buf)) {
      if (motorsOn) return 0;                          // 균형을 잡는 중에는 글자를 버리더라도 기다리지 않음
      while (count >= sizeof(buf)) pump();
    }
    uint16_t at = head + count;
    if (at >= sizeof(buf)) at -= sizeof(buf);
    buf[at] = c;
    count++;
    return 1;
  }
  using Print::write;
};
TxQueue Out;

// ===== 내부 변수 =====
float gyroBiasY = 0, gyroBiasZ = 0;
bool gyroReady = false;
float rollSin = 0, rollCos = 1;
float angle = 0, gyroRate = 0, gyroD = 0, yawRate = 0;
bool angleSeeded = false;
bool driving = false;
uint8_t imuMiss = 0;
float angleInt = 0, speedInt = 0;        // 각도 루프 누적(PWM), 속도 루프 누적(도)
float vRef = 0, lean = 0;                // 위치 루프 출력(회전/초), 속도 루프 출력(도)
float output = 0;
bool fallen = true, enabled = true;
uint8_t uprightTicks = 0;
uint8_t speedPhase = 0, posPhase = 0;
unsigned long lastMicros = 0, lastPrint = 0;

volatile long encL = 0, encR = 0;
volatile uint8_t prevPD = 0;
long nowL = 0, nowR = 0;                 // 이번 주기의 엔코더 값 (방향 보정됨)
const uint8_t RING = 13;                 // 속도는 최근 13칸(약 0.21초) 동안 간 거리로 구함
long ring[RING]; uint8_t ringAt = 0;
float wheelSpeed = 0, pos = 0, posRef = 0;   // 회전/초, 회전 (바닥 기준: 몸체가 기운 만큼을 더함)

float headRef = 0, turnRate = 0, turnSpd = 0; long lastDiff = 0;
float driveCmd = 0, turnCmd = 0, driveSpd = 0;
unsigned long lastDriveMs = 0;

uint8_t pushTicks = 0; bool pushWatch = false; unsigned long pushMs = 0; float pushMax = 0; unsigned long pushBack = 0;
// 떨림 감시 (1초 창)
int8_t flipSide = 0; uint8_t flips = 0, rattleN = 0; float rateSum = 0, rateSq = 0; unsigned long lastRattle = 0;

char lineBuf[24];
uint8_t lineLen = 0;
bool needTilt = false;                   // 안전 정지 뒤, 한 번 기울였다 세울 때까지 기다리는 중

// 자동 튜닝 상태
enum Mode : uint8_t { RUN, T_DEAD, T_PLACE, T_SETTLE, T_SP, T_GAIN, T_VERIFY, T_FINAL };
Mode mode = RUN;
unsigned long phaseStart = 0;            // ms
uint16_t tick = 0;                       // 단계 안 제어 주기 카운트
float tKp = 0;
float angSum = 0; uint16_t nSum = 0;
float oscMean = 0, oscMin = 0, oscMax = 0, oscSq = 0; int8_t oscSide = 0; uint16_t oscCross = 0, oscN = 0;
uint8_t verifyTry = 0;
int deadF = 0, deadB = 0;
long encStartL = 0, encStartR = 0;

// ---------- 엔코더 ----------
const int8_t QDEC[16] = {0, 1, -1, 0, -1, 0, 0, 1, 1, 0, 0, -1, 0, -1, 1, 0};
ISR(PCINT2_vect) {
  uint8_t pd = PIND;
  uint8_t lp = (((prevPD >> 3) & 1) << 1) | ((prevPD >> 2) & 1);
  uint8_t ln = (((pd >> 3) & 1) << 1) | ((pd >> 2) & 1);
  uint8_t rp = (((prevPD >> 6) & 1) << 1) | ((prevPD >> 4) & 1);
  uint8_t rn = (((pd >> 6) & 1) << 1) | ((pd >> 4) & 1);
  encL += QDEC[(lp << 2) | ln];
  encR += QDEC[(rp << 2) | rn];
  prevPD = pd;
}
void initEncoders() {
  pinMode(2, INPUT_PULLUP); pinMode(3, INPUT_PULLUP);
  pinMode(4, INPUT_PULLUP); pinMode(6, INPUT_PULLUP);
  prevPD = PIND;
  PCMSK2 |= _BV(PCINT18) | _BV(PCINT19) | _BV(PCINT20) | _BV(PCINT22);
  PCICR |= _BV(PCIE2);
}
void readEncoders() {
  noInterrupts(); long l = encL, r = encR; interrupts();
  nowL = l * S.encL; nowR = r * S.encR;
}

// ---------- 모터 (PCA9685 → HR8833) ----------
bool pcaWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(PCA_ADDR); Wire.write(reg); Wire.write(val);
  return Wire.endTransmission() == 0;
}
bool initPCA() {
  if (!pcaWrite(0x00, 0x10)) return false;
  pcaWrite(0xFE, 3);          // 약 1.5kHz (이 칩의 최고)
  pcaWrite(0x01, 0x04);
  pcaWrite(0x00, 0x20);
  delay(2);
  pcaWrite(0x00, 0xA0);
  pcaWrite(0xFD, 0x10);
  return true;
}
// 한 채널을 4096칸 중 v칸 동안 켬
void putChannel(uint16_t v) {
  if (v == 0) { Wire.write(0); Wire.write(0); Wire.write(0); Wire.write(0x10); }
  else if (v >= 4096) { Wire.write(0); Wire.write(0x10); Wire.write(0); Wire.write(0); }
  else { Wire.write(0); Wire.write(0); Wire.write(v & 0xFF); Wire.write(v >> 8); }
}
// 모터 하나의 두 입력. pwm: -255~255
void putMotor(float pwm) {
  uint16_t v = constrain((long)(fabs(pwm) * 16.06), 0L, 4096L);
  uint16_t onSide, offSide;
  if (SLOW_DECAY) { onSide = 4096; offSide = 4096 - v; }   // 한쪽은 계속 켜고, 반대쪽이 꺼진 동안만 힘이 나옴
  else { onSide = v; offSide = 0; }
  putChannel(pwm >= 0 ? onSide : offSide);
  putChannel(pwm >= 0 ? offSide : onSide);
}
int curMaxPwm() { return (mode == RUN) ? S.maxPwm : min((int)S.maxPwm, TUNE_MAXPWM); }
void setMotors(float left, float right) {
  int mx = curMaxPwm();
  motorsOn = true;
  Wire.beginTransmission(PCA_ADDR);
  Wire.write(0x06 + 4 * PCA_FIRST_CH);
  putMotor(constrain(right, -mx, mx) * RIGHT_DIR);
  putMotor(constrain(left, -mx, mx) * LEFT_DIR);
  Wire.endTransmission();
}
// 네 입력을 모두 꺼서 바퀴를 풀어 줌. 모터 칩은 마지막 명령을 계속 유지하므로, 전달되지 않았으면 켜진 것으로 두고 다음 주기에 다시 보냄
void motorsOff() {
  Wire.beginTransmission(PCA_ADDR);
  Wire.write(0x06 + 4 * PCA_FIRST_CH);
  for (uint8_t i = 0; i < 4; i++) putChannel(0);
  motorsOn = Wire.endTransmission() != 0;
}
float withDeadzone(float out) { return out + S.minPwm * constrain(out / DEAD_BAND, -1.0, 1.0); }
// 균형이 먼저. 회전은 균형에 쓰고 남은 출력 안에서만 해요
void drive(float out, float turn) {
  float room = max(0.0, curMaxPwm() - S.minPwm - fabs(out));
  turn = constrain(turn, -room, room);
  setMotors(withDeadzone(out + turn), withDeadzone(out - turn));
}

// ---------- MPU6050 ----------
void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR); Wire.write(reg); Wire.write(val); Wire.endTransmission();
}
void initMPU() {
  mpuWrite(0x6B, 0x01);                // 깨우기, 자이로 클록 사용
  mpuWrite(0x1A, MPU_DLPF);
  mpuWrite(0x1B, 0x08);                // ±500도/초
  mpuWrite(0x1C, 0x08);                // ±4g
}
float accAngle = 0, rawGy = 0, rawGz = 0;
bool readMPU() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU_ADDR, (uint8_t)14) != 14) return false;
  int16_t raw[7];
  for (uint8_t i = 0; i < 7; i++) { uint8_t hi = Wire.read(); uint8_t lo = Wire.read(); raw[i] = (int16_t)((hi << 8) | lo); }
  // 전원이 잠깐 끊겼다 돌아온 센서는 잠든 채 0만 보내요. 0은 "똑바로 섬"으로 보이므로 읽기 실패로 처리
  if (raw[0] == 0 && raw[1] == 0 && raw[2] == 0) return false;
  accAngle = atan2(-(float)raw[0], (float)raw[2]) * RAD_TO_DEG * ANGLE_SIGN;
  rawGy = raw[5] / GYRO_LSB; rawGz = raw[6] / GYRO_LSB;
  return true;
}
void setRoll() { rollSin = sin(S.roll * DEG_TO_RAD); rollCos = cos(S.roll * DEG_TO_RAD); }

// 자이로 영점: 모터가 꺼져 있고 1초 동안 가만히 있었을 때만 새로 잡음 (들고 흔들 때 잘못 잡히지 않게)
void learnBias() {
  static float sumY = 0, sumZ = 0, blkY = 0, blkZ = 0, loY = 1e9, hiY = -1e9, loZ = 1e9, hiZ = -1e9;
  static uint8_t n = 0;
  bool restart = motorsOn;
  if (!restart) {
    blkY += rawGy; blkZ += rawGz;
    if (++n % 10 == 0) {
      sumY += blkY; sumZ += blkZ;
      loY = min(loY, blkY); hiY = max(hiY, blkY); loZ = min(loZ, blkZ); hiZ = max(hiZ, blkZ);
      blkY = blkZ = 0;
    }
    if (n < 250) return;
    if (hiY - loY < 10.0 && hiZ - loZ < 10.0) {        // 10개 묶음 평균끼리 1도/초 안
      gyroBiasY = sumY / 250; gyroBiasZ = sumZ / 250;
      if (!gyroReady) { gyroReady = true; Out.println(S.encOk ? F("준비됐어요. 로봇을 똑바로 세우면 균형을 잡아요.")
                                                                   : F("준비됐어요. 처음 한 번은 바퀴를 띄운 채 t(바퀴 시험)나 a(자동 튜닝)를 보내야 움직여요.")); }
    }
  }
  sumY = sumZ = blkY = blkZ = 0; loY = loZ = 1e9; hiY = hiZ = -1e9; n = 0;
}

void updateAttitude(float dt) {
  float gy = rawGy - gyroBiasY, gz = rawGz - gyroBiasZ;
  // 센서가 좌우로 기울어 붙으면 제자리 회전이 앞뒤 기울기로 조금 섞여 보임 → 그만큼 되돌림
  gyroRate = (gy * rollCos - gz * rollSin) * ANGLE_SIGN;
  yawRate += ((gz * rollCos + gy * rollSin) - yawRate) * 0.3;
  gyroD += (gyroRate - gyroD) * D_FILTER;
  if (!angleSeeded) { angle = accAngle; angleSeeded = true; return; }
  angle += gyroRate * dt;
  // 제자리에서 돌 때는 조금 짧게 (센서가 좌우로 기울어 붙었을 때 회전이 기울기로 새는 오차를 줄임)
  float tau = !motorsOn ? TAU_REST : (fabs(yawRate) > 30 && !driving) ? TAU_TURN : TAU_RUN;
  angle += (accAngle - angle) * dt / (tau + dt);
  watchRoll(dt);
}

// 센서가 좌우로 기울어 붙은 각도(l) 추정. 한 바퀴 넘게 도는 동안 자이로가 "기울었다"고 센 양이
// 실제 기울기 변화보다 크면, 그 차이가 회전에서 새어 든 몫. 값은 바꾸지 않고 알려 주기만 해요
void watchRoll(float dt) {
  static float sumG = 0, sumY = 0, a0 = 0;
  if (!motorsOn || fabs(yawRate) < 30) { if (!motorsOn) sumG = sumY = 0; return; }
  if (sumY == 0) a0 = angle;
  sumG += gyroRate * dt; sumY += yawRate * dt;
  if (fabs(sumY) < 400) return;
  float l = S.roll + (sumG - (angle - a0)) / sumY * RAD_TO_DEG * ANGLE_SIGN;
  sumG = sumY = 0;
  if (fabs(l - S.roll) < 0.8) return;
  Out.print(F("[센서 기울기] 센서가 좌우로 기울어 붙은 것 같아요. l을 ")); Out.print(l, 1);
  Out.println(F("(으)로 바꾸고 저장해 보세요."));
}

// ---------- 저장 ----------
// EEPROM은 1바이트 쓰는 데 3.4ms가 걸려요. 균형을 잡는 중에도 저장할 수 있게 제어 주기마다 1바이트씩 써요.
// 첫 바이트(표식)를 먼저 지우고 맨 나중에 다시 써서, 저장 중에 전원이 꺼지면 반쯤 섞인 값 대신 기본값으로 시작해요.
Settings saveBuf; uint8_t saveAt = 255;
void saveSettings() { S.magic = MAGIC; saveBuf = S; saveAt = 0; }
void saveStep() {
  if (saveAt > sizeof(Settings)) return;
  if (!eeprom_is_ready()) return;
  uint8_t *b = (uint8_t *)&saveBuf;
  if (saveAt == 0) EEPROM.update(0, (uint8_t)~b[0]);
  else if (saveAt < sizeof(Settings)) EEPROM.update(saveAt, b[saveAt]);
  else EEPROM.update(0, b[0]);
  saveAt++;
}
void loadSettings() {
  while (saveAt <= sizeof(Settings)) saveStep();
  EEPROM.get(0, S);
  if (S.magic != MAGIC) defaults();
  setRoll();
}

// ---------- 출력 ----------
void printValues() {
  Out.print(F("Kp=")); Out.print(S.Kp, 2);
  Out.print(F(" Ki=")); Out.print(S.Ki, 2);
  Out.print(F(" Kd=")); Out.print(S.Kd, 3);
  Out.print(F(" s=")); Out.print(S.sp, 2);
  Out.print(F(" m=")); Out.print(S.minPwm);
  Out.print(F(" x=")); Out.print(S.maxPwm);
  Out.print(F(" v=")); Out.print(S.Kv, 2);
  Out.print(F(" k=")); Out.print(S.Kx, 2);
  Out.print(F(" y=")); Out.print(S.Ky, 2);
  Out.print(F(" h=")); Out.print(S.Kh, 0);
  Out.print(F(" u=")); Out.print(S.Kvi, 2);
  Out.print(F(" l=")); Out.print(S.roll, 1);
  Out.println(enabled ? F(" ON") : F(" OFF"));
}
void printHelp() {
  Out.println(F("a 자동튜닝  q 중단  b 밀기 시험  w 저장  r 기본값  g 모터 켜기/끄기  t 시험  ? 현재값"));
  Out.println(F("p i d s m x v u k h y l : 값 직접 바꾸기 (예: p40 s-1.5)"));
}

// ---------- 제어 ----------
void updateWheels() {
  readEncoders();
  pos = (nowL + nowR) * 0.5 / COUNTS_PER_REV + (angle - S.sp) / 360.0;
  long diff = nowL - nowR;
  turnSpd += ((diff - lastDiff) * (1e6 / LOOP_US) / COUNTS_PER_REV - turnSpd) * 0.2;
  lastDiff = diff;
}
void resetControl() {
  angleInt = 0; speedInt = 0; vRef = 0; lean = 0; speedPhase = posPhase = 0;
  gyroD = gyroRate; driveSpd = 0; turnRate = 0; turnSpd = 0; driving = false;
  posRef = pos; headRef = nowL - nowR; lastDiff = nowL - nowR;
  long sum = nowL + nowR;
  for (uint8_t i = 0; i < RING; i++) ring[i] = sum;
  wheelSpeed = 0;
  pushTicks = 0; pushWatch = false;
  flips = 0; rattleN = 0; rateSum = rateSq = 0;
}

// 바퀴 속도: 엔코더는 "몸체에 대해" 바퀴가 돈 양을 재요. 몸체가 앞으로 기우는 동안에는 바퀴가 가만히 있어도
// 거꾸로 세므로, 몸체가 도는 속도를 더해야 바닥 위에서의 진짜 속도가 돼요.
void updateSpeed() {
  long sum = nowL + nowR;
  long old = ring[ringAt];                 // 가장 오래된 값 (RING칸 전)
  ring[ringAt] = sum;
  if (++ringAt >= RING) ringAt = 0;
  wheelSpeed = (sum - old) * 0.5 / COUNTS_PER_REV / (RING * SPEED_DT) + gyroRate / 360.0;
}

// 바깥 두 루프. 결과는 lean(도)
void outerLoops(float Kv, float Kvi, float Kx) {
  if (++speedPhase < SPEED_EVERY) return;
  speedPhase = 0;
  updateSpeed();
  // 들고 옮기거나 크게 밀렸을 때 먼 옛 자리로 달려가지 않게, 돌아갈 자리는 1.5바퀴(약 30cm) 안으로 당김
  if (mode == RUN && !driving) posRef = constrain(posRef, pos - POS_LEASH, pos + POS_LEASH);
  if (driving) vRef = driveSpd;
  else if (posPhase == 0) vRef = constrain(Kx * (posRef - pos), -BACK_SPEED_MAX, BACK_SPEED_MAX);
  if (++posPhase >= POS_EVERY) posPhase = 0;

  float e = vRef - wheelSpeed;
  // 참고한 저장소는 밀려나는 동안 누적을 멈추지만, 그러면 s가 2~3° 틀렸을 때 보정이 안 돼 계속 굴러가요.
  // 이 로봇은 바닥마다 s가 달라지는 게 문제라서 멈추지 않고, 대신 누적을 ±LEAN_MAX로 묶어요.
  if (Kvi <= 0) speedInt = 0;
  else speedInt = constrain(speedInt + Kvi * e * SPEED_DT, -LEAN_MAX, LEAN_MAX);
  lean = constrain(Kv * e + speedInt, -LEAN_MAX, LEAN_MAX);
}
float angleLoop(float Kp, float Ki, float Kd, float dt) {
  int mx = curMaxPwm();
  float err = angle - (S.sp + lean);
  if (Ki <= 0) angleInt = 0;
  else angleInt = constrain(angleInt + Ki * err * dt, -mx, mx);
  return constrain(Kp * err + angleInt + Kd * gyroD, -mx, mx);
}
// 방향 잡기: 두 바퀴가 돈 양의 차이를 목표(headRef)에 맞춤. 회전 조종은 목표를 일정한 빠르기로 옮김. + 는 오른쪽
float headTurn(float dt) {
  float ff = turnRate * TURN_FF + S.Ky * yawRate * YAW_SIGN;
  float diff = nowL - nowR;
  if (!S.encOk || S.Kh <= 0) { headRef = diff; return constrain(ff, -TURN_PWM_MAX, TURN_PWM_MAX); }
  float rateRev = turnRate * REV_PER_DEG * 2;               // 목표 회전 차이 빠르기 (회전/초)
  headRef += rateRev * COUNTS_PER_REV * dt;
  float e = (diff - headRef) / COUNTS_PER_REV;
  if (e > 0.5) { headRef = diff - 0.5 * COUNTS_PER_REV; e = 0.5; }       // 손으로 돌려 놓아도 많이 되감지 않게
  if (e < -0.5) { headRef = diff + 0.5 * COUNTS_PER_REV; e = -0.5; }
  return constrain(ff - S.Kh * (e + 0.15 * (turnSpd - rateRev)), -TURN_PWM_MAX, TURN_PWM_MAX);
}
float ramp(float now, float target, float stepMax) { return now + constrain(target - now, -stepMax, stepMax); }

// 기어 떨림 감시: 1초 동안 출력 부호가 20번 넘게 바뀌고 몸체도 떨리면 알려 줌 (값은 바꾸지 않음)
void watchRattle() {
  if (output > 5 && flipSide <= 0) { if (flipSide) flips++; flipSide = 1; }
  if (output < -5 && flipSide >= 0) { if (flipSide) flips++; flipSide = -1; }
  rateSum += gyroRate; rateSq += gyroRate * gyroRate;
  if (++rattleN < 250) return;
  float m = rateSum / rattleN, sd = sqrt(max(0.0, rateSq / rattleN - m * m));
  if (flips >= 20 && sd > 12 && millis() - lastRattle > 10000) {
    lastRattle = millis();
    Out.println(F("[떨림] 제자리에서 빠르게 떨고 있어요. d와 p를 10%쯤 낮춰 보세요."));
  }
  flips = 0; rattleN = 0; rateSum = rateSq = 0;
}
void watchPush() {
  if (!pushWatch) return;
  float e = fabs(angle - S.sp - speedInt);
  unsigned long el = millis() - pushMs;
  if (e > pushMax) pushMax = e;
  if (e > 1.0) pushBack = el;
  if (el < 2500) return;
  pushWatch = false;
  Out.print(F("밀기 시험: 최대 기울기 ")); Out.print(pushMax, 1);
  Out.print(F("도, 회복 ")); Out.print(pushBack / 1000.0, 2); Out.println(F("초"));
}

// ---------- 모터·엔코더 시험 ----------
void waitMs(unsigned long ms) { unsigned long t0 = millis(); while (millis() - t0 < ms) Out.pump(); }
// 시험 중에 무엇이든 보내면 바로 멈춤 (명령 끝의 줄바꿈은 무시)
bool testStopped = false;
void testWait(unsigned long ms) {
  unsigned long t0 = millis();
  while (!testStopped && millis() - t0 < ms) {
    Out.pump();
    if (Serial.available() && Serial.read() > ' ') testStopped = true;
  }
}
long testWheel(bool left) {
  if (testStopped) return 0;
  readEncoders(); long a = left ? nowL : nowR;
  setMotors(left ? 90 : 0, left ? 0 : 90); testWait(1000);
  motorsOff(); testWait(300);
  readEncoders(); return (left ? nowL : nowR) - a;
}
void motorTest() {
  bool was = enabled; enabled = false; testStopped = false;
  motorsOff();
  Out.println(F("시험: 바퀴를 띄우세요. 왼쪽 → 오른쪽 순서로 1초씩 앞으로 돌립니다. 아무 키나 보내면 멈춰요."));
  testWait(1500);
  long cl = testWheel(true);
  if (!testStopped) { Out.print(F("왼쪽 엔코더: ")); Out.println(cl); }
  long cr = testWheel(false);
  if (testStopped) {
    waitMs(50); while (Serial.available()) Serial.read();
    Out.println(F("시험을 멈추고 모터를 껐어요. 다시 켤 때는 g를 보내세요."));
    fallen = true; angleSeeded = false; lastMicros = micros();
    return;
  }
  Out.print(F("오른쪽 엔코더: ")); Out.println(cr);
  if (labs(cl) > 50 && labs(cr) > 50) {
    // - 로 센 쪽은 엔코더 방향을 뒤집어 저장 (속도·위치·방향 잡기가 거꾸로 걸리지 않게)
    if (cl < 0) S.encL = -S.encL;
    if (cr < 0) S.encR = -S.encR;
    S.encOk = 1;
    Settings now = S;                          // 시험 삼아 바꿔 둔 값까지 저장되지 않게, 저장된 값에서 엔코더 방향만 고침
    loadSettings();
    S.encL = now.encL; S.encR = now.encR; S.encOk = 1; saveSettings();
    S = now; setRoll();
    if (cl < 0 || cr < 0) Out.println(F("- 로 센 엔코더 방향을 뒤집어 저장했어요."));
    long hi = max(labs(cl), labs(cr)), lo = min(labs(cl), labs(cr));
    if (lo < hi * 0.8) Out.println(F("두 모터가 돈 양이 20% 넘게 달라요. 덜 돈 쪽 바퀴·어댑터가 헐겁거나 걸리는지 확인하세요."));
  } else Out.println(F("거의 안 돈 바퀴가 있어요. 모터 배선과 엔코더 선을 확인하세요."));
  Out.println(F("두 바퀴가 모두 앞으로 돌았으면 정상이에요. 한쪽이 뒤로 돌면 코드의 LEFT_DIR/RIGHT_DIR를 바꾸세요."));
  enabled = was; fallen = true; uprightTicks = 0; needTilt = true;
  if (S.encOk) Out.println(enabled ? F("이제 바닥에서 한 번 기울였다가 똑바로 세우면 균형을 잡아요.") : F("모터가 꺼져 있어요. 바닥에 세우고 g로 켜세요."));
  angleSeeded = false; lastMicros = micros();
}

// ---------- 자동 튜닝 ----------
void startPhase(uint8_t m) { mode = (Mode)m; phaseStart = millis(); tick = 0; angSum = 0; nSum = 0; }
void oscReset() { oscMin = oscMax = oscSq = 0; oscCross = 0; oscSide = 0; oscN = 0; }
void oscUpdate() {
  oscMean += (angle - oscMean) * 0.008;           // 약 0.5초 평균
  float e = angle - oscMean;
  if (e < oscMin) oscMin = e;
  if (e > oscMax) oscMax = e;
  if (gyroRate > 6 && oscSide != 1) { if (oscSide) oscCross++; oscSide = 1; }
  if (gyroRate < -6 && oscSide != -1) { if (oscSide) oscCross++; oscSide = -1; }
  oscSq += gyroRate * gyroRate; oscN++;
}
float oscAmp() { return (oscMax - oscMin) * 0.5; }
float oscRate() { return oscN ? sqrt(oscSq / oscN) : 0; }      // 몸체가 떠는 빠르기 (도/초)
bool shaking() { return oscRate() > TUNE_SHAKE || oscAmp() > 2.0; }
// s를 새로 정하면서, 속도 루프 누적이 메우고 있던 몫을 s로 옮김 (로봇이 움찔하지 않게)
void moveSetpoint(float a) { speedInt += S.sp - a; S.sp = a; }
void balanceWith(float Kp, float dt) {
  outerLoops(TUNE_KV, TUNE_KVI, TUNE_KX);
  output = angleLoop(Kp, Kp * KI_RATIO, Kp * KD_RATIO, dt);
  drive(output, headTurn(dt));
}

void autotuneAbort(const __FlashStringHelper *why) {
  motorsOff();
  mode = RUN; enabled = false; fallen = true; output = 0;
  int8_t eL = S.encL, eR = S.encR; uint8_t eOk = S.encOk;
  loadSettings();   // 저장해 둔 값으로 되돌림
  if (S.encL != eL || S.encR != eR || S.encOk != eOk) { S.encL = eL; S.encR = eR; S.encOk = eOk; saveSettings(); }   // 확인한 엔코더 방향은 남김
  Out.print(F("[자동 튜닝 중단] ")); Out.println(why);
  Out.println(F("모터를 껐어요. 로봇을 다시 세우고 g로 켜거나 a로 다시 시작하세요."));
  printValues();
}
void autotuneStart() {
  Out.println(F("[자동 튜닝] 약 40초 걸려요. 아무 키나 보내면 중단."));
  if (!gyroReady) { autotuneAbort(F("자이로 보정이 아직이에요. 로봇을 바닥에 1초쯤 가만히 둔 뒤 다시 시작하세요.")); return; }
  Out.println(F("[1/5] 최소 출력 찾는 중... 실로 들어서 바퀴를 바닥에서 띄워 두세요."));
  enabled = true; fallen = true;
  driveCmd = turnCmd = 0;
  setMotors(0, 0);                                // 돌고 있던 바퀴에 브레이크를 걸고, 완전히 멈춘 뒤에 재기 시작
  long last = 0;
  for (uint8_t i = 0; i < 15; i++) {
    waitMs(200); readEncoders();
    if (i > 0 && labs(nowL + nowR - last) < 3) break;
    last = nowL + nowR;
  }
  motorsOff();
  resetControl();
  encStartL = nowL; encStartR = nowR;
  deadF = deadB = 0;
  startPhase(T_DEAD);
}

// 1단계: 앞으로, 뒤로 출력을 천천히 올리며 바퀴가 처음 움직이는 출력을 찾음
void tuneDead() {
  bool fwd = (deadF == 0);
  int pwm = min(150, (int)(tick / 3));
  long sl = nowL - encStartL, sr = nowR - encStartR;
  bool okL = labs(sl) > 8, okR = labs(sr) > 8;
  if (!(okL && okR) && pwm < 150) { setMotors(fwd ? pwm : -pwm, fwd ? pwm : -pwm); return; }
  motorsOff();
  if (fwd) {
    // 앞으로 돌렸는데 엔코더가 - 로 세면 방향을 뒤집음 (틀리면 속도·위치 제어가 거꾸로 걸려 한쪽으로 달려감)
    bool flipL = okL && sl < 0, flipR = okR && sr < 0;
    if (okL && okR) {                             // 둘 다 돌았을 때만 고침 (배터리가 꺼져 있었다고 확인해 둔 방향을 지우지 않게)
      if (flipL) S.encL = -S.encL;
      if (flipR) S.encR = -S.encR;
      S.encOk = 1;
    }
    Out.print(F("  엔코더 방향: 왼쪽 ")); Out.print(okL ? (flipL ? F("뒤집음") : F("정상")) : F("안 움직임"));
    Out.print(F(", 오른쪽 ")); Out.println(okR ? (flipR ? F("뒤집음") : F("정상")) : F("안 움직임"));
    deadF = max(pwm, 1); waitMs(400); readEncoders();
    encStartL = nowL; encStartR = nowR; tick = 0;
    return;
  }
  deadB = pwm;
  if (deadF >= 150 || deadB >= 150) {
    autotuneAbort(F("바퀴가 안 움직였어요. 배터리 전원과 모터·엔코더 선을 확인하세요."));
    return;
  }
  // 공중에서 잰 값은 바퀴가 이미 돌기 시작한 뒤라 조금 큼 → 절반만 적용
  S.minPwm = constrain((int)((deadF + deadB) * 0.5 * 0.5), 3, 100);
  Out.print(F("  최소 출력 m = ")); Out.println(S.minPwm);
  Out.println(F("[2/5] 이제 바닥에 똑바로 세워 주세요. 실은 느슨하게! 바로 서면 자동으로 시작해요."));
  startPhase(T_PLACE);
}

void autotuneStep(float dt) {
  unsigned long el = millis() - phaseStart;
  tick++;
  if (mode > T_PLACE) {
    if (fabs(angle - S.sp) > TUNE_ABORT_ANGLE) {
      autotuneAbort(F("크게 기울었어요. 처음 세울 때 손에 힘이 안 느껴지는 균형점에 맞춰 보세요."));
      return;
    }
    if (fabs(pos - posRef) > 4.0) {
      autotuneAbort(pos > posRef ? F("앞(+)으로 4바퀴 넘게 굴러갔어요. 실이 당기지 않는지 보고, 조금 뒤로 기울여 세워 보세요.")
                                 : F("뒤(-)로 4바퀴 넘게 굴러갔어요. 실이 당기지 않는지 보고, 조금 앞으로 기울여 세워 보세요."));
      return;
    }
  }

  switch (mode) {
    case T_DEAD: tuneDead(); return;
    case T_PLACE:
      if (motorsOn) motorsOff();                  // 끄기가 전달되지 않았으면 다시 보냄
      // 내려놓을 시간 3초를 준 뒤, 0.5초 동안 가만히 서 있으면 그 각도를 첫 s로 삼아 균형 시작
      if (el < 3000 || fabs(angle) > 15.0 || fabs(gyroRate) > 15) { tick = 0; return; }
      if (tick < 125) return;
      S.sp = angle;
      updateWheels(); resetControl();
      Out.println(F("  균형 각도 찾는 중... (로봇이 제자리에서 버티게 둬요)"));
      startPhase(T_SETTLE);
      return;
    case T_SETTLE:   // 3초 동안 서서 안정시킨 뒤 측정
    case T_SP:
      balanceWith(TUNE_KP0, dt);
      if (mode == T_SETTLE) { if (el > 3000) startPhase(T_SP); return; }
      angSum += angle; nSum++;
      if (el > 4000) {
        moveSetpoint(angSum / nSum);              // 제자리에서 버틸 때의 평균 각도 = 균형 각도
        Out.print(F("  균형 각도 s = ")); Out.println(S.sp, 2);
        Out.println(F("[3/5] p 게인 찾는 중... (조금씩 떨리기 시작하면 정상이에요)"));
        tKp = 20; oscMean = angle; oscReset(); startPhase(T_GAIN);
      }
      return;
    case T_GAIN:
      balanceWith(tKp, dt);
      oscUpdate();
      if (el < 400) oscReset();                   // 값이 바뀐 직후 0.4초는 버림
      if (el <= 1200) return;
      Out.print(F("  p=")); Out.print(tKp, 1); Out.print(F(" 진폭=")); Out.print(oscAmp(), 2);
      Out.print(F(" 교차=")); Out.print(oscCross); Out.print(F(" 떨림=")); Out.println(oscRate(), 0);
      if (shaking() || tKp >= TUNE_KP_MAX) {
        float period = oscCross >= 2 ? 1.6 / oscCross : 0;
        S.Kp = constrain(0.4 * tKp, 12.0, 60.0);  // 떨리기 시작한 값의 0.4배
        Out.print(F("  떨림 시작 p=")); Out.print(tKp, 1); Out.print(F(" 주기=")); Out.print(period, 2);
        Out.print(F("초 → p=")); Out.print(S.Kp, 1); Out.print(F(" d=")); Out.println(S.Kp * KD_RATIO, 3);
        if (tKp >= TUNE_KP_MAX) Out.println(F("  (끝까지 안 떨려서 가장 큰 값의 0.4배를 써요)"));
        Out.println(F("[4/5] 확인 중..."));
        verifyTry = 0; oscReset(); startPhase(T_VERIFY);
      } else { tKp = min(tKp * 1.2, TUNE_KP_MAX); phaseStart = millis(); }
      return;
    case T_VERIFY:
      balanceWith(S.Kp, dt);
      oscUpdate();
      if (el < 1000) { oscReset(); return; }
      if (el <= 3000) return;
      Out.print(F("  흔들림 진폭=")); Out.print(oscAmp(), 2); Out.print(F(" 떨림=")); Out.println(oscRate(), 0);
      if (shaking() && verifyTry < 3) {
        S.Kp *= 0.8; verifyTry++;
        Out.print(F("  아직 떨려서 p=")); Out.print(S.Kp, 1); Out.print(F(" d=")); Out.println(S.Kp * KD_RATIO, 3);
        startPhase(T_VERIFY);
      } else {
        Out.println(F("[5/5] 새 게인으로 균형 각도 다시 확인 중..."));
        startPhase(T_FINAL);
      }
      return;
    case T_FINAL:
      balanceWith(S.Kp, dt);
      if (el > 1000) { angSum += angle; nSum++; }
      if (el > 4000) {
        moveSetpoint(angSum / nSum);
        S.Ki = S.Kp * KI_RATIO; S.Kd = S.Kp * KD_RATIO;
        S.Kv = TUNE_KV; S.Kvi = TUNE_KVI; S.Kx = TUNE_KX;
        saveSettings();
        mode = RUN; fallen = false; uprightTicks = 0; rattleN = 0; flips = 0; rateSum = rateSq = 0;
        Out.println(F("[자동 튜닝 끝] 저장했어요. 이제 실을 천천히 놓아도 돼요."));
        printValues();
      }
      return;
    default: return;
  }
}

// ---------- 명령 ----------
void handleCommand(char *line) {
  char c = tolower(line[0]);
  float v = atof(line + 1);
  if (isnan(v) || isinf(v)) return;
  if (c == 'j') {   // 조종: 튜닝 중이면 무시 (튜닝을 멈추지 않음)
    if (mode != RUN) return;
    char *comma = strchr(line, ',');
    driveCmd = constrain(v, -100, 100);
    float turn = comma ? atof(comma + 1) : 0;
    turnCmd = isnan(turn) ? 0 : constrain(turn, -100, 100);
    lastDriveMs = millis();
    return;
  }
  if (mode != RUN) { autotuneAbort(F("명령을 받아서 멈췄어요.")); return; }
  switch (c) {
    case 'a': autotuneStart(); return;
    case 'q': return;
    case 'p': S.Kp = constrain(v, 0, 150); break;
    case 'i': S.Ki = constrain(v, 0, 300); angleInt = 0; break;
    case 'd': S.Kd = constrain(v, 0, 5); break;
    case 's': S.sp = constrain(v, -20, 20); break;
    case 'm': S.minPwm = constrain((int)v, 0, 150); break;
    case 'x': S.maxPwm = constrain((int)v, 0, 255); break;
    case 'v': S.Kv = constrain(v, 0, 10); break;
    case 'u': S.Kvi = constrain(v, 0, 5); speedInt = 0; break;
    case 'k': S.Kx = constrain(v, 0, 10); break;
    case 'y': S.Ky = constrain(v, -5, 5); break;
    case 'h': S.Kh = constrain(v, 0, 600); headRef = nowL - nowR; break;
    case 'l': S.roll = constrain(v, -10, 10); setRoll(); break;
    case 'w': saveSettings(); Out.println(F("저장했어요.")); break;
    case 'r': { int8_t eL = S.encL, eR = S.encR; uint8_t ok = S.encOk;    // 확인해 둔 엔코더 방향은 남김
                defaults(); S.encL = eL; S.encR = eR; S.encOk = ok; setRoll(); saveSettings();
                Out.println(F("기본값으로 되돌렸어요.")); break; }
    case 'g': enabled = !enabled; fallen = true; uprightTicks = 0; needTilt = false; break;
    case 'b':
      if (!motorsOn) { Out.println(F("균형을 잡고 있을 때 b를 보내세요.")); return; }
      pushTicks = PUSH_TICKS; pushWatch = true; pushMs = millis(); pushMax = 0; pushBack = 0;
      return;
    case 't':
      if (motorsOn && !fallen) { Out.println(F("균형을 잡고 있어요. g로 끄고 바퀴를 띄운 뒤 t를 보내세요.")); return; }
      motorTest(); return;
    case '?': break;
    default: printHelp(); return;
  }
  printValues();
}
void readSerial() {
  while (Serial.available()) {
    char ch = Serial.read();
    if (ch == '\n' || ch == '\r') {
      if (lineLen > 0) { lineBuf[lineLen] = 0; lineLen = 0; handleCommand(lineBuf); }
    } else if (lineLen < sizeof(lineBuf) - 1) lineBuf[lineLen++] = ch;
  }
}

// ---------- 메인 ----------
void stopForever(const __FlashStringHelper *why) { Out.println(why); while (true) Out.pump(); }

void setup() {
  Serial.begin(BAUD);
  Wire.begin();
  Wire.setClock(400000);
#ifdef WIRE_HAS_TIMEOUT
  Wire.setWireTimeout(3000, true);     // 선이 흔들려 I2C가 멈춰도 프로그램까지 멈추지 않게
#endif
  loadSettings();
  if (!initPCA()) stopForever(F("PCA9685(모터 칩)를 찾을 수 없어요."));
  motorsOff();
  initEncoders();
  initMPU();
  delay(100);
  if (!readMPU()) stopForever(F("MPU6050을 찾을 수 없어요."));
  printHelp();
  printValues();
  Out.println(F("자이로 보정 중... 로봇을 1초쯤 가만히 두세요."));
  lastMicros = micros();
}

// IMU를 못 읽었을 때: 한두 번은 직전 값으로 버티고, 계속되면 모터를 끄고 0.1초마다 센서를 다시 깨워 봄
void imuLost() {
  if (++imuMiss > 200) imuMiss = 100;
  if (imuMiss <= 2) return;
  bool was = motorsOn, tuning = false;
  if (was || imuMiss == 3) motorsOff();
  if (imuMiss % 25 == 3) initMPU();
  if (mode != RUN) { mode = RUN; enabled = false; loadSettings(); Out.print(F("[자동 튜닝 중단] ")); was = tuning = true; }
  if (was && imuMiss == 3) Out.println(F("MPU6050 신호가 끊겨 모터를 껐어요. 센서 선 4개를 확인하세요."));
  if (tuning) printValues();
  if (imuMiss >= 25) needTilt = true;      // 0.1초 넘게 끊겼으면 기울였다 세워야 다시 시작
  fallen = true; uprightTicks = 0; angleSeeded = false; output = 0;
}

// 안전 정지: 모터를 끄고, 한 번 기울였다 다시 세울 때까지 기다림
void safeStop(const __FlashStringHelper *why) {
  motorsOff(); output = 0; fallen = true; needTilt = true;
  Out.print(why); Out.println(F(" 모터를 껐어요. 바닥에서 10도 넘게 기울였다가 똑바로 세우면 다시 시작해요."));
}
uint8_t spinTicks = 0, stallTicks = 0;
bool wheelFault() {
  float o = fabs(output), v = fabs(wheelSpeed), mx = S.maxPwm;
  // 0.5초 넘게 전속력에 가깝게 돌면 바닥에서 들린 것 (x를 낮추면 전속력도 낮아지므로 출력이 끝까지 찬 경우도 봄)
  bool spin = v > LIFT_SPEED || (o >= mx * 0.9 && fabs(wheelSpeed - vRef) > mx / 255.0 * 3.0);
  // 0.5초 넘게 세게 밀어도 안 돌면 배터리 스위치가 꺼졌거나 바퀴가 막힌 것
  bool stall = o > mx * 0.6 && v < 0.05;
  spinTicks = spin ? spinTicks + 1 : 0;
  stallTicks = stall ? stallTicks + 1 : 0;
  if (spinTicks > 125) { safeStop(F("바퀴가 헛돌아서")); return true; }
  if (stallTicks > 125) { safeStop(F("바퀴가 안 돌아서(배터리 스위치·모터 선·막힘 확인)")); return true; }
  return false;
}

void runStep(float dt) {
  float tilt = angle - S.sp;
  if (!fallen && fabs(tilt) > FALL_ANGLE) fallen = true;
  if (!enabled || fallen) {
    static uint8_t offTicks = 0;
    if (motorsOn || ++offTicks >= 25) { offTicks = 0; motorsOff(); }   // 꺼져 있는 동안에도 0.1초마다 끄기를 다시 보냄
    output = 0; driveSpd = 0;
    if (fabs(tilt) > REARM_ANGLE && angleSeeded) needTilt = false;
    // 0.2초 동안 똑바로 세워 두면 균형 시작. 엔코더 방향을 확인하기 전에는 속도 제어가 거꾸로 걸릴 수 있어 시작하지 않음
    bool upright = enabled && gyroReady && S.encOk && !needTilt && fabs(tilt) < START_ANGLE && fabs(gyroRate) < 40;
    uprightTicks = upright ? uprightTicks + 1 : 0;
    if (uprightTicks < START_TICKS) return;
    uprightTicks = 0; fallen = false; spinTicks = stallTicks = 0;
    resetControl();
  }

  // 조종 명령: 0.4초 동안 새 명령이 없으면 멈춤 (연결이 끊겨도 달려가지 않게)
  if (millis() - lastDriveMs > 400) { driveCmd = 0; turnCmd = 0; }
  driveSpd = ramp(driveSpd, driveCmd / 100.0 * DRIVE_SPEED_MAX, DRIVE_ACCEL * dt);
  turnRate = ramp(turnRate, turnCmd / 100.0 * TURN_RATE_MAX, TURN_ACCEL * dt);
  bool wasDriving = driving;
  driving = driveCmd != 0 || driveSpd != 0;
  if (wasDriving && !driving) posRef = pos;      // 멈춘 그 자리를 새 제자리로

  outerLoops(S.Kv, S.Kvi, S.Kx);
  if (wheelFault()) return;
  output = angleLoop(S.Kp, S.Ki, S.Kd, dt);
  if (pushTicks) { pushTicks--; output = constrain(output + PUSH_PWM, -S.maxPwm, S.maxPwm); }
  drive(output, headTurn(dt));
  watchPush();
  watchRattle();
}

void loop() {
  Out.pump();
  readSerial();
  saveStep();
  unsigned long now = micros();
  if (now - lastMicros < LOOP_US) return;
  float dt = (now - lastMicros) / 1000000.0;
  lastMicros = (now - lastMicros < 2 * LOOP_US) ? lastMicros + LOOP_US : now;   // 조금 늦으면 다음 주기에서 따라잡음

  if (!readMPU()) { imuLost(); return; }
  imuMiss = 0;
  updateAttitude(dt);
  learnBias();
  updateWheels();

  if (mode != RUN) { autotuneStep(dt); return; }
  runStep(dt);

  // 상태 출력 (시리얼 플로터·웹앱용). st: 0 모터 꺼짐, 1 넘어짐, 2 균형 잡는 중, 3 자이로 보정 기다리는 중,
  //               4 바퀴 시험(t)이나 자동 튜닝을 먼저 해야 함, 5 안전 정지(기울였다 세우기)
  if (millis() - lastPrint >= 100 && Out.room() > 330) {
    lastPrint = millis();
    Out.print(F("angle:")); Out.print(angle, 2);
    Out.print(F(" out:")); Out.print((int)output);
    Out.print(F(" spd:")); Out.print(wheelSpeed, 2);
    Out.print(F(" st:")); Out.println(!enabled ? 0 : !gyroReady ? 3 : !S.encOk ? 4 : !fallen ? 2 : needTilt ? 5 : 1);
  }
}
