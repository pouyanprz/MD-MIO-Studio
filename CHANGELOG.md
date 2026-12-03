# Changelog

## 1.0.0 — First Public Release (planned; not yet published)

MD MIO Studio brings together the active visual design, source editing and review tools developed during the private 0.x series.

### Visual MIO design
- Interactive grid-based tree designer with drag-and-drop, zoom, pan, fit and trait search.
- Two-way source synchronization and trait navigation between the tree and VS Code.
- Trait creation, duplication, deletion, multi-selection, group movement, alignment, spacing and clipboard paste with unique tokens.
- All Parent, Any Parent and Mutual Exclusive dependency editing, with Classic and Smart connection routing.

### Editing and source integration
- Trait Inspector with supported modifier editing, icon selection and English display-name localization.
- Heading management with stable localization keys.
- Source-indexed equipment scope editing for organizations and traits, compatibility validation and equipment filtering.
- Raw trait code editor with syntax highlighting, indexed suggestions and structural validation.
- Automatic detection of the MD source root, with explicit configuration overrides.

### Safe editing and performance
- Persistent staged Draft changes, Review Diff, Apply All, Discard All and bounded Undo/Redo history.
- Indexed workspace diagnostics, source navigation and read-only audit tooling.
- Persistent catalogue caching, bounded icon caching and reduced redundant refreshes.

### Distribution
- GitHub Actions build and regression checks.
- Trusted Publishing OIDC authentication successfully verified; final publisher identity and packaged extension icon configured. Public publishing remains gated by approval.
- Native VS Code updates for Marketplace installations after publication. Legacy private installations use a different extension identity; follow the README migration instructions.

### Deferred features
MIO Settings, Create New MIO, Trait Logic, Game Preview, graphical N-of-M editing, Trait Description and Smart Modifier Suggestions remain on hold. Static validation is not full HOI4 runtime certification.

---

## Private development history

The following entries document historical 0.x builds. Earlier feature descriptions do not override the active 1.0 feature set above.

## 0.9.11 — Marketplace Preparation

- Add a dedicated, manually triggered Marketplace workflow with credential-only OIDC verification and gated public VSIX publication.
- Retain the private extension identity until existing workspace state migration is ready; no public publication in this version.

## 0.9.10 — MD Integration & Compatibility

- Disable Trait Logic in UI and host; retain deferred implementation, raw editing and existing source data.
- Detect MD root from the actual local organization directory, honoring explicit sourceRoot and retaining workspace fallback.
- Add nested-root and disabled-feature regression checks; document independent integration and outstanding live acceptance.

## 0.9.9 — Release Candidate

- Add a read-only MD source audit for cold/warm catalogue equivalence, representative MIO inspection and indexed diagnostics.
- Add synthetic regression coverage for audit source isolation and representative inspection.
- Document real-workspace, installation, Draft and runtime acceptance gates. Full live validation remains outstanding.

## 0.9.8 — Performance & Stability

- Index direct equipment group membership and reuse catalogue snapshots; invalidate on scan or localization change.
- Bound decoded icon preview cache using LRU eviction and avoid unnecessary Scope overlay rebuilds on trait selection.
- Coalesce obsolete tree refresh requests and filter irrelevant source filenames before path allocation.
- Add cache and fallback regression checks and reproducible synthetic engine comparisons with 0.9.7. Live MD and VS Code performance targets remain unverified.

## 0.9.7 — Production Cleanup

- Explicitly allowlist runtime package files, retaining the deferred implementations and excluding development files from normal packaging.
- Document current installation, source configuration, Draft/Save All workflow, disabled features and validation limitations.
- Preserve extension identity and workspace storage; no new game identifiers or editing behavior changes.

## 0.9.6 — Feature Freeze & Cleanup

- Disable MIO Settings and New MIO until after 1.0, with visible On Hold buttons and host-side request guards.
- Retain the deferred implementation and existing staged drafts; independent equipment scope, Trait Logic and Raw Code remain available.
- Keep Game Preview on hold and update the roadmap for pre-release cleanup, performance and stability.
- Update webview smoke coverage for disabled organization dialogs and preserve trait logic coverage.

## 0.9.5 — Visual Configuration (first pass)

- Open searchable research selection by default; raw list remains optional.
- Percentage research bonus and compact optional raw settings.
- Source-indexed state, country and technology selectors for observed simple conditions; label references without definitions.
- Retain complex logic, effects and comments; advanced blocks remain editable in raw mode.
- Defer minimal New MIO and full graphical logic coverage to subsequent work.

