// ESP32 + L298N + TT 모터 + MPU6050 밸런싱 로봇 v2
//  - 자동 setpoint 보정: 계속 한쪽으로 바퀴를 돌리면 균형 각도를 스스로 옮김
//  - 속도 억제: 엔코더 대신 모터 출력으로 속도를 짐작해서, 빨라지면 반대로 살짝 기울임
//  - 튜닝 값 플래시 저장: w 명령으로 저장하면 전원을 꺼도 유지
//  - 블루투스 튜닝: 휴대폰 "Serial Bluetooth Terminal" 앱으로 USB 없이 명령 입력
//  - (선택) 배터리 전압 보정과 저전압 정지
// 시리얼 모니터 115200, 줄바꿈(Newline) 전송

#include <Wire.h>
#include <Preferences.h>
#include <BluetoothSerial.h>
#include <stdarg.h>

// ===== 핀 =====
const int ENA = 25, IN1 = 26, IN2 = 27;   // 왼쪽 모터 (L298N OUT1, OUT2)
const int ENB = 33, IN3 = 32, IN4 = 13;   // 오른쪽 모터 (L298N OUT3, OUT4)
const int SDA_PIN = 21, SCL_PIN = 22;     // MPU6050

// ===== 방향 보정 (첫 시험 후 필요하면 -1로 바꾸기) =====
int ANGLE_SIGN = 1;   // 앞으로 기울였을 때 각도가 +가 되도록
int LEFT_DIR   = 1;   // + 명령에 왼쪽 바퀴가 앞으로 돌도록
int RIGHT_DIR  = 1;   // + 명령에 오른쪽 바퀴가 앞으로 돌도록

// ===== 배터리 전압 보정 (선택) =====
// 배터리+ ── 100kΩ ──┬── 47kΩ ── GND
//                     └── GPIO34
// 배선했으면 true로 바꾸세요. 배선이 없으면 시작할 때 자동으로 꺼져요.
const bool  USE_VBAT    = false;
const int   VBAT_PIN    = 34;
const float VBAT_DIV    = (100.0 + 47.0) / 47.0;
const float VBAT_NOM    = 7.4;   // 이 전압일 때를 기준으로 튜닝 값이 맞춰짐 (2S)
const float VBAT_CUTOFF = 6.6;   // 셀당 3.3V 아래면 모터 정지

// ===== 기본값 (r 명령으로 되돌아가는 값) =====
const float DEF_KP = 15.0, DEF_KI = 0.0, DEF_KD = 0.4;
const float DEF_SP = 0.0;
const float DEF_ASP = 0.05;      // 자동 setpoint 보정 속도 (0이면 끔)
const float DEF_KV  = 0.08;      // 속도 억제 세기 (0이면 끔)
const int   DEF_MINPWM = 70, DEF_MAXPWM = 255;

// ===== 현재 값 (시리얼·블루투스 명령으로 변경) =====
float Kp = DEF_KP, Ki = DEF_KI, Kd = DEF_KD;
float setpoint = DEF_SP;
float aspRate = DEF_ASP;
float Kv = DEF_KV;
int minPwm = DEF_MINPWM, maxPwm = DEF_MAXPWM;

const float FALL_ANGLE   = 40.0;   // 이 각도를 넘으면 넘어진 것으로 보고 정지
const float RESUME_ANGLE = 5.0;    // 다시 세웠을 때 이 각도 안에 들어오면 재시작
const float SP_LIMIT     = 10.0;   // 자동 보정이 setpoint를 옮길 수 있는 한계 (±도)
const float OUT_FILTER_S = 0.2;    // 출력 평균을 내는 시간 (초)
const unsigned long ASP_DELAY_MS = 300;   // 세운 뒤 이 시간이 지나야 자동 보정 시작
const unsigned long LOOP_US = 5000;       // 제어 주기 5ms (200Hz)

// ===== 내부 변수 =====
const uint8_t MPU_ADDR = 0x68;
BluetoothSerial SerialBT;
Preferences prefs;

float gyroOffsetY = 0;
float angle = 0, gyroRate = 0;
float integral = 0, output = 0, outFilt = 0;
bool fallen = true, enabled = true;
unsigned long lastMicros = 0, lastPrint = 0, lastBtPrint = 0, balanceStart = 0;

bool vbatOK = false, lowBatt = false;
float vbat = VBAT_NOM;
unsigned long lastVbatMs = 0, lowSince = 0;

// ---------- 출력 (USB와 블루투스 양쪽) ----------
void say(const char *fmt, ...) {
  char buf[320];
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(buf, sizeof(buf), fmt, ap);
  va_end(ap);
  Serial.print(buf);
  if (SerialBT.hasClient()) SerialBT.print(buf);
}

// ---------- MPU6050 ----------
void writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg);
  Wire.write(val);
  Wire.endTransmission();
}

