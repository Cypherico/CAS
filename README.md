# Study CAS

**[Open Study CAS in your browser](https://cypherico.github.io/CAS/)**

GitHub Pages builds the main branch after its tests pass. You can check the deployed [source revision](https://cypherico.github.io/CAS/build-revision.txt).

Study CAS is an independent, open-source computer algebra and graphing workspace for VCE Mathematical Methods. The calculator runs on your device and requires no account.

## What you can do

- Solve equations, work with exact fractions and radicals, and enter derivatives and integrals using editable templates.
- Plot functions, create parameter sliders, and mark zeros, turning points, intersections, and bounded areas.
- Work with normal and binomial distributions, then export or reopen a study document.
- Enter linked data in spreadsheet pages and explore it in Data & Statistics.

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

## Work through a Methods problem

- Open the active application menu with **Cmd+M** on macOS, **Ctrl+M** on Windows or Linux, or **menu** on the keypad. Press **3**, then **1**, on a Calculator page to insert `solve()` with the cursor inside. Arrow keys navigate, Left or Backspace goes back, and Escape closes the menu. If the browser handles the shortcut at window level, use the keypad or the desktop **Menu** button.
- Use the Templates key beside **9** for the graphical palette. Type directly into the positioned fields and move between them with the arrows or Tab. **Ctrl → ^** or **Cmd+^** on macOS inserts an nth root. Use **Algebra → Solve System of Equations** for the equation-count and variable dialog. Use Up and Down to move between equation rows. Type an expression or use the keypad. Enter evaluates. **Cmd+Enter** or **Ctrl+Enter** requests an approximation. **Tab** moves through template fields. Use the **RAD/DEG** button or **Settings** to change angles. Up and Down browse history, and Enter recalls the selected item.
- Try `solve(x^2-5x+6=0,x)`, `d(sin(x),x)|x=pi/3`, `∫(x^2,x,0,2)`, `binomCdf(10,0.5,3)`, or `invNorm(0.975)`. Insert `∫` from the Calculus or template menu, or type `integral`.
- Use **Cmd+/** on macOS or **Ctrl+/** on Windows and Linux for a fraction. With an expression already entered, the shortcut puts it in the numerator and moves to the denominator. Typing **^** opens a superscript, and **Right Arrow** leaves it. Recognised commands display with their catalog spelling, such as `nCr`.
- Use **+ → Graphs**. Enter `x^2-4` for `f1(x)` and press Enter, then enter `x-2` for `f2(x)`. The arrows beside the entry navigate between functions. Use **Menu → 6 Analyze Graph** to find a zero, intersection, or turning point. Choose a curve or pair of curves, then click two bounds or type them. Completed analysis leaves the result on the plot and exits the tool. Drag to pan, scroll to zoom both axes, pinch to adjust the x scale, or press **Menu → 4 → A** for Zoom Fit. Click a curve, result, or slider and press Delete to remove it. **Trace**, **Table**, and **Window** are also available.
- Calculator definitions such as `define g(x)=x^2-4` can be called from a Graphs page in the same problem. Use `g(x)` in the graph entry. Within a Graphs page, expressions can refer to its numbered functions.
- Try `linSolve(system(ax+by=t,ax-by=s),{x,y})` for the exact solution in terms of the coefficients. Use `solve` with the same arguments to see the conditions for cases where a coefficient is zero.
- Use `d` as a variable, for example `4→d`. Derivative calls still use `d(expr,var)` or the derivative template.
- In Calculator and Graphs, Enter offers a spelling correction when a command has one clear match. Review the corrected input and press Enter again, or click **Undo** to restore your draft.
- Enter `ax+b` on a Graphs page to create sliders for any undefined coefficients. Choose which parameters to add in **Create Sliders**. Use **Ctrl**, then **x²**, to open the square-root template, or type **√** directly. Multiplication displays as a centred dot in Calculator and Graphs.
- The browser automatically saves the active document, settings and Calculator draft on this device. Refresh or reopen the site to recover them. **Document → Save Document…** and **Open Document…** export or import a separate copy. The installed browser build can reload and calculate offline after its first online load.
- Hover over a document tab and click **×** in its upper-right corner to remove the page. Closing the last page of a problem opens a blank Calculator page and keeps the problem’s shared variables.

The existing optional macOS wrapper can still be built with `./native/build.sh` using Python 3 and the Apple Command Line Tools. It uses the same workspace and starts with a blank document.

## Verify

```sh
npm test
npm run audit
npm run build
```

Run `node scripts/browser-smoke.mjs` with Playwright and Chromium installed. Set `STUDY_CAS_PLAYWRIGHT` to an external Playwright module path and `STUDY_CAS_CHROMIUM` to an existing browser binary when needed. Set `STUDY_CAS_URL=http://127.0.0.1:4173/` with the distribution server running to check the real origin and offline reload. Without that variable, the script serves build files through Playwright routing.

The [2016–2026 VCAA Exam 2 audit](docs/evidence/vcaa-exam2-audit.md) lists the source papers, calculator checks, and workflows that still require manual steps. Run it with `node --test tests/vcaa-exam2.test.mjs`.

[Methods compatibility and gaps](compatibility/methods.md) · [Known differences](compatibility/known-differences.md) · [Reliability validation](docs/evidence/reliability.md) · [Project status](STATUS.md) · [Reference index](references/README.md)

Study CAS is independently developed and unaffiliated with Texas Instruments. Original source code is licensed under [Apache License 2.0](LICENSE). TI documents and screenshots are external research references.

## Project structure

The `src/` directory groups the application into `core`, `algebra`, `calculus`, `statistics`, `graphs`, `spreadsheet`, `python`, and `ui`. The `native/` directory contains the macOS wrapper, `scripts/` contains build and audit tools, and `tests/` contains the existing automated checks. Project references and compatibility records are in `references/` and `compatibility/`.
