from flask import Flask, request, jsonify
from flask_cors import CORS
import joblib
import numpy as np
import warnings
warnings.filterwarnings('ignore')

app = Flask(__name__)
CORS(app)

model_if  = joblib.load('model_if.pkl')
model_rf  = joblib.load('model_rf.pkl')
scaler    = joblib.load('scaler.pkl')
FEATURES  = joblib.load('features.pkl')
THRESHOLD = joblib.load('threshold.pkl')

def predict(data):
    data['temp_diff']    = data['Process temperature [K]'] - data['Air temperature [K]']
    data['power']        = data['Torque [Nm]'] * data['Rotational speed [rpm]'] * (2*3.14159/60)
    data['wear_torque']  = data['Tool wear [min]'] * data['Torque [Nm]']
    data['speed_torque'] = data['Rotational speed [rpm]'] * data['Torque [Nm]']
    data['temp_torque']  = data['Air temperature [K]'] * data['Torque [Nm]']
    data['wear_power']   = data['Tool wear [min]'] * data['power']

    X = [[data[f] for f in FEATURES]]
    X_sc = scaler.transform(X)

    if_score = float(-model_if.decision_function(X_sc)[0])
    rf_prob  = float(model_rf.predict_proba(X_sc)[0][1])

    if_min, if_max = -0.15, 0.3
    if_norm = (if_score - if_min) / (if_max - if_min)
    if_norm = max(0, min(1, if_norm))

    ensemble   = 0.3 * if_norm + 0.7 * rf_prob
    is_anomaly = ensemble >= THRESHOLD

    anomaly_type = "normal"
    if is_anomaly:
        if data['Tool wear [min]'] > 200 and data['Torque [Nm]'] > 60:
            anomaly_type = "TWF"
        elif data['temp_diff'] > 11.5:
            anomaly_type = "HDF"
        elif data['power'] < 3500 or data['power'] > 9000:
            anomaly_type = "PWF"
        elif data['Rotational speed [rpm]'] < 1300 or data['Torque [Nm]'] > 65:
            anomaly_type = "OSF"
        else:
            anomaly_type = "RNF"

    return {
        "is_anomaly":     bool(is_anomaly),
        "anomaly_score":  round(float(ensemble), 3),
        "anomaly_type":   anomaly_type,
        "rf_probability": round(rf_prob, 3),
        "recommendation": get_recommendation(anomaly_type)
    }

def get_recommendation(anomaly_type):
    recs = {
        "TWF":    "Check tool wear — replacement needed immediately",
        "HDF":    "Check cooling system — heat dissipation failure",
        "PWF":    "Check power supply — operating outside power range",
        "OSF":    "Reduce load — overstrain detected",
        "RNF":    "Schedule inspection — random failure detected",
        "normal": "All parameters normal"
    }
    return recs.get(anomaly_type, "Schedule inspection")

@app.route('/predict', methods=['POST'])
def predict_endpoint():
    try:
        data = request.json
        result = predict(data)
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/health', methods=['GET'])
def health():
    return jsonify({"status": "ok", "threshold": float(THRESHOLD)})

if __name__ == '__main__':
    print("AI API running on http://localhost:5001")
    app.run(host='0.0.0.0', port=5001, debug=False)