# Study CAS User Guide

Study CAS is a browser-based, offline-capable TI-Nspire CX II CAS workbench. All calculations, graphing, spreadsheets, programming, and file storage run locally on your device.

---

## Page Types & Quick Insertion (`+` or `Doc → Insert`)

Pages follow the TI-Nspire ordering:

| Key | App | Purpose |
| --- | --- | --- |
| **1** | **Calculator** | Symbolic & numeric CAS, linear algebra, calculus, finance, units |
| **2** | **Graphs** | 2D functions, relations, inequalities, conics, ODEs, 3D surfaces |
| **3** | **Geometry** | Euclidean constructions, measurements, transformations |
| **4** | **Lists & Spreadsheet** | Linked lists, formulas, sequences, data capture, CSV, Function Table |
| **5** | **Data & Statistics** | Dot/box/histogram/normal/scatter plots, regressions, movable line |
| **6** | **Notes** | Rich text, headings, and live CAS Math Boxes |
| **8** | **Widget** | Interactive STEM explorers and reusable custom widgets |
| **9** | **Program Editor** | TI-Basic `Prgm` / `Func` editor with step-through debugger |
| **A** | **Python** | Offline Python with `turtle`, `ti_plotlib`, `ti_draw`, `ti_system`, debugger |

---

## 1. Calculator

### Algebra, Equations & Piecewise Functions
- **Solve & Factor**: `solve(x^2 - 5*x + 6 = 0, x)`, `cSolve(x^2 + 1 = 0, x)`, `factor(x^3 - 1)`, `cFactor(x^2 + 4, x)`, `expand((x+1)^4)`.
- **Systems of Equations**: Use **`Menu → 3 Algebra → 7 Solve System of Equations`** or type `solve(system(2x+y=5, x-y=1), {x, y})`.
- **Piecewise Builder**: Use **`Menu → 3 Algebra → Piecewise Function…`** to build 2–5 branch `piecewise(expr1, cond1, ...)` expressions.
- **Deterministic Steps**: Click **`Steps`** next to supported `solve`, `derivative`/`d`, `integral`, `factor`, and `rref` results to expand step-by-step derivations.

### Calculus, Vector Calculus & Transforms
- **Derivatives & Integrals**: `d(sin(x), x)`, `derivative(x^3, x, 2)`, `integral(x^2, x, 0, 2)`, `taylor(sin(x), x, 5, 0)`, `tangentLine(x^2, x, 2)`, `normalLine(x^2, x, 2)`.
- **Vector Calculus**:
  - `grad(x^2 + y^3, {x, y})` → `{2*x, 3*y^2}`
  - `jacobian({x*y, x+y}, {x, y})` → `[y, x; 1, 1]`
  - `hessian(x^2 + y^2, {x, y})` → `[2, 0; 0, 2]`
- **Laplace & Inverse Laplace**:
  - `laplace(exp(2*t), t, s)` → `1/(s-2)`
  - `laplace(sin(3*t), t, s)` → `3/(s^2+9)`
  - `ilaplace(1/(s-4), s, t)` → `exp(4*t)`

### Linear Algebra & Matrix Creator
- Enter matrices with semicolons between rows, e.g. `[2, 1; 4, 3]`, or use **`Menu → 7 Matrix & Vector → 1 Create → 1 Matrix…`** for an interactive $m \times n$ grid.
- Commands: `det(A)`, `rref(A)`, `ref(A)`, `rank(A)`, `norm(A)`, `eigVl(A)`, `eigVc(A)`, `charPoly(A, x)`, `lu(A)` (returns `{L, U, P}`), `qr(A)` (returns `{Q, R}`), `svd(A)` (returns `{U, S, V}`).

