# Model card: simulation-gradientboost-42-v1

Intended purpose: explainable demonstration for one kitchen/date/slot. Not a real-data production model. 100% synthetic training/validation, zero real demand observations; 16,236 usable labels across all development/calibration/test dates, 1,284 excluded. Trained 2024-01-01 through 2025-08-06 (training+validation), final holdout 2025-09-12 through 2025-12-30. Three slots, registration domain 55–379, minimum 3 prior services. GradientBoostRegressor, 80 estimators, depth 3, learning rate .08, seed 42. Feature order and checksum embedded in artifact. Native portable tree inference; parity max error 1.71e-13 on 128 holdout rows and backend tests on 32 vectors. No real clinical, nutritional, safety, cost, or logistics recommendations.

Point/interval, reserve and scenario metrics as ML_EVALUATION. Intended users: demo judges and authorized test kitchen operator. Real pilot promotion requires representative pre-service features, consistently measured stockouts, temporal and group validation, uncertainty/policy calibration, monitoring, operator approval, deployment rollback and security review. No automatic promotion.

Runtime version includes the first 12 characters of the artifact SHA256 so changed model/calibration cannot masquerade as the same stored forecast. Current SHA prefix: 9330c492eae8.