bool readMPU(float &ax, float &az, float &gy) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(MPU_ADDR, (uint8_t)14) != 14) return false;

  int16_t raw[7];
  for (int i = 0; i < 7; i++) {
    uint8_t hi = Wire.read();
    uint8_t lo = Wire.read();
    raw[i] = (int16_t)((hi << 8) | lo);
  }
  ax = raw[0] / 16384.0;   // ±2g
  az = raw[2] / 16384.0;
  gy = raw[5] / 131.0;     // ±250°/s
  return true;
}

float accelAngle(float ax, float az) {
  return atan2(-ax, az) * RAD_TO_DEG * ANGLE_SIGN;
}

void calibrateGyro() {
  float sum = 0, ax, az, gy;
  int n = 0;
  for (int i = 0; i < 500; i++) {
    if (readMPU(ax, az, gy)) { sum += gy; n++; }
    delay(2);
  }
  gyroOffsetY = (n > 0) ? sum / n : 0;
}

// ---------- 배터리 ----------
float readVbat() {
  return analogReadMilliVolts(VBAT_PIN) / 1000.0 * VBAT_DIV;
}

void initBattery() {
  if (!USE_VBAT) return;
  float v = readVbat();
  if (v < 3.0) {
    say("배터리 전압이 %.2fV로 읽혀요. 측정 배선이 없는 것 같아 전압 보정을 끕니다.\n", v);
    return;
  }
  vbat = v;
  vbatOK = true;
  say("배터리 전압 %.2fV\n", vbat);
}

void updateBattery() {
  if (!vbatOK || millis() - lastVbatMs < 100) return;
  lastVbatMs = millis();
  vbat = 0.9 * vbat + 0.1 * readVbat();

  if (vbat < VBAT_CUTOFF) {
    if (lowSince == 0) lowSince = millis();
    if (!lowBatt && millis() - lowSince > 3000) {   // 순간적인 전압 강하는 무시
      lowBatt = true;
      say("배터리 전압이 낮아요 (%.2fV). 모터를 멈췄어요. 충전 후 다시 켜세요.\n", vbat);
    }
  } else {
    lowSince = 0;
  }
}

// ---------- 모터 ----------
void setMotor(int en, int inA, int inB, int speed) {
  speed = constrain(speed, -maxPwm, maxPwm);
  if (speed > 0)      { digitalWrite(inA, HIGH); digitalWrite(inB, LOW); }
  else if (speed < 0) { digitalWrite(inA, LOW);  digitalWrite(inB, HIGH); }
  else                { digitalWrite(inA, LOW);  digitalWrite(inB, LOW); }
  analogWrite(en, abs(speed));
}

void drive(float out) {
  int pwm = 0;
  if (out > 0.5)       pwm = minPwm + (int)out;    // 데드존 보정
  else if (out < -0.5) pwm = -minPwm + (int)out;
  if (vbatOK) {
    // 배터리가 닳아도 모터에 걸리는 실제 전압이 비슷하도록 PWM을 키움
    float scale = constrain(VBAT_NOM / vbat, 0.85f, 1.3f);
    pwm = (int)(pwm * scale);
  }
  setMotor(ENA, IN1, IN2, pwm * LEFT_DIR);
  setMotor(ENB, IN3, IN4, pwm * RIGHT_DIR);
}

// ---------- 설정 저장 ----------
void loadSettings() {
  prefs.begin("balbot", true);
  Kp       = prefs.getFloat("kp", DEF_KP);
  Ki       = prefs.getFloat("ki", DEF_KI);
  Kd       = prefs.getFloat("kd", DEF_KD);
  setpoint = prefs.getFloat("sp", DEF_SP);
  aspRate  = prefs.getFloat("asp", DEF_ASP);
  Kv       = prefs.getFloat("kv", DEF_KV);
  minPwm   = prefs.getInt("minpwm", DEF_MINPWM);
  maxPwm   = prefs.getInt("maxpwm", DEF_MAXPWM);
  prefs.end();
}

void saveSettings() {
  prefs.begin("balbot", false);
  prefs.putFloat("kp", Kp);
  prefs.putFloat("ki", Ki);
  prefs.putFloat("kd", Kd);
  prefs.putFloat("sp", setpoint);
  prefs.putFloat("asp", aspRate);
  prefs.putFloat("kv", Kv);
  prefs.putInt("minpwm", minPwm);
  prefs.putInt("maxpwm", maxPwm);
  prefs.end();
}

void resetSettings() {
  prefs.begin("balbot", false);
  prefs.clear();
  prefs.end();
  loadSettings();
  integral = 0;
  outFilt = 0;
}

// ---------- 명령 처리 ----------
void printValues() {
  say("Kp=%.2f Ki=%.2f Kd=%.2f s=%.2f a=%.3f v=%.3f m=%d x=%d %s",
      Kp, Ki, Kd, setpoint, aspRate, Kv, minPwm, maxPwm, enabled ? "ON" : "OFF");
  if (vbatOK) say(" 배터리=%.2fV", vbat);
  say("\n");
}

void printHelp() {
  say("p<값> i<값> d<값> : PID 게인\n");
  say("s<값> : 균형 각도  a<값> : 자동 보정 속도(0=끔)\n");
  say("v<값> : 속도 억제 세기(0=끔)\n");
  say("m<값> : 최소PWM  x<값> : 최대PWM\n");
  say("g : 모터 켜기/끄기  w : 저장  r : 기본값  ? : 현재 값\n");
}