### Finance TVM Solver & Unit Converter
- **TVM Solver**: Open **`Menu → 8 Finance → 1 TVM Solver…`**, enter known values (`N`, `I(%)`, `PV`, `PMT`, `FV`, `P/Y`, `C/Y`, `END/BEGIN`), and click **Solve** on any unknown field.
- **Unit Converter**: Open **`Doc → Tools → 2 Unit Converter…`** to convert across Length, Mass, Time, Area, Volume, Velocity, Energy, Power, Pressure, and Temperature (`_°C`, `_°F`, `_°K`, `_°R`), and click **Insert** to paste the conversion expression.

---

## 2. Graphs & 3D Graphing

### 2D Graph Entry/Edit (`Menu → 3 Graph Entry/Edit`)
- **Function**: `x^2 - 4`, `sin(x)`
- **Relation**: `x^2 + y^2 = 25`, `x*y = 4`
- **Inequality Shading**: `y < x^2`, `x^2 + y^2 <= 9` (dashed boundary for `<`/`>`, solid for `≤`/`≥`)
- **Equation Templates**: Line, Parabola, Circle, Ellipse, Hyperbola
- **Parametric**: `param(cos(t), sin(t))` or `x(t) = cos(t); y(t) = sin(t)`
- **Polar**: `r = 2*cos(2*θ)`
- **Sequence**: `u(n) = n^2`
- **Diff Eq Slope Fields & Trajectories**:
  - Slope field only: `y' = x - y`
  - With RK4 trajectory from initial condition: `y' = x - y, y(0) = 1`
  - With custom step & Euler method: `y' = y | y(0)=1, h=0.1, euler`

### Analyze Graph, Conics & Geometry Overlays
- **`Menu → 6 Analyze Graph`**: Zero, Minimum, Maximum, Intersection, Inflection, `dy/dx`, Integral, Bounded Area, and **`9 Analyze Conics`** (reports Center, Foci, Vertices, Eccentricity, and Asymptotes).
- **`Menu → 8 Geometry`**: Overlay points, segments, lines, circles, and length/angle measurements directly on the graph canvas.

### 3D Graphing (`Menu → 2 View → 9 3D Graphing`)
- Enter up to four surfaces `z1(x,y)`–`z4(x,y)` (for example `x^2 - y^2` or `sin(x)*cos(y)`).
- Drag anywhere on the 3D plot to rotate azimuth and elevation.

---

## 3. Geometry (`Insert → 3 Geometry`)

- **Tools**: Move, Point, Line, Segment, Ray, Vector, Circle, Triangle, Delete, Clear.
- **Measurements**: Length (2 points) and Angle (3 points).
- **Constructions (`Menu → 4 Constructions`)**: Midpoint, Perpendicular Bisector, Perpendicular Line, Parallel Line.
- **Transformations (`Menu → 5 Transformations`)**: Reflect over X/Y-axis, Translate `(+2, +1)`, Rotate `90° CCW`, Dilate `×2`.

---

## 4. Lists & Spreadsheet (`Insert → 4 Lists & Spreadsheet`)

- **Named Lists**: Enter a list name in the top column header (e.g. `xs`, `ys`) to share it across Graphs, Calculator, and Data & Statistics in the same problem.
- **Column Formulas**: Enter `=a[]*2` in the `=` formula row.
- **Editing (`Menu → 1 Actions / 2 Insert`)**: Move Column, Resize Column, Select Range, Go To, Sort, Insert Cell/Row/Column, Delete Column.
- **Data Tools (`Menu → 3 Data`)**:
  - **Generate Sequence**: Supports direct `u(n)` formulas and recursive `u(n-1) + u(n-2)` with initial terms.
  - **Data Capture**: Bind a column to a CAS variable/expression in **Automatic** or **Manual** mode.
  - **CSV Import / Export**: Import `.csv` files directly into cells or export the sheet as `spreadsheet.csv`.
- **Function Table (`Menu → 5 Table`)**: Toggle a side-by-side `x | f1(x)` table linked to the problem's Graphs page, edit `Table Start` / `Step` / `Auto|Ask`, and edit the function expression in place.

---

## 5. Data & Statistics (`Insert → 5 Data & Statistics`)

