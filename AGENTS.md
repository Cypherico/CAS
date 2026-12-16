# Agent instructions — TI-Nspire CX II CAS compatibility project

Read `plan.md` and `references/README.md` before editing code. These files are the project contract. This project is a free, independently implemented study alternative, not a redesigned graphing calculator. A student following TI-Nspire instructions should be able to use the same keys, menu paths, syntax and mathematical workflows.

## Non-negotiable interface
- Default desktop view: interactive CX II CAS-inspired keypad on the left with no display, and one large Calculator or Graphs document workspace on the right. The Student keypad + side-screen view supplies the arrangement; the official CAS sources supply the physical key groupings. Use original artwork and accessible controls.
- Preserve the asymmetric physical rows, operator groupings and touchpad. The computer keyboard, keypad, menus, and touchpad act on the same active document page.
- Reproduce exact menu numbers, order, labels, separators, nested items, context menus, wizards, palettes, shortcuts, errors, selection highlights, history and mathematical typography. Never guess menu numbering. Official screenshot of calculator menu shows Probability before Statistics; verify all submenus in the selected target build.

## Reference and legal boundary
Baseline: English student/teacher desktop guidebooks 6.4; CX II handheld guidebook 6.3; CAS reference 6.4. The online CAS guide 6.3 is supplementary for CAS-specific key geometry and keyboard mappings, not the desktop shell. Record observed actual software/OS versions; documentation version alone is not proof of installed software version. Use legitimately accessible hardware/software and public documentation only. No firmware extraction, activation bypass, copied executable or private source. TI screenshots and manuals are research references, not licensed project assets. Do not commit/download or redistribute third-party material without permission; the supplied downloader is for local reference use. Use an independent name, trademark-free original artwork, and legal review before publishing visually close designs. No exam approval claims.

## Execution discipline
1. Inspect repository and available tooling. If empty, scaffold according to plan. Keep the app runnable at every milestone.
2. Build documentation inventory BEFORE declaring or estimating feature completeness. Every reference chapter and leaf topic must be accounted for; every command/signature/setting/key/menu/workflow must have an ID, source locator, status, tests and dependencies. See `references/manifest.schema.json`. Never count a source link or placeholder as implemented.
3. Capture authentic screenshots and keypress traces using a legitimately accessible reference. Record build, OS, locale, DPI, settings, device, view, dimensions and actions. A missing reference is a blocker for fidelity claims, not permission to invent. Use `references/capture-checklist.md`.
4. Implement vertical slices: shell + accurately placed keys + editor + actual evaluation first; then complete each feature with UI, backend and tests. No dead controls disguised as functional ones.
5. Prefer existing open-source math libraries (SymPy, mpmath, NumPy, SciPy) with a custom TI compatibility layer. Never blindly expose library syntax or treat generic mathematical equivalence as output compatibility. No raw eval or unrestricted execution of user input. Use typed AST, structured results, isolated cancellable worker and bounded resources.
6. Keep `STATUS.md`, `compatibility/features.jsonl`, `compatibility/known-differences.md`, `compatibility/source-coverage.json`, and architectural decisions updated with evidence after each slice. Build and test every change. Store fixtures and reports. Record blockers openly; do not silently narrow scope.
7. The active local release scope is VCE Mathematical Methods Units 1–4. Preserve existing engine capabilities and extend in-scope workflows first. The broader roadmap in `plan.md` is deferred. Record missing commands and variants in the compatibility ledger.
8. Never claim exact parity based on a rendered screenshot or passing ordinary algebra alone. Verification requires independent mathematical tests, documented behavior tests and visual/key-sequence comparisons where applicable. Report separate documentation, implementation, mathematical, workflow and visual coverage; unknown is not pass.
9. No mandatory login, payment, proprietary dependency, telemetry or server calculations. Local-first offline operation and original open-source code; check dependency licences before release.

## Done
All audited source topics are mapped to tested features or explicitly justified out-of-scope items; all required features are implemented and verified, all blockers/limitations reported. A blocked required item prevents a full-parity claim. Student can follow unmodified TI tutorials across applications, mix keypad and PC keyboard, save/reopen work, and obtain correct exact/approximate results. Release gates in `plan.md` are mandatory.

## Deployment

After relevant checks pass, deploy completed Study CAS changes directly to the live GitHub Pages site and verify the published revision.
