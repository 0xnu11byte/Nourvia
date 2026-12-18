# Architecture

Training (Python): generate/validate -> chronological, kitchen/slot-specific features -> candidate search -> validation selection -> refit -> separate calibration -> untouched final holdout -> export JSON + SHA256. Independent seed/shift test is separate evidence.

Inference (Node 24): existing API authorization and idempotency -> history minimum 3 -> eligibility (explicit env + exact demo org, registration domain) -> verified cached portable model -> central rounded nonnegative count -> interval and reserve -> atomic forecast persistence and response. Default historical percentile provider unchanged; no Python process, LLM or training in Lambda. No new API or new dependencies. NOVA reads authorized forecast rows and uses deterministic calculations. ForecastReference is unindexed in existing kitchen partition; latest retrieval bounded to 100 entries, exact IDs scope checked via base row.
