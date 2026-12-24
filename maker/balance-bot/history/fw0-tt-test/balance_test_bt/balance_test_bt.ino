// ESP32 + L298N + TT 모터 + MPU6050 밸런싱 로봇 테스트
// 엔코더 없이 기울기 각도만으로 PID 제어
// 시리얼 모니터(115200, 줄바꿈 전송)에서 명령어로 실시간 튜닝 가능
// 휴대폰 "Serial Bluetooth Terminal" 앱으로 BalanceBot에 연결해도 같은 명령 사용 가능

#include <Wire.h>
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

// ===== 튜닝 값 (시리얼 명령으로 변경 가능) =====
float Kp = 15.0;
float Ki = 0.0;
float Kd = 0.4;
float setpoint = 0.0;   // 로봇이 균형을 이루는 각도
int minPwm = 70;        // TT 모터가 돌기 시작하는 최소 PWM (데드존 보정)
int maxPwm = 255;       // 최대 PWM

const float FALL_ANGLE   = 40.0;  // 이 각도를 넘으면 넘어진 것으로 보고 정지
const float RESUME_ANGLE = 5.0;   // 다시 세웠을 때 이 각도 안에 들어오면 재시작
const unsigned long LOOP_US = 5000;  // 제어 주기 5ms (200Hz)

// ===== 내부 변수 =====
const uint8_t MPU_ADDR = 0x68;
float gyroOffsetY = 0;
float angle = 0;
float gyroRate = 0;
float integral = 0;
float output = 0;
bool fallen = true;
bool enabled = true;
unsigned long lastMicros = 0;
unsigned long lastPrint = 0;
unsigned long lastBtPrint = 0;

BluetoothSerial SerialBT;

// USB 시리얼과 블루투스 양쪽에 같은 내용 출력
void say(const char *fmt, ...) {
  char buf[256];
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
  setMotor(ENA, IN1, IN2, pwm * LEFT_DIR);
  setMotor(ENB, IN3, IN4, pwm * RIGHT_DIR);
}

// ---------- 시리얼 튜닝 ----------
void printValues() {
  say("Kp=%.2f Ki=%.2f Kd=%.2f setpoint=%.2f minPwm=%d maxPwm=%d %s\n",
      Kp, Ki, Kd, setpoint, minPwm, maxPwm, enabled ? "ON" : "OFF");
}

void printHelp() {
  say("명령어: p<값> i<값> d<값> s<값>(균형각도) m<값>(최소PWM) x<값>(최대PWM)\n");
  say("        g(모터 켜기/끄기)  ?(현재 값 보기)   예) p20  d0.6  s-1.5\n");
}

void handleSerial(Stream &in) {
  if (!in.available()) return;
  String line = in.readStringUntil('\n');
  line.trim();
  if (line.length() == 0) return;

  char c = line.charAt(0);
  float v = line.substring(1).toFloat();
  switch (c) {
    case 'p': Kp = v; break;
    case 'i': Ki = v; integral = 0; break;
    case 'd': Kd = v; break;
    case 's': setpoint = v; break;
    case 'm': minPwm = (int)v; break;
    case 'x': maxPwm = constrain((int)v, 0, 255); break;
    case 'g': enabled = !enabled; integral = 0; break;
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

  say("자이로 보정 중... 로봇을 움직이지 마세요 (약 1초)\n");
  calibrateGyro();
  readMPU(ax, az, gy);
  angle = accelAngle(ax, az);

  printHelp();
  printValues();
  lastMicros = micros();
}

void loop() {
  handleSerial(Serial);
  handleSerial(SerialBT);

  unsigned long now = micros();
  if (now - lastMicros < LOOP_US) return;
  float dt = (now - lastMicros) / 1000000.0;
  lastMicros = now;

  float ax, az, gy;
  if (!readMPU(ax, az, gy)) { drive(0); return; }

  // 상보필터: 자이로(빠르지만 드리프트) + 가속도(느리지만 기준 유지)
  gyroRate = (gy - gyroOffsetY) * ANGLE_SIGN;
  angle = 0.98 * (angle + gyroRate * dt) + 0.02 * accelAngle(ax, az);

  float err = angle - setpoint;

  // 넘어짐 감지와 재시작
  if (fabs(err) > FALL_ANGLE) fallen = true;
  if (fallen && fabs(err) < RESUME_ANGLE) { fallen = false; integral = 0; }

  if (!enabled || fallen) {
    output = 0;
    drive(0);
  } else {
    integral += err * dt;
    integral = constrain(integral, -100, 100);
    output = Kp * err + Ki * integral + Kd * gyroRate;
    drive(output);
  }

  // 100ms마다 상태 출력 (시리얼 플로터로도 볼 수 있음)
  if (millis() - lastPrint > 100) {
    lastPrint = millis();
    Serial.printf("angle:%.2f output:%.1f\n", angle, output);
  }
  // 블루투스는 0.5초마다
  if (SerialBT.hasClient() && millis() - lastBtPrint > 500) {
    lastBtPrint = millis();
    SerialBT.printf("angle:%.2f output:%.1f\n", angle, output);
  }
}
