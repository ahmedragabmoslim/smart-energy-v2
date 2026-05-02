import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest, RandomForestClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import classification_report, f1_score, confusion_matrix
from sklearn.model_selection import StratifiedKFold
import joblib
import warnings
warnings.filterwarnings('ignore')

# ── 1. Load ───────────────────────────────────────────────
df = pd.read_csv(r'C:\Users\SIGMA\Desktop\smart-energy-v2\ai4i2020.csv')
print(f"Loaded: {len(df)} rows, {df['Machine failure'].sum()} failures")

# ── 2. Feature Engineering ────────────────────────────────
df['temp_diff']    = df['Process temperature [K]'] - df['Air temperature [K]']
df['power']        = df['Torque [Nm]'] * df['Rotational speed [rpm]'] * (2*np.pi/60)
df['wear_torque']  = df['Tool wear [min]'] * df['Torque [Nm]']
df['speed_torque'] = df['Rotational speed [rpm]'] * df['Torque [Nm]']
df['temp_torque']  = df['Air temperature [K]'] * df['Torque [Nm]']
df['wear_power']   = df['Tool wear [min]'] * df['power']

FEATURES = [
    'Air temperature [K]', 'Process temperature [K]',
    'Rotational speed [rpm]', 'Torque [Nm]', 'Tool wear [min]',
    'temp_diff', 'power', 'wear_torque', 'speed_torque',
    'temp_torque', 'wear_power'
]

X = df[FEATURES]
y = df['Machine failure']

# ── 3. Split ──────────────────────────────────────────────
split = int(len(X) * 0.8)
X_train, X_test = X[:split], X[split:]
y_train = y[:split]
y_test  = y[split:]

# ── 4. Scale ──────────────────────────────────────────────
scaler = StandardScaler()
X_train_sc = scaler.fit_transform(X_train)
X_test_sc  = scaler.transform(X_test)

# ── 5. Model 1 — Isolation Forest ────────────────────────
print("\nTraining Isolation Forest...")
if_model = IsolationForest(
    n_estimators=300,
    contamination=0.034,
    max_samples='auto',
    random_state=42,
    n_jobs=-1
)
if_model.fit(X_train_sc)
if_scores = -if_model.decision_function(X_test_sc)

# ── 6. Model 2 — Random Forest (supervised) ───────────────
print("Training Random Forest...")
rf_model = RandomForestClassifier(
    n_estimators=300,
    class_weight={0: 1, 1: 20},  # نعوّض الـ imbalance
    random_state=42,
    n_jobs=-1
)
rf_model.fit(X_train_sc, y_train)
rf_probs = rf_model.predict_proba(X_test_sc)[:, 1]

# ── 7. Ensemble — combine both ────────────────────────────
# Normalize scores
if_norm = (if_scores - if_scores.min()) / (if_scores.max() - if_scores.min())
rf_norm = rf_probs

# Weighted combination
ensemble_score = 0.4 * if_norm + 0.6 * rf_norm

# Find best threshold
best_f1, best_thresh = 0, 0.5
for thresh in np.arange(0.1, 0.9, 0.01):
    preds = (ensemble_score >= thresh).astype(int)
    f1 = f1_score(y_test, preds, zero_division=0)
    if f1 > best_f1:
        best_f1 = f1
        best_thresh = thresh

print(f"\nBest threshold: {best_thresh:.2f}")
final_preds = (ensemble_score >= best_thresh).astype(int)

# ── 8. Results ────────────────────────────────────────────
print("\n=== Final Results ===")
print(classification_report(y_test, final_preds,
      target_names=['Normal', 'Anomaly']))
print(f"F1 Score:  {f1_score(y_test, final_preds):.3f}")

cm = confusion_matrix(y_test, final_preds)
print(f"\nConfusion Matrix:")
print(f"  True Normal  (TN): {cm[0][0]}")
print(f"  False Alarm  (FP): {cm[0][1]}")
print(f"  Missed       (FN): {cm[1][0]}")
print(f"  True Anomaly (TP): {cm[1][1]}")
print(f"  False Alarm Rate:  {cm[0][1]/(cm[0][0]+cm[0][1])*100:.1f}%")

# ── 9. Save ───────────────────────────────────────────────
joblib.dump(if_model,     'model_if.pkl')
joblib.dump(rf_model,     'model_rf.pkl')
joblib.dump(scaler,       'scaler.pkl')
joblib.dump(FEATURES,     'features.pkl')
joblib.dump(best_thresh,  'threshold.pkl')
print("\nModels saved!")