import { statCalculationFields } from '../statistics/stat-calculations.mjs';
import { hasNonlinearRegression } from '../statistics/nonlinear-regression.mjs';
import { inferenceFields } from '../statistics/inference.mjs';
import { sheetAnalysisTitles } from '../spreadsheet/sheet-stats.mjs';

const command = (label, name, key) => ({ label, command: name, key });
const action = (label, name, key) => ({ label, action: name, key });
const group = (label, items, key) => ({ label, items, key });
const unavailable = (label, key) => ({ label, key, unavailable: true });

const degreesOfFreedom = ['Degrees of freedom'];
const fDegrees = [['Numerator degrees of freedom'], ['Denominator degrees of freedom']];
const continuousBounds = [['Lower bound', '-∞'], ['Upper bound']];
export const distributionFields = {
  ...inferenceFields,
  ...Object.fromEntries(Object.entries(statCalculationFields).map(([name, spec]) => [name, spec.fields])),
  tPdf: [['x'], degreesOfFreedom], tCdf: [...continuousBounds, degreesOfFreedom], invT: [['Area'], degreesOfFreedom],
  chi2Pdf: [['x'], degreesOfFreedom], chi2Cdf: [...continuousBounds, degreesOfFreedom], invChi2: [['Area'], degreesOfFreedom],
  fPdf: [['x'], ...fDegrees], fCdf: [...continuousBounds, ...fDegrees], invF: [['Area'], ...fDegrees],
  geomPdf: [['Probability of success'], ['x']], geomCdf: [['Probability of success'], ['Lower bound', '1'], ['Upper bound']],
  poissPdf: [['Mean'], ['x']], poissCdf: [['Mean'], ['Lower bound', '0'], ['Upper bound']],

  normPdf: [['x'], ['μ', '0'], ['σ', '1']],
  normCdf: [['Lower bound', '-∞'], ['Upper bound'], ['μ', '0'], ['σ', '1']],
  invNorm: [['Area'], ['μ', '0'], ['σ', '1']],
  binomPdf: [['Number of trials'], ['Probability of success'], ['x', '']],
  binomCdf: [['Number of trials'], ['Probability of success'], ['Lower bound', ''], ['Upper bound', '']],
  invBinom: [['Cumulative probability'], ['Number of trials'], ['Probability of success']],
  invBinomN: [['Cumulative probability'], ['Probability of success'], ['Number of successes']],
};
const distributions = group('Distributions', [
  action('Normal Pdf…', 'distribution:normPdf', '1'), action('Normal Cdf…', 'distribution:normCdf', '2'),
  action('Inverse Normal…', 'distribution:invNorm', '3'),
  action('t Pdf…', 'distribution:tPdf', '4'), action('t Cdf…', 'distribution:tCdf', '5'), action('Inverse t…', 'distribution:invT', '6'),
  action('χ² Pdf…', 'distribution:chi2Pdf', '7'), action('χ² Cdf…', 'distribution:chi2Cdf', '8'), action('Inverse χ²…', 'distribution:invChi2', '9'),
  action('Binomial Pdf…', 'distribution:binomPdf', 'A'), action('Binomial Cdf…', 'distribution:binomCdf', 'B'),
  action('Inverse Binomial…', 'distribution:invBinom', 'C'), action('Inverse Binomial N…', 'distribution:invBinomN', 'D'),
  action('F Pdf…', 'distribution:fPdf', 'E'), action('F Cdf…', 'distribution:fCdf', 'F'), action('Inverse F…', 'distribution:invF', 'G'),
  action('Geometric Pdf…', 'distribution:geomPdf', 'H'), action('Geometric Cdf…', 'distribution:geomCdf', 'I'),
  action('Poisson Pdf…', 'distribution:poissPdf', 'J'), action('Poisson Cdf…', 'distribution:poissCdf', 'K'),
], '5');

