# Future ML integration

No model was trained, tuned, downloaded or evaluated for predictive accuracy.
backend/src/ai/forecast.ts exports ForecastProvider with
predict(workflow: Workflow, input: Fields): Promise<Fields>.
existingForecast delegates to the existing role-scoped /forecasts
operation. A later model implementation should validate input using the
ForecastInput contract, retrieve same-slot earlier services in the same
authorized kitchen, call the separately deployed predictor, and validate
the ForecastResult contract. Preserve modelVersion, reason, initial, low,
high and reserve. Compare to the current attendance percentile baseline.
Do not fabricate prediction data, silently substitute demo fixtures, or
let a language model compute unsupported forecasts. Use held-out service
history and document privacy, model error, fallback and drift.
