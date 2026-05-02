#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Firebase_ESP_Client.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <DHT.h>

// Firebase helper
#include "addons/TokenHelper.h"
#include "addons/RTDBHelper.h"

#define WIFI_SSID "WIFI_SSID"
#define WIFI_PASSWORD "WIFI_PASSWORD"
#define FIREBASE_HOST "smart-energy-iot-f1ab4-default-rtdb.firebaseio.com"
#define FIREBASE_AUTH "FIREBASE_AUTH"

#define ACS712_PIN 34
#define DS18B20_PIN 4
#define DHT_PIN 5
#define DHT_TYPE DHT22
#define LED_PIN 2

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;
WiFiClientSecure secureClient;

OneWire oneWire(DS18B20_PIN);
DallasTemperature ds18b20(&oneWire);
DHT dht(DHT_PIN, DHT_TYPE);

const float VOLTAGE_REF = 3.3f;
const int ADC_RESOLUTION = 4095;
const float ACS712_SENSITIVITY = 0.185f; // 5A ACS712
const float AC_VOLTAGE = 220.0f;
const char* MACHINE_ID = "machine_1";

float readCurrentA() {
  long sum = 0;
  const int samples = 400;
  for (int i = 0; i < samples; i++) {
    sum += analogRead(ACS712_PIN);
    delayMicroseconds(200);
  }
  float avg = (float)sum / samples;
  float voltage = (avg / ADC_RESOLUTION) * VOLTAGE_REF;
  float current = (voltage - (VOLTAGE_REF / 2.0f)) / ACS712_SENSITIVITY;
  return fabs(current);
}

void connectWiFi() {
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
  }
}

void setupFirebase() {
  config.database_url = FIREBASE_HOST;
  config.signer.tokens.legacy_token = FIREBASE_AUTH;
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  analogReadResolution(12);
  ds18b20.begin();
  dht.begin();

  connectWiFi();
  setupFirebase();
}

void loop() {
  ds18b20.requestTemperatures();
  float dsTemp = ds18b20.getTempCByIndex(0);
  float dhtTemp = dht.readTemperature();
  float humidity = dht.readHumidity();
  float currentA = readCurrentA();

  if (isnan(dhtTemp) || isnan(humidity) || dsTemp < -50 || dsTemp > 125) {
    delay(2000);
    return;
  }

  float temperatureC = (dhtTemp + dsTemp) / 2.0f;
  float powerW = currentA * AC_VOLTAGE;
  unsigned long timestamp = millis() + 1714000000000UL;
  bool isAnomaly = powerW > 170.0f || temperatureC > 38.0f;
  float score = min(1.0f, (powerW / 200.0f) * 0.6f + (temperatureC / 50.0f) * 0.4f);

  FirebaseJson json;
  json.set("power_w", powerW);
  json.set("current_a", currentA);
  json.set("temperature_c", temperatureC);
  json.set("humidity_pct", humidity);
  json.set("timestamp", timestamp);
  json.set("is_anomaly", isAnomaly);
  json.set("anomaly_score", score);
  json.set("shift", "auto");

  String latestPath = String("/readings/") + MACHINE_ID + "/latest";
  String historyPath = String("/readings/") + MACHINE_ID + "/history/" + String(timestamp);

  bool latestOk = Firebase.RTDB.setJSON(&fbdo, latestPath.c_str(), &json);
  bool historyOk = Firebase.RTDB.setJSON(&fbdo, historyPath.c_str(), &json);

  if (isAnomaly && latestOk && historyOk) {
    digitalWrite(LED_PIN, HIGH);
    delay(120);
    digitalWrite(LED_PIN, LOW);
  } else {
    digitalWrite(LED_PIN, LOW);
  }

  delay(2000);
}