function listOperations(key) {
  return group('List Operations', [
    command('Augment', 'augment'), command('Cumulative Sum', 'cumulativeSum'), command('Difference List', 'ΔList'),
    command('Dimension', 'dim'), command('New List', 'newList'), command('Sequence Generator', 'seqGen'), command('Shift', 'shift'), command('Rotate', 'rotate'),
  ], key);
}

export const calculatorMenu = [
  group('Actions', [
    action('Define', 'emit:define ', '1'), action('Delete Variable', 'template:delete-variable'),
    action('Clear History', 'clear'), action('Undo Clear History', 'undo')
  ], '1'),
  group('Number', [
    action('Convert to Decimal', 'convert-decimal', '1'), action('Approximate to Fraction', 'convert-fraction', '2'),
    command('Factor', 'factor', '3'), command('Least Common Multiple', 'lcm', '4'), command('Greatest Common Divisor', 'gcd', '5'),
    command('Remainder', 'remain', '6'), group('Fraction Tools', [
      command('Proper Fraction', 'propFrac'), command('Common Denominator', 'comDenom'),
    ], '7'), group('Number Tools', [
      command('Round', 'round'), command('Floor', 'floor'), command('Ceiling', 'ceiling'),
      command('Integer Part', 'iPart'), command('Fractional Part', 'fPart'), command('Integer Division', 'intDiv'),
      command('Exact', 'exact'), command('Is Prime', 'isPrime'),
    ], '8'), group('Complex Number Tools', [
      command('Conjugate', 'conj'), command('Real Part', 'real'), command('Imaginary Part', 'imag'),
      command('Angle', 'angle'), command('Magnitude', 'abs'),
      action('To Polar', 'emit:►Polar'), action('To Rectangular', 'emit:►Rect'),
    ], '9'),
  ], '2'),
  group('Algebra', [
    command('Solve', 'solve', '1'), command('Factor', 'factor', '2'), command('Expand', 'expand', '3'),
    command('Zeros', 'zeros', '4'), command('Complete the Square', 'completeSquare', '5'), command('Numerical Solve', 'nSolve', '6'),
    action('Piecewise Function…', 'piecewise-builder'),
    group('Solve System of Equations', [action('Solve System', 'solve-system', '1'), action('Solve Linear System', 'linear-system', '2')], '7'),
    group('Polynomial Tools', [
      command('Polynomial Roots', 'polyRoots'), command('Polynomial Coefficients', 'polyCoeffs'),
      command('Polynomial Degree', 'polyDegree'), command('Polynomial Evaluation', 'polyEval'),
      command('Polynomial Quotient', 'polyQuotient'), command('Polynomial Remainder', 'polyRemainder'), command('Polynomial GCD', 'polyGcd'),
    ], '8'),
    group('Fraction Tools', [
      command('Proper Fraction', 'propFrac'), command('Common Denominator', 'comDenom', '4'),
    ], '9'), group('Convert Expression', [command('Approximate', 'approx'), command('Approximate Rational', 'approxRational')], 'A'),
    group('Trigonometry', [command('Expand', 'tExpand', '1'), command('Collect', 'tCollect', '2')], 'B'),
    group('Complex', [command('Solve', 'cSolve'), command('Factor', 'cFactor'), command('Zeros', 'cZeros'), command('Polynomial Roots', 'cPolyRoots')], 'C'),
    group('Extract', [
      command('Numerator', 'getNum', '1'), command('Denominator', 'getDenom', '2'),
      command('Left', 'left', '3'), command('Right', 'right', '4'),
    ], 'D'),
  ], '3'),
  group('Calculus', [
    action('Derivative', 'template:derivative', '1'), action('Derivative at a Point', 'template:point-derivative', '2'),
    action('Integral', 'template:definite', '3'), action('Limit…', 'limit-wizard', '4'), action('Sum', 'template:sum', '5'), action('Product', 'template:product', '6'),
    command('Function Minimum', 'fMin', '7'), command('Function Maximum', 'fMax', '8'), command('Tangent Line', 'tangentLine', '9'),
    command('Normal Line', 'normalLine', 'A'), command('Arc Length', 'arcLen', 'B'), group('Series', [
      command('Taylor Polynomial', 'taylor'), command('Series', 'series'), command('Dominant Term', 'dominantTerm'),
    ], 'C'),
    command('Differential Equation Solver', 'deSolve', 'D'), command('Euler Method', 'euler'), command('Runge-Kutta 2/3', 'rk23'),
    command('Implicit Differentiation', 'impDif', 'E'), group('Numerical Calculations', [
      command('Numerical Derivative', 'nDerivative'), command('Numerical Integral', 'nInt'),
      command('Numerical Function Minimum', 'nfMin'), command('Numerical Function Maximum', 'nfMax'),
    ], 'F'),
  ], '4'),
  group('Probability', [
    action('Factorial', 'emit:!', '1'), command('Permutations', 'nPr', '2'), command('Combinations', 'nCr', '3'),
    group('Random', [
      command('Number', 'rand'), command('Integer', 'randInt'), command('Normal', 'randNorm'), command('Binomial', 'randBin'),
    ], '4'), distributions,
  ], '5'),
  group('Statistics', [
    group('Stat Calculations', Object.entries(statCalculationFields).map(([name, { title }], i) =>
      action(title, 'distribution:' + name, i < 5 ? String(i + 1) : undefined))
      .concat(action('Multiple Linear Regression', 'distribution:MultReg')), '1'),
    action('Stat Results', 'emit:stat.results', '2'),
    group('List Math', [
      command('Minimum', 'min'), command('Maximum', 'max'), command('Mean', 'mean'), command('Median', 'median'),
      command('Sum', 'sum'), command('Product', 'product'), command('Count', 'count'),
      command('Count If', 'countIf'), command('Sum If', 'sumIf'),
      command('Sample Standard Deviation', 'stDevSamp'), command('Population Standard Deviation', 'stDevPop'),
      command('Sample Variance', 'varSamp'), command('Population Variance', 'varPop'),
    ], '3'),
    listOperations('4'), distributions,
    group('Confidence Intervals', [
      action('z Interval', 'distribution:zInterval', '1'), action('t Interval', 'distribution:tInterval', '2'),
      action('2-Sample z Interval', 'distribution:zInterval_2Samp', '3'),
      action('2-Sample t Interval', 'distribution:tInterval_2Samp', '4'),
      action('1-Prop z Interval', 'distribution:zInterval_1Prop', '5'),
      action('2-Prop z Interval', 'distribution:zInterval_2Prop', '6'),
      action('Linear Reg t Intervals', 'distribution:LinRegtIntervals'),
      action('Multiple Reg Intervals', 'distribution:MultRegIntervals'),
    ], '6'), group('Stat Tests', [
      action('z Test', 'distribution:zTest', '1'), action('t Test', 'distribution:tTest', '2'),
      action('2-Sample z Test', 'distribution:zTest_2Samp', '3'), action('2-Sample t Test', 'distribution:tTest_2Samp', '4'),
      action('1-Prop z Test', 'distribution:zTest_1Prop', '5'), action('2-Prop z Test', 'distribution:zTest_2Prop', '6'),
      action('χ² GOF', 'distribution:chi2GOF', '7'), action('χ² 2-way Test', 'distribution:chi22way'),
      action('2-Sample F Test', 'distribution:FTest_2Samp'), action('Linear Reg t Test', 'distribution:LinRegtTest'), action('ANOVA', 'distribution:ANOVA'),
      action('ANOVA2-Way', 'distribution:ANOVA2way'), action('Multiple Reg Tests', 'distribution:MultRegTests'),
    ], '7'),
  ], '6'),
  group('Matrix & Vector', [
    group('Create', [
      action('Matrix…', 'matrix-creator', '1'),
      action('Quick 2×2 Template', 'template:matrix', '2'),
      command('Zero Matrix', 'newMat', '3'),
      command('Identity Matrix', 'identity', '4'),
    ], '1'),
    action('Transpose', 'emit:ᵀ', '2'), command('Determinant', 'det', '3'),
    command('Row-Echelon Form', 'ref', '4'), command('Reduced Row-Echelon Form', 'rref', '5'),
    command('Simultaneous', 'simult', '6'), command('Rank', 'rank'),
    command('Dot Product', 'dotP'), command('Cross Product', 'crossP'),
    command('Norm', 'norm'), command('Unit Vector', 'unitV'),
    command('Eigenvalues', 'eigVl'), command('Eigenvectors', 'eigVc'),
    command('LU Decomposition', 'lu'), command('QR Decomposition', 'qr'),
    command('Characteristic Polynomial', 'charPoly'), command('Construct Matrix', 'constructMat'),
  ], '7'),
  group('Finance', [
    action('TVM Solver…', 'tvm-solver', '1'),
    group('TVM Functions', [
      command('Number of Periods (N)', 'tvmN', '1'), command('Interest Rate (I)', 'tvmI', '2'),
      command('Present Value (PV)', 'tvmPV', '3'), command('Payment (Pmt)', 'tvmPmt', '4'),
      command('Future Value (FV)', 'tvmFV', '5'),
    ], '1'),
    group('Amortization', [
      command('Amortization Table', 'amortTbl', '1'), command('Balance', 'bal', '2'),
      command('Sum of Interest', 'ΣInt', '3'), command('Sum of Principal', 'ΣPrn', '4'),
    ], '2'),
    group('Cash Flows', [
      command('Net Present Value', 'npv', '1'), command('Internal Rate of Return', 'irr', '2'),
      command('Modified IRR', 'mirr', '3'),
    ], '3'),
    group('Interest Conversion', [
      command('Nominal to Effective', 'eff', '1'), command('Effective to Nominal', 'nom', '2'),
    ], '4'),
  ], '8'), group('Functions & Programs', [
    action('New Program / Function…', 'addProgram', '1'),
    action('View Stored Functions & Programs', 'calc:list-programs', '2'),
    action('Define Function', 'emit:Define ', '3'),
  ], '9'),
];

