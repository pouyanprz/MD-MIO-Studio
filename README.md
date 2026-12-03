# MD MIO Studio 0.9.11 — Marketplace Preparation

## Changes in 0.9.11

Prepare gated Marketplace publishing with GitHub Actions OIDC. The default workflow action verifies credentials without publishing. Public publishing requires a verified GitHub release at version 1.0.0 or later, the final publisher identity and packaged icon. The private test extension retains its existing publisher until migration is ready.

## Changes in 0.9.10

Detect the local MD root from the organization file's `common/military_industrial_organization/organizations` path, including nested workspaces. Explicit sourceRoot remains authoritative. Trait Logic is on hold until after 1.0; Raw Code remains available. This is an independent tool; official MD integration requires team approval.

## Changes in 0.9.9

Read-only source audit and release acceptance checklist are available in the repository. CI exercises the audit on synthetic source. Use `python scripts/audit099.py "<MD source folder>"` from the repository checkout for a local source audit. Full live MD/VS Code and in-game acceptance are still required; no new editing features are enabled.

## Changes in 0.9.8

Reuse scanned equipment catalogue snapshots and index direct group membership once per request. Bound icon preview cache to 2048 entries and 32 MiB of encoded image data. Avoid rebuilding tree scope overlays on trait selection and coalesce obsolete refresh requests. Preserve editing, Draft, localization and scope semantics. CI compares the engine against 0.9.7 with a fixed synthetic fixture; real MD and live VS Code timing remain unverified.

## Quick start

1. Install the versioned VSIX from GitHub Releases using VS Code Extensions → … → Install from VSIX. Reload VS Code; keep the existing extension ID `local-development.md-mio-studio`.
2. Use VS Code 1.90+ and Python 3.10+ in a trusted local MD workspace. Set `mdMioStudio.pythonPath` if needed. Install Pillow into that interpreter for DDS/TGA previews (`python -m pip install Pillow`).
3. Open an existing organization TXT file under `common/military_industrial_organization/organizations/`. Run **MD MIO Studio: Open Current File as Tree** or **Open Tree to Side**. The MD root is detected from the organization path; set `mdMioStudio.sourceRoot` to override it; optionally set `mdMioStudio.gameRoot` for original game textures.
4. Edit traits and scope, stage changes, inspect Review Diff, then Apply All and VS Code Save All. Commit or back up existing mod files first. Discard All clears staged changes without writing source. Rescan after external catalogue changes.

## Current limitations

- MIO Settings, New MIO, Trait Logic, Game Preview, graphical N-of-M editing, trait descriptions and Smart Modifier Suggestions are on hold. Existing organization files remain editable directly in VS Code. Equipment scope and Raw Code remain available.
- Static diagnostics and synthetic tests do not establish full MD runtime compatibility. Real Windows/VS Code installation, full MD workspace checks and game-side verification remain release-candidate tasks. No game assets or MD source archives are included in the VSIX.
- Private VSIX releases are not Marketplace installations. Install a newer VSIX over the existing extension; do not uninstall solely to update. Workspace drafts and preferences retain the existing storage keys.

## Changes in 0.9.7

Explicit runtime package allowlist and current installation, editing and troubleshooting guidance. No editing semantics or deferred implementations removed.

## Changes in 0.9.6

MIO Settings and New MIO are On Hold until after 1.0. Their buttons are disabled and the extension host rejects new organization configuration and creation requests. Existing staged drafts remain recoverable. Independent equipment scope, Trait Logic and Raw Code remain available. Game Preview remains On Hold.

## Changes in 0.9.5 (historical; MIO Settings and New MIO now disabled)

Open MIO Settings to inspect and stage local organization fields, source-indexed research choices, initial bonus blocks and conditions. Trait Logic exposes individual local condition/effect/AI blocks and special background value, with explicit single-field copying from real reference traits. Failed staging retains the editor input. New MIO appends an explicitly configured organization and English localization to the currently open existing organization file through Draft; Apply All selects the new organization. Existing field identifiers and untouched source are preserved. Inherited fields are explicitly labelled and can be overridden locally when the include is simple; complex includes require source editing. Source-indexed sprites, research and equipment identifiers are checked; conditions and effects are syntax-checked, not semantically evaluated. Initial bonus editing includes a source-backed modifier list using the existing span writer and numeric validation, alongside editable code. Special traits use the documented golden background in Designer. The settings tabs separate General, Research, Conditions, Initial Bonuses and Advanced. Creating an entirely new source file is not included.