void handleInput(Stream &in) {
  if (!in.available()) return;
  String line = in.readStringUntil('\n');
  line.trim();
  if (line.length() == 0) return;

  char c = tolower(line.charAt(0));
  float v = line.substring(1).toFloat();
  switch (c) {
    case 'p': Kp = v; break;
    case 'i': Ki = v; integral = 0; break;
    case 'd': Kd = v; break;
    case 's': setpoint = constrain(v, -SP_LIMIT, SP_LIMIT); break;
    case 'a': aspRate = constrain(v, 0.0f, 0.3f); break;
    case 'v': Kv = constrain(v, 0.0f, 0.5f); break;
    case 'm': minPwm = constrain((int)v, 0, 200); break;
    case 'x': maxPwm = constrain((int)v, 0, 255); break;
    case 'g': enabled = !enabled; integral = 0; break;
    case 'w': saveSettings(); say("저장했어요. 다음에 켤 때 이 값으로 시작해요.\n"); break;
    case 'r': resetSettings(); say("저장된 값을 지우고 기본값으로 되돌렸어요.\n"); break;
    case '?': break;
    default: printHelp(); return;
  }
  printValues();
}

// ---------- 메인 ----------
void setup() {
  Serial.begin(115200);
  Serial.setTimeout(10);
  SerialBT.begin("BalanceBot");
  SerialBT.setTimeout(10);

  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  drive(0);

  loadSettings();

  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);
  writeReg(0x6B, 0x00);  // 슬립 해제
  writeReg(0x1A, 0x03);  // 디지털 저역통과 필터 약 44Hz
  writeReg(0x1B, 0x00);  // 자이로 ±250°/s
  writeReg(0x1C, 0x00);  // 가속도 ±2g
  delay(100);

  float ax, az, gy;
  if (!readMPU(ax, az, gy)) {
    say("MPU6050을 찾을 수 없어요. SDA/SCL 배선과 전원을 확인하세요.\n");
    while (true) delay(1000);
  }

  initBattery();

  say("자이로 보정 중... 로봇을 움직이지 마세요 (약 1초)\n");
  calibrateGyro();
  readMPU(ax, az, gy);
  angle = accelAngle(ax, az);

  printHelp();
  printValues();
  lastMicros = micros();
}

void loop() {
  handleInput(Serial);
  handleInput(SerialBT);
  updateBattery();

  unsigned long now = micros();
  if (now - lastMicros < LOOP_US) return;
  float dt = (now - lastMicros) / 1000000.0;
  lastMicros = now;

  float ax, az, gy;
  if (!readMPU(ax, az, gy)) { drive(0); return; }

  // 상보필터: 자이로(빠르지만 드리프트) + 가속도(느리지만 기준 유지)
  gyroRate = (gy - gyroOffsetY) * ANGLE_SIGN;
  angle = 0.98 * (angle + gyroRate * dt) + 0.02 * accelAngle(ax, az);

  // 넘어짐 감지와 재시작 (균형 각도 기준)
  float tilt = angle - setpoint;
  if (fabs(tilt) > FALL_ANGLE) fallen = true;
  if (fallen && fabs(tilt) < RESUME_ANGLE) {
    fallen = false;
    integral = 0;
    outFilt = 0;
    balanceStart = millis();
  }

  if (!enabled || fallen || lowBatt) {
    output = 0;
    drive(0);
  } else {
    // 속도 억제: 출력 평균(outFilt)이 크면 그 방향으로 빨리 가고 있다는 뜻
    // → 목표 각도를 반대쪽으로 살짝 옮겨서 속도를 줄임
    float target = setpoint - Kv * outFilt;
    float err = angle - target;

    integral += err * dt;
    integral = constrain(integral, -100, 100);
    output = Kp * err + Ki * integral + Kd * gyroRate;
    drive(output);

    // 자동 setpoint 보정
    // 바퀴를 계속 앞(+)으로 돌리고 있다면 균형 각도가 실제보다 앞쪽에 잡혀 있다는 뜻
    // → setpoint를 뒤로 아주 조금씩 옮김 (반대도 마찬가지)
    outFilt += (output - outFilt) * (dt / OUT_FILTER_S);
    if (aspRate > 0 && millis() - balanceStart > ASP_DELAY_MS) {
      setpoint -= aspRate * outFilt * dt;
      setpoint = constrain(setpoint, -SP_LIMIT, SP_LIMIT);
    }
  }

  // 100ms마다 상태 출력 (시리얼 플로터로도 볼 수 있음)
  if (millis() - lastPrint > 100) {
    lastPrint = millis();
    Serial.printf("angle:%.2f setpoint:%.2f output:%.1f\n", angle, setpoint, output);
  }
  // 블루투스는 0.5초마다
  if (SerialBT.hasClient() && millis() - lastBtPrint > 500) {
    lastBtPrint = millis();
    SerialBT.printf("angle:%.2f s:%.2f out:%.0f\n", angle, setpoint, output);
  }
}