## 0.9.4 — MIO Settings & Core Logic

- MIO Settings: organization localization, icon, task capacity, research bonus/categories, conditions, initial trait and optional lifecycle/AI blocks.
- Trait Logic: focused source-block editors for availability, visibility, completion effects, AI weight and special background value.
- New MIO: stage a unique organization in the active existing source file with explicit Allowed and verified scope, plus English localization, then select it after atomic Apply All.
- Label inherited and overridden fields, protect complex includes, preserve Draft history and review.
- Add source-backed initial modifier add/set/remove controls and raw block editing; show documented golden special trait background and keep review/selection outlines separate.
- Copy individual logic blocks from real source traits; keep inputs on validation errors and isolate pending new MIO drafts from edits to the existing organization.

## 0.9.3 — Compact Scope & Clear Edit Targets

- Compact icon-only MIO scope strip with tooltip and full-editor overflow; preserve equipment filtering.
- Clearly distinguish MIO, single-trait and bulk-trait edit targets, with parent MIO, target-specific staging buttons and catalogue context.
- Preserve Show Scope, indexed equipment artwork, compatibility checks and Draft workflow.
- Move Performance & Stability to 0.9.4.

## 0.9.2 — Equipment Scope UI Polish

- Separate horizontal organization equipment strip and scope controls from the tree toolbar.
- Remove duplicate inspector scope tags; improve readable labels and theme-aware search.
- Replace fixed catalogue pages with expandable source-kind/domain sections, search and Show More.
- Use indexed containing-group artwork for missing individual sprites, explicitly labelled as fallback.
- Move Performance & Stability to 0.9.3; use a unique three-component VSIX version.

## 0.9.1 — Visual Equipment Scope Management

- Source-indexed equipment, archetypes, declared categories and groups; resolve indexed MIO equipment sprites.
- Visual organization and trait scope editors with search, compatibility, members, selected entries and overlap warnings.
- Optional scope indicators and independent equipment filtering on trait cards; bulk edits through Draft.
- Reject incompatible scope narrowing, stale selections and unsupported include edits; no automatic trait rewrites.
- Move performance and stability to 0.9.2.

## 0.9.0 — Diagnostics & Validation

- Isolate Diagnostics modal keyboard handling and restore focus on close, including after audit-list redraw.

- Structured current-MIO diagnostics with severity filters, search, optional independent tree indicators and source/trait navigation.
- Read-only indexed workspace audit with current source/Draft and staged localization; report catalogue scan findings and stale snapshots.
- Distinguish structural reachability from optional parent cycles, unresolved source identifiers, documented localization fallbacks and incomplete inheritance.
- Preserve existing source mutation/validation behavior; runtime and engine registry coverage remain limited.


## 0.8.7 — Smart Connection Routing

- Add Classic / Smart routing selection and persist the preference locally; Classic remains the default.
- Deterministic orthogonal obstacle avoidance, four-sided ports, semantic lane separation, and bounded A* fallback; report unresolved classic routes.
- Replan snapped single/group drag paths, including unrelated blockers, without changing source or camera.
- Preserve independent edge identities and choose an individual connection on shared segments.
- Keep Game Preview and graphical N-of-M on hold; add routing and webview regression tests.


## 0.8.6 — Game Preview On Hold

- Grey out and disable Game Preview; prevent dialog opening and asset requests.
- Preserve the preview prototype and asset resolver for a later visual redesign.
- Keep graphical N-of-M on hold and preserve Designer behavior.
- Move Smart Connection Routing to the next planned 0.8.x update.


## 0.8.5 — In-Game Preview

- Separate read-only game-tree preview of source or Draft; preserve Designer camera, selection and editing workflow.
- Resolve original MIO background and trait frame sprites from MD/game paths and use explicit GUI layout values. Display missing-asset reports and labelled fallback graphics.
- Independent scroll, zoom, Fit, localized trait details and initial bonuses outside the tree; runtime and engine-generated layout are not simulated.
- Disable graphical N-of-M creation/editing until after 1.0.0; preserve display, source and Raw Code.
- Update roadmap and add sprite/layout, host and webview regression tests.


## 0.8.4 — Design Productivity

