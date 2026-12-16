# Study CAS

**[Open Study CAS in your browser](https://cypherico.github.io/CAS/)**

GitHub Pages builds the `main` branch after its tests pass. You can check the deployed [source revision](https://cypherico.github.io/CAS/build-revision.txt).

Study CAS is an independent, open-source TI-Nspire CX II CAS-inspired computer algebra, graphing, geometry, spreadsheet, statistics, notes, TI-Basic, and Python workbench. Everything runs locally on your device with offline PWA installability and requires no account.

## What you can do

- **Calculator (`1`)**: Exact & approximate CAS (`solve`, `cSolve`, `factor`, `expand`, `derivative`, `integral`, `taylor`, `deSolve`, `laplace`, `ilaplace`, `grad`, `jacobian`, `hessian`), linear algebra (`det`, `rref`, `rank`, `eigVl`, `eigVc`, `lu`, `qr`, `svd`), Finance TVM Solver, Unit Converter, Matrix Creator, Piecewise Builder, and expandable deterministic `Steps`.
- **Graphs (`2`)**: Functions, relations, inequality shading, equation templates (Line, Parabola, Circle, Ellipse, Hyperbola), parametric, polar, sequences, Diff Eq slope fields with RK4/Euler trajectories, `Analyze Conics`, Geometry overlays, and interactive **3D Graphing** (`z1(x,y)`–`z4(x,y)`).
- **Geometry (`3`)**: Points, lines, segments, rays, vectors, circles, triangles, length/angle measurements, constructions (Midpoint, Perpendicular Bisector, Perpendicular/Parallel Line), and transformations.
- **Lists & Spreadsheet (`4`)**: Linked named lists, column formulas, `Generate Sequence`, `Data Capture`, `Function Table`, statistical calculations/tests, and CSV import/export.
- **Data & Statistics (`5`)**: Dot plots, box plots (with outlier toggle), histograms (custom bin width & alignment), normal probability plots, scatter/line plots, categorical `Group / Color By`, draggable `Movable Line` with residual squares, `Plot Function…`, and nonlinear regression overlays.
- **Notes (`6`)**, **Widget (`8`)**, **Program Editor (`9`)**, and **Python (`A`)**: Live CAS Math Boxes, STEM explorers/custom widgets, TI-Basic `Prgm`/`Func` editor + debugger, and an offline Python sandbox (`math`, `random`, `cmath`, `turtle`, `ti_plotlib`, `ti_draw`, `ti_system`) + debugger.
- **Documents & Portability**: Split-pane page layouts (`Full`, `Split Left/Right`, `Split Top/Bottom`, `2x2 Grid`), Variable & Function Manager, 40-step global Undo/Redo, browser File Library, `.cas.json` export/import, SVG/Markdown view exports, and an optional discreet BYOK OpenAI-compatible CAS Tutor under `Doc → Tools → CAS Tutor`.

Read the full **[User Guide](docs/USER_GUIDE.md)** for shortcuts, command examples, and workflows.

## Screenshots

### Calculator

![Study CAS Calculator showing exact roots, a definite integral, equation solving, and an editable nth-root template](docs/evidence/workbench.png)

### Graphs

![Study CAS Graphs showing a line and parabola, a labelled intersection, and a shaded bounded area](docs/evidence/graphs-intersection.png)

## Run locally

Use Node.js 22 or later. From the repository, run:

```sh
npm run build
npm start -- --dist
```

Open [Study CAS on localhost](http://127.0.0.1:4173/). The server binds to loopback and the build has no third-party runtime dependencies. For source development, `npm start` serves working files directly. Use `PORT=4174 npm start -- --dist` if port 4173 is in use.

## Quick Start

- Open the active application menu with **Cmd+M** on macOS, **Ctrl+M** on Windows or Linux, or **menu** on the keypad.
- Use **+** (or **Doc → Insert**) to add pages (`1` Calculator, `2` Graphs, `3` Geometry, `4` Lists & Spreadsheet, `5` Data & Statistics, `6` Notes, `8` Widget, `9` Program Editor, `A` Python).
- Use **Doc → Page Layout** to split a page into 2 or 4 live panes sharing the same problem variables.
- See **[docs/USER_GUIDE.md](docs/USER_GUIDE.md)** for complete instructions across every app.

The existing optional macOS wrapper can still be built with `./native/build.sh` using Python 3 and the Apple Command Line Tools.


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

## Verify

```sh
npm test
npm run audit
npm run build
```

Run `node scripts/browser-smoke.mjs` with Playwright and Chromium installed. Set `STUDY_CAS_PLAYWRIGHT` to an external Playwright module path and `STUDY_CAS_CHROMIUM` to an existing browser binary when needed. Set `STUDY_CAS_URL=http://127.0.0.1:4173/` with the distribution server running to check the real origin and offline reload.

The [2016–2026 VCAA Exam 2 audit](docs/evidence/vcaa-exam2-audit.md) lists the source papers, calculator checks, and workflows that still require manual steps. Run it with `node --test tests/vcaa-exam2.test.mjs`.

[User Guide](docs/USER_GUIDE.md) · [Methods compatibility and gaps](compatibility/methods.md) · [Known differences](compatibility/known-differences.md) · [Reliability validation](docs/evidence/reliability.md) · [Project status](STATUS.md) · [Reference index](references/README.md)

Study CAS is independently developed and unaffiliated with Texas Instruments. Original source code is licensed under [Apache License 2.0](LICENSE). TI documents and screenshots are external research references.

## Project structure

The `src/` directory groups the application into `core`, `algebra`, `calculus`, `finance`, `statistics`, `graphs`, `spreadsheet`, `python`, and `ui`. The `native/` directory contains the macOS wrapper, `scripts/` contains build and audit tools, `docs/` contains architecture notes and the User Guide, and `tests/` contains the automated test suite. Project references and compatibility records are in `references/` and `compatibility/`.
