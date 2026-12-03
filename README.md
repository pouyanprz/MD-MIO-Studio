# MD MIO Studio

**Version 1.0 — Visual MIO development for Hearts of Iron IV: Millennium Dawn**

MD MIO Studio is an independent VS Code extension for editing existing Military Industrial Organizations (MIOs). Design trait trees visually while keeping the original game script and localization under your control.

> Public release preparation: version 1.0.0 is not yet published. The following describes the active feature set intended for the first public release.

## Features

| Feature | What you can do |
| --- | --- |
| Visual Tree Designer | Drag traits on a grid, zoom, pan, fit, search and select traits. |
| Two-way synchronization | Work with the visual tree and source editor; reveal the corresponding trait in code. |
| Trait Inspector | Edit local trait properties, supported modifiers, names and icons. |
| Dependencies | Create and edit All Parent, Any Parent and Mutual Exclusive links; choose Classic or Smart routing. |
| Multi-selection | Move, align, space, delete and copy multiple local traits; paste with unique tokens and grid-snapped placement. |
| Equipment Scope | Browse source-indexed equipment, archetypes, categories and groups; edit organization and trait restrictions with compatibility checks. |
| Localization and headings | Edit English display names and headings while preserving existing localization keys and unrelated text. |
| Raw Code Editor | Edit supported local trait script with syntax highlighting, search, validation and Draft staging. |
| Draft and Review | Stage changes, review diffs, undo or redo, apply or discard; save through VS Code. |
| Diagnostics | Inspect structural issues, dependency problems, equipment scope and indexed identifiers; audit the indexed workspace without writing files. |
| Source Scanner | Detect the MD root from the organization path, index local definitions and artwork, and reuse persistent catalogue caches. |

## Requirements

- VS Code 1.90 or later.
- Python 3.10 or later on the extension host.
- A trusted local Millennium Dawn workspace with the relevant source files.
- Pillow for DDS/TGA texture previews: `python -m pip install Pillow`.

## Getting started

1. During private testing, install the versioned VSIX from GitHub Releases using **Extensions → … → Install from VSIX**. Marketplace installation will be available after public release.
2. Open an existing organization TXT file under `common/military_industrial_organization/organizations/`.
3. Run **MD MIO Studio: Open Current File as Tree** or **Open Tree to Side**.
4. Edit traits, review staged changes, select **Apply All**, then **Save All** in VS Code. Back up or commit your mod files first.

The MD source root is detected from the organization file path. Override it with `mdMioStudio.sourceRoot` if needed. Set `mdMioStudio.pythonPath` for a different Python interpreter or `mdMioStudio.gameRoot` for original game textures. Use **Rescan** after external catalogue changes.

## Editing safeguards and limitations

- Existing inherited traits are read-only in the visual editor. Complex includes and overrides may require manual source editing.
- Static diagnostics do not simulate HOI4 runtime behavior or provide a complete registry of every valid modifier, trigger or effect. Verify changes in the game.
- MIO Settings, Create New MIO, Trait Logic, Game Preview, graphical N-of-M editing, Trait Description and Smart Modifier Suggestions are on hold. Existing script remains editable through the appropriate raw or native source editor.
- Unstaged raw input is session-local. Stage or reset it before closing. Drafts are not source-file saves.
- No game assets or MD source archives are redistributed with the extension.
- The previous private extension uses `local-development.md-mio-studio`. The new Marketplace identity is `pouyanprz.md-mio-studio`. VS Code keeps their extension-specific workspace state separate. Before changing versions, apply and save wanted drafts in 0.9.11, commit or back up your mod files, and record any per-tree preferences you want to retain. Unstaged inputs and private workspace state do not automatically migrate. Disable the old extension before enabling 1.0.0 to avoid conflicting custom editor registrations. Existing settings under mdMioStudio.* are unchanged. Keep the legacy extension and its stored data until you verify your work in the new version.

## Release and updates

The first public release is 1.0.0, pending release approval. Marketplace users will receive native VS Code updates when enabled. Trusted Publishing authentication has been verified; public publication and live installation acceptance are still pending.

MD MIO Studio is independently developed and is not an official Millennium Dawn or Paradox Interactive product. Official team endorsement has not been established.
