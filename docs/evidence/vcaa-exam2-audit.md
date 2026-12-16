# VCAA Mathematical Methods Exam 2 audit, 2016–2026

Reviewed the standard November Exam 2 papers from 2016 to 2026 and the 2026 Northern Hemisphere Timetable (NHT) Exam 2. The 2026 sources include both official assessment guides and the published NHT report. The inventory records the official download URLs, SHA-256 hashes, and question and subpart identifiers. The 2016–2022 papers cover the previous study design. The 2022 paper and report redact Section B Question 4(e)(ii). [VCAA archive](https://www.vcaa.vic.edu.au/assessment/vce/examination-specifications-past-examinations-and-examination-reports/mathematical-methods) · [Source inventory](../../tests/fixtures/exam2-inventory.json)

| Year | Question and subpart identifiers | Identifiers exercised in the calculator | Calculator assertions | Notes only |
| --- | ---: | ---: | ---: | ---: |
| 2016 | 53 | 48 | 62 | 5 |
| 2017 | 55 | 49 | 56 | 6 |
| 2018 | 59 | 58 | 72 | 1 |
| 2019 | 57 | 54 | 63 | 3 |
| 2020 | 59 | 56 | 68 | 3 |
| 2021 | 57 | 56 | 67 | 1 |
| 2022 | 58 | 54 | 56 | 4 |
| 2023 | 58 | 55 | 55 | 3 |
| 2024 | 63 | 60 | 73 | 3 |
| 2025 | 55 | 52 | 72 | 3 |
| **2016–2025** | **574** | **542** | **644** | **32** |
| 2026 | 61 | 53 | 70 | 8 |
| 2026 NHT | 58 | 39 | 46 | 19 |
| **Current total** | **693** | **634** | **760** | **59** |

An identifier counts as exercised when at least one expression derived from that part runs through the same calculator engine as the workbench. Some entries check a supporting calculation, verify a numeric specialization of a symbolic result, or use a documented hand transformation. Notes also account for interpreting diagrams, explaining a result, setting up a model, and the redacted part. The fixture labels identify those cases. The full suite also exercises graph analysis, editor, and calculator commands independently of the exam fixtures. [Exam fixtures](../../tests/fixtures) · [Test runner](../../tests/vcaa-exam2.test.mjs)

Run the exam checks locally with Node.js 22 or later.

```sh
node --test tests/vcaa-exam2.test.mjs
```

## 2026 workflow coverage

Each new record includes the expected workflow, its classification, and any manual steps or known limitations. The status describes the calculation required for the exam part. A written explanation, diagram annotation, or proof can still be part of the assessed answer.

| Paper | Full | Alternative | Partial | Unsupported | Calculator-independent |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2026 standard | 21 | 26 | 6 | 0 | 8 |
| 2026 NHT | 19 | 18 | 2 | 0 | 19 |
| **Total** | **40** | **44** | **8** | **0** | **27** |

- **Full** runs the natural calculator computation for the requested result.
- **Alternative** obtains the complete calculation through a valid transformation, reformulation, or manual selection among computed branches.
- **Partial** verifies a subcalculation, an approximate form where exact was required, or a parameter specialization. The remaining calculation requires further work.
- **Unsupported** would apply when the calculator contributes no meaningful calculation to a calculator-relevant part.
- **Calculator-independent** applies to reasoning about diagrams or algebraic structure where computation adds little.

Of the 92 calculator-relevant 2026 identifiers, 84 have full or alternative calculator coverage. The 2016–2025 baseline uses the earlier exercise-or-notes metric. Its entries still need a consistent five-way workflow review before pooling coverage percentages across years. The 2026 labels use the official assessment guides. The documented TI workflow and independently derived exam calculations informed the entries. Physical TI output captures are unavailable for these specific fixtures. Local Chromium and WebKit runs also verified the four stationary times (standard B2(a)(ii)), both inverse-curve intersections and shaded area (standard B5(e)), and the binomial CDF menu with inclusive count bounds (NHT B3(b)(iv)). [2026 standard fixture](../../tests/fixtures/exam2-2026.mjs) · [2026 NHT fixture](../../tests/fixtures/exam2-2026-nht.mjs) · [TI CAS Reference Guide](https://education.ti.com/html/webhelp/EG_TINspireCode/EN/Subsystems/RG_NspireCAS_EN/Content/Splash_Page/Splash_EG_NspireCAS.htm)

## Fixed workflows

| Exam part | Workflow |
| --- | --- |
| 2016 B1(f), 2022 B5(e), 2025 A2 | Find all branches of bounded trig equations, including a same-phase sine/cosine sum and standard radical arguments. Preserve exact multiples of π. |
| 2016 A5, B4(b)(i), 2017 B4(b) | Solve with the inverse input left symbolic and retain the domain restrictions of the original equations. The rational inverse retains the excluded pole and may show a branch with contradictory equalities. |
| 2016 B4(e)(i), B4(f)(i), 2017 B1(d)(i–ii) | Compute the parameterized intersection branches, a symbolic antiderivative, and the exact parameterized area. The student still selects the in-domain branch, divides the rational integrand, or substitutes a new integration variable where specified by the fixture. |
| 2018 B1(g), 2024 B1(a) | Factor a parameterized derivative and solve its factored equation. Also solve products of symbolic linear factors and retain the real-root condition for supported symbolic quadratics. |
| 2018 B3(e), 2019 B1 | Solve inside nested derivative expressions and recover stationary points when a common exponential factor is strictly positive. |
| 2020 B3(c), B4(e)(iii) | Numerically solve a distribution equation for an unknown parameter and an equation containing integrals with moving bounds. |
| 2020 B5(d)(ii) | Resolve a chained rational inequality with three irrational cubic endpoints in automatic mode. Keep the pole exclusions and endpoint inclusivity. |
| 2022 B4(a), 2024 A1 | Evaluate one-sided limits at real logarithmic domain boundaries, including positive and negative infinity. |
| 2019 B1(b)(iii), 2023 A14, B1(b–d), B3(g) | Find the exact threshold for a vertical shift, count all tangents through the given intercept, compute both stationary coordinates and all three cubic intersections, and check both repeated-root cases. Solve for the relevant values and apply the stated domain or interpret the result where the paper requires an explanation. |
| 2023 A20 | Use exact inverse-trig boundaries for the reciprocal radical in the common composition domain. Apply the log restriction and select the largest surviving component. |
| 2023 B4(i) | Integrate the full trigonometric density for the exact mean using an affine square-root substitution and integration by parts. The exact result can retain unevaluated elementary operations. |
| 2023 B5(c), 2024 A5 | Find both bounded roots of an exponential curve against a line and recover an extremum near the finite edge of an unbounded search. |
| 2025 B4(e)(ii), B4(f)(i–ii), B4(g)(i–ii) | Compute the tangent after a Newton step, obtain the symbolic tangent at an arbitrary point, and solve the full derivative equation for the intercept extrema. For cubic contact, recover the scaled coefficients from a linear system and use the returned list directly in the area calculation. |
| 2026 A3, B2(b)(i–iii) | Select a piecewise branch using an exact π input and retain the symbolic equilibrium and stationary families with the zero-frequency case. |
| 2026 B2(c)(i–ii) | Integrate products of affine exponentials and sine or cosine and retain exact boundary values for the area and ratio. |
| 2026 A8, B3(a), B5(a)(ii) | Evaluate one-sided limits at an exact trigonometric coordinate, an open logarithmic endpoint, and a square-root pole. |
| 2024 B2(a), 2026 NHT B1(e) | Differentiate the full piecewise rule with an undefined derivative at the verified kink. Evaluate an antiderivative at a supplied function argument. |

## Remaining calculator gaps

| Exam part | Current route |
| --- | --- |
| 2016 B4(e)(i), B4(f)(i) | The calculator supplies the symbolic roots with the pole excluded and the antiderivative after division. Choosing the branch on x>−k and reducing the definite area under k>1 still require algebra. |
| 2025 B2(f)(ii) | Substitute a product variable, solve the resulting linear equations, and divide to recover the original parameter. General nonlinear systems can still require a substitution or initial guesses. |
| 2026 B3(d)(i–ii) | Use logarithm identities and the positive input domain to solve the parameterized intersection and simplify the gradient. The fixture verifies a parameter specialization. |
| 2026 B5(f) | Use the positive-domain minimum to derive the threshold for two intersections. The calculator verifies that threshold numerically. |
| 2026 NHT A20, B3(a)(i) | The exact symbolic cylinder optimum needs algebraic work after numerical verification. Included and excluded values on a jump in a piecewise density need manual graph annotation. |

Mixed-frequency stationary-point checks are in the separate solver suite. They verify six roots per period of `sin(x)+cos(x/3)` by substitution and compare seven other harmonic equations against independently derived product-to-sum solution sets. The exam coverage counts exclude these supplementary checks. [Solver tests](../../tests/solver.test.mjs)

Numerical searches use finite work limits and bounded sampling. The fixtures check the supplied exam regions and assumptions. The engine can still require separate intervals, an explicit domain, or a change of variables for other problems.