## Changes in 0.9.3

The MIO equipment strip displays only compact, source-backed equipment icons. Hover or keyboard focus reveals the name and identifier; clicking an icon retains the existing equipment filter. Eight icons are visible at most, with an overflow button opening the full existing scope editor. MIO, single-trait and bulk-trait editing now have explicit titles, target names, parent MIO information and target-specific staging buttons. Show Scope continues to control only tree-card indicators. Catalogue, scope validation and Draft semantics are unchanged. Performance & Stability moves to 0.9.4.

## Changes in 0.9.2

The equipment strip is independent of the tree toolbar, with horizontal scrolling and adjacent display/filter controls. Inspector scope is shown once. Search uses the VS Code theme. The catalogue is organized into expandable source-kind and interface-category sections with bounded Show More lists rather than fixed pages. Names use indexed localization where available and clearly identified display labels otherwise; exact IDs remain searchable and in tooltips. Missing individual icons may use a proven containing group's indexed sprite, identified as group artwork. Scope rules and the existing draft workflow are unchanged. Performance & Stability moves to 0.9.3.

## Changes in 0.9.1

Edit organization equipment and local trait scopes in the visual catalogue. Indexed equipment, archetypes, declared type categories and groups are distinct; group members and exact IDs are visible. Organization scope is shown above the tree; optional trait icon overlays and an independent equipment filter preserve the layout. Sprite previews use indexed MD/HOI4 artwork where available and labelled placeholders otherwise. Bulk scope edits stage atomically through the existing Draft workflow. Narrowing organization scope is blocked if effective trait restrictions would fall outside it. Existing complex include overrides require source editing. Static coverage cannot evaluate generated variants or runtime matching.

Private development tool for Millennium Dawn. Existing extension identifier: `local-development.md-mio-studio`. Install the versioned VSIX and reload VS Code. Requires Python 3.10+ and Pillow for DDS/TGA previews. Use a trusted local MD workspace. No AI writes or MCP integration are implemented; manual Modifier Suggestions remain disabled.

## Changes in 0.9.0

Open **Diagnostics** in the tree footer for structured errors, warnings and information, severity/search filters and source/trait navigation. Optional tree indicators are independent of review colors and selection. Current reports follow the source or staged Draft, including staged English localization. **Workspace Audit / Scan All** checks the indexed organization snapshot plus the current editor/Draft without writing files or decoding all trait icons. Scan All does not rebuild the catalogue; use existing Rescan after external changes. Audit counts include all findings; only the first 60 findings per organization are shown in the workspace summary. Optional localization/icon fallbacks, incomplete catalogues and inheritance overrides are treated conservatively. Observed modifiers are not a complete engine registry. Runtime conditions, full equipment-category semantics, shadowed duplicate MIO definitions and other unsaved editors are not exhaustively validated. Existing edit validation and source files are unchanged.

## Changes in 0.8.7

The tree toolbar offers **Routing: Classic / Smart**. Classic remains the default; the selected mode is saved in local workspace preferences. Smart uses deterministic orthogonal paths, avoids other trait cards, chooses among four sides, penalizes unrelated overlaps and crossings, and can share same-kind paths to the same target. Click an overlapping segment to select the individual dependency before editing. The algorithm tests fast candidate routes first and uses bounded A* when no candidate clears obstacles. Unresolved paths retain Classic geometry and are counted in the legend. Snapped single/group drag positions replan all connections, including those obstructed by an unrelated moving trait; no source changes result from routing itself. Global crossing minimization is not guaranteed. Game Preview and graphical N-of-M remain on hold.

## Changes in 0.8.6

Game Preview is **On Hold**. Its toolbar button is visible, greyed out and disabled. Clicking it does not open a window or request assets. The prototype and engine asset resolver are retained for future work; Designer and existing draft workflows remain unchanged. Graphical N-of-M editing remains on hold.

## Changes in 0.8.5 (historical prototype; now disabled)

