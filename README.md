# Study CAS

**[Open Study CAS in your browser](https://cypherico.github.io/CAS/)**

GitHub Pages builds the `main` branch after its tests pass. You can check the deployed [source revision](https://cypherico.github.io/CAS/build-revision.txt).

Study CAS is an independent, open-source TI-Nspire CX II CAS-inspired computer algebra, graphing, geometry, spreadsheet, statistics, notes, TI-Basic, and Python workbench. Everything runs locally on your device with offline PWA installability and requires no account.

An animated mathematical overview is also available on the `/study/` landing page.

## Try it in two minutes

- **Calculator (`1`)**: Exact & approximate CAS (`solve`, `cSolve`, `factor`, `expand`, `derivative`, `integral`, `taylor`, `deSolve`, `laplace`, `ilaplace`, `grad`, `jacobian`, `hessian`), linear algebra (`det`, `rref`, `rank`, `eigVl`, `eigVc`, `lu`, `qr`, `svd`), Finance TVM Solver, Unit Converter, Matrix Creator, Piecewise Builder, and expandable deterministic `Steps`.
- **Graphs (`2`)**: Functions, relations, inequality shading, equation templates (Line, Parabola, Circle, Ellipse, Hyperbola), parametric, polar, sequences, Diff Eq slope fields with RK4/Euler trajectories, `Analyze Conics`, Geometry overlays, and interactive **3D Graphing** (`z1(x,y)`–`z4(x,y)`).
- **Geometry (`3`)**: Points, lines, segments, rays, vectors, circles, triangles, length/angle measurements, constructions (Midpoint, Perpendicular Bisector, Perpendicular/Parallel Line), and transformations.
- **Lists & Spreadsheet (`4`)**: Linked named lists, column formulas, `Generate Sequence`, `Data Capture`, `Function Table`, statistical calculations/tests, and CSV import/export.
- **Data & Statistics (`5`)**: Dot plots, box plots (with outlier toggle), histograms (custom bin width & alignment), normal probability plots, scatter/line plots, categorical `Group / Color By`, draggable `Movable Line` with residual squares, `Plot Function…`, and nonlinear regression overlays.
- **Notes (`6`)**, **Widget (`8`)**, **Program Editor (`9`)**, and **Python (`A`)**: Live CAS Math Boxes, STEM explorers/custom widgets, TI-Basic `Prgm`/`Func` editor + debugger, and an offline Python sandbox (`math`, `random`, `cmath`, `turtle`, `ti_plotlib`, `ti_draw`, `ti_system`) + debugger.
- **Documents & Portability**: Split-pane page layouts (`Full`, `Split Left/Right`, `Split Top/Bottom`, `2x2 Grid`), Variable & Function Manager, 40-step global Undo/Redo, browser File Library, `.cas.json` export/import, SVG/Markdown view exports, and an optional discreet BYOK OpenAI-compatible CAS Tutor under `Doc → Tools → CAS Tutor`.

Read the full **[User Guide](docs/USER_GUIDE.md)** for shortcuts, command examples, and workflows.

## Tips

- **Open the current page’s menu** with **Cmd+M** on macOS or **Ctrl+M** on Windows and Linux. In Calculator, press **3**, then **1** to insert `solve()`. The keypad’s **menu** button works if your browser intercepts the shortcut.
- **Choose exact or decimal results.** Press **Enter** to evaluate or **Cmd/Ctrl+Enter** to request an approximation. Use **RAD/DEG** to switch angle modes. Use Up and Down to browse calculation history and Enter to recall the selected item.
- **Enter fractions and templates.** Use **Cmd/Ctrl+/** for a stacked fraction or the **Templates** key beside **9** for roots, derivatives and integrals. Use the arrow keys or **Tab** to move between fields. **Right Arrow** leaves an exponent.
- **Reuse functions across pages.** Enter `define g(x)=x^2-4` in Calculator, then plot `g(x)` in Graphs in the same problem. For a parameter slider, try `ax+b` and select the variables to vary.
- **Move between pages.** Click the arrows beside the tabs or use **Ctrl/Cmd+Left/Right**. For a new Graphs page, press **doc → 4 → 4**. Use **doc → 5 → 6** to delete the current page.
- **Keep your work.** A fresh tab starts a blank document. Refreshing the same tab restores its document and draft. Use **Document → Save Document…** to export a copy you can reopen later. The calculator can reload offline after its first online load.

## Graphs, probability and data

Drag to pan or scroll to zoom. Use **Window** to set bounds, **Trace** to inspect a curve and **Table** to see values. With **Analyze Graph**, select the relevant curve or pair of curves, then click or type the bounds. The result stays on the plot after analysis.

![Study CAS Graphs with two plotted functions and their labelled intersection at (3, 5)](docs/screenshots/graphs.png)

In Calculator, **Menu → Probability → Distributions** opens entry dialogs for binomial and normal calculations. Binomial CDF includes both supplied bounds. Use **Lists & Spreadsheet** for linked data and **Data & Statistics** to explore it.

![Binomial CDF dialog with 20 trials, success probability 0.35, and inclusive bounds of 8 and 20](docs/evidence/binomial-dialog.png)

See the [numbered Document menu](docs/screenshots/document-menu.png) for the File, View, Insert, Page Layout and Settings routes.

## Run locally

Use Node.js 22 or later. From the repository, run:

```sh
npm run build
npm start -- --dist
```

Open the [local calculator](http://127.0.0.1:4173/) or the [local landing page](http://127.0.0.1:4173/study/). The server binds to loopback and the build has no third-party runtime dependencies. Use `npm start` to serve source files during development, or set `PORT=4174` if port 4173 is in use.

## Quick Start

- Open the active application menu with **Cmd+M** on macOS, **Ctrl+M** on Windows or Linux, or **menu** on the keypad.
- Use **+** (or **Doc → Insert**) to add pages (`1` Calculator, `2` Graphs, `3` Geometry, `4` Lists & Spreadsheet, `5` Data & Statistics, `6` Notes, `8` Widget, `9` Program Editor, `A` Python).
- Use **Doc → Page Layout** to split a page into 2 or 4 live panes sharing the same problem variables.
- See **[docs/USER_GUIDE.md](docs/USER_GUIDE.md)** for complete instructions across every app.

The existing optional macOS wrapper can still be built with `./native/build.sh` using Python 3 and the Apple Command Line Tools.



## Verify

```sh
npm test
npm run audit
npm run build
```

Run `node scripts/browser-smoke.mjs` with Playwright and Chromium installed. Set `STUDY_CAS_PLAYWRIGHT` to an external Playwright module path and `STUDY_CAS_CHROMIUM` to an existing browser binary when needed. Set `STUDY_CAS_URL=http://127.0.0.1:4173/` with the distribution server running to check the real origin and offline reload.

GitHub Pages publishes this fork’s main branch after its tests pass. [See the deployed source revision.](https://137757.github.io/CAS/build-revision.txt)

[User Guide](docs/USER_GUIDE.md) · [Methods compatibility and gaps](compatibility/methods.md) · [Known differences](compatibility/known-differences.md) · [Reliability validation](docs/evidence/reliability.md) · [Project status](STATUS.md) · [Reference index](references/README.md)

[Methods capabilities](compatibility/methods.md) · [Known differences](compatibility/known-differences.md) · [Reliability evidence](docs/evidence/reliability.md) · [Project status](STATUS.md) · [Reference index](references/README.md)

## Project structure

The `src/` directory groups the application into `core`, `algebra`, `calculus`, `finance`, `statistics`, `graphs`, `spreadsheet`, `python`, and `ui`. The `native/` directory contains the macOS wrapper, `scripts/` contains build and audit tools, `docs/` contains architecture notes and the User Guide, and `tests/` contains the automated test suite. Project references and compatibility records are in `references/` and `compatibility/`.
## CLI Mode

Run Study CAS directly in the terminal via `npm run cli` or `node bin/study-cas.mjs`:

```sh
# Interactive REPL (with tab-completion, multiline input, and persistent history)
npm run cli

# One-shot evaluation
node bin/study-cas.mjs -e "solve(x^2 - 5*x + 6 = 0, x)"
node bin/study-cas.mjs --approx --angle deg -e "sin(30)" --steps

# Batch scripts and piped stdin
node bin/study-cas.mjs -f script.cas
printf "a := 4\na^2 + 1\n" | node bin/study-cas.mjs
```

Inside the REPL, use dot-commands such as `.help`, `.vars`, `.delvar`, `.history`, `.mode`, `.angle`, `.digits`, `.complex`, `.steps`, `.latex`, `.pretty`, `.json`, `.time`, `.commands`, `.info`, `.plot`, `.table`, `.bench`, `.save`, `.load`, and `.export`.