- Edit explicit N-of-M parent groups individually, with engine validation and atomic draft operations.
- Live trait search with keyboard navigation and camera focus; opt-in dependency highlighting independent of group selection.
- Expandable net draft changes overview.
- Matching compact corner resize grips for review notes and raw code.
- Defer persistent templates and advanced logic editors.


## 0.8.3 — UI Consistency & Editing Polish

- Four-sided connection handles with side-specific drag previews; preserve automatic final routing and existing dependency semantics.
- Fix single-token Any Parent line styling and retain alternative/exclusive colors when selected.
- Separate transient copy outlines from the clipboard; clear visual feedback after three seconds, selection change, cancellation or paste while retaining repeat paste.
- Per-trait paste collision indicators and a precise blocked-count/reason hint; preserve atomic validation.
- Restore bottom-right inline editor resize grip, clamp height to 140–420 px with a 220 px default and persist the setting.
- Align header controls, group toolbar actions, unify inspector spacing and active button styling, and improve tooltips.
- Extend regression tests for connections, clipboard cleanup, partial collisions and raw editor limits.

## 0.8.2 — Connection & Review Workflow

- Enable direct handle dragging and retained Connect Mode; preview valid targets, select a connection type with 1/2/3, and validate changes through the engine before staging.
- Connect multiple selected traits to a local target in one undoable operation; keep advanced N-of-M rules read-only.
- Live line movement for individual and grouped drag; select and remove connections separately from traits.
- Smart clipboard focus, preserving native text copy/paste and queuing an immediate paste while the clipboard is being filled.
- Retain the Description fields in a disabled On Hold state; stop creating description localization while preserving existing keys.
- Shorter inline code editor with a bottom-edge resize handle, saved height, and collapse control.
- Independent review colors, selection outlines and draft outlines, with a saved visibility toggle.

## 0.8.1 — User Experience & Workflow

- Retain and upgrade the inline raw editor; share its text, caret and bounded local history with the expanded editor.
- Add Undo/Redo, explicit Reset input, theme-aware search and stale-source protection.
- Simplify clipboard feedback and add Alt+drag and Ctrl+D duplication with atomic draft staging.
- Float group controls over the canvas, add prerequisite/descendant/connected-branch selection and alignment collision previews.
- Make Escape cancel the current interaction rather than discard pending changes.

## 0.8.0 — Advanced Editing

- Add an expanded raw trait code editor with syntax coloring, line numbers, indentation, literal find/replace, indexed completions and live structural validation.
- Stage validated raw code as a single draft operation; preserve token and localization key identity.
- Add Ctrl+click and Shift+drag selection, atomic group movement, alignment, distribution and deletion with draft history.
- Add visual clipboard, grid-snapped ghost placement and atomic group paste with remapped structural links.
- Reveal heading source blocks and localization rows in the existing code editor group.

## 0.7.10 — Smart Headings & Trait Clipboard

- Generate sequential heading keys from existing source, indexed English localization and staged entries; edit display labels and choose localization destination in one draft workflow.
- Validate task-capacity integers and existing localization keys for custom modifier tooltips in the UI and engine; provide unit step controls for carrier size and entrenchment without restricting precision.
- Add Ctrl+C/Ctrl+V and context-menu trait snapshot copying and pasting within the current organization, with editable placement and shared draft history.
- Preserve ordinary text clipboard behavior and validate copied links through the existing engine.

## 0.7.9 — Draft History & Display Fixes

- Stage heading creation, editing and removal with shared Apply All and draft Undo/Redo.
- Wrap detailed modifier labels without cutting off numeric values and preserve inspector numeric controls in narrow layouts.
- Exercise staged history across heading, icon, equipment, modifier, dependency, raw code, localization, all four creation modes and movement operations, including redo branching.
- Retain initial Fit when switching organizations.

## 0.7.8 — Camera Recovery & Unified Draft

- Guard initial Fit against hidden, zero-sized and transiently collapsed viewports.
- Refit when a usable viewport becomes available; preserve the camera center and zoom percentage on subsequent resize.
- Assign a distinct package version to the corrected test build. Includes the unreleased 0.7.7 changes listed below.

## 0.7.7 — Unified Draft & Stability

- Add persistent staged Undo/Redo (up to 20 steps per direction, bounded memory), with native text-field undo and a separate native file history after Apply All.
- Highlight selected trait blocks in the source editor and uniquely resolved name/description rows in visible localization editors; do not open extra groups.

