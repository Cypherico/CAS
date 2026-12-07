# Methods workspace verification

The build, compatibility audit, and 54 Node tests passed on Node 24.11.1. The macOS wrapper compiled on Apple silicon. Its native file dialogs were outside the browser verification run.

## Installed TI comparison

Inspected TI-Nspire CX CAS Student Software 6.3.0 on macOS 26.3.1. Used the installed Student keypad view and separate disposable TI documents for keyboard checks. Retained the original open document and wrote no TI documents to disk. The three supplied screenshots and the CAS reference PDF supplied additional examples.

| Reference workflow | Comparison and implementation |
| --- | --- |
| Calculator menus | The installed software opens Document Tools with Cmd+Shift+M. Verified Algebra → Solve System of Equations → Solve System and Solve Linear System in the installed app. Study CAS accepts that shortcut in the browser and retains its shorter Cmd+M / Ctrl+M chord. |
| System dialogs | The installed dialogs start with two equations and `x,y`, use closely aligned labels and an equation-count spinner, and place focus in the count field. Study CAS follows that layout with distinct titles and validates names before insertion. The count is capped at twelve by the local solver. Down moves between equation rows, as observed in the installed Calculator. Study CAS also allows Tab to advance through unfinished fields. |
| Math templates | In the installed Calculator, the derivative route 4 → 1 put the variable in the denominator and the expression in parentheses. Typing x, Tab, x³, Enter returned 3·x². The supplied palette and keypad reference established the small index on the nth root and the template key placement. Study CAS renders these with MathML, including selectable fields, in the editable line and accepts arrow-key navigation between the positioned fields. |
| Binomial distributions | The installed Calculator places Binomial PDF, Binomial CDF, Inverse Binomial, and Inverse Binomial N at A–D. Study CAS follows that order and offers scalar and two-row probability matrix results for both inverse commands. |
| Bounds and analysis | The installed Graphs view and supplied screenshot showed a live dashed guide and a lower-bound prompt. Study CAS uses a two-click lower/upper-bound workflow alongside typed bounds, shaded integrals and bounded areas, and on-plot extrema labels. Pointer zoom and drag-to-pan were verified in Study CAS. |
| Startup and deletion | The earlier build inspected in this comparison opened blank. Current browsers recover the active document, as detailed below. Browser tests cover opening and closing bracket deletion at the selected caret, including forward Delete and the virtual keypad. |

The original signed integral and extrema values, bracket/slot caret positions, system fixtures, and persistence checks were tested with independent expectations on the local app. A complete menu, key, and cross-platform differential audit remains open.

## Browser workflows

Playwright passed in headless Chrome against the loopback distribution. Tests cover both menu-chord code paths, numbered and lettered routes, bracket pairing and deletion, system dialog validation and cancellation, three-equation solving, decimal linear coefficients, graphical nth-root and derivative templates, graph point labels, two-click range selection, integral shading retained after zoom and pan, numeric and expression-based window entry, manual document import/export, legacy storage recovery, RAD/DEG, and offline calculation. All 19 formula tiles were measured for clipping at 1280 × 900 and 390 × 844 and their palettes visually reviewed. Tests also cover a held Mac modifier, spatial arrow navigation, undo/redo, and restoring an empty field after deletion.

[Workspace screenshot](workbench.png) · [Browser smoke test](../../scripts/browser-smoke.mjs) · [Methods tests](../../tests/methods.test.mjs) · [Compatibility notes](../../compatibility/methods.md)

The follow-up Graphs run verified one visible function row, plotting a labelled f2 expression, selectable curves, two-curve intersection selection, snap guides, shaded range previews, completed markers without dashed bounds, selectable sliders and measurement deletion, and Zoom Fit. Browser-simulated pinch events verified x-only scaling independently of wheel zoom.

The editor and distributions run verified contextual fraction entry, structural deletion and undo, the visible caret in superscripts and log bases, nested fractions and powers, the Binomial CDF and Inverse Binomial N shortcuts, and canonical command spelling in the input and calculation history. Engine tests check inverse binomial thresholds, rational equation exclusions, and exact derivatives with constant denominators.

The Graphs browser run verified inline exponent and base-log editing, visible curve selection during an intersection, a dragged coordinate label with its measured point still anchored, Delete and Backspace for selected measurements, and on-plot bounded-area labels. The Calculator run checked bold constants and defined variables, a subscript in a general trigonometric solution, and the held macOS Command appearance on the keypad.

