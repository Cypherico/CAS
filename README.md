# Study CAS

Study CAS is an independent, open-source computer algebra and graphing workspace for VCE Mathematical Methods. Its primary distribution is a standalone macOS app. Calculations run locally, documents stay on your device, and no account or network connection is required.

## Standalone macOS app

Build the app with macOS, Python 3, and the Apple Command Line Tools:

```sh
./native/build.sh
open "dist/Study CAS.app"
```

The app uses the system WebKit and JavaScriptCore runtimes and has no Node or npm runtime dependency. It opens to a blank Calculator document. Use **Document → Save Document…** and **Open Document…** to export and reopen work.

## Screenshots

These wide screenshots show the current calculator and graphs workspaces.

### Calculator

![Study CAS standalone calculator in a wide window, showing an exact equation solution](docs/evidence/workbench.png)

### Graphs

![Study CAS graphs workspace in a wide window, plotting a line and parabola](docs/evidence/graphs-intersection.png)

## Features

- Exact and approximate algebra, equation solving, complex numbers, symbolic and numerical calculus, and probability distributions.
- Graph multiple functions, create parameter sliders, and investigate roots, intersections, extrema, and bounded areas.
- Use spreadsheet and Data & Statistics pages with linked lists, regressions, statistical tests, and charts.
- Add Python pages for local code and calculations.

## Browser version

[Open Study CAS in your browser](https://cypherico.github.io/CAS/). The web version is also available as a local-first option:

```sh
node --version  # Node.js 22 or later
npm run build
npm start -- --dist
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). The server binds to loopback. For development against source files, run `npm start` without `--dist`.

## Quick start

On Calculator, choose **Menu → Algebra → Solve** or enter `solve(x^2-5x+6=0,x)`. Press Enter to calculate. Use the **+** page button to add Graphs, a spreadsheet, Data & Statistics, or Python. On Graphs, enter expressions such as `x^2-4` and `x-2`, then use **Menu → Analyze Graph** to find intersections and other features.

Calculator commands include `d(sin(x),x)|x=pi/3`, `∫(x^2,x,0,2)`, `binomCdf(10,0.5,3)`, and `invNorm(0.975)`. **Cmd+Enter** on macOS and **Ctrl+Enter** on Windows or Linux request approximate evaluation. The keypad, menus, and computer keyboard operate on the same document page.

## Development and verification

```sh
npm test
npm run audit
npm run build
node scripts/browser-smoke.mjs
```

The browser smoke script requires Playwright and Chromium. Set `STUDY_CAS_PLAYWRIGHT` and `STUDY_CAS_CHROMIUM` when they are installed outside this project.

Source is grouped under `src/` by core, algebra, calculus, statistics, graphs, spreadsheet, Python, and UI. Native packaging is in `native/`, development scripts are in `scripts/`, and automated checks are in `tests/`.

[Methods compatibility and gaps](compatibility/methods.md) · [Known differences](compatibility/known-differences.md) · [Project status](STATUS.md) · [Reference index](references/README.md)

Study CAS is independently developed and unaffiliated with Texas Instruments. Original source code is licensed under [Apache License 2.0](LICENSE). TI documents and screenshots are external research references.
