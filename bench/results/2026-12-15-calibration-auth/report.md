# Calibration fit (2026-12-15)

- Fit set: `bench/results/2026-11-26-auth2-dev`
- Check set: `bench/results/2026-11-26-auth2-holdout` (never used by the fit)
- Backend fingerprint: `64219e54c725bb176157e0d2905bd3133401ee592ac4504660e5a8bf7310737a`
- Read from the variant that holds today's text, fit set: `touches_auth` from `h_option`
- Read from the variant that holds today's text, check set: `touches_auth` from `h_option`
- Method: Platt scaling per question, p' = σ(a · logit(p) + b), on the p of the sent question, with Platt's smoothed targets; adopted when a > 0 and the check set's log-loss goes down

Values are raw → calibrated. Lower is better for log-loss, Brier and ECE; AUROC does not change with calibration.

| question | a | b | fit n (pos.) | check n (pos.) | log-loss fit | log-loss check | Brier check | ECE check | AUROC check | decision |
|---|--:|--:|--:|--:|---|---|---|---|--:|---|
| hardcoded_secret | | | | | | | | | | kept as it comes: not measured in the fit set |
| injection_risk | | | | | | | | | | kept as it comes: not measured in the fit set |
| touches_auth | 0.6755 | -1.4709 | 118 (10) | 121 (14) | 0.043 → 0.037 | 0.083 → 0.086 | 0.025 → 0.025 | 0.040 → 0.041 | 0.995 | kept as it comes: the log-loss does not go down on the check set |
| weakens_tests | | | | | | | | | | kept as it comes: not measured in the fit set |
| adds_tests | | | | | | | | | | kept as it comes: not measured in the fit set |
| breaks_api | | | | | | | | | | kept as it comes: not measured in the fit set |
| data_migration | | | | | | | | | | kept as it comes: not measured in the fit set |
| description_matches | | | | | | | | | | kept as it comes: not measured in the fit set |
| debug_leftovers | | | | | | | | | | kept as it comes: not measured in the fit set |

## Thresholds on the calibrated scale

On a calibrated question the reviewer still decides on the raw value against the policy's threshold, so every verdict stays as on the raw scale; it shows the threshold moved through the fit, next to the calibrated value.

| lane | rule | raw | calibrated |
|---|---|--:|--:|
| — | no rule on an adopted question | | |

## Reading it

The fit set has 10 positives in 118 answers (8.5%). The calibrated p is right for a mix of problems like the bench's; real commits have fewer, so on them it reads high.