const graphSettings = [
  action('Window Settings…', 'graph-window', '1'), action('Zoom - Box', 'graph-box', '2'),
  action('Zoom - In', 'zoom:in', '3'), action('Zoom - Out', 'zoom:out', '4'),
  action('Zoom - Standard', 'graph-standard', '5'), action('Zoom - Quadrant 1', 'graph-quadrant', '6'), action('Zoom - User', 'graph-user', '7'),
  action('Zoom - Trig', 'zoom:trig', '8'), action('Zoom - Data', 'graph-data', '9'), action('Zoom - Fit', 'graph-fit', 'A'), action('Zoom - Square', 'graph-square', 'B'),
];
export const graphAnalysis = [
  action('Zero', 'graph:zero', '1'), action('Minimum', 'graph:minimum', '2'),
  action('Maximum', 'graph:maximum', '3'), action('Intersection', 'graph:intersection', '4'),
  action('Inflection', 'graph:inflection', '5'), action('dy/dx', 'graph:slope', '6'),
  action('Integral', 'graph:integral', '7'), action('Bounded Area', 'graph:area', '8'), action('Analyze Conics', 'graph:conics', '9'),
];
export const graphMenu = graph => [
  group('Actions', [
    action('Hide/Show', 'graph-visibility'), action('Delete', 'graph-delete'),
  ], '1'), group('View', [
    action(graph.axesHidden ? 'Show Axes' : 'Hide Axes', 'graph-toggle-axes', '1'),
    group('Grid', [action('No Grid', 'graph-grid:none'), action('Lined Grid', 'graph-grid:lined'), action('Dotted Grid', 'graph-grid:dotted')], '2'),
    action(graph.entryHidden ? 'Show Entry Line' : 'Hide Entry Line', 'graph-toggle-entry', '3'),
    action(graph.mode3d ? '2D Graphing' : '3D Graphing', 'graph-toggle-3d', '9'),
  ], '2'),
  group('Graph Entry/Edit', [
    action('Function', 'graph-entry:function', '1'),
    action('Relation', 'graph-entry:relation', '2'),
    group('Equation Templates', [
      action('Line (y = m·x + b)', 'graph-entry:line', '1'),
      action('Parabola (y = a·(x-h)² + k)', 'graph-entry:parabola', '2'),
      action('Circle ((x-h)² + (y-k)² = r²)', 'graph-entry:circle', '3'),
      action('Ellipse ((x-h)²/a² + (y-k)²/b² = 1)', 'graph-entry:ellipse', '4'),
      action('Hyperbola ((x-h)²/a² - (y-k)²/b² = 1)', 'graph-entry:hyperbola', '5'),
    ], '3'),
    action('Parametric', 'graph-entry:parametric', '4'),
    action('Polar', 'graph-entry:polar', '5'),
    action('Sequence', 'graph-entry:sequence', '6'),
    action('Diff Eq (Slope Field)', 'graph-entry:diffeq', '7'),
  ], '3'),
  group('Window / Zoom', graphSettings, '4'), group('Trace', [action('Graph Trace', 'graph-trace', '1')], '5'),
  group('Analyze Graph', graphAnalysis, '6'), group('Table', [action('Split-screen Table', 'graph-table', '1')], '7'),
  group('Geometry', [group('Points & Lines', [
    action('Point', 'graph:geom-point', '1'),
    action('Point On', 'graph:geom-point-on', '2'),
    action('Point by Coordinates', 'graph:geom-point-coords', '3'),
    action('Intersection Point(s)', 'graph:geom-intersect', '4'),
    action('Line', 'graph:geom-line', '5'),
    action('Segment', 'graph:geom-segment', '6'),
    action('Ray', 'graph:geom-ray', '7'),
    action('Tangent', 'graph:tangent', '8'),
    action('Vector', 'graph:geom-vector', '9'),
    action('Circle Arc', 'graph:geom-circle', 'A'),
  ], '1')], '8'), action('Settings…', 'settings', '9'),
];

