"""Configurable air quality forecasting service for PM2.5 and AQI (RQ5)."""

import json
import uuid
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from app.database.db import get_connection, utc_now_iso
from app.services.dataset_loader import load_dataset_dataframe

ALLOWED_TARGETS = ["PM2.5", "AQI"]
ALLOWED_MODELS = ["moving_average", "persistence", "ridge_lag"]


def _build_lag_features(values: np.ndarray, timestamps: pd.DatetimeIndex, lags: List[int]) -> tuple[np.ndarray, np.ndarray]:
    max_lag = max(lags)
    X_rows, y_rows = [], []
    hours = timestamps.hour.to_numpy()
    for i in range(max_lag, len(values)):
        feats = [values[i - lag] for lag in lags]
        feats.append(np.mean(values[max(0, i - 6) : i]))
        feats.append(np.mean(values[max(0, i - 24) : i]))
        h = hours[i]
        feats.append(np.sin(2 * np.pi * h / 24.0))
        feats.append(np.cos(2 * np.pi * h / 24.0))
        X_rows.append(feats)
        y_rows.append(values[i])
    return np.asarray(X_rows, dtype=float), np.asarray(y_rows, dtype=float)


def run_forecast(
    dataset_id: Optional[str] = None,
    target: str = "PM2.5",
    station: Optional[str] = None,
    horizon_hours: int = 24,
    model_name: str = "moving_average",
    window_size: int = 24,
    test_ratio: float = 0.2,
    save_run: bool = True,
) -> Dict[str, Any]:
    if target not in ALLOWED_TARGETS:
        target = "PM2.5"
    if model_name not in ALLOWED_MODELS:
        model_name = "moving_average"

    df, record, source_layer = load_dataset_dataframe(
        dataset_id=dataset_id, station=station
    )

    if df.empty or df[target].dropna().empty:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "sufficient_data": False,
            "target": target,
            "station": station or "All Stations (City-Wide Mean)",
            "model_name": model_name,
            "message": f"No valid '{target}' records available for the selected station.",
        }

    # Aggregate into regular hourly time series
    work = df.dropna(subset=[target]).copy()
    work["hour_ts"] = work["Timestamp"].dt.floor("h")
    hourly = (
        work.groupby("hour_ts", as_index=False)[target]
        .mean()
        .sort_values("hour_ts")
        .set_index("hour_ts")
    )

    # Reindex to regular hourly frequency and interpolate small gaps
    full_idx = pd.date_range(hourly.index.min(), hourly.index.max(), freq="h")
    # If dataset is coarse (e.g., daily), avoid inflating huge empty gaps
    median_step_hours = (
        hourly.index.to_series().diff().dt.total_seconds().dropna().median() / 3600.0
        if len(hourly) > 2
        else 1.0
    )
    freq_label = "hourly"
    if median_step_hours >= 20:
        freq_label = "daily"
        series = hourly[target].resample("D").mean().interpolate(method="linear", limit_direction="both")
        step_delta = pd.Timedelta(days=1)
        horizon_steps = max(1, round(horizon_hours / 24))
    else:
        series = hourly[target].reindex(full_idx).interpolate(method="linear", limit=12).dropna()
        step_delta = pd.Timedelta(hours=1)
        horizon_steps = horizon_hours

    min_required = 36 if model_name == "ridge_lag" else 24
    if len(series) < min_required:
        return {
            "dataset_id": record["id"],
            "is_demo": bool(record["is_demo"]),
            "source_layer": source_layer,
            "sufficient_data": False,
            "target": target,
            "station": station or "All Stations (City-Wide Mean)",
            "model_name": model_name,
            "available_points": int(len(series)),
            "required_points": min_required,
            "message": (
                f"Insufficient continuous observations for reliable {model_name} evaluation "
                f"({len(series)} points found, at least {min_required} required). "
                "Upload a longer multi-day dataset instead of generating synthetic predictions."
            ),
        }

    values = series.to_numpy(dtype=float)
    timestamps = series.index

    n_total = len(values)
    n_test = max(6, int(round(n_total * test_ratio)))
    n_test = min(n_test, n_total - 18)
    split_idx = n_total - n_test

    train_vals = values[:split_idx]
    test_vals = values[split_idx:]
    test_ts = timestamps[split_idx:]

    # Evaluate chosen model strictly on held-out test set
    if model_name == "persistence":
        model_label = "Persistence Baseline (y[t] = y[t-1])"
        preds_test = np.array([values[split_idx + i - 1] for i in range(n_test)], dtype=float)
        future_preds = np.full(horizon_steps, float(values[-1]), dtype=float)

    elif model_name == "moving_average":
        eff_window = min(window_size, max(3, split_idx // 2))
        model_label = f"Moving-Average Baseline (Window = {eff_window} steps)"
        preds_test = np.array(
            [np.mean(values[max(0, split_idx + i - eff_window) : split_idx + i]) for i in range(n_test)],
            dtype=float,
        )
        # Recursive multi-step moving average forecast
        buf = list(values[-eff_window:])
        future_list: List[float] = []
        for _ in range(horizon_steps):
            nxt = float(np.mean(buf[-eff_window:]))
            future_list.append(nxt)
            buf.append(nxt)
        future_preds = np.array(future_list, dtype=float)

    else:  # ridge_lag
        lags = [l for l in [1, 2, 3, 6, 12, 24] if l < split_idx - 5]
        if not lags:
            lags = [1, 2, 3]
        model_label = "Scikit-learn Ridge Lag Regression (Autoregressive + Cyclical Hour)"
        X_all, y_all = _build_lag_features(values, timestamps, lags)
        max_lag = max(lags)
        # Align train/test split index in feature space
        feat_split = split_idx - max_lag
        X_train, y_train = X_all[:feat_split], y_all[:feat_split]
        X_test, y_test = X_all[feat_split:], y_all[feat_split:]

        reg = Ridge(alpha=1.0)
        reg.fit(X_train, y_train)
        preds_test = np.clip(reg.predict(X_test), 0.0, None)
        test_vals = y_test
        test_ts = timestamps[split_idx:]

        # Retrain on full series for future horizon forecast
        reg.fit(X_all, y_all)
        buf_vals = list(values)
        last_ts = timestamps[-1]
        future_list = []
        for step in range(1, horizon_steps + 1):
            fut_ts = last_ts + step * step_delta
            h = fut_ts.hour
            feats = [buf_vals[-lag] for lag in lags]
            feats.append(float(np.mean(buf_vals[-6:])))
            feats.append(float(np.mean(buf_vals[-24:])))
            feats.append(float(np.sin(2 * np.pi * h / 24.0)))
            feats.append(float(np.cos(2 * np.pi * h / 24.0)))
            nxt = float(max(0.0, reg.predict(np.asarray([feats]))[0]))
            future_list.append(nxt)
            buf_vals.append(nxt)
        future_preds = np.array(future_list, dtype=float)

    mae = round(float(mean_absolute_error(test_vals, preds_test)), 3)
    rmse = round(float(np.sqrt(mean_squared_error(test_vals, preds_test))), 3)
    r2 = round(float(r2_score(test_vals, preds_test)), 3) if len(test_vals) >= 2 else None
    nonzero = np.abs(test_vals) > 1e-6
    mape = (
        round(float(np.mean(np.abs((test_vals[nonzero] - preds_test[nonzero]) / test_vals[nonzero])) * 100.0), 2)
        if nonzero.any()
        else None
    )

    # Residual std for uncertainty interval visualization
    resid_std = float(np.std(test_vals - preds_test)) if len(test_vals) > 1 else 0.0

    # Build unified chart series (recent training tail + test actual/pred + future forecast)
    tail_len = min(72, split_idx)
    chart_points: List[Dict[str, Any]] = []
    for i in range(split_idx - tail_len, split_idx):
        chart_points.append(
            {
                "timestamp": timestamps[i].strftime("%Y-%m-%d %H:%M"),
                "segment": "history",
                "actual": round(float(values[i]), 2),
                "test_predicted": None,
                "forecast": None,
                "lower_bound": None,
                "upper_bound": None,
            }
        )

    test_comparison: List[Dict[str, Any]] = []
    for i in range(len(test_ts)):
        ts_str = test_ts[i].strftime("%Y-%m-%d %H:%M")
        act = round(float(test_vals[i]), 2)
        prd = round(float(preds_test[i]), 2)
        chart_points.append(
            {
                "timestamp": ts_str,
                "segment": "test",
                "actual": act,
                "test_predicted": prd,
                "forecast": None,
                "lower_bound": None,
                "upper_bound": None,
            }
        )
        test_comparison.append({"timestamp": ts_str, "actual": act, "predicted": prd, "error": round(act - prd, 2)})

    future_table: List[Dict[str, Any]] = []
    last_ts = timestamps[-1]
    for step in range(1, horizon_steps + 1):
        fut_ts = (last_ts + step * step_delta).strftime("%Y-%m-%d %H:%M")
        val = round(float(future_preds[step - 1]), 2)
        band = round(1.28 * resid_std * np.sqrt(min(step, 12) / 3.0), 2)
        lo = round(max(0.0, val - band), 2)
        hi = round(val + band, 2)
        chart_points.append(
            {
                "timestamp": fut_ts,
                "segment": "forecast",
                "actual": None,
                "test_predicted": None,
                "forecast": val,
                "lower_bound": lo,
                "upper_bound": hi,
            }
        )
        future_table.append({"step": step, "timestamp": fut_ts, "forecast": val, "lower_bound": lo, "upper_bound": hi})

    result = {
        "dataset_id": record["id"],
        "is_demo": bool(record["is_demo"]),
        "source_layer": source_layer,
        "sufficient_data": True,
        "target": target,
        "station": station or "All Stations (City-Wide Mean)",
        "frequency": freq_label,
        "model_name": model_name,
        "model_label": model_label,
        "horizon_hours": horizon_hours,
        "horizon_steps": horizon_steps,
        "train_count": int(split_idx),
        "test_count": int(len(test_vals)),
        "total_points": int(n_total),
        "metrics": {
            "mae": mae,
            "rmse": rmse,
            "r2": r2,
            "mape_pct": mape,
        },
        "chart_series": chart_points,
        "test_comparison": test_comparison[-60:],
        "future_forecast": future_table,
        "methodology_note": (
            "Metrics (MAE, RMSE, R2) are evaluated out-of-sample on the chronological held-out test partition "
            f"({int(round(test_ratio * 100))}% of observations) before projecting {horizon_steps} future {freq_label} steps."
        ),
    }

    if save_run:
        run_id = f"fc_{uuid.uuid4().hex[:10]}"
        with get_connection() as conn:
            conn.execute(
                """
                INSERT INTO forecast_runs (
                    id, dataset_id, target, station, model_name,
                    horizon_hours, metrics_json, result_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    run_id,
                    record["id"],
                    target,
                    station or "All Stations",
                    model_name,
                    horizon_hours,
                    json.dumps(result["metrics"]),
                    json.dumps({k: v for k, v in result.items() if k != "chart_series"}),
                    utc_now_iso(),
                ),
            )
        result["run_id"] = run_id

    return result
