# Evaluation

> **Disclaimer:** All meal metrics below are synthetic and do not represent measured savings or accuracy guarantees. See the generated CSV/JSON files and `synthetic_evaluation.png` in `ml/reports` for full visualizations.

## Model Performance (2,457 Untouched Labels)

The chosen champion model (**Portable GradientBoost**) balances chronological validation performance with seamless runtime integration. While `HistGradientBoost` achieved slightly lower error, it lacks a validated portable export.

| Model | MAE | RMSE | WAPE | Bias | Export Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Existing Production Median** | 14.005 | — | 8.475% | — | Baseline |
| **Portable GradientBoost (Champion)** | **10.516** | **14.002** | **6.364%** | **+0.809 portions** | Validated JSON |
| **HistGradientBoost** | 10.186 | — | 6.164% | — | No portable export |

*Note: The full model and baseline metrics CSV includes raw shortage, excess, day counts, worst-case scenarios, latency, and portable artifact sizes.*

## Uncertainty, Shift & Reserve Policy

### Prediction Intervals & Distribution Shift
* **80% Nominal Symmetric Residual Interval:** Derived from an absolute error radius of **17** (from calibration set $n = 811$).
  * **Observed Test Coverage:** `81.24%`
  * **Unseen Kitchen (Independent Shifted Seed):** `76.76%` coverage (`12.09` MAE, `7.60%` WAPE).
  * *Caveat:* Conditional coverage varies and is not guaranteed.

### Reserve Policy Simulation
* **Buffer Sizing:** **+7 portions**, derived from the empirical 75th residual quantile using an illustrative `3:1` shortage-to-excess penalty ratio.
* **Test Set Impact:**
  * **Point Policy:** `11,925` shortage / `13,913` excess
  * **Full Reserve (+7):** `6,051` shortage / `25,238` excess
* *Operational Note:* Reserve represents prep capacity, not automatically cooked food. What-if simulations report counts and means across calibration residual scenarios rather than strict probabilities or actual physical waste.

## Reference Benchmark Comparison

Comparison against the reference PDF benchmarks (note that differing date starts, coefficients, and RNG seeds prevent an exact 1:1 reproduction):

| Metric | Reference PDF (Median / Forest) | Local Approximation (Median / Forest) |
| :--- | :--- | :--- |
| **MAE** | 19.54 / 8.21 | 22.10 / 8.11 |
| **WAPE** | 12.10% / 5.08% | 13.57% / 4.98% |

*Original shortage and excess figures are documented in the reference PDF; local approximation metrics and fixed reserve simulations (`0`, `12`, and `18` portions) are available in `benchmark_results.json`.*

## Artifacts, Reproducibility & Runtime Footprint

* **Reproducibility:** Regenerate extended subgroup and distribution summaries using:
  ```bash
  python ml/eda.py
