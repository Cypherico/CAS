# Methods reliability verification

Baseline revision 71017e8 passed all 870 Node tests and five live Chromium calculator workflows. The inspection covered the parser and value types, symbolic and numerical solvers, calculus, graphs, distributions and spreadsheet statistics, document state, worker and service worker, browser tests, compatibility inventory, and exam fixtures. The application has no runtime package dependencies. [Baseline revision](https://github.com/137757/CAS/tree/71017e8) · [VCAA study design](https://www.vcaa.vic.edu.au/curriculum/vce-curriculum/vce-study-designs/mathematical-methods/vce-mathematical-methods) · [TI CAS reference](https://education.ti.com/html/webhelp/EG_TINspireCode/EN/Subsystems/RG_NspireCAS_EN/Content/Splash_Page/Splash_EG_NspireCAS.htm)

## Remediation order and evidence

| Priority | Verified defect | Change |
| --- | --- | --- |
| 1 | Numerical searches could report an underflow plateau as a root. Rounding could move an exact root across a restricted interval boundary. | Verify local numerical candidates, report zero runs and incomplete searches, use exact bounds for exact candidates, and preserve small inverse-trig offsets near ±1. |
| 2 | Bounded transcendental equations could report just one candidate. Symbolic quadratics could lose degree-drop cases or all branches of a two-variable system. | Add a bounded adaptive search for crossings and tangencies while preserving TI’s single-result nSolve. Both refine minima of the absolute residual and reject the reported near-miss and sign-changing pole controls. Keep degree-drop conditions and use a resultant with substitution checks for supported quadratic systems. [TI nSolve reference](https://education.ti.com/html/webhelp/eg_tinspire/en/Subsystems/EG_RefGuide_CAS/Content/M_RefGuide/RG_alpha_N.HTML) |
| 3 | Kinks, log domains, piecewise joins and even-order poles could give incorrect derivatives or limits. Step integrals could fail or lose accuracy. | Split supported affine piecewise intervals, use one-sided branch semantics, preserve the real domain at derivative points, and use exact antiderivatives when verified by numerical integration. |
| 4 | A removable hole could appear continuous and be selected as an intersection. A one-sided jump could be selected as a maximum. | Use source-derived exclusions, adaptive sampling, and distinct treatment of joins and attained extrema. Calculator and Graphs share the adaptive derivative. Verify the Tangent route at 8 → 1 → 8. [TI graph tangent workflow](https://education.ti.com/html/eguides/nspire/EG_Nspire/EN/content/m_graphs/gra_creating_points_and_lines.HTML) |
| 5 | Intermediate arithmetic overflowed on representable normal distribution results. Browser reload discarded work, including during offline use. | Use stable normal standardization and quantile scaling. Recover one versioned local browser document with its active page, settings and Calculator draft. |
| 6 | The examination inventory ended in 2025. | Add the 2026 standard and NHT papers, verify representative browser workflows, and record natural and alternative workflows and remaining gaps. [Exam audit](vcaa-exam2-audit.md) |
| 7 | A mixed-frequency stationary equation returned one numerical candidate. Indexed linear-solver results could not be used in a new calculation. | Reduce supported harmonics to a polynomial and isolate the real roots, including tangencies and the omitted half-turn. Read one-based list and matrix elements through the existing subscript syntax. Use both changes to strengthen verbatim and symbolic exam checks. [Exam audit](vcaa-exam2-audit.md) |
| 8 | A shifted fractional power fell back to a single numerical branch. Exact Newton iterations repeated large powers and quotients. | Isolate a rational power after rearranging the equation. Keep parity and domain guards, and cancel powers in exact quotients only when the common base can be handled without losing singularities. |

## Independent checks and performance

Run `python3 scripts/validate-engine.py` in a development environment with SymPy and mpmath to reproduce the 800 seeded comparisons. The baseline passed 700 cases. Its remaining 100 cases needed exact integrals across piecewise steps. The revised engine passed all 800. The added JavaScript properties separately check polynomial roots and binomial probabilities derived from exact integer arithmetic. [Differential check](../../scripts/validate-engine.py) · [Reliability tests](../../tests/reliability.test.mjs)

Apple silicon with Node 24.11.1, same seeded batch and machine. Across three alternating runs, the median of the run medians and the median p95 were 0.160 and 4.522 ms at baseline, and 0.169 and 0.515 ms for the revised engine. The baseline tail includes cases that exhausted numerical integration. Browser input handling remained 0.2 ms at the median. A debounced 10 KB recovery write took 0.2–0.4 ms. [Browser recovery and timing](verification.md)

A separate engine-only timing of the reported mixed-frequency derivative equation used 25 warm-up calls and 150 measured calls per revision. The median fell from 2.404 ms at revision d6e9d8c to 1.133 ms while returning all six families. The same run measured 0.094 and 0.091 ms for an ordinary quadratic. Independent interval bisection confirmed all six base angles.

Sampling and identifying holes in Graphs took a median 1.48 → 1.88 ms for a quadratic, 3.08 → 2.35 ms for a removable rational hole, and 0.87 → 1.90 ms for a tangent-asymptote graph. These measurements cover curve sampling.

The browser suite exercises keyboard paths, editor navigation, distribution dialogs, graph bounds and tangent deletion, and offline recovery. Physical target-build comparisons cover selected menu routes, dialogs and templates. Full cross-platform and target-build parity remain unverified. [Browser suite](../../scripts/browser-smoke.mjs) · [Installed reference checks](verification.md)

## Boundaries

- Sampling can miss closely spaced roots, narrow features, or unknown discontinuities. The workbench labels sampled solutions as candidates, flags zero runs, and keeps nSolve as a single-result search.
- Parameter-dependent rational equations, general inverse and range determination, and nonlinear systems outside supported elimination and substitution cases remain limited. Unsupported piecewise predicates can leave calculus expressions unresolved. [Methods compatibility](../../compatibility/methods.md)
- Graph source analysis covers detected boundaries and holes. Arbitrary off-grid jumps can evade bounded sampling. Tangents are deletable measurements with finite two-sided slopes. Moving a geometric tangent along the curve remains open.
- Historic exam fixtures measure parts exercised. The 2026 fixtures also record how completely each workflow is supported. Full Methods examination coverage remains open. [Exam audit](vcaa-exam2-audit.md)
- SymPy and mpmath are development oracles. Calculator evaluation runs locally in the existing JavaScript worker.