export const insertMenu = [
  action('Calculator', 'addPage', '1'),
  action('Graphs', 'addGraph', '2'),
  action('Geometry', 'addGeometry', '3'),
  action('Lists & Spreadsheet', 'addSheet', '4'),
  action('Data & Statistics', 'addData', '5'),
  action('Notes', 'addNotes', '6'),
  unavailable('Vernier DataQuest', '7'),
  action('Widget', 'addWidget', '8'),
  action('Program Editor', 'addProgram', '9'),
  action('Python', 'addPython', 'A'),
  action('Problem', 'addProblem'),
];

export const pageApplications = [
  action('Add Calculator', 'addPage', '1'), action('Add Graphs', 'addGraph', '2'),
  action('Add Geometry', 'addGeometry', '3'), action('Add Lists & Spreadsheet', 'addSheet', '4'),
  action('Add Data & Statistics', 'addData', '5'), action('Add Notes', 'addNotes', '6'),
  unavailable('Add Vernier DataQuest', '7'), action('Add Widget', 'addWidget', '8'),
  action('Add Program Editor', 'addProgram', '9'), action('Add Python', 'addPython', 'A'),
];

export const documentMenu = [
  group('File', [
    action('New Document', 'new', '1'),
    action('Open Document…', 'open', '2'),
    action('Saved Files…', 'open-local', '3'),
    action('Save Document…', 'save', '4'),
    action('Save in Browser…', 'save-local', '5'),
    action('Export (.cas.json)', 'export-doc', '6'),
    action('Import (.cas.json)', 'import-doc', '7'),
    group('Export View', [
      action('Export SVG (Graph / Geometry / Plot)', 'export-svg', '1'),
      action('Export Markdown (Notes / Calculator)', 'export-markdown', '2'),
      action('Export LaTeX (Notes / Calculator)', 'export-latex', '3'),
      action('Export PNG (Graph / Geometry / Plot)', 'export-png', '4'),
    ], '8'),
  ], '1'),
  group('Edit', [
    action('Undo', 'global-undo', '1'),
    action('Redo', 'global-redo', '2'),
  ], '2'),
  group('View', [
    action('Previous Page', 'previous-page', '1'),
    action('Next Page', 'next-page', '2'),
  ], '3'),
  group('Insert', [
    action('Problem', 'addProblem', '1'),
    group('Page', pageApplications, '2'),
    action('Calculator', 'addPage', '3'),
    action('Graphs', 'addGraph', '4'),
    action('Geometry', 'addGeometry', '5'),
    action('Lists & Spreadsheet', 'addSheet', '6'),
    action('Data & Statistics', 'addData', '7'),
    action('Notes', 'addNotes', '8'),
    unavailable('Vernier DataQuest', '9'),
    action('Widget', 'addWidget', 'A'),
    action('Program Editor', 'addProgram', 'B'),
    action('Python', 'addPython', 'C'),
  ], '4'),
  group('Page Layout', [
    action('Full Page (1)', 'layout:single', '1'),
    action('Split Left / Right', 'layout:split-h', '2'),
    action('Split Top / Bottom', 'layout:split-v', '3'),
    action('2x2 Grid', 'layout:grid-2x2', '4'),
    action('Next Pane', 'layout:next', '5'),
    action('Delete Page', 'close-page', '6'),
    group('Switch Pane App', [
      action('Calculator', 'pane-app:calculator', '1'),
      action('Graphs', 'pane-app:graph', '2'),
      action('Geometry', 'pane-app:geometry', '3'),
      action('Lists & Spreadsheet', 'pane-app:sheet', '4'),
      action('Data & Statistics', 'pane-app:data', '5'),
      action('Notes', 'pane-app:notes', '6'),
      action('Widget', 'pane-app:widget', '8'),
      action('Program Editor', 'pane-app:program', '9'),
      action('Python', 'pane-app:python', 'A'),
    ], '7'),
  ], '5'),
  group('Settings & Status', [
    action('Variables…', 'variables-manager', '1'),
    action('Document Settings…', 'settings', '2'),
  ], '7'),
  group('Tools', [
    group('CAS Tutor', [
      action('Open / Toggle Tutor', 'tutor:toggle', '1'),
      action('API Setup…', 'tutor:setup', '2'),
    ], '1'),
    action('Unit Converter…', 'unit-converter', '2'),
  ], '8'),
];

