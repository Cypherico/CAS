"""Compile Study CAS's restricted module syntax for WebKit and JavaScriptCore."""
import json
import posixpath
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
IMPORT = re.compile(r"^import\s*\{([\s\S]*?)\}\s*from\s*'([./a-z0-9-]+\.mjs)';$", re.M)
EXPORT = re.compile(r"^export\s+((?:async\s+)?(?:const|let|function|class))\s+(\w+)", re.M)


def bundle(entry, ending):
    modules = {}
    compiling = set()

    def compile_module(name):
        if name in modules:
            return
        modules[name] = ''
        compiling.add(name)
        source = (ROOT / 'src' / name).read_text()

        def resolve(match):
            raw_names, relative = match.groups()
            pairs = []
            for part in raw_names.split(','):
                part = part.strip()
                if not part:
                    continue
                if ' as ' in part:
                    orig, alias = [p.strip() for p in part.split(' as ', 1)]
                    pairs.append((orig, alias))
                else:
                    pairs.append((part, part))
            dependency = posixpath.normpath(posixpath.join(posixpath.dirname(name), relative))
            is_cycle = dependency in compiling
            if not is_cycle:
                compile_module(dependency)
            if is_cycle:
                return '\n'.join(
                    f'const {alias} = (...args) => load("{dependency}").{orig}(...args);'
                    for orig, alias in pairs
                )
            names = ', '.join(orig if orig == alias else f'{orig}: {alias}' for orig, alias in pairs)
            return f'const {{ {names} }} = load("{dependency}");'

        source = IMPORT.sub(resolve, source)
        names = [match[1] for match in EXPORT.findall(source)]
        source = EXPORT.sub(r'\1 \2', source)
        if re.search(r'^(import |export )', source, re.M) or 'import.meta' in source:
            raise ValueError(f'Unsupported module syntax in {name}')
        compiling.discard(name)
        modules[name] = f'definitions[{json.dumps(name)}] = (load) => {{\n{source}\nreturn {{{", ".join(names)}}};\n}};'

    compile_module(entry)
    return ("(() => {\n'use strict';\nconst definitions=Object.create(null), loaded=Object.create(null);\n"
            "function load(name) { return Object.hasOwn(loaded, name) ? loaded[name] : (loaded[name] = definitions[name](load)); }\n"
            + '\n'.join(modules.values()) + '\n' + ending + '\n})();\n')


target = Path(sys.argv[1])
target.mkdir(parents=True, exist_ok=True)
html = (ROOT / 'index.html').read_text().replace('<script type="module" src="./src/ui/app.mjs"></script>', '')
css = (ROOT / 'workbench.css').read_text()
workbench = bundle('ui/app.mjs', 'load("ui/app.mjs");')
html = html.replace('<link rel="stylesheet" href="./workbench.css">', '<style>\n' + css + '\n</style>')
html = html.replace('</body>', '<script>\n' + workbench + '\n</script>\n</body>')
(target / 'index.html').write_text(html)
(target / 'LICENSE').write_bytes((ROOT / 'LICENSE').read_bytes())
(target / 'calculation.js').write_text(bundle('core/engine.mjs', """
const { calculate } = load('core/engine.mjs');
globalThis.studyCalculate = (payload) => {
  const request = JSON.parse(payload);
  try { return JSON.stringify({ id: request.id, ...calculate(request) }); }
  catch (error) { return JSON.stringify({ id: request.id, error: error.message }); }
};
"""))