- Preserve the camera's grid-relative center, zoom percentage and aspect ratio when switching Compact, Detailed or Hover modes; only Fit resets the view.

- Stage creation, movement, modifier, icon, equipment, dependency, and localization changes across traits before one final WorkspaceEdit.
- Autosave valid form changes to the draft; show a dirty status, collapse warnings, distinguish draft nodes and preserve camera on draft refresh.
- Reject source and localization conflicts without discarding staged changes.
- Index equipment duplicate archetypes from MD source and invalidate old catalogue caches.

## 0.7.6 — Draft Trait Workflow

- Stage new traits in the tree and edit their data before changing MD source.
- Show a draft summary and validation warnings; preview name and numeric values while typing; apply directly, review Diff, or discard.
- Persist drafts in workspace state and prevent switching MIO while a draft is open.
- Use existing code editor groups and preserve user tabs; avoid creating another group for review.
- Commit source and localization together using the existing native WorkspaceEdit path.

## 0.7.5 — Synchronization & Stability

- Independently toggle X and Y visual guides, including hiding both. Preserve coordinates and visibility per MIO independently of the grid.

- Wait for in-flight localization synchronization before publishing tree state.
- Reject edits prepared against stale localization or source revisions.
- Keep valid trait selection, clear deleted trait selection and source decorations, and avoid unnecessary camera recentering.
- Use the existing native WorkspaceEdit path for direct and multi-file edits; no separate undo stack.
- Extend simulated host tests to exercise native Undo/Redo document-change events for create, delete, movement and localization. Live VS Code history validation remains pending.

## 0.7.4 — Quality of Life & Stability

- Adjustable X/Y visual guides with numeric inputs and per-MIO persistence.
- In-tree review confirmation, owned Diff cleanup and serialized edit requests.
- Trim localization boundary whitespace; normalize spacing at new trait and field insertion points.
- Initial synchronization and selection improvements. Native Undo/Redo and live VS Code validation remain pending.

## 0.7.3 — Code Formatting & Minor Improvements

- Show a red vertical boundary immediately after X=9 in the tree, including when the grid is hidden. Visual guide only; existing coordinates remain untouched.
- Generate new traits in the agreed field order: token, name, icon, prerequisites, position, equipment scope, bonuses, on_complete, ai_will_do. Use tabs and a blank line between independent sections.
- Insert new modifier and dependency blocks in canonical positions without rearranging existing fields or comments.
- Add Child Trait copies the source icon, equipment scope, completion effect and AI weight by default; copying modifiers is opt-in. Absent source fields remain absent.
- Preserve the v0.7.2 localization span-edit implementation, graphical connections and performance optimizations.
- 32 Python tests, three simulated VS Code host tests, eight localization checks and a Chromium smoke test passed. Live VS Code installation and in-game validation remain pending.

## 0.7.2 — Code Formatting & Localization Fix

- Localization rename edits only the existing quoted value in the live VS Code document, without opening a diff tab for ordinary renames. Shared keys within the current tree still request confirmation.
- New trait localization is inserted after the last matching local trait localization entry (including descriptions) in the selected file. If no related entry exists, choose the insertion line. Creation and duplication retain structural review.
- Preserve unrelated text, indentation, comments, BOM and line endings in localization; reject ambiguous, duplicate or unsupported keys and stale document versions. Explicit UTF-8 bridge transport.
- Generate multiline modifier, parent, exclusion and equipment-list blocks with tab indentation; preserve unrelated code and compact coordinate blocks.
- Preserve v0.7.1 performance and existing graphical editing, including Connect.
- Verified in Python, simulated VS Code and Chromium; live Windows VS Code and in-game validation remain pending.

## 0.7.1 — Performance Update

### Improved
- Persistent per-workspace source catalogue in VS Code extension storage. Unchanged loose files and ZIP archives reuse indexed results; new, modified and deleted files are reconciled on the next scan.
- Faster tokenization and bounded recent-document parsing cache.
- Skip unchanged open localization documents, deduplicate synchronization per document version, and update only changed keys.
- Reuse texture path resolution and avoid redundant decorated inspection for library requests.
- Highlight selected nodes in place; throttle grid repaint during panning.
- Report source scan duration; retain the v0.7 UI and all editing functionality.

### Verification
- 27 Python tests, three simulated VS Code host tests and Chromium interactive smoke test passed. On the six provided MD archives (296 source files), median scan times: v0.7.0 2.095 s; v0.7.1 cold 2.106 s; v0.7.1 warm 0.119 s (about 17.6x faster for the scan only). Indexed catalogue fields matched the previous version.