export const trigMenu = ['sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh']
  .map(name => command(name, name));
export const inequalityMenu = ['=', '≠', '<', '≤', '>', '≥'].map(symbol => action(symbol, 'emit:' + symbol));
export const templateMenu = [
  ['Fraction', 'fraction'], ['Power', 'power'], ['Square Root', 'sqrt'], ['Nth Root', 'root'],
  ['Exponential', 'exponential'], ['Logarithm with Base', 'log-base'], ['Piecewise', 'piecewise'],
  ['System of Equations', 'system'], ['Absolute Value', 'absolute'],
  ['2 × 2 Matrix', 'matrix'], ['List', 'list'], ['First Derivative', 'derivative'],
  ['Sum', 'sum'], ['Product', 'product'], ['Second Derivative', 'second-derivative'], ['Nth Derivative', 'nth-derivative'],
  ['Definite Integral', 'definite'], ['Indefinite Integral', 'integral'], ['Limit', 'limit'],
].map(([label, icon]) => ({ label, icon, action: icon === 'system' ? 'solve-system' : 'template:' + (icon === 'power' ? 'power-base' : icon) }));
export const symbolMenu = ['π', 'e', 'i', '∞', 'β', '°', '!', '→', '|', 'ᵀ'].map(symbol => action(symbol, 'emit:' + symbol));
export const piMenu = ['π', 'i', '∞', 'e', 'θ', '°'].map(symbol => action(symbol, 'emit:' + symbol));

