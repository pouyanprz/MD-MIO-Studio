# MD MIO Studio roadmap

- 0.8.3: UI polish (merged).
- 0.8.4: Design Productivity (merged).
- 0.8.5: In-Game Preview prototype (visual fidelity not accepted).
- 0.8.6: Game Preview On Hold; retain implementation without activating it.
- 0.8.7: Smart Connection Routing (merged; visual-only; Classic / Smart).
- 0.9.0: Diagnostics & Validation, indexed workspace audit, severity filters and source navigation.
- 0.9.1: Visual Equipment Scope Management.
- 0.9.2: Equipment Scope UI Polish.
- 0.9.3: Compact Scope & Clear Edit Targets (merged).
- 0.9.4: MIO Settings & Core Logic.
- 0.9.5: Visual Configuration & Unified Catalogue (initial implementation).
- 0.9.6: Feature Freeze & Cleanup (MIO Settings and New MIO on hold until after 1.0).
- 0.9.7: Production Cleanup.
- 0.9.8: Performance & Stability (pre-release optimization).
- 0.9.9: Release Candidate — regression fixes and live verification.
- 0.9.10: Millennium Dawn Integration & Compatibility.
- 0.9.11: Marketplace & Automatic Update Infrastructure.
- 1.0.0: Official public release, subject to all release gates.

## 0.9.4 — MIO Settings & Core Logic

Add a separate MIO Settings entry point, clearly distinguished from Trait Inspector. Reuse existing icon, scope, modifier, localization and Draft components rather than creating duplicate editors.

- Create New MIO: explicit unique token, display localization, Allowed condition, indexed equipment/research and optional icon/capacity. Stage in the active existing organization TXT file and select the new MIO after Apply All; no auto-generated gameplay effects or country tag. Check duplicate tokens in indexed and live workspace sources; creating an entirely new file is deferred.
- General: view immutable MIO identifier, edit display localization and organization icon, edit optional task capacity with integer validation, and distinguish absent/default values from explicit values. Preserve localization keys unless an explicit safe rename is requested.
- Research: source-indexed searchable research_categories selector, independent of equipment_type; reuse existing MIO equipment scope editor.
- Conditions: separate raw block editors for MIO allowed, available and visible, with syntax validation, correct scope context and explicit missing/inherited states. Preserve existing conditions and unknown fields.
- Initial bonuses: inspect and edit supported initial_trait modifier blocks with the existing modifier editor; preserve non-modifier content and effective inheritance. Do not treat initial traits as tree nodes.
- Trait logic: expose available, visible, on_complete and ai_will_do blocks through focused code editors, with syntax validation and optional explicit copy from reference traits or selected compatible local traits. Preserve comments, formatting, other fields and unrelated logic; no automatic insertion of gameplay values.
- Special background: simple control for special_trait_background and corresponding Designer indicator, after verifying the field against the target MD source.
- Inheritance: clearly label local, inherited and overridden fields; show Include source and guard inherited edits. Complex include/override transformations remain manual unless fully verified.
- All edits must stage through Draft with Review Diff, Apply All, Discard and Undo/Redo; reject stale edits, preserve unedited source and verify source identifiers from the target branch. Full trigger/effect semantic validation requires the corresponding MD definitions and game documentation; do not claim runtime validation from syntax checks.
- Test on representative USA, SOV, PER and inherited organizations; maintain compatibility with the actual MD target branch. Full graphical condition/effect/AI builders are not required for 1.0.

## 0.9.5 — Visual Configuration & Unified Catalogue

Visual-first research, numeric and condition controls using indexed definitions and observed references; preserve complex raw blocks. Further organization configuration and creation work is deferred until after 1.0.

## 0.9.6 — Feature Freeze & Cleanup

Disable MIO Settings and New MIO in the UI and extension host. Retain their implementation for post-1.0 redesign. Keep independent equipment scope, Trait Logic, Raw Code and existing Draft workflows available. Existing staged changes may be recovered, applied or discarded through the existing workflow. No new major features before 1.0.

## 0.9.7 — Production Cleanup

Audit the verified 0.9.6 VSIX (18 files, 158.19 KB), add an explicit package allowlist, and clarify current installation, Draft and diagnostic limitations. Preserve extension identity, repository history, tests, user drafts and deferred source. Keep performance optimization and full live MD validation for 0.9.8–0.9.9.

## 0.9.8 — Performance & Stability

Implementation: direct group membership index, reusable catalogue snapshot, bounded icon cache, reduced scope overlay rebuilds, coalesced refresh and minor scan allocation reduction. CI compares 0.9.7 and 0.9.8 on one synthetic engine fixture. Real-workspace, live VS Code and FPS measurements remain open for release-candidate testing. Keep the existing Designer UI, editing semantics, source validation and Draft workflow intact.

