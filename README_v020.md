# MD MIO Studio — VS Code Extension v0.2.0

Development preview; **not** a production release. Native VS Code custom text editor, no separate browser server. No external Node packages required. Python 3.10+ needed for the reused offline parser/scanner. VS Code 1.90+ target. Source-only distribution, not a VSIX.

## Run (Windows)
1. Extract the package. Open this extension folder in desktop VS Code and trust it only after inspecting the source.
2. Install Python 3.10+ if needed; make `python` available on PATH (or set `mdMioStudio.pythonPath` to its absolute executable path in user settings).
3. Press F5 and select **Run MD MIO Studio Extension**. In the Extension Development Host, open the real Millennium Dawn repository folder (the folder containing `common/`, `interface/`, `localisation/`).
4. Open an existing `common/military_industrial_organization/organizations/*.txt` file, then use **Reopen Editor With → MD MIO Studio Tree**, or the command **MD MIO Studio: Open Current File as Tree**. Choose the organization from the dropdown. To view text alongside the tree, use an editor split and open the text editor.
5. Drag a local trait (release to commit its coordinates), pan the canvas by dragging empty space, zoom with the wheel or controls. Inherited traits are read-only; edit the original template instead. The raw inspector can apply a manually edited complete trait block. Save with Ctrl+S; native undo/redo and Git diff operate on the original document. Use Rescan Source after external dependency changes.
6. Recommended: use a development branch or disposable clone. The preview has not been run in a real VS Code host or HOI4. It has no AI connection and no automated writes from AI.

Set `mdMioStudio.sourceRoot` only if the workspace folder is not the MD source root. The scanner can also read a directory containing the six original ZIPs as an offline reference, but edits always target the open document, not the ZIPs. A complete current MD checkout is preferred. The packaged source does not redistribute the MD archives.

## Implemented / verification
- Manifest, opt-in custom text editor, local Python process bridge, document-change listener, version check, minimal WorkspaceEdit, no auto-save.
- Multi-organization file selection, SVG tree with pan/zoom and drag, read-only inherited traits, raw trait editing, all/any/parent/exclusive edges, warnings, suggestions from actual source usage, manual selected-trait additive balance preview.
- Scanner inherited from v0.1.0: equipment, groups, MIOs, observed modifier contexts, research categories and GFX IDs. Localization catalogue if present. It does NOT extract all engine modifiers or scripted effects/triggers yet. Scans are manual; unsaved edits in other files are not included. It is not a full Clausewitz semantic validator. Balance preview is additive, not an engine simulator.
- Tests: 3 backend tests against the provided six ZIPs, 500 MIOs, multi-organization parsing, preservation of surrounding code, inherited edit rejection, coordinate patch, suggestions and balance. JS syntax checks passed. No actual VS Code UI runtime, Windows, live MCP, or in-game validation yet.
- Not implemented in this extension preview: MCP server / Codex / ChatGPT integration, review queue, graphical dependency editing, actual icon thumbnails, localization editing, .mio.json import/export, advanced balance/path enumeration, dedicated Git history and revert, workspace-wide file watchers, new-MIO wizard, packaging. Prior standalone version retains some of these features; see ARCHITECTURE.md for migration scope.

## Tests
From extension folder (point to the directory containing the exact six uploaded reference ZIPs):

```powershell
$env:MD_TEST_SOURCE = 'C:\path\to\reference-zips'
python -m unittest discover -s tests -v
node --check extension.js
node --check media/tree.js
```