// The desktop guide and TI classroom screenshots establish the numbered categories.
// Use the eGuide inventories for leaves whose accelerators vary between versions.
export const sheetMenu = [
  group('Actions', [
    action('Move Column', 'sheet-move-column', '1'), action('Resize', 'sheet-resize', '2'),
    group('Select', [
      action('Select Row', 'sheet-select-row', '1'), action('Select Column', 'sheet-select-column', '2'),
      action('Select Range', 'sheet-select-range', '3'),
    ], '3'),
    action('Go To', 'sheet-goto', '4'), action('Recalculate', 'sheet-recalculate', '5'), action('Sort', 'sheet-sort', '6'),
  ], '1'),
  group('Insert', [
    action('Insert Cell', 'sheet-insert-cell', '1'),
    action('Insert Row', 'sheet-insert-row', '2'),
    action('Insert Column', 'sheet-insert-column', '3'),
  ], '2'),
  group('Data', [
    action('Generate Sequence', 'sheet-generate-sequence', '1'),
    group('Data Capture', [action('Automatic', 'sheet-capture-auto', '1'), action('Manual', 'sheet-capture-manual', '2')], '2'),
    action('Fill', 'sheet-fill', '3'), action('Clear Data', 'sheet-clear', '4'),
    group('Random', [
      command('Number', 'rand'), command('Integer', 'randInt'), command('Normal', 'randNorm'), command('Binomial', 'randBin'),
    ], '5'),
    group('List Math', [
      command('Minimum', 'min'), command('Maximum', 'max'), command('Mean', 'mean'), command('Median', 'median'),
      command('Sum', 'sum'), command('Product', 'product'), command('Count', 'count'),
      command('Count If', 'countIf'), command('Sum If', 'sumIf'),
      command('Sample Standard Deviation', 'stDevSamp'), command('Population Standard Deviation', 'stDevPop'),
    ], '6'),
    listOperations('7'),
    action('Summary Plot', 'sheet-summary', '8'), action('Quick Graph', 'sheet-quick', '9'),
    action('Import CSV…', 'sheet-import-csv'), action('Export CSV', 'sheet-export-csv'),
  ], '3'),
  group('Statistics', [
    group('Stat Calculations', [
      ...Object.entries(sheetAnalysisTitles).map(([kind, label], index) =>
        action(label, 'sheet-stat:' + kind, index < 5 ? String(index + 1) : undefined)),
      ...Object.entries(statCalculationFields).filter(([name]) => hasNonlinearRegression(name))
        .map(([name, { title }]) => action(title, 'distribution:' + name)),
      action('Multiple Linear Regression', 'distribution:MultReg'),
    ], '1'),
    group('Distributions', distributions.items.map(({ label, action: route, unavailable: inactive }) =>
      inactive ? unavailable(label) : action(label, route)), '2'),
    group('Confidence Intervals', [
      action('z Interval', 'distribution:zInterval'), action('t Interval', 'distribution:tInterval'),
      action('2-Sample z Interval', 'distribution:zInterval_2Samp'), action('2-Sample t Interval', 'distribution:tInterval_2Samp'),
      action('1-Prop z Interval', 'distribution:zInterval_1Prop'), action('2-Prop z Interval', 'distribution:zInterval_2Prop'),
      action('Linear Reg t Intervals', 'distribution:LinRegtIntervals'), action('Multiple Reg Intervals', 'distribution:MultRegIntervals'),
    ], '3'),
    group('Stat Tests', [
      action('z Test', 'distribution:zTest'), action('t Test', 'distribution:tTest'),
      action('2-Sample z Test', 'distribution:zTest_2Samp'), action('2-Sample t Test', 'distribution:tTest_2Samp'),
      action('1-Prop z Test', 'distribution:zTest_1Prop'), action('2-Prop z Test', 'distribution:zTest_2Prop'),
      action('χ² GOF', 'distribution:chi2GOF', '7'), action('χ² 2-way Test', 'distribution:chi22way'),
      action('2-Sample F Test', 'distribution:FTest_2Samp'), action('Linear Reg t Test', 'distribution:LinRegtTest'),
      action('Multiple Reg Tests', 'distribution:MultRegTests'), action('ANOVA', 'distribution:ANOVA'), action('ANOVA2-Way', 'distribution:ANOVA2way'),
    ], '4'),
  ], '4'),
  group('Table', [
    action('Switch to Function Table', 'sheet-table-toggle', '1'),
    action('Select Function', 'sheet-table-select', '2'),
    action('Edit Function Table Settings', 'sheet-table-settings', '3'),
    action('Delete Column', 'sheet-delete-column', '4'),
    action('Edit Function Expression', 'sheet-table-edit-expr', '5'),
  ], '5'),
];

