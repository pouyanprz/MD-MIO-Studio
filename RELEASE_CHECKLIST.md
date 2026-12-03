# 0.9.9 Release Candidate verification

## Automated gates
- Run the existing host, Python regression, Chromium smoke, benchmark and VSIX verification workflow.
- On a local MD source snapshot run:
  `python scripts/audit099.py "<MD source folder>"`
- For a full source checkout optionally supply `--game-root "<HOI4 installation>"`.
- Run `MD_TEST_SOURCE=<source folder> python -m unittest discover -s tests -v` in a shell with the variable configured. Archive-backed tests are not part of the default GitHub runner.
- Record source revision, missing dependencies, diagnostics and timing results; do not treat diagnostic warnings as automatic source changes.

## Live acceptance gates
Use a disposable copy of the mod or a clean test branch, never overwrite production mod files during testing.

| Test | Expected outcome |
|---|---|
| Install/update from 0.9.8 | Existing extension identity and workspace settings retained |
| Open representative PER/USA/SOV MIOs | Source-backed traits, scope and icons; missing assets identified |
| Switch organizations and editor tabs | Correct tree, selection, zoom behavior; no redundant scan |
| Edit trait name, heading, icon, modifiers and raw code | Valid changes staged; unrelated source and localization preserved |
| All/Any/Exclusive links, copy/paste and group movement | Correct prerequisites, unique tokens and collision protection |
| Scope editor | Compatible choices, invalid scope rejected, no automatic trait rewrite |
| Draft close/reopen, Undo/Redo, Review Diff, Apply/Discard | Draft restored; discard writes nothing; apply and Save All persist intended edits |
| Manual source/localization change | Correct two-way refresh, stale drafts protected |
| Diagnostics and Rescan | Accurate indexed warnings and source navigation |
| Disabled features | MIO Settings, New MIO, Trait Logic and Game Preview cannot be opened |
| HOI4 runtime | Load disposable mod and inspect edited MIOs and error logs |

Record PASS/FAIL/NOT RUN for each item with VS Code version, OS, MD revision and observed behavior. Do not mark the release publicly certified until live checks are completed. Marketplace publishing and official MD endorsement are separate later gates.

## Uploaded reference snapshot — preliminary independent check

All seven ZIP archives passed CRC checks. 64 organization TXT files contain 500 top-level named blocks; a lexical brace check (ignoring comments/quoted strings) found no imbalance or duplicate top-level names. Prefix counts: PER_ 6, USA_ 20, SOV_ 12. This is not a run of the extension engine. The uploaded reference lacks full localization and full game textures; its exact release revision is not independently verified. Real archive audit, live VS Code and game acceptance remain NOT RUN.