The prototype used **Game Preview** in the tree toolbar to inspect the effective source or staged Draft without changing the Designer camera or selection. The preview loads the actual tree GUI definition and original sprite files from the configured MD workspace (including interface.zip for definitions) and HOI4 installation. No game artwork is redistributed. If a texture or definition is missing, the preview reports its exact relative path and shows a clearly labelled fallback. Initial bonuses are displayed separately from tree nodes, as described by the MD organization documentation. Frame 3 and layout dimensions come from the GUI; sprite strips are decoded locally using Pillow. Grid pitch is inferred from the trait entry dimensions. Game-generated connection routing, fonts, bonus-icon placement, runtime conditions, frame state and full engine behavior are not reproduced. The preview is read-only, with independent scroll, zoom, Fit and trait details. Configure `mdMioStudio.gameRoot` to resolve vanilla game assets; keep the MD mod source and gfx files accessible. N-of-M graphical editing is On Hold until after 1.0.0; existing rules still render and Raw Code remains available.

## Changes in 0.8.4 (historical; graphical N-of-M now on hold)

Edit individual explicit N-of-M parent groups from Dependencies or a purple connection; create a group from the multi-connection menu. Existing unsupported group syntax remains editable in Raw Code. Search live by trait name/token, navigate with arrows and Enter, and toggle prerequisite/descendant highlighting without changing group selection. Draft overview shows net added, modified, deleted, moved and dependency-changed traits (categories overlap). Matching small corner grips resize Review Notes and Raw Code. Template Library and full visual trigger/effect/AI editors remain deferred.

## Changes in 0.8.3

Connection handles now appear on all four sides of a hovered or selected trait. Dragging a handle starts the preview at that side; final lines still use automatic geometric routing and MD prerequisite semantics are unchanged. Any Parent is dashed even when it contains only one parent. Copy outlines disappear after three seconds, another selection, Escape or placement, without clearing the clipboard. Paste preview marks only invalid individual positions red and identifies the collision; group staging remains atomic. The inline raw editor has a bottom-right corner grip, a 220 px default, a 140–420 px height range and persisted height; the expanded editor is unchanged. Existing saved heights are clamped to the new range. Header and toolbar controls have aligned dimensions, grouped tools and consistent active states; Inspector spacing and tooltips are polished. No changes to the draft bar, minimap or trait-card layout.

## Changes in 0.8.2

Drag a visible connection handle without entering Connect Mode; select multiple local traits first to connect all of them to one target in one draft action. Connect Mode remains available. A green hover preview means at least one type passes local checks; the engine validates each offered choice before enabling it. Click a line to change or remove it (1/2/3, Delete); Escape cancels the interaction. Advanced N-of-M rules remain read-only in this view. Connection paths follow single/group drags, while obstacle routing is deferred. Ctrl+C/V works anywhere in the webview outside text fields and dialogs; rapid paste waits for the clipboard response. Review borders are independent of selection/draft rings and can be toggled locally. Resize the inline editor from its bottom edge; height and review visibility are stored per source file in workspaceState. Description is on hold, including for new traits and copies; existing keys and previously staged legacy descriptions are preserved. No new game identifiers are introduced.

## Changes in 0.8.1

The Advanced inspector and expanded dialog share the same raw editor instance, unstaged text and bounded undo/redo history. Expand/collapse does not discard edits; Reset input explicitly discards unstaged text. Update Draft stages code and Apply All commits it. Unstaged raw input is held in the current webview session, and conflicting navigation or edits are blocked until it is staged or reset. Ctrl+C/Ctrl+V uses a temporary clipboard message and grid-snapped ghost. Alt+drag duplicates the selected traits on release; Ctrl+D searches nearby free grid cells. A floating group toolbar preserves canvas size, alignment previews show collisions, and the context menu can select prerequisites, descendants or connected prerequisite branches. Esc cancels placement/selection instead of discarding a draft. Full MD and VS Code validation is still required.

## Changes in 0.8.0