export const notesMenu = [
  group('Insert', [
    action('Math Box', 'notes:math-box', '1'),
    action('Text Block', 'notes:text-box', '2'),
  ], '1'),
  group('Actions', [
    action('Evaluate Selection', 'notes:eval-active', '1'),
    action('Evaluate All', 'notes:eval-all', '2'),
    action('Clear Outputs', 'notes:clear-outputs', '3'),
    action('Delete Block', 'notes:delete-block', '4'),
  ], '2'),
  group('Format', [
    action('Normal Text', 'notes:style-body', '1'),
    action('Heading', 'notes:style-heading', '2'),
  ], '3'),
];

export const geometryMenu = [
  group('Tools', [
    action('Select / Move', 'geometry:select', '1'),
    action('Delete', 'geometry:delete', '2'),
    action('Clear All', 'geometry:clear', '3'),
  ], '1'),
  group('Points & Lines', [
    action('Point', 'geometry:point', '1'),
    action('Line', 'geometry:line', '2'),
    action('Segment', 'geometry:segment', '3'),
    action('Ray', 'geometry:ray', '4'),
    action('Vector', 'geometry:vector', '5'),
  ], '2'),
  group('Shapes', [
    action('Circle', 'geometry:circle', '1'),
    action('Triangle', 'geometry:triangle', '2'),
  ], '3'),
  group('Constructions', [
    action('Midpoint', 'geometry:midpoint', '1'),
    action('Perpendicular Bisector', 'geometry:perp-bisector', '2'),
    action('Perpendicular Line', 'geometry:perp-line', '3'),
    action('Parallel Line', 'geometry:parallel-line', '4'),
  ], '4'),
  group('Transformations', [
    action('Reflect over X-axis', 'geometry:reflect-x', '1'),
    action('Reflect over Y-axis', 'geometry:reflect-y', '2'),
    action('Translate (+2, +1)', 'geometry:translate', '3'),
    action('Rotate 90° CCW', 'geometry:rotate-90', '4'),
    action('Dilate ×2', 'geometry:dilate-2', '5'),
  ], '5'),
  group('Measurement', [
    action('Length', 'geometry:measure-length', '1'),
    action('Angle', 'geometry:measure-angle', '2'),
  ], '4'),
  group('View', [
    action('Toggle Axes & Grid', 'geometry:toggle-axes', '1'),
  ], '5'),
];