- **Plot Types (`Menu → 1 Plot Type`)**: Dot Plot, Box Plot (with outlier toggle), Histogram (custom `Bin Width`, `Alignment`, and Frequency/Percent/Density scale), Normal Probability Plot, Scatter Plot, X–Y Line Plot, Bar Chart, Pie Chart, Residual Plot.
- **Plot Properties (`Menu → 2 Plot Properties`)**: Set X/Y variables, Frequency list, and **`Group / Color By`** categorical variable.
- **Analyze (`Menu → 4 Analyze`)**:
  - **Movable Line** (drag either endpoint handle; live equation & `SS_res` readout).
  - **Residual Squares** overlay.
  - **Plot Function…** overlay (e.g. `0.5*x^2 + 1`).
  - **Regression Overlays**: Linear, Quadratic, Cubic, Exponential, Logarithmic, Power, and Sinusoidal.

---

## 6. Notes (`Insert → 6 Notes`)

- Combine **Text Blocks**, **Headings**, and live **CAS Math Boxes** (`Ctrl+M`).
- Variables and functions defined inside Math Boxes stay synced with the rest of the problem.

---

## 8. Widget (`Insert → 8 Widget`)

- Built-in STEM explorers: **Quadratic Explorer**, **Unit Circle**, **Normal Distribution**, and **TVM Finance Solver**.
- Save custom parameter presets to browser storage and send expressions directly to Graphs.

---

## 9. Program Editor (`Insert → 9 Program Editor`)

- Write TI-Basic `Prgm` or `Func` routines with `Local`, `If/Then/Else/EndIf`, `For/EndFor`, `While/EndWhile`, `Disp`, and `Return`.
- Compiled programs and functions are immediately callable from Calculator (`Menu → 9 Functions & Programs`).
- Click **Debug** to step line-by-line with a live variable watch bar.

---

## A. Python (`Insert → A Python`)

- Offline Python interpreter supporting:
  - `math`, `random`, `cmath`
  - `turtle` (`forward`, `backward`, `left`, `right`, `circle`, `penup`, `pendown`, `pencolor`, `goto`)
  - `ti_plotlib` (`window`, `auto_window`, `plot`, `scatter`, `line`, `title`, `labels`)
  - `ti_draw` (`set_color`, `draw_line`, `draw_rect`, `fill_rect`, `draw_circle`, `fill_circle`, `draw_text`)
  - `ti_system` (`recall_list`, `store_list`, `disp_at`, `disp_clr`)
  - Multi-script imports across Python pages in the same problem (`import page2`).
- Click **Debug** to step through execution with a live variable watch bar.

---

## Documents, Split Layouts, Exports & Discreet Tutor

- **Split-Pane Page Layouts (`Doc → Page Layout`)**: Switch between `Full Page (1)`, `Split Left / Right`, `Split Top / Bottom`, and `2x2 Grid`, and click any pane to focus it or change its app.
- **Variable & Function Manager (`Doc → Variables…`)**: Inspect, lock/unlock, or delete problem variables.
- **Global Undo / Redo (`Doc → Edit`)**: 40-step document-level Undo and Redo.
- **File Library & Portability**:
  - **`Doc → Saved Files…`** / **`Save in Browser…`**: Save, load, rename, and delete documents in browser storage.
  - **`Doc → Export (.cas.json)`** / **`Import (.cas.json)`**: Portable JSON document files.
  - **`Doc → Export View`**: Export active Graph/Geometry/Plot views as `.svg` or Notes/Calculator sessions as `.md`.
- **Offline PWA**: Install Study CAS directly from your browser's address bar / Share menu for full offline use.
- **Discreet BYOK CAS Tutor (`Doc → Tools → CAS Tutor`)**: Hidden by default. Configure your own OpenAI-compatible endpoint and API key (stored in `localStorage` only, never exported in documents) to open a side-by-side tutor with click-to-insert CAS commands.