### Known issues
- First launch must still build the index; cold scan speed is approximately unchanged. Full Windows/VS Code startup performance has not been measured. External source changes mark the catalogue stale; use Rescan to reconcile changed files. ZIPs are cached as archive units. Icon previews remain session-cached, not persisted on disk. Cache uses size and timestamps; delete the catalogue-v071 JSON in VS Code workspace storage if a full rebuild is needed. No new UI features, game preview, GitHub updater or AI integration. Modifier Suggestions remain disabled.

## 0.7.0 — Visual Editing & UI Update

### Added
- Direct drag-to-connect and editable dependency edges.
- Compact/Detailed/Hover trait cards with raw modifier summaries.
- Inline searchable manual modifier library, queue and atomic batch application.
- Icon category and availability filters; parent icon/equipment copy options.
- In-form localization destination, remembered preference and parent-derived defaults.
- Native read-only VS Code diff tabs before apply.

### Improved / Fixed
- Position Apply alignment, shorter icon labels and cached asset resolution.
- English localization selection by actual file header; insertion near parent key, preserving unrelated text, BOM and CRLF in fixtures.
- Reject direct conflicting and cyclic dependencies.

### Known issues
- Actual VS Code/Windows testing required; asset availability depends on the full workspace and game installation. Categories are name-based. Advanced N-of-M source editing remains manual. Detailed cards summarize up to five rows; full list in tooltip. Native diff tested with simulated host only. Modifier suggestions disabled. No In-Game Preview, MCP or private GitHub updater yet.


## 0.6.0 — Complete Trait Editor

### Added
- Create a trait from the toolbar or an empty grid cell; create children or siblings, duplicate local traits, and delete local traits with dependency checks.
- Automatically propose an editable token from the organization ID and display name. The display name and description are independent from the token after creation.
- Edit existing English trait localization or choose an existing English YML file for a new key. TXT and YML creation edits are submitted together through VS Code WorkspaceEdit.
- Browse a paged searchable icon library using indexed MD GFX definitions and real texture previews where available. Optional all-GFX search.
- Manually add/remove observed MD modifiers and choose equipment within the organization's scope.
- Search traits by name or token; General, Modifiers, Links and Advanced inspector tabs; contextual trait actions.
- Explicit confirmation preview for the new structural and localization operations; reject stale document versions.

### Improved
- Retain v0.5 workspace cache, persistent Python process, position grid, headings, dependency editor, review notes, balance panel and code navigation.
- Preserve unrelated text and comments during span edits; update cached English localization from edited documents without a full source scan.
- New token and deletion checks also inspect actual MIO files (including open unsaved buffers).

### Fixed
- Trait creation checks token and grid collisions; localization editing rejects duplicate keys or ambiguous indexed files.

### Removed
- No existing feature intentionally removed. Smart Modifier Suggestions remains disabled.

### Known Issues
- Real VS Code/Windows installation and in-game validation are not yet tested for this version. Tests use actual supplied MD definitions, fixture localization, mocked VS Code and Chromium.
- New traits are draft blocks; select their icon and configure any required MD effects, AI rules and bonuses before gameplay testing. No scripted effects are automatically guessed.
- Only existing English localization files are writable; no new YML creation, other languages, organization/heading display-text editing, or token refactor. Delete retains localization deliberately. Shared localization keys affect all references; the confirmation warns of this.
- Safe Delete checks MIO organization files, not all external scripts/events. Stale source catalogue entries require Rescan. Modifiers are observed per block, not a fully verified engine applicability list.
- Unavailable assets remain labelled; DDS/TGA requires Pillow. Icon filtering is based on indexed MIO usage/paths, not semantic categorization.
- Preview shows changed text snippets in a native confirmation, capped at 12,000 characters, not a full native Diff viewer. Save All and review actual Git Diff separately.
- Inherited traits are read-only for editing and deletion. Child/sibling creation can reference inherited traits. Advanced parent rules must be edited in raw code. AI/MCP is not implemented.

## 0.5.0
Grid, headings, dependency management, position editing and independent balance panel.

## 0.4.0
Persistent engine, workspace cache, tab retention, side-by-side code navigation.

## 0.3.0
Native-themed UI, localization reader, icon preview, inspector and VSIX installation.