The public HTTPS release passed the complete Chrome and WebKit browser workflows, including offline reload. A separate iPhone-size WebKit test verified keypad taps, calculation, and viewport fit. WebKit verification also identified and confirmed the fixes for rounding near a symmetric turning point and keyboard focus when selecting a slider. [Production site](https://137757.github.io/CAS/) · [GitHub Pages deployment](https://github.com/137757/CAS/actions/runs/47082982395)

## Responsive axes and two-curve analysis

The browser workflow checked plot label transforms at 1280 × 900 and 1040 × 760, with the SVG coordinate extent matching the rendered viewport. With two curves, Intersection opened at the lower-bound prompt, highlighted the pair and found `(2, 0)` between the chosen bounds. With three curves, the same command requested two distinct selections before asking for bounds. The bounded-area, label-drag, pan, zoom and document round-trip checks passed in the same run. See the [completed intersection](graphs-intersection.png).

The standalone build was regenerated and its packaged HTML was checked for the updated graph code. Its JavaScriptCore calculation check returned the exact result `1/3`. The graph workflow was exercised in Chromium.

The origin regression checks that `-3x` and `x²` return exactly `(0, 0)` with asymmetric bounds and either function order. It also checks the second intersection at `(-3, 9)` and a separate intersection at `(1e-20, 1e-20)`.

## Graph decimal display and numerical edge cases

The browser checked that the document page bar is above the plot, that key legends fit at desktop and phone widths, and that changing Graph decimal places formats a small trace coordinate as a decimal. Tests cover crossings, tangency at the origin, a one-sided jump, extrema close to interval bounds, a cusp with no derivative, a very large constant with a zero derivative, and a large finite integral. The full Calculator, solver and Methods test suites passed. This supplies regression evidence for those cases and does not certify numerical parity across all commands.

The numerical graph audit verified the intersection of `3x-6x` and `x^2` at `(0, 0)` for asymmetric bounds and both curve orders. Regression checks also cover repeated roots, removed points, very small nonzero coordinates, extrema near the search bounds, horizontal tangents, and area across multiple crossings. A separate 448-case sweep varied the curve order, translations and search windows for intersections, quartic zeros and turning points.

The input audit exercised all 19 template routes, each digit and letter key, and Shift with every letter. It checked square and nth roots in Calculator and Graphs, dotted multiplication, blank field sizing, and the blinking caret. Grouped powers, bracket insertion and asymmetric deletion are covered by editor and browser tests. The Calculator test enters a piecewise definition with a nested power, navigates between rules and domains, and checks the formatted result. The Graphs slider workflow checked review and selection of multiple parameters, cancellation, graph refresh, and deletion.

The template typography comparison used printed pages 1–2 and 5–7 of the CAS reference guide. Browser checks cover root sizing during caret movement, radicand font size and baseline, radical hook depth, the radical over a nested fraction, definite integral height relative to its bounds, limits centred over and under sum and product, and tile fit at desktop and narrow widths. [TI expression templates](https://education.ti.com/html/webhelp/EG_TINspireCode/EN/Subsystems/RG_NspireCAS_EN/Content/M_RefGuide/RG_Expression_Templates.htm)

The registry audit covers a valid worked example for every Calculator command and every Graphs-safe command. Chrome and WebKit also rendered each sample input and result. The audit verified matrix/vector signatures for `norm` and `unitV`, tested every Graphs analysis operation, and restored the documented CAS menu order beginning with Inflection at `6 → 5`. Root radicands share the surrounding expression baseline, and all four Derivative at a Point fields use the same placeholder styling. The current suite covers representative signatures and targeted edge cases. [TI expression templates](https://education.ti.com/html/webhelp/EG_TINspireCode/EN/Subsystems/RG_NspireCAS_EN/Content/M_RefGuide/RG_Expression_Templates.htm) · [TI Graphs shortcuts](https://education.ti.com/html/eguides/nspire/EG_NSPIRE_CAS_OLC/EN/Content/EG_OnlineCalc/M_OnlineCalc/M_Scratchpad/SC_Graphing_with_the_Scratchpad_CAS.HTML)

## Spreadsheet and Data & Statistics

Reviewed the local CAS Reference Guide sections for `invNorm` (printed p. 95), `LinRegMx` (pp. 99–100) and `OneVar` (pp. 128–129), and the official application help for named lists, numeric plot types and normal PDF overlays. These inform the mathematical and document flows. No target-build capture was used to verify the new layout.

`tests/data.test.mjs` checks formula linkage and circular references, save/reopen data, paired rows with omissions, fit and residuals, weighted histogram endpoints, quartiles, outliers, normal quantiles and category aggregation. The browser smoke script exercises named lists, formulas, Quick Graph, histogram selection, a Graphs scatter overlay and list use in Calculator.

The workflow checks also cover keyboard selection of adjacent spreadsheet columns, Data → Quick Graph and Plot Type → Histogram. The data tests check X–Y line order and a vertical dot plot from a single numeric Y list.

## Python page

TI's Python Workspaces and Run Menu describe the Editor to Shell transition, Run and Check Syntax & Save shortcuts. Study CAS stores program source in its document format and uses two views on the same page. Tests exercise indentation, running from the Editor, Shell evaluation, syntax errors, source restoration, and execution and allocation bounds.

Spreadsheet menu review used the official student area overview, the TI classroom screenshot of the Data submenu, and TI solutions 22610 and 23590 for the numbered Statistics routes. Browser smoke checks automatic row growth, the One-Variable Statistics wizard and Quick Graph through the Data menu. Unit tests cover column references, recalculation, optional frequency weights, and regression.

Data & Statistics leaves variable selectors on the axes and places plot type, frequency list, histogram settings and overlays in the application menu. Browser smoke checks that the axes are the only visible selectors, turns on regression through Analyze, then sets the histogram bin count through Plot Properties.

Additional menu checks cover closed-form probability examples, inverse distributions, extreme tails, list input, rational conversion, and signed remainder. Browser smoke exercises the Student t CDF dialog and Graphs Zoom Data, Zoom Box and Quadrant 1.

Spreadsheet regression checks cover weighted quadratic, cubic and quartic fits, the three log-transformed models, and the Median-Median Line. The browser workflow opens the Quadratic Regression wizard and checks its linked coefficients.

The math coverage suite checks rational reductions, signed arithmetic, trigonometric identities, polar and integer conversions, symbolic ODE solutions with conditions, Taylor and Laurent terms, kink detection, sliver probabilities, hypothesis alternatives, ANOVA and regression inference. The browser suite exercises linked confidence interval output in the spreadsheet, open inequality boundaries with shading, and graph-axis visibility.

Multiple-regression checks use a design with independently derived coefficients and F probability, compare leverage totals and interval widths, and reject collinear inputs. The browser workflow checks linked multiple-regression results. Graphs checks cover hide/show in the browser and persistence of hidden row indices.

Sinusoidal and logistic regression checks recover coefficients from independently sampled curves. Fixtures cover unequally spaced inputs with an initial period, category and frequency filters, residuals, and saved sinusoidal equations evaluated in degree mode. The browser workflow opens the logistic regression wizard from the spreadsheet Statistics menu and checks its result columns.

The rebuilt macOS app's JavaScriptCore calculator returned a logistic rate within 7×10⁻¹⁰ of the reference value and the exact roots 1, 2 and 3 for a cubic test equation.

### Browser document recovery

On deployed revision `71017e8`, an offline reload reset a document from DEG to RAD and lost its history and unfinished `2+` entry. The updated distribution restores all three and can calculate while offline. The full Chromium and WebKit workflows also verify active Graphs page recovery, stored graph equations, a Calculator template cursor position, legacy local document recovery, and protection against an older tab overwriting a newer save. The browser keeps one recovery copy for its current origin and profile. [Document tests](../../tests/session.test.mjs) · [Browser smoke test](../../scripts/browser-smoke.mjs)

On Apple silicon with Node 24.11.1 and headless Chromium, a loopback test of the old build and the recovery build measured median/95th-percentile warm calculator response of 1.4/2.7 ms and 1.3/2.3 ms, respectively, across 105 operations per build. The median/95th-percentile input handler time was 0.2/0.3 ms in both builds across 300 edits per build. The browser grouped the edits into one 10.1 KB write per run, with each measured storage write taking 0.2–0.4 ms. These timings describe the tested short expressions and document size.

## Command spacing and template boundaries

The previous Calculator mirror gave lowercase `tangentline` about 6 pixels less width than its displayed `tangentLine` spelling at the default desktop font size. The last letter overlapped the opening bracket. `ncr` had a similar gap of about 4.5 pixels. The stored editable command spelling and the mirror now agree, so the native caret and the visible text use the same character advances. Chromium and WebKit measured adjoining command and bracket edges for mixed-case calls in both plain and spatial entry. Regression checks also cover bold constants, implied multiplication before a root, coefficients next to powers, and fractions inside function arguments.

## Calculation startup and history latency

Chromium on Apple silicon, measured from Enter keydown to the history DOM update. With a 250 ms delay injected on the worker script and 450 ms of time to enter the expression, the median first calculation across five fresh contexts dropped from 298.2 to 8.3 ms. The dedicated worker starts while the workspace renders and remains available when switching pages with no calculation in progress. The progress message appears after 120 ms. Escape and the existing execution timeout still cancel a pending calculation.

A separate warm-browser run with 200 restored integral results measured about 43 ms before and 17 ms after at the median. The history view now reuses existing rows when adding or rotating through results, and rebuilds them when display precision or the set of defined names changes.
