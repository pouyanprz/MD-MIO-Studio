# Architecture decision — VS Code native extension

Status: adopted design, incremental migration from standalone v0.1.0. All prior functional requirements remain in scope. Windows first, offline core, possible remote workspace support later. General MD organizations, not Iran-specific. HESA first pilot, not hardcoded logic. Existing source branch is authoritative.

## Components and acceptance criteria

| Component | Target behavior | Current preview |
|---|---|---|
| Interactive tree / Trait Inspector | Multi-MIO files, zoom/pan/drag, trait properties, add/remove, inherited definitions, graphical prerequisites | Basic tree, local move/raw editor |
| Two-way synchronization | Lossless spans + AST, shared TextDocument, minimal WorkspaceEdit, undo, version conflict rejection, invalid syntax freezes edits | Basic bridge and version check; runtime test pending |
| Source Scanner | Index actual checkout including equipment IDs/groups, research categories, modifiers with scope and provenance, scripted effects/triggers, engine docs where available, GFX and texture assets, localization; incremental invalidation and branch fingerprint | Existing partial scanner; manual rescan |
| Smart suggestions | Deterministic scope compatibility + topic relevance + examples, typical value ranges; distinguish observed from verified engine support | Scope/usage suggestions; no semantic topic ranking yet |
| Balance Analyzer | Compare comparable countries and MIO types, legal unlock sets (all/any/N-of-M, exclusion, runtime conditional status), per equipment and organization/production scope, avoid naive addition where engine stacking differs | Manual additive preview only |
| Dependency Manager | Graphical edits for all/any/N-of-M and mutually exclusive, relative anchors, cycles and missing IDs | Graphical edges and inherited validator only |
| Icon selector | Search GFX and resolve texturefile, preview DDS/PNG, identify unresolved definitions vs missing assets, respect MD templates | IDs/warnings only |
| Localization editor | Names/descriptions, current language keys, BOM/escaping, duplicates, multi-file approved edits | Planned |
| Validator | Diagnostics in Problems, parse/scope/position/dependencies, no invented identifiers, source provenance; report unverifiable runtime semantics | Inline errors/warnings |
| Import/Export | Existing TXT, new organization wizard, portable editable `.mio.json`, localization export, no duplicate definitions | Native open only; portable formats to migrate |
| Git | Native diff, version history, branch awareness, explicit confirmed revert; never auto-commit/push | Native edits compatible with Git; dedicated history not implemented |
| Review | Trait status (draft/review/approved/rework), notes, evidence, approved change set separate from trait design approval, audit trail | Planned |
| AI | Codex + local MCP, ChatGPT + private MCP connection, optional Responses API; shared tool contract | Planned; no AI or network in this preview |

## AI boundary (mandatory)

AI tools may read scoped MD context and create proposed patches in a separate proposal store. They cannot call the apply/approve operation. Candidate proposal records include id, workspace identity and branch, exact files, base content hashes, old/new hunks, validation result, trait references, rationale, localization changes, author and status. Local human approval in the VS Code host is bound to the exact proposal revision and file hashes. Show all affected code and localization diffs before approval. Revalidate at apply time, reject stale revisions, use WorkspaceEdit for controlled edits, report errors, retain an audit trail. No silent auto-save, commit, push, delete, or rollback. Human manual edits use native undo. For AI clients with independent write/shell tools, use a read-only sandbox or deny direct write permissions; Extension's own review guard cannot constrain external agents with full OS access.

MCP tool names (design, not actual game identifiers): get_mio_tree, get_trait, search_modifiers, compare_mios, analyze_balance, validate_mio, propose_trait_update, propose_trait_creation, propose_localization, get_review_status. Read-only and proposal-only tools. Local stdio for Codex; separate authenticated private connection for ChatGPT (subject to account support and setup); optional API adapter. Never upload the whole private repo automatically. Do not equate ChatGPT Plus subscription with API credits. No current chat history synchronization promise. MCP is not implemented yet.

## Migration plan
1. Native editor and verified multi-org document synchronization (current milestone; actual host testing pending).
2. Expand scanner, diagnostics, localization and asset resolution; improve parser edge cases; source-backed dependency editor; new organizations and portable snapshots.
3. Review store and exact-diff approval, Git history, stale edit handling, integration tests; read-only/proposal-only MCP first, then authenticated ChatGPT connection.
4. Legal-path balance and cross-country comparison; HESA pilot and in-game validation; package VSIX after testing.

## HESA
Preserve inherited source unchanged until user-approved migration. Recovered draft: 17 traits, 8 confirmed at time of earlier discussion, 12 task capacity target; two historical roots, domestic branches toward UAV and light/medium aircraft, Antonov branch joins for heavy/transport. Domestic Aviation Development (production cost -3% all, task capacity +1) and Domestic Airframe Manufacturing (resource need -3% light aircraft + transport) were accepted in earlier discussion. These are design requirements, not verified modifier IDs or implementation-ready code. The exact original full draft is still missing. Do not invent traits, coordinates or prerequisites.
