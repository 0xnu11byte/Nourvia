# Evaluation

All meal metrics below are synthetic, not measured savings or accuracy guarantees. See generated CSV/JSON and synthetic_evaluation.png in ml/reports.

On 2,457 untouched labels: existing production median MAE 14.005, WAPE 8.475%; portable GradientBoost MAE 10.516, RMSE 14.002, WAPE 6.364%, bias +0.809 portions. HistGradientBoost achieved MAE 10.186, WAPE 6.164% but no validated portable export; chosen champion balances chronological validation and integration. Full model and baseline metrics CSV includes raw shortage, excess, days, worst case, latency and portable sizes.

80% nominal symmetric residual interval: absolute error radius 17 from calibration 811; observed test coverage 81.24%, unseen kitchen independent shifted seed 76.76%. Conditional coverage varies; not guaranteed. Independent shift MAE 12.09 and WAPE 7.60%. Reserve +7 portions from empirical 75th residual quantile with illustrative shortage:excess penalty 3:1; test point policy shortage 11,925/excess 13,913 vs full reserve 6,051/25,238. Reserve is capacity, not automatically cooked food. What-if reports counts/means from calibration residual scenarios, not probabilities or actual waste.

Reference PDF median/forest MAE 19.54/8.21, WAPE 12.10/5.08; approximation measured 22.10/8.11 and 13.57/4.98. Different date start, coefficients and RNG, cannot call exact reproduction. Original shortage/excess reported in PDF; approximation metrics and fixed 0/12/18 reserve in benchmark_results.json.

Reproduce extended subgroup and distribution summaries using `python ml/eda.py` (synthetic_eda.json, holdout_subgroups.csv). Per-row batch timings in model_comparison.csv are local sklearn batch throughput, not end-to-end inference; artifact sizes are estimated compact JSON serialization for each portable candidate. Selected complete runtime artifact including calibration 127,481 bytes. HGB does not have a portable size measurement. Node native prediction measured 2,000 calls: p50 0.003425 ms, p95 0.012669 ms, load ~1.13 ms, process RSS ~63 MB including Node; not Lambda memory/latency guarantees.
