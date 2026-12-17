"""Professional PDF, CSV, and Excel report generator."""

import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict

import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import REPORTS_DIR
from app.database.db import get_connection, utc_now_iso
from app.services.dataset_loader import load_dataset_dataframe
from app.services.insights_service import compute_automated_insights


def _styled_table(data, col_widths=None):
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f2942")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#e2f1f8")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("ALIGN", (0, 0), (-1, -1), "LEFT"),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return tbl


def generate_report(dataset_id: str | None = None, fmt: str = "pdf") -> Dict[str, Any]:
    fmt = fmt.lower().strip()
    if fmt not in ("pdf", "csv", "xlsx"):
        fmt = "pdf"

    insights = compute_automated_insights(dataset_id=dataset_id)
    if insights.get("empty"):
        raise ValueError("Cannot generate report: dataset has no valid observations.")

    ds_id = insights["dataset_id"]
    h = insights["highlights"]
    report_id = f"rep_{uuid.uuid4().hex[:10]}"
    timestamp_tag = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"bengaluru_aq_report_{timestamp_tag}.{fmt}"
    out_path = REPORTS_DIR / filename

    if fmt == "csv":
        rows = []
        for st in insights["spatial_rankings"]:
            rows.append(
                {
                    "Dataset": h["dataset_name"],
                    "Data_Type": "DEMO_DATA" if h["is_demo"] else "USER_UPLOADED_DATA",
                    "Station": st["Station"],
                    "Rank": st["rank"],
                    "Observations": st["observations"],
                    "Avg_AQI": st["avg_aqi"],
                    "Max_AQI": st["max_aqi"],
                    "Avg_PM25": st["avg_pm25"],
                    "Avg_PM10": st["avg_pm10"],
                    "Avg_NO2": st["avg_no2"],
                    "Avg_SO2": st["avg_so2"],
                    "Avg_O3": st["avg_o3"],
                    "Elevated_AQI_Hours_Pct": st["elevated_pct"],
                }
            )
        pd.DataFrame(rows).to_csv(out_path, index=False)

    elif fmt == "xlsx":
        df_raw, _, _ = load_dataset_dataframe(dataset_id=ds_id)
        with pd.ExcelWriter(out_path, engine="openpyxl") as writer:
            overview_df = pd.DataFrame(
                [
                    {"Metric": "Dataset Name", "Value": h["dataset_name"]},
                    {"Metric": "Origin", "Value": "DEMO DATA (Synthetic)" if h["is_demo"] else "Uploaded Dataset"},
                    {"Metric": "Total Observations", "Value": h["total_observations"]},
                    {"Metric": "Monitoring Stations", "Value": h["total_stations"]},
                    {"Metric": "Date Range", "Value": f"{h['date_start']} to {h['date_end']}"},
                    {"Metric": "Mean AQI", "Value": h["avg_aqi"]},
                    {"Metric": "Mean PM2.5", "Value": h["avg_pm25"]},
                    {"Metric": "Mean PM10", "Value": h["avg_pm10"]},
                    {"Metric": "Highest Recorded AQI", "Value": h["highest_aqi"]},
                ]
            )
            overview_df.to_excel(writer, sheet_name="Overview", index=False)
            pd.DataFrame(insights["spatial_rankings"]).to_excel(writer, sheet_name="Station_Analysis", index=False)
            pd.DataFrame(insights["aqi_correlations"]).to_excel(writer, sheet_name="Pollutant_Correlations", index=False)
            pd.DataFrame(insights["anomalies"].get("anomalies", [])).to_excel(writer, sheet_name="Anomalies", index=False)
            if insights["forecast"].get("sufficient_data"):
                pd.DataFrame(insights["forecast"].get("future_forecast", [])).to_excel(writer, sheet_name="Forecast", index=False)
            pd.DataFrame(insights["research_questions"]).to_excel(writer, sheet_name="Research_Questions", index=False)

    else:  # pdf with all 10 required sections
        doc = SimpleDocTemplate(
            str(out_path),
            pagesize=A4,
            rightMargin=0.6 * inch,
            leftMargin=0.6 * inch,
            topMargin=0.6 * inch,
            bottomMargin=0.6 * inch,
        )
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "TitleCustom", parent=styles["Title"], textColor=colors.HexColor("#0d4f4f"), fontSize=18, spaceAfter=6
        )
        h2_style = ParagraphStyle(
            "H2Custom", parent=styles["Heading2"], textColor=colors.HexColor("#0f2942"), fontSize=12, spaceBefore=12, spaceAfter=5
        )
        body_style = ParagraphStyle("BodyCustom", parent=styles["Normal"], fontSize=9.5, leading=13.5, spaceAfter=5)
        warn_style = ParagraphStyle(
            "WarnCustom", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#9a3412"), backColor=colors.HexColor("#ffedd5"), borderPadding=6
        )

        story = []
        # 1. Project Title
        story.append(Paragraph("Bengaluru Air Quality Analysis and Forecasting Using Big Data Analytics", title_style))
        story.append(Paragraph("Department of Artificial Intelligence and Data Science | BMS College of Engineering", body_style))
        story.append(Paragraph(f"Generated on: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} | Analytical Source: {h['source_layer']}", body_style))
        if h["is_demo"]:
            story.append(Spacer(1, 4))
            story.append(
                Paragraph(
                    "NOTICE: This report was generated using synthetic DEMO DATA for system testing and demonstration. It does not represent live CPCB/KSPCB station observations.",
                    warn_style,
                )
            )
        story.append(Spacer(1, 8))

        # 2. Dataset Description
        story.append(Paragraph("2. Dataset Description", h2_style))
        story.append(
            Paragraph(
                f"Active Dataset: <b>{h['dataset_name']}</b> (ID: {ds_id}). Coverage spans from <b>{h['date_start']}</b> to <b>{h['date_end']}</b> across <b>{h['total_stations']}</b> monitoring stations and <b>{h['total_observations']}</b> valid observations.",
                body_style,
            )
        )

        # 3. Dataset Statistics
        story.append(Paragraph("3. Dataset Statistics", h2_style))
        stats_rows = [
            ["Metric", "Calculated Value"],
            ["Total Monitoring Stations", str(h["total_stations"])],
            ["Total Cleaned Observations", str(h["total_observations"])],
            ["Average AQI", str(h["avg_aqi"])],
            ["Highest Recorded AQI", str(h["highest_aqi"])],
            ["Average PM2.5 (ug/m3)", str(h["avg_pm25"])],
            ["Average PM10 (ug/m3)", str(h["avg_pm10"])],
        ]
        story.append(_styled_table(stats_rows, col_widths=[2.8 * inch, 3.8 * inch]))

        # 4. Data Preprocessing Summary
        story.append(Paragraph("4. Data Preprocessing Summary", h2_style))
        cs = h.get("cleaning_summary") or {}
        if cs:
            clean_rows = [
                ["Preprocessing Check", "Result"],
                ["Original Raw Records", str(cs.get("original_rows", "N/A"))],
                ["Cleaned Records", str(cs.get("cleaned_rows", "N/A"))],
                ["Duplicates Removed", str(cs.get("duplicates_removed", 0))],
                ["Invalid Timestamps Removed", str(cs.get("invalid_timestamps_removed", 0))],
                ["Missing Values Handled", str(cs.get("missing_values_handled", 0))],
                ["Inconsistent Station Names Standardized", str(cs.get("inconsistent_stations_fixed", 0))],
                ["Missing Strategy", str(cs.get("missing_strategy", "N/A"))],
            ]
            story.append(_styled_table(clean_rows, col_widths=[2.8 * inch, 3.8 * inch]))
        else:
            story.append(Paragraph("Dataset analyzed directly; run Cleaning & PySpark Pipeline for full preprocessing audit metrics.", body_style))

        # 5. Temporal Analysis
        story.append(Paragraph("5. Temporal Analysis (RQ2)", h2_style))
        for obs in h.get("temporal_observations", []) or ["Temporal profiles computed for hourly, daily, weekly, and seasonal intervals."]:
            story.append(Paragraph(f"• {obs}", body_style))

        # 6. Spatial Analysis
        story.append(Paragraph("6. Spatial / Station-Wise Analysis (RQ1)", h2_style))
        sp_rows = [["Rank", "Station", "Obs", "Avg AQI", "Avg PM2.5", "Avg PM10", "AQI > 100 (%)"]]
        for st in insights["spatial_rankings"][:12]:
            sp_rows.append(
                [
                    str(st["rank"]),
                    str(st["Station"]),
                    str(st["observations"]),
                    str(st["avg_aqi"]),
                    str(st["avg_pm25"]),
                    str(st["avg_pm10"]),
                    f"{st['elevated_pct']}%",
                ]
            )
        story.append(_styled_table(sp_rows))

        # 7. Pollutant Analysis
        story.append(Paragraph("7. Pollutant-AQI Correlation Analysis (RQ3)", h2_style))
        corr_rows = [["Pollutant", "Pearson r vs AQI", "Direction", "Strength"]]
        for c in insights["aqi_correlations"]:
            corr_rows.append([c["pollutant"], str(c["correlation"]), c["direction"], c["strength"]])
        story.append(_styled_table(corr_rows, col_widths=[1.6 * inch, 1.6 * inch, 1.6 * inch, 1.8 * inch]))
        story.append(Paragraph("Note: Pearson correlation measures linear statistical co-variation and does not imply standalone physical causation.", body_style))

        # 8. Anomaly Detection
        story.append(Paragraph("8. Anomaly Detection Results (RQ4)", h2_style))
        asum = h["anomaly_summary"]
        story.append(
            Paragraph(
                f"Target: <b>{asum['target']}</b> | Method: <b>{asum['method']}</b> | Upper Threshold: <b>{asum['threshold_upper']}</b> | Detected Spikes: <b>{asum['anomalies_count']}</b> ({asum['anomaly_pct']}% of observations). Statistical anomalies are distribution-based outliers and not automatically CPCB regulatory violations.",
                body_style,
            )
        )

        # 9. Forecasting Results
        story.append(Paragraph("9. Forecasting Results (RQ5)", h2_style))
        fsum = h["forecast_summary"]
        if fsum.get("sufficient_data") and fsum.get("metrics"):
            m = fsum["metrics"]
            story.append(
                Paragraph(
                    f"Target: <b>{fsum['target']}</b> | Model: <b>{fsum['model_label']}</b> | Horizon: <b>{fsum['horizon_hours']} hours</b> | Out-of-sample Test Metrics: MAE = <b>{m['mae']}</b>, RMSE = <b>{m['rmse']}</b>, R2 = <b>{m['r2']}</b>.",
                    body_style,
                )
            )
        else:
            story.append(Paragraph(insights["forecast"].get("message", "Insufficient continuous data for forecasting."), body_style))

        # 10. Conclusions
        story.append(Paragraph("10. Conclusions & Research Question Summary", h2_style))
        for rq in insights["research_questions"]:
            story.append(Paragraph(f"<b>{rq['rq']} — {rq['question']}</b><br/>{rq['finding']}", body_style))

        doc.build(story)

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO generated_reports (id, dataset_id, format, file_path, filename, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (report_id, ds_id, fmt, str(out_path), filename, utc_now_iso()),
        )

    return {
        "report_id": report_id,
        "dataset_id": ds_id,
        "format": fmt,
        "filename": filename,
        "download_url": f"/api/reports/download/{report_id}",
    }