The expanded Raw Code Editor provides syntax colors, line numbers, literal find/replace, conservative indentation, indexed suggestions and live structural validation. Update Draft stages the validated trait as one history operation; unsubmitted dialog text is not persisted and identity keys must be edited through their established workflow. This is a lightweight webview editor, not full native VS Code IntelliSense. Ctrl+click or Shift+drag selects local traits independently of the Balance path; group movement, alignment, spacing, deletion and clipboard paste use atomic draft edits. Ctrl+C shows a copied outline and Ctrl+V activates a grid-snapped ghost; click to stage or Esc to cancel. Internal structural links are remapped; external parents are retained and validated, external mutual exclusions and relative links are not copied. Arbitrary trigger/effect strings are preserved, not rewritten. Inherited traits are read-only; group moves that would implicitly move unselected relative dependents are rejected. Heading source and localization navigation reuses the existing code group. Synthetic Chromium smoke checks the new UI; full live VS Code/MD verification is still required.

## Changes in 0.7.10

Smart headings use a display name, existing localization file and a numbered `<organization>_bN_header` key. Numbering advances beyond matching source, indexed localization and staged keys; existing keys are retained when renaming. Heading removal retains localization, as before. Task capacity requires integer values; carrier size and entrenchment use unit step buttons without imposing an unverified integer-only restriction. Custom modifier tooltip uses an existing unique localization key. Other numeric modifiers retain decimal editing. Ctrl+C/Ctrl+V and tree context menus copy a snapshot of a local trait within the same organization and open the paste dialog with editable position, generated token and copied name/description. Relative position and mutual exclusion links are removed as in Duplicate; ordinary dependencies are validated. Text field clipboard shortcuts are unaffected. Clipboard is local to the editor session. All changes remain staged until Apply All.

## Changes in 0.7.9

Heading add/edit/remove now uses the same draft history and Apply All as trait edits. Detailed modifier rows wrap without truncating numeric values; the card still shows a limited number of rows and the tooltip contains the full list. Narrow inspector rows keep their numeric controls visible. Trait deletion retains its earlier protected direct workflow and native file undo. Switching MIOs intentionally fits the newly selected tree. The 0.7.9 package has a distinct internal version; the preceding test builds remain unpublished.

## Changes in 0.7.8

Defer initial Fit until the tree has a usable viewport, and preserve the camera center and zoom on real layout changes. This package has a distinct internal extension version from all 0.7.7 test builds. It includes the unreleased unified draft changes below. Live VS Code verification is pending.

## Changes in 0.7.7

Draft Undo/Redo is available via the draft toolbar and Ctrl+Z/Ctrl+Y (Ctrl+Shift+Z also redoes) when focus is outside text fields. Validated edits are recorded as steps, not individual keystrokes; new edits invalidate the redo branch. History is stored with the draft, limited to 20 snapshots per direction and approximately 16 MiB per direction (retaining at least one step). Apply All or Discard All clears the draft history. Existing source and localization highlights use real source ranges; new uncommitted traits have no source range to highlight.

New and existing trait edits share a staged document, with one final Apply All or Review Diff. Valid form changes are staged automatically; pending inspector form input is stored separately so invalid or interrupted input can be restored. Inputs in the initial create dialog and unapplied modifier-library queue are not persisted; use Create draft and Add to draft first. Draft localization uses snapshots to reject conflicting edits. Trait deletion retains its earlier workflow; finish or discard a draft before deleting traits. Raw code must be staged separately from structured field changes. The final Apply writes editor buffers; use VS Code Save All for disk writes. Duplicate archetypes are indexed from verified MD equipment files. The existing 0.7.6 draft format remains supported for finishing a previously saved draft. Live testing is required.

## Changes in 0.7.6

Create a draft from the existing trait form, then edit its name, icon, modifiers, scope, position and dependencies in the tree. Apply commits a single WorkspaceEdit; Review Diff is optional; Discard writes nothing. Staged drafts are stored in workspace state, not MD source. Name and numeric modifier edits preview while typing and are included in final Apply; other sections have explicit Update draft controls. A draft can be restored after closing its editor, but unsubmitted form input is not guaranteed to survive closing. A source change invalidates the draft. Code and review tabs use an existing non-tree editor group when available. Live VS Code verification is pending.

## Changes in 0.7.5

The X and Y guide buttons independently toggle their visual lines. Both may be hidden without hiding the main grid; coordinates and visibility are saved per MIO. Guide changes never modify source files.

Coalesce source and localization refreshes, reject stale editing requests, keep or clear selection according to the current source, and use one native WorkspaceEdit per operation. Regression tests simulate native Undo/Redo document-change events; real VS Code history and full MD integration remain to be verified.

## Changes in 0.7.4

Includes adjustable per-MIO X/Y visual guides, in-tree Apply/Cancel for structural reviews, automatic cleanup of owned Diff tabs, serialized edits, localization whitespace and new-block spacing fixes. Standalone regression tests are included; live VS Code, Undo/Redo and full MD integration verification are still pending.

## Formatting and visual guide in 0.7.3 (historical)

The red boundary after column X=9 is a visual guide, not a new game-rule validator. Add Child Trait defaults to copying the source icon, equipment scope, on_complete and ai_will_do when present, with modifiers off by default. Settings can be toggled before creation. New fields follow the agreed order and independent blocks are separated by a blank line. Existing unrelated text is not reformatted. Missing completion and AI blocks are not invented.

## Localization and formatting in 0.7.2

Apply localization edits only the selected key’s value directly in the existing TextDocument. Normal rename does not open a preview. Missing descriptions are inserted after the existing related name/description. For a new trait or duplicate, insert localization immediately after the last matching local trait key or description in the destination file. If no related key exists, select the insertion line. Structural creation retains the diff and Apply/Cancel review. VS Code owns disk writes; Save All when satisfied. Duplicate keys and stale documents are rejected. The engine transport is explicitly UTF-8. Newly generated modifier and dependency blocks are multiline with tabs; existing unrelated code is not reformatted.

## Performance in 0.7.1

The first scan creates a persistent catalogue in VS Code workspace storage (not inside MD). Subsequent scans reuse unchanged files or ZIP archives and rebuild entries for changed or new files, removing deleted entries. Rescan reconciles external changes; the in-session source watcher still reports stale data. Icon previews are cached in memory. Selecting traits updates highlights without rebuilding the entire SVG. No new editing controls are introduced.

Benchmark on the six uploaded MD source archives, median of three scans: 0.7.0 2.095 s, 0.7.1 first scan 2.106 s, 0.7.1 cached scan 0.119 s. These measurements exclude VS Code startup, the complete Windows workspace, and actual asset loading. First scan is not materially faster.

## Existing v0.7 features

- **Connect**: toggle Connect in the toolbar, drag from one non-initial trait to another, then select All parents, Any parent or Mutually exclusive. Click or right-click a connection to change its type or remove it. Turn Connect off for normal dragging. Advanced N-of-M rules remain source-only. The target must be editable; both traits must be local for reciprocal exclusion. The bridge checks cycles, duplicates and direct contradictory prerequisites; this is not a full runtime unlock simulator.
- **Card detail**: Compact, Detailed or Hover. Detailed displays up to five modifier rows plus a count; Hover and Detailed expose the complete raw modifier list in the tooltip. Raw numbers retain original scale rather than assuming percentage units. Switching display modes preserves the zoom percentage and grid-relative camera center in 0.7.7. Use Fit to reset the view.
- **Modifiers**: in Inspector > Modifiers > Add modifiers, select scope, search, queue multiple observed modifiers and edit values. Apply selected once to review and commit the batch. No AI suggestions are made.
- **Icons**: default library is MIO-related, with heuristic Air/Land/Naval/Other categories, search, cached file existence and previews, and Available only. Toggle All GFX or disable Available only for diagnostics. Missing or undecodable assets cannot be selected in the picker. Set `mdMioStudio.gameRoot` to the actual HOI4 installation and Rescan if needed; not every texture exists in the mod/game, and no placeholder art is fabricated. A page may contain fewer than 36 renderable icons if decoding fails.
- **Create trait**: English localization file is selected from the parent/sibling source when unique, then a remembered choice, then a unique most-used localization file within the MIO. It can be changed in the form. Only files with an actual English header are indexed. In v0.7.2, new entries are inserted after the last matching local trait localization line in the selected file; otherwise the insertion point must be chosen explicitly. Copy source icon/equipment are explicit options. The generated token remains stable.
- **Review**: native VS Code read-only diff tabs show old/proposed contents of each affected document. Apply or Cancel from the review notification. Text edits check document versions before commit. Preserve original BOM, line endings and unrelated contents through span edits; VS Code controls file encoding and disk writes. Save All when satisfied.
- Position Apply aligns with coordinate inputs. Existing cache, persistent Python engine, two-way synchronization, side-by-side navigation, headings, review, balance and grid retained.

## Tests

`MD_TEST_SOURCE` should point to the uploaded MD reference source directory or equivalent workspace. Run `python -m unittest discover -s tests`, `node tests/test_host.js`, `node tests/test_host_complete.js`, and `node tests/test_host_review070.js`. Optional Chromium webview smoke test: install Playwright, set `CHROMIUM_PATH` if required and run `python tests/smoke_webview070.py`.

32 Python tests, three simulated VS Code host tests, eight localization regression checks and Chromium webview smoke test passed for v0.7.3; localization regression fixtures include BOM, CRLF and non-ASCII characters. Actual installed extension testing on Windows, real full-asset icon resolution, and in-game validation are still required. Native Diff API is simulated in host testing, not tested in a live VS Code process here. The manually packaged VSIX uses the existing publisher/name. Source reference ZIPs are not included.

## Next milestones (not implemented)

- Private GitHub repository for the extension, separate from the Millennium Dawn workspace; source-only commit, CI tests and VSIX release automation. Check licenses before any reuse of third-party utility code. No repository created, credentials or uploads to GitHub yet. Review private-release updater design and permissions before implementing.
- v0.8.0: In-Game Preview / Design mode. Investigate actual MD GUI definitions and assets; preserve current editor.
- Later: MCP/Codex review gate, full organization editing, broader validation and advanced balance. No AI modifications to source without explicit approval.

---

## Earlier documentation (v0.6 and prior)

# MD MIO Studio 0.6.0 — Development Preview

Native VS Code custom editor for Millennium Dawn MIO organization TXT files. Python 3.10+ remains required on the extension host. Extension ID: `local-development.md-mio-studio` (unchanged from 0.4.0).

## Upgrade from 0.4.0
Install `MD_MIO_Studio_v0.5.0.vsix` using Extensions → … → Install from VSIX, then reload VS Code. No uninstall, source extraction, or F5 required. Existing settings and workspace review annotations use the same identifiers. Back up or commit existing mod edits first. This is a manually packaged VSIX, not a Marketplace release. Automatic Marketplace updates are not available. Alternatively extract the source ZIP and run F5 in its extension root.

## Speed and navigation
- The extension retains its webview when hidden, preserving the selected organization, trait, pan and zoom during tab switching. A persistent Python engine and catalogue are shared per source root, game root and Python configuration for the current extension-host session. Opening another editor reuses the catalogue; repeated webview readiness does not trigger a complete scan.
- Initial cold scan and explicit Rescan still perform a full scan. Relevant changes inside the workspace mark the catalogue stale; click Rescan to update inherited definitions, graphics and localization. Unsaved changes in the current MIO document still synchronize after a short debounce. Incremental/disk-persistent indexing is not yet implemented. External game installation changes and changes outside the watched workspace may require a manual Rescan. Reload VS Code after changing source/game/Python paths.
- From the source text editor, run **MD MIO Studio: Open Tree to Side** in the Command Palette, or use the editor-title/context action. From an open tree, use **Code** to open the corresponding source editor beside it. Use **Inspector** to hide/show the right panel when space is limited.
- Selecting a local trait reveals its exact opening line and highlights the block in any visible text editor for the same file, without changing editor focus. Moving the text cursor within a local trait selects it in the visible tree, including traits in another organization in the same file. Unicode UTF-16 offsets are handled and ranges are refreshed after edits. Ambiguous and inherited traits without a local definition do not navigate to guessed offsets. Cross-file inherited navigation is not implemented.
- Settings `mdMioStudio.followCursor` and `mdMioStudio.revealCode` independently control the two navigation directions (enabled by default). Highlight can still show when reveal is disabled.

