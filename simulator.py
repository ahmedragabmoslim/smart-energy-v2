import firebase_admin
from firebase_admin import credentials, db
import time, random, math, requests
from datetime import datetime

cred = credentials.Certificate('serviceAccountKey.json')
firebase_admin.initialize_app(cred, {
    'databaseURL': 'https://smart-energy-iot-f1ab4-default-rtdb.firebaseio.com'
})

MACHINES = {
    'machine_1': {'base_power': 120, 'max_power': 180, 'max_temp': 38},
    'machine_2': {'base_power': 110, 'max_power': 150, 'max_temp': 35},
    'machine_3': {'base_power': 100, 'max_power': 120, 'max_temp': 35},
}

def get_shift():
    h = datetime.now().hour
    if 6 <= h < 14: return 'morning'
    if 14 <= h < 22: return 'evening'
    return 'night'

def get_ai_prediction(reading):
    try:
        # Normal values
        torque   = random.uniform(35, 50)
        speed    = random.uniform(1400, 1600)
        wear     = random.uniform(30, 150)
        air_temp = 298.0 + random.uniform(0, 3)
        pro_temp = 308.0 + random.uniform(0, 4)

        # Anomaly values — قيم واضحة للـ model
        if reading['power_w'] > 170 or reading['temperature_c'] > 38:
            torque   = random.uniform(68, 76)
            speed    = random.uniform(1168, 1300)
            wear     = random.uniform(200, 253)
            air_temp = random.uniform(301, 304)
            pro_temp = random.uniform(311, 313)

        payload = {
            "Air temperature [K]":     air_temp,
            "Process temperature [K]": pro_temp,
            "Rotational speed [rpm]":  speed,
            "Torque [Nm]":             torque,
            "Tool wear [min]":         wear
        }
        resp = requests.post(
            "http://localhost:5001/predict",
            json=payload,
            timeout=2
        )
        return resp.json()
    except:
        return {
            "is_anomaly":     False,
            "anomaly_score":  0.0,
            "anomaly_type":   "normal",
            "recommendation": "All parameters normal"
        }

def make_reading(machine_id, t, anomaly=False):
    base  = MACHINES[machine_id]['base_power']
    power = random.uniform(170, 200) if anomaly else base + math.sin(t/10)*15 + random.gauss(0, 5)
    temp  = random.uniform(38, 45)   if anomaly else 25 + random.gauss(0, 2)
    return {
        'power_w':       round(power, 2),
        'current_a':     round(power / 220, 3),
        'temperature_c': round(temp, 2),
        'humidity_pct':  round(random.uniform(40, 70), 2),
        'timestamp':     int(time.time() * 1000),
        'shift':         get_shift()
    }

print("🚀 Simulator + AI running — Ctrl+C to stop")
t = 0
while True:
    for machine_id in MACHINES:
        anomaly = (t % 5 == 0 and machine_id == 'machine_1')
        reading = make_reading(machine_id, t, anomaly)

        # AI Prediction
        ai = get_ai_prediction(reading)
        reading['is_anomaly']    = ai['is_anomaly']
        reading['anomaly_score'] = ai['anomaly_score']
        reading['anomaly_type']  = ai.get('anomaly_type', 'normal')
        reading['recommendation']= ai.get('recommendation', '')

        # Save to Firebase
        db.reference(f'readings/{machine_id}/latest').set(reading)

        # Alert if anomaly
        if reading['is_anomaly']:
            db.reference('alerts').push().set({
                'machine_id':    machine_id,
                'type':          reading['anomaly_type'],
                'message':       f"Anomaly: Power={reading['power_w']}W Temp={reading['temperature_c']}C — {reading['recommendation']}",
                'level':         'critical' if reading['anomaly_score'] > 0.7 else 'warning',
                'status':        'unresolved',
                'technician_id': 'tech_1',
                'timestamp':     reading['timestamp']
            })

        status = "🔴 ANOMALY" if reading['is_anomaly'] else "🟢 normal"
        print(f"{machine_id} → {reading['power_w']}W | {reading['temperature_c']}°C | score={reading['anomaly_score']} | {status}")

    t += 1
    time.sleep(2)