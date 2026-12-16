# Consolidation release ledger

Baseline and public Pages revision d6c6b8089b8992441a8c3daf17b64a6a55687206. Dedicated branch consolidation/release-validation. Release gates remain open.

| Finding | Regression evidence |
|---|---|
| Divergent odd integrals returned their principal value. Tiny divergent tails passed absolute tolerances. | Separate infinite tails and scale their absolute error allowance. Divergent, reversed, Gaussian and Cauchy controls in improper-integral.test.mjs. |
| Large-distance probes mistook periodic samples for limits. | Rational degree and leading coefficient, compositional limits, unresolved fallback. SymPy corpus includes 600 direction and scale variants. |
| Solvers lost denominator exclusions and misidentified user variables as integer parameters. Conditional answers evaluated invalid branches. | Source restrictions, explicit generated symbols and Boolean guards. Re-evaluated the quadratic predicate at 625 integer parameter/input tuples. |
| Inverse binomial rounded a median of 6 up to 7. Extreme complementary probabilities rounded to zero. | Exact discrete boundary comparison, independent integer convolution, high-precision density and inverse controls. |
| Saved symbolic results could prevent document recovery. Navigation lost unfinished input. | Round-trip tests for symbolic int, long piecewise expressions and page-local drafts. |
| The spelling reviewer changed an inequality's AND to rand. Browser extrema missed the reference tolerance for a difference of exponentials. | Parser keyword inventory shared with spelling, locally checked turning-point interpolation. Replayed every exam fixture entry. |

Apple silicon, Node 24.11.1. Baseline 999 tests, candidate 1021. Build and both registry audits passed. On the same 1,400-entry seeded corpus the baseline matched 878 and the candidate matched 1,400. An initial paired run measured median/p95/p99 engine milliseconds of 0.256/4.054/14.469 and 0.276/2.074/6.983 respectively. Single-run timings vary with machine load. Reproduce with scripts/validate-engine.py and an optional baseline checkout argument.

Chromium replay of 760 typed or pasted fixture entries reached 760 matches after two corrections. See browser-exam-matrix.json for entries, results, manual steps when recorded, and timings. This run preceded the last integration tolerance change. The complete engine suite reran afterward. Three exam workflows including graph intersections and bounded area ran in Chromium, WebKit and Firefox. Production Chromium smoke initially failed clearing a distribution entry and passed on retry. A regression covers selection change preceding input on the branch.

Browser profile (15 fresh contexts per revision, 1280×800 Chrome, milliseconds, median/p95/p99): load 390/771/771 → 252/484/484, automation keystroke round trip 24/115/181 → 12/47/70, wheel plus two frame callbacks 67/86/175 → 67/69/151. These are observations under variable machine load. They do not isolate rendering costs. Run scripts/browser-profile.mjs against the two local builds.

Kernel spike in an isolated Node install: Nerdamer 2.1.0 returned only x=0 for a*x=0 and only the positive numerical root for x^(2/3)=2. Algebrite 1.4.0 roots returned 0 for a*x and rejected the fractional power. Math.js 15.3.0 simplified the expressions but supplied no solution sets in that comparison. Retained the local worker and used SymPy independently. Giac/WASM and browser SymPy deployment costs remain unmeasured.

Open gates include full natural-workflow review of older papers, eight partial 2026 parts, general parameter and domain completeness, extended-session memory, native interaction parity, Windows/Linux hardware and exhaustive visual review. No promotion authorized by this ledger.

The rightmost result in the first history row changed from 7 to 6 at the inclusive binomial median. [Baseline screenshot](quantile-baseline.png) · [Candidate screenshot](quantile-candidate.png)