## Existing functionality
Card-based tree with localization fallback, dependency lines, minimap, pan, zoom, snap-to-grid dragging, numeric modifier editing, dependency/equipment display, raw code editing and review notes stored in VS Code workspace state. English localization is read from existing MD YAML files. Icons are resolved from GFX; actual texture must exist in the MD workspace or optional HOI4 installation. Install Pillow into configured Python for DDS/TGA: `python -m pip install Pillow`. Set `mdMioStudio.gameRoot` if needed. Missing graphics are labelled rather than fabricated. Full localization text editing is not implemented. See the 0.5 editing section below. Modifier Suggestions remains disabled. No AI writes or MCP integration are implemented; review is a local annotation, not an AI approval gate.

## Tests and limitations
`MD_TEST_SOURCE=<folder containing six supplied MD archives> python -m unittest discover -s tests -v` and `MD_TEST_SOURCE=<same folder> node tests/test_host.js`.
Eleven Python tests passed on the supplied archives and synthetic icon/localization fixture. Host simulation used the real Python bridge and mocked VS Code APIs; it passed shared scanning, hide/show, UTF-16 ranges, cursor selection across organizations, updated ranges after edits, stale-cache notice, manual rescan and side command. Chromium smoke test passed webview rendering, selection messaging, incoming selection without a feedback loop, inspector toggle, Code button, zoom and review. Actual VS Code installation, navigation, editor-title menu and latency on Windows have not yet been verified for this release. v0.3 installation and UI were confirmed by user. Source scan remains limited; unverified equipment warnings may persist. See ARCHITECTURE.md for future features.

## 0.5 editing
- Grid toggle, coordinate labels, selected cell, snapped drag preview and occupied-cell rejection. X/Y fields and arrow keys edit integer resolved positions for local non-initial traits. Relative offsets are preserved; dependent positions are revalidated.
- Headings read verified `tree_header_text` blocks (text key, X coordinate), including inherited headings. Headings dialog adds, edits or deletes local headings. Labels use existing localization or a shortened key fallback; editing localization text in YAML is not yet implemented. Inherited headings are read-only.
- Numeric controls use explicit minus/plus buttons with a step inferred from the existing numeric precision (0.01 by default, down to 0.000001); no blanket percentage conversion.
- Independent dependency selectors for `all_parents`, `any_parent` and `mutually_exclusive`. Reciprocal exclusion changes are atomic for editable local traits, and rejected when the counterpart cannot safely be edited. Cycle and new validation errors are rejected. Unverified advanced parent blocks remain read-only.
- Balance moves to a separate dialog. Path selection clears stale totals; no analysis with an empty selection. Raw additive output is grouped by equipment scope. Not a game simulator. Modifier Suggestions remain disabled.
- 0.5 tests: 11 Python tests (including dependency edits, reciprocal exclusions, cycles, collisions, relative coordinates and heading CRUD), mocked VS Code host and Chromium smoke tests. Actual VS Code Windows installation and full MD graphics/localization still require user testing.

# 0.6.0 — Complete Trait Editor

Update in-place via Extensions → Install from VSIX → Reload. The publisher/name remains `local-development.md-mio-studio`. Python 3.10+ and optional Pillow are still required.

- Click **+ Trait** or right-click a grid cell. Right-click a trait to add a child/sibling, duplicate, or delete. A proposed token is generated from the organization ID and display name; it can be edited before creation. A new draft needs an icon and any required game-specific bonuses/effects/AI rules before in-game use.
- General tab: edit display name/description, browse GFX icons, select equipment and position. Existing English YML keys are located by the source index; choose an existing English YML when needed. Cancel a preview to discard the edit. The original token is not renamed. If there are no indexed real English YML files, open the complete MD workspace and Rescan.
- Modifiers tab: manual library sourced from observed MD MIO blocks, plus remove buttons and existing numeric editing. The library is not an AI recommendation or a complete engine compatibility table.
- Links tab: existing parent/exclusion controls. Advanced tab: review, notes and raw code. Search a trait via the toolbar and Enter.
- The new structural operations and localization edits preview changed snippets and require Apply. VS Code applies workspace edits to text documents; use File → Save All and inspect Git changes before committing. No automatic commit. Existing edits such as drag and numeric adjustments continue to work as before.
- Deletion blocks known MIO-file references and retains localization. Duplicate copies the original code except position, token/name and exclusion/relative links; inspect copied conditions manually. No cross-project token refactor yet.
- Modifier suggestions remain OFF. AI and MCP are not included. See CHANGELOG.md for known issues and test scope.
