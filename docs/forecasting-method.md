# Forecasting method

The rule-based forecast starts with an EWMA over recent counts (`alpha = 0.35`, recent observations receive greater weight). The seed creates eight weeks of deterministic synthetic demand with weekday/weekend, meal-time, and bounded noise patterns; these rows are training/demo data, not observed campus orders.

The base estimate is multiplied by independently visible adjustments for mess rating, event type and attendance, curfew proximity, and optional weather. The application stores the point estimate, an 80% interval derived from recent absolute changes, confidence, and the top three factors. The point estimate is a heuristic; the interval is a planning band, not a calibrated guarantee.

The held-out harness uses rolling one-step EWMA predictions and reports MAPE over non-zero actuals and signed mean error (bias). The acceptance threshold is MAPE ≤ 30% on deterministic synthetic history. Zero actuals are omitted from MAPE to avoid undefined percentage errors; their absolute prediction error remains visible in bias. Recalibrate with consented real campus aggregates before operational use.
