# Merge Preparation Notes (`137757/CAS`)

The `137757/CAS` fork (`main`) diverged from `41e20fb` with 22 commits focused on:
- Symbolic & numerical solver accuracy (`src/algebra/harmonic-solver.mjs`, scaled trig equations, quadratic log coefficients, scaled reciprocal integrals, exact solve domains, and numerical root enumeration)
- Probability & statistics boundaries (`src/statistics/binomial.mjs`, `src/statistics/distribution-tails.mjs`)
- A new `study/` landing page, updated `README.md`, and numbered Document menu routes

Meanwhile, `cypherico/CAS` (`e643ff8`..`HEAD`) adds Notes, Geometry, Widget (`Matrix Ax=b`), Program Editor, Laplace/ODEs, Steps, Export Views, macOS `native/bundle.py` modern ESM support, and the `bin/study-cas.mjs` CLI mode.

## Pre-Aligned Files
- `scripts/build.mjs`: Already supports an optional `study/` landing directory without hashing it into the offline PWA cache.
- `src/core/documents.mjs`: Already includes `validDraft`, `pageEntry`, and optional `page.draft` validation.
- `README.md`: `## CLI Mode` is isolated at the end of the file to avoid colliding with the top overview and `## Verify` sections.

## Expected Merge Conflicts (`git merge friend/main`)
All 10 conflicts stem from `41e20fb..e643ff8` vs `41e20fb..friend/main` and can be resolved by keeping both sides:
1. `README.md` — Keep `137757/CAS` overview/landing-page additions while retaining `cypherico.github.io/CAS/`, `Quick Start`, and `CLI Mode`.
2. `scripts/build.mjs` — Keep `manifest.webmanifest`/`icon.svg` alongside `landingFiles`.
3. `src/core/documents.mjs` — Keep `validNotes`/`validGeometry`/`validWidget`/`validProgram` alongside `validDraft`/`pageEntry`.
4. `src/core/engine.mjs` — Keep `executeProgram`, `transforms` (`laplace`/`ilaplace`), `trace`/`corrMat`/`delVoid`/`isVoid`, and `euler`/`rk23` alongside `friend/main` solver/trig/scalar updates.
5. `src/core/session.mjs` — Keep `replaceActivePane` / split-pane support alongside `captureDraft`, `documentForFile`, and `activatePage`.
6. `src/graphs/graph-workspace.mjs` — Keep `DocumentFragment` / 3D surface caching alongside `friend/main` graph fixes.
7. `src/ui/menus.mjs` & `src/ui/app.mjs` — Merge `friend/main`'s numbered Document routes (`pageApplications`) and blank-calculator startup with Notes/Geometry/Widget/Program/Export View menu items.
8. `workbench.css` & `scripts/browser-smoke.mjs` — Keep styles and smoke assertions from both branches.
