export const CLI_VERSION = '0.1.0';

export const HELP_TEXT = `Study CAS CLI — TI-Nspire CX II CAS-inspired symbolic & numeric workbench

Usage:
  study-cas [options] [expression | file]

Options:
  -e, --eval <expr>       Evaluate expression (repeatable)
  -f, --file <path>       Run batch script file ('-' for stdin)
  -d, --doc <path>        Load a .studycas document into the session
      --exact             Use exact symbolic mode (default)
      --approx            Use approximate floating-point mode
      --angle <unit>      Angle unit: rad | deg | grad (default: rad)
      --digits <n>        Display digits 1..15 (default: 6)
      --complex <fmt>     Complex format: real | rectangular | polar
      --steps             Show step-by-step derivations
      --latex             Format results as LaTeX
      --pretty            Pretty-print matrices and expressions with Unicode
      --json              Output structured JSON
      --time              Print evaluation timing in milliseconds
  -q, --quiet             Suppress banner and non-essential output
      --no-color          Disable ANSI color output
  -h, --help              Show this help message
  -v, --version           Show version number
`;

export function parseCliArgs(argv = []) {
  const opts = {
    evals: [],
    file: null,
    doc: null,
    positionals: [],
    exact: true,
    angle: 'rad',
    digits: 6,
    complex: 'real',
    steps: false,
    latex: false,
    pretty: false,
    json: false,
    time: false,
    quiet: false,
    color: !process.env.NO_COLOR,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') {
      opts.positionals.push(...argv.slice(i + 1));
      break;
    }
    if (arg === '-h' || arg === '--help') { opts.help = true; continue; }
    if (arg === '-v' || arg === '--version') { opts.version = true; continue; }
    if (arg === '-q' || arg === '--quiet') { opts.quiet = true; continue; }
    if (arg === '--exact') { opts.exact = true; continue; }
    if (arg === '--approx') { opts.exact = false; continue; }
    if (arg === '--steps') { opts.steps = true; continue; }
    if (arg === '--latex') { opts.latex = true; continue; }
    if (arg === '--pretty') { opts.pretty = true; continue; }
    if (arg === '--json') { opts.json = true; continue; }
    if (arg === '--time') { opts.time = true; continue; }
    if (arg === '--no-color') { opts.color = false; continue; }
    if (arg === '--color') { opts.color = true; continue; }

    const takeValue = flag => {
      if (i + 1 >= argv.length) throw new RangeError(`Missing value for ${flag}`);
      return argv[++i];
    };

    if (arg === '-e' || arg === '--eval') {
      opts.evals.push(takeValue(arg));
    } else if (arg.startsWith('--eval=')) {
      opts.evals.push(arg.slice(7));
    } else if (arg === '-f' || arg === '--file') {
      opts.file = takeValue(arg);
    } else if (arg.startsWith('--file=')) {
      opts.file = arg.slice(7);
    } else if (arg === '-d' || arg === '--doc') {
      opts.doc = takeValue(arg);
    } else if (arg.startsWith('--doc=')) {
      opts.doc = arg.slice(6);
    } else if (arg === '--angle' || arg.startsWith('--angle=')) {
      const val = arg.includes('=') ? arg.slice(8) : takeValue(arg);
      if (!['rad', 'deg', 'grad'].includes(val)) throw new RangeError(`Invalid angle unit: ${val}`);
      opts.angle = val;
    } else if (arg === '--digits' || arg.startsWith('--digits=')) {
      const raw = arg.includes('=') ? arg.slice(9) : takeValue(arg);
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > 15) throw new RangeError(`Digits must be 1..15, got ${raw}`);
      opts.digits = n;
    } else if (arg === '--complex' || arg.startsWith('--complex=')) {
      const val = arg.includes('=') ? arg.slice(10) : takeValue(arg);
      if (!['real', 'rectangular', 'polar'].includes(val)) throw new RangeError(`Invalid complex format: ${val}`);
      opts.complex = val;
    } else if (arg.startsWith('-') && arg !== '-') {
      throw new RangeError(`Unknown option: ${arg}`);
    } else {
      opts.positionals.push(arg);
    }
  }
  return opts;
}