- Profile source enumeration, parsing, persistent cache loading and initial inspection; avoid unnecessary rescans and preserve explicit Rescan and stale-source detection.
- Profile equipment catalogue construction and sprite decoding; reuse revision-scoped caches and load previews only when needed. Invalidate correctly on source, localization and asset changes.
- Reduce redundant inspect calls, repeated data transfer, and full SVG redraws during selection, editing and switching. Coalesce obsolete requests without dropping valid edits.
- Bound cache memory and handle errors, rapid navigation, multiple editor instances, and source changes safely.
- Record reproducible baseline and final timings with the same environment and fixture sizes. Suggested real-workspace targets (not guarantees): cold load under 5 s; cached load under 2 s; organization switching under 500 ms; warm scope editor under 300 ms; selection under 100 ms; smooth pan/zoom near 60 FPS where hardware allows.
- Run regression, host and Chromium tests; benchmark large MIO trees and preserve Draft, Undo/Redo, localization, routing, diagnostics and scope functionality. Report any unmet targets or unavailable real-workspace benchmarks.

## 0.9.9 — Release Candidate

Add a read-only source audit and synthetic CI regression; record live acceptance gates in RELEASE_CHECKLIST.md. The uploaded archive snapshot has passed an independent lexical inventory check; full engine audit against the actual MD checkout, live VS Code and game-side acceptance remain outstanding. No new major feature scope.

## 0.9.8 — Verified synthetic benchmark

GitHub Actions build 100, commit e2b519a319cddf2ce1865508bdab7d9293960ae7: 29 Python tests, host regression, Chromium smoke and VSIX verification passed. Same-runner synthetic engine comparison (0.9.7 → 0.9.8, milliseconds): cold scan 32.281 → 33.896; cached scan 2.794 → 2.968; first scope catalogue 33.898 → 7.992; repeat scope 31.828 → 0.001; inspect 17.238 → 16.238. These are engine timings, not end-to-end UI timings. Real MD and live VS Code targets remain unverified.

## 0.9.10 — Millennium Dawn Integration & Compatibility

Trait Logic is disabled in UI and host until after 1.0; retain the engine and raw editing. Source-root detection uses the existing organization directory structure, with explicit configuration taking priority. Full MD revision and live acceptance remain outstanding.

- Verify the target MD v2.0.2 source and representative organizations, including inherited traits and source-defined IDs. Document tested versions and unsupported cases.
- Improve reliable local MD workspace/source-root discovery without guessing game identifiers or changing source files automatically.
- Prepare optional workspace extension recommendation and documentation for the MD team to review. Official endorsement, changes to MD's repository, and distribution of MD assets require their approval; technical compatibility is independent of endorsement.

## 0.9.11 — Marketplace & Automatic Update Infrastructure

Publisher pouyanprz and marketplace environment configured by owner; dedicated manual publish.yml supports credential-only exchange and public-release gating. First public publication remains blocked pending migration, icon, licensing and live acceptance. Retain the legacy identity in private builds until migration is ready.

- Select an authorized publisher and final extension identity; document and test migration of existing local-development installations, workspace preferences and drafts before changing identity. Do not silently uninstall or discard data.
- Prepare Marketplace metadata, screenshots, icon, license and support links; verify rights to distributed assets.
- Verify current Microsoft publishing requirements and configure authorized release automation with least privilege, protected release environment and manual approval for initial publication. Never place credentials in source.
- Retain GitHub versioned VSIX releases and use native VS Code Marketplace updates for Marketplace installations; no custom updater. Verify installation and update in a real VS Code instance.
- Publisher account ownership and authorization must be completed by the user. Official MD association must not be claimed without approval.

## 1.0.0 — Official public release

Release only after regression tests, representative real MD/live VS Code validation, migration and publishing checks pass; document remaining limitations. Deferred editor features remain disabled.

## Post-1.0.0 / on hold

- MIO Settings, Create New MIO and Trait Logic — disabled placeholders; retain implementation for a simpler, tested redesign.

- Game Preview — graphical fidelity redesign deferred; visible disabled toolbar placeholder. Revisit using actual MD/HOI4 artwork and in-game visual comparison before enabling.

- Advanced Dependencies — N-of-M graphical editing. Existing groups remain readable and Raw Code remains available. Revisit simple Parent Group interaction, multiple independent groups and multiline formatting.
- Fully graphical Trigger Builder (available/visible and other conditions; verify scopes and identifiers against MD). Basic focused code editors are planned for 0.9.4.
- Fully graphical Effect Builder (on_complete; MD cost and other effects). Basic focused code editors are planned for 0.9.4.
- Advanced graphical AI Weight Editor and Trait Logic Overview. Basic ai_will_do code editing is planned for 0.9.4.
- Developer Notes, Trait Description, Smart Modifier Suggestions.
- Persistent Trait Template Library: deferred pending demonstrated need beyond Copy/Paste/Duplicate.

Do not invent MD identifiers; keep Raw Code and draft workflows available.