export const widgetMenu = [
  group('Select Widget', [
    action('Quadratic Explorer', 'widget:kind:quadratic', '1'),
    action('Unit Circle', 'widget:kind:unit-circle', '2'),
    action('Normal Distribution', 'widget:kind:normal', '3'),
    action('TVM Finance Solver', 'widget:kind:tvm', '4'),
  ], '1'),
  group('Custom Widgets', [
    action('Save Current Page as Widget', 'widget:save-custom', '1'),
    action('Refresh Saved Widgets', 'widget:refresh', '2'),
  ], '2'),
  group('Actions', [
    action('Reset Widget', 'widget:reset', '1'),
  ], '3'),
];

export const programMenu = [
  group('Check Syntax & Store', [
    action('Check Syntax & Store', 'program:store', '1'),
    action('Run Program / Function', 'program:run', '2'),
  ], '1'),
  group('Control', [
    action('If…Then…Else…EndIf', 'program:template:if', '1'),
    action('For…EndFor', 'program:template:for', '2'),
    action('While…EndWhile', 'program:template:while', '3'),
  ], '2'),
  group('I/O & Scope', [
    action('Local', 'program:template:local', '1'),
    action('Disp', 'program:template:disp', '2'),
    action('Return', 'program:template:return', '3'),
  ], '3'),
];
