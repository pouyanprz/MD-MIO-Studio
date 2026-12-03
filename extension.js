const vscode = require('vscode');
const path = require('path');
const {spawn} = require('child_process');
const readline = require('readline');
const crypto = require('crypto');
const fs = require('fs');
const {indexLines,resolveKey,planLocalization}=require('./localization');
class Engine {
  constructor(executable, script) {
    this.pending = new Map(); this.seq=0; this.closed=false;
    this.proc=spawn(executable,['-u',script],{stdio:['pipe','pipe','pipe'],windowsHide:true,env:{...process.env,PYTHONUTF8:'1',PYTHONIOENCODING:'utf-8'}});
    this.proc.stderr.resume();
    readline.createInterface({input:this.proc.stdout}).on('line',line=>{
      try {const r=JSON.parse(line), p=this.pending.get(r.id);if(!p)return;this.pending.delete(r.id);clearTimeout(p.timer);r.error?p.reject(new Error(r.error)):p.resolve(r.result);} catch(e){this.fail(e);}
    });
    this.proc.on('error',e=>this.fail(e)); this.proc.stdin.on('error',e=>this.fail(e));this.proc.on('exit',()=>this.fail(new Error('Python engine exited')));
  }
  fail(e){this.closed=true;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(e);}this.pending.clear();}
  call(op,fields={}){if(this.closed)return Promise.reject(new Error('Engine unavailable; reopen the editor'));return new Promise((resolve,reject)=>{const id=++this.seq;const timer=setTimeout(()=>{this.fail(new Error('Engine timeout'));this.proc.kill();},120000);this.pending.set(id,{resolve,reject,timer});this.proc.stdin.write(JSON.stringify({id,op,...fields})+'\n');});}
  dispose(){this.fail(new Error('Editor closed'));this.proc.kill();}
}
function activate(context){
  // One persistent catalogue per source/game/Python configuration, shared across editors.
  const pools=new Map(), listeners=new Set(), diffContents=new Map();
  const diffScheme='md-mio-proposal';
  if(vscode.workspace.registerTextDocumentContentProvider)context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(diffScheme,{provideTextDocumentContent:uri=>diffContents.get(uri.toString())||''}));
  function sessionFor(root,cfg){
    const game=cfg.get('gameRoot',''), python=cfg.get('pythonPath','python');
    const key=JSON.stringify([root,game,python]); let session=pools.get(key);
    if(!session||session.engine.closed){
      session={root,game,engine:new Engine(python,path.join(context.extensionPath,'engine','bridge.py')),summary:null,flight:null,dirty:false,locVersions:new Map(),cachePath:context.storageUri?.fsPath?path.join(context.storageUri.fsPath,'catalogue-v077-'+crypto.createHash('sha256').update(key).digest('hex')+'.json'):undefined};pools.set(key,session);
    }
    return session;
  }
  async function catalogue(session,force=false){
    if(session.flight)return session.flight;
    if(session.summary&&!force)return session.summary;
    session.dirty=false;session.locVersions.clear();
    session.flight=session.engine.call('scan',{root:session.root,game_root:session.game,cache_path:session.cachePath}).then(r=>{session.summary=r;return r;}).catch(e=>{session.summary=null;session.dirty=true;throw e;}).finally(()=>{session.flight=null;});
    return session.flight;
  }
  // Source edits never trigger an implicit complete scan on tab activation. Mark cached
  // data stale, retain the current tree, and allow explicit Rescan to rebuild it.
  const watch=vscode.workspace.createFileSystemWatcher('**/{military_industrial_organization,organizations,equipment,equipment_groups,technologies,modifiers,interface,localisation,localization,gfx}/**/*.{txt,gfx,yml,yaml,dds,tga,png}');
  function invalidate(uri){for(const session of pools.values()){
    const rel=path.relative(session.root,uri.fsPath), gameRel=session.game?path.relative(session.game,uri.fsPath):null;
    const inside=r=>r!==null&&r!==''&&!r.startsWith('..'+path.sep)&&r!=='..'&&!path.isAbsolute(r);
    if(inside(rel)||inside(gameRel)){session.dirty=true;for(const listener of listeners)listener(session);}
  }}
  context.subscriptions.push(watch,watch.onDidChange(invalidate),watch.onDidCreate(invalidate),watch.onDidDelete(invalidate),{dispose(){for(const session of pools.values())session.engine.dispose();pools.clear();}});
  const highlight=vscode.window.createTextEditorDecorationType({isWholeLine:true,backgroundColor:new vscode.ThemeColor('editor.findMatchHighlightBackground'),borderWidth:'0 0 0 3px',borderStyle:'solid',borderColor:new vscode.ThemeColor('focusBorder'),overviewRulerColor:new vscode.ThemeColor('editorOverviewRuler.findMatchForeground'),overviewRulerLane:vscode.OverviewRulerLane.Center});
  context.subscriptions.push(highlight);
  function isMio(uri){return uri?.scheme==='file'&&/[\\/]military_industrial_organization[\\/]organizations[\\/][^\\/]+\.txt$/i.test(uri.fsPath);}
  async function openSide(uri){
    uri=uri instanceof vscode.Uri?uri:vscode.window.activeTextEditor?.document.uri;
    if(!isMio(uri)){vscode.window.showInformationMessage('Open an MD organization TXT file first.');return;}
    const existing=vscode.window.visibleTextEditors.find(e=>e.document.uri.toString()===uri.toString());
    const editor=existing||await vscode.window.showTextDocument(uri,{preview:false});
    if(existing)await vscode.window.showTextDocument(editor.document,{viewColumn:editor.viewColumn,preview:false,preserveFocus:false});
    await vscode.commands.executeCommand('vscode.openWith',uri,'mdMioStudio.tree',{viewColumn:vscode.ViewColumn.Beside,preview:false});
  }
  const provider={async resolveCustomTextEditor(doc,panel){
    const cfg=vscode.workspace.getConfiguration('mdMioStudio',doc.uri), folder=vscode.workspace.getWorkspaceFolder(doc.uri);
    const root=cfg.get('sourceRoot')||folder?.uri.fsPath;
    if(!root||doc.uri.scheme!=='file'||!vscode.workspace.isTrusted){panel.webview.html='Open a trusted, local Millennium Dawn workspace first.';return;}
    const session=sessionFor(root,cfg),engine=session.engine;
    const media=vscode.Uri.joinPath(context.extensionUri,'media');const web=panel.webview;web.options={enableScripts:true,localResourceRoots:[media]};
    const nonce=crypto.randomBytes(24).toString('base64');
    web.html=`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${web.cspSource}; img-src data:; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${web.asWebviewUri(vscode.Uri.joinPath(media,'style.css'))}"></head><body>
    <header class="top"><div class="brand"><span class="brandmark">M</span><div><b>MD MIO Studio</b><small>ORGANIZATION WORKBENCH · ${require('./package.json').version}</small></div></div><div class="orgpick"><label for="org">ORGANIZATION</label><select id="org"></select></div><button id="newMio" class="onHold" disabled aria-disabled="true" title="New MIO — On Hold until after 1.0">+ New MIO (On Hold)</button><button id="toggleInspector" title="Toggle Trait Inspector" aria-pressed="true">Inspector</button><button id="side" title="Open the original MIO source beside the tree and reveal the selected trait">◫ Code</button><button id="scan" title="Refresh MD catalogue">↻ Rescan</button><span id="status" role="status">Starting…</span></header><div id="proposalBar" role="region" aria-label="Review proposed changes" hidden><div><strong id="proposalTitle"></strong><small id="proposalFiles"></small></div><button id="proposalApply">Apply</button><button id="proposalCancel">Cancel</button></div>
    <div id="draftBar" hidden><div><strong id="draftTitle">Unsaved Changes</strong><small id="draftSummary"></small><small id="draftStatus"></small><details id="draftOverview" hidden><summary>Changes overview</summary><div id="draftOverviewContent"></div></details><details id="draftWarningsBox" hidden><summary id="draftWarningCount"></summary><small id="draftWarnings"></small></details></div><button id="draftUndo" title="Undo draft change (Ctrl+Z)" aria-label="Undo draft change" disabled>Undo</button><button id="draftRedo" title="Redo draft change (Ctrl+Y)" aria-label="Redo draft change" disabled>Redo</button><button id="draftApply">Apply All</button><button id="draftReview">Review Diff</button><button id="draftDiscard">Discard All</button></div><main><section class="workspace"><div class="workspaceHead"><div><small>ORGANIZATION TREE</small><h2 id="orgtitle">Loading…</h2><button id="mioSettings" class="onHold" disabled aria-disabled="true" title="MIO Settings — On Hold until after 1.0">MIO Settings (On Hold)</button><div id="stats"></div></div><div class="toolbar"><div class="toolbarGroup" role="group" aria-label="Zoom controls"><button id="minus" title="Zoom out">−</button><span id="zoomlevel">100%</span><button id="plus" title="Zoom in">+</button><button id="fit" title="Fit all traits in the canvas">Fit</button></div><div class="toolbarGroup" role="group" aria-label="Grid and guides"><button id="grid" aria-pressed="true" title="Show or hide grid">Grid</button><div class="guideControls" title="Visual guides only · drag lines or edit coordinates"><button id="toggleGuideX" aria-pressed="true" aria-label="Toggle X guide" title="Show or hide vertical X guide">X</button><input id="guideX" type="number" step="1" aria-label="Vertical guide after column"><button id="toggleGuideY" aria-pressed="true" aria-label="Toggle Y guide" title="Show or hide horizontal Y guide">Y</button><input id="guideY" type="number" step="1" aria-label="Horizontal guide after row"></div></div><div class="toolbarGroup" role="group" aria-label="Tree editing"><button id="connect" aria-pressed="false" title="Toggle Connect Mode — drag from a trait or one of its four handles; Esc cancels">Connect</button><select id="cardMode" title="Trait card detail"><option value="compact">Compact</option><option value="detailed">Detailed</option><option value="hover">Hover</option></select><button id="newTrait" title="Create a trait">+ Trait</button><button id="headers" title="Manage tree headings">Headings</button></div><div class="toolbarGroup" role="group" aria-label="Navigation and balance"><div class="traitSearchWrap"><input id="traitSearch" type="search" placeholder="Find trait…" aria-label="Find trait" aria-controls="traitSearchResults" aria-expanded="false" autocomplete="off"><div id="traitSearchResults" hidden></div></div><select id="routingMode" aria-label="Connection routing" title="Connection routing (visual only)"><option value="classic">Routing: Classic</option><option value="smart">Routing: Smart</option></select><button id="highlightDeps" aria-pressed="false" title="Highlight prerequisites and descendants of the selected trait">Dependencies</button><button id="balancePanel" title="Analyze a selected unlock path">Balance</button><button id="gamePreview" class="onHold" disabled aria-disabled="true" title="Game Preview — On Hold">Game Preview (On Hold)</button></div></div></div><div class="scopeBar"><div class="scopeBarMain"><span class="scopeBarLabel">MIO Scope</span><div id="organizationScope" aria-label="MIO equipment scope" role="group"></div><button id="editOrgScope" aria-haspopup="dialog" title="View and edit this MIO’s full equipment scope">Edit MIO Scope ↗</button></div><div class="scopeBarTools"><label class="scopeToggle"><input id="showScope" type="checkbox"> Show Scope</label><select id="scopeFilter" aria-label="Filter by equipment" title="Highlight matching trait equipment"><option value="">All equipment</option></select></div></div><div class="canvas"><svg id="tree" xmlns="http://www.w3.org/2000/svg" tabindex="0" aria-label="MIO trait tree"></svg><div class="legend"><span><i class="solid"></i> All parents</span><span><i class="dashed"></i> Any parent</span><span><i class="advancedLine"></i> N-of-M</span><span><i class="redline"></i> Exclusive</span><span id="routingNotice" hidden></span><span>Ctrl+click select · Shift+drag select area · Alt+drag duplicate · scroll to zoom</span></div><div id="groupToolbar" class="groupToolbar" role="toolbar" aria-label="Group actions" hidden><strong id="groupCount"></strong><button id="groupScope" aria-haspopup="dialog" title="Apply one equipment scope to selected local traits">Trait Scope</button><button id="groupCopy" title="Copy selection (Ctrl+C)" aria-label="Copy selection">⧉</button><button id="alignH" title="Align to active trait's row" aria-label="Align horizontally">⊟</button><button id="alignV" title="Align to active trait's column" aria-label="Align vertically">⊞</button><button id="distributeH" title="Distribute horizontally" aria-label="Distribute horizontally">↔</button><button id="distributeV" title="Distribute vertically" aria-label="Distribute vertically">↕</button><button id="groupDelete" title="Delete selected traits" aria-label="Delete selected traits">Delete</button><button id="groupClear" title="Deselect (Esc)" aria-label="Deselect">×</button></div><div id="clipboardToolbar" class="clipboardToolbar" role="status" hidden><span id="clipboardText"></span><button id="clipboardPaste" title="Paste copied traits (Ctrl+V)">Paste</button><button id="clipboardClear" title="Clear clipboard">×</button></div><div id="dragHint" hidden></div><svg id="minimap" aria-label="Overview" viewBox="0 0 180 100"></svg></div><div id="diagnostics" class="diagnosticFooter"><button id="openDiagnostics" title="Open diagnostics and workspace audit">Diagnostics</button><span id="problemcount">No scan yet</span><label><input id="diagnosticMarkers" type="checkbox"> Tree indicators</label><pre id="problems" hidden></pre></div></section>
    <aside><div class="inspectorHead"><small>TRAIT INSPECTOR</small><h2 id="trait">Select a trait</h2><div id="meta"></div></div><div class="inspectorBody"><div id="empty">Select a trait in the tree to inspect its data.</div><div id="fields" hidden><nav id="inspectorTabs" class="tabs"><button data-tab="general">General</button><button data-tab="modifiers">Modifiers</button><button data-tab="links">Links</button><button data-tab="advanced">Advanced</button></nav><div data-section="general"><div class="identity"><img id="preview" hidden><div><div id="iconkey"></div><small id="iconstatus"></small></div></div><button id="changeIcon">Browse icons</button><p id="description" hidden></p><section><h3>LOCALIZATION</h3><label>Display name<input id="locName" type="text"></label><label class="onHold">Description <span class="holdLabel">On hold</span><textarea id="locDesc" rows="2" disabled placeholder="Currently unavailable"></textarea></label><small id="locKey"></small><button id="saveLoc">Apply localization</button><button id="openLoc">Open source</button></section><section><h3>POSITION & EQUIPMENT</h3><div id="position"></div><div class="positionEdit"><label>X <input id="posX" type="number" step="1"></label><label>Y <input id="posY" type="number" step="1"></label><button id="savepos">Apply</button></div><div id="traitScopeVisual"></div><button id="editEquipment" aria-haspopup="dialog">Edit Trait Scope ↗</button><button id="traitLogic" aria-haspopup="dialog">Trait Logic ↗</button></section><section><h3>TRAIT ACTIONS</h3><div class="actionrow"><button id="childTrait">Add child</button><button id="siblingTrait">Add sibling</button><button id="duplicateTrait">Duplicate</button><button id="deleteTrait">Delete</button></div></section></div><div data-section="modifiers"><section><h3>MODIFIERS</h3><div id="modifiers"></div><button id="savevalues" disabled>Apply modifier values</button><button id="addModifier">+ Add modifiers</button><div id="modLibrary" hidden><label>Modifier scope<select id="modBlock"><option value="equipment_bonus">Equipment</option><option value="production_bonus">Production</option><option value="organization_modifier">Organization</option></select></label><input id="modQuery" type="search" placeholder="Search modifiers…"><div id="modResults"></div><div id="modQueue"></div><button id="modApply">Apply selected</button><button id="modClose">Close</button></div></section></div><div data-section="links"><section><h3>DEPENDENCIES</h3><div id="deps"></div><button id="savedeps">Apply dependencies</button></section></div><div data-section="advanced"><section><h3>REVIEW</h3><label class="reviewToggle"><input id="showReviewColors" type="checkbox" checked> Show review colors</label><select id="review"><option value="pending">Needs review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select><div class="reviewNoteWrap"><textarea id="notes" placeholder="Review notes" rows="3"></textarea></div><button id="savereview">Save review</button></section><section class="inlineRawSection"><div class="rawSectionHead"><h3>RAW TRAIT CODE</h3><div class="rawHeadActions"><button id="rawCollapse" aria-label="Toggle inline code editor" title="Collapse or expand inline code editor" aria-expanded="true">⌃</button><button id="openRawEditor" title="Expand code editor">Expand ↗</button></div></div><div id="rawInlineHost"><div id="sharedRawEditor"><div class="actionrow rawToolbar"><button id="rawUndo" title="Undo text edit (Ctrl+Z)" aria-label="Undo text edit" disabled>Undo</button><button id="rawRedo" title="Redo text edit (Ctrl+Y)" aria-label="Redo text edit" disabled>Redo</button><button id="rawFormat" title="Format indentation without rewriting trait values">Format indentation</button><button id="rawSuggest" title="Show indexed code suggestions (Ctrl+Space)">Suggest (Ctrl+Space)</button><button id="rawFindToggle" title="Find or replace literal text (Ctrl+F / Ctrl+H)">Find / Replace</button><span id="rawEditorStatus" role="status"></span></div><div id="rawFindBar" class="actionrow" hidden><input id="rawFindText" placeholder="Find literal text"><input id="rawReplaceText" placeholder="Replace with"><button id="rawFindNext">Find next</button><button id="rawReplaceOne">Replace</button><button id="rawReplaceAll">Replace all</button></div><div class="rawEditWrap"><pre id="rawLineNumbers" aria-hidden="true"></pre><div class="rawCodeStack"><pre id="rawPaint" aria-hidden="true"></pre><textarea id="rawEditorText" aria-label="Trait code" spellcheck="false" wrap="off" autocomplete="off"></textarea></div></div><div id="rawCompletions" class="rawCompletions" hidden></div><small id="rawEditorWarnings"></small><div class="actionrow"><button id="rawUpdateDraft" title="Stage raw code without writing to the source file (Ctrl+Enter)" disabled>Update Draft</button><button id="rawReset" title="Discard unstaged code edits" disabled>Reset input</button><small>Ctrl+Enter stages code. Apply All writes the draft.</small></div></div></div><textarea id="raw" hidden disabled></textarea><button id="apply" hidden disabled>Update draft code</button></section></div></div></div></aside></main><div class="overlay" id="headingOverlay" hidden><section class="dialog"><div class="dialogHead"><h2>Tree headings</h2><button id="closeHeaders">Close</button></div><div id="headingError" role="alert"></div><p class="notice">Edit heading text and position. New localization keys are numbered automatically. Inherited headings are read-only. Heading changes are staged until Apply All.</p><div class="actionrow headingHistory"><button id="headingUndo" disabled>Undo</button><button id="headingRedo" disabled>Redo</button><button id="headingApplyAll" disabled>Apply All</button></div><div id="headingList"></div><div class="headingForm"><label class="headingNameField">Display name<input id="headingName" type="text" placeholder="Heading text"></label><label class="headingNameField">Localization key<input id="headingKey" type="text" placeholder="Auto-generated key"></label><label>Column X<input id="headingX" type="number" step="1" value="0"></label><label class="headingNameField">Localization file<select id="headingLoc"></select></label><div class="headingLivePreview"><span id="headingPreview"></span></div><button id="addHeading" disabled>Add to draft</button></div></section></div><div class="overlay" id="balanceOverlay" hidden><section class="dialog"><div class="dialogHead"><h2>Balance analysis</h2><button id="closeBalance">Close</button></div><p class="notice">Select traits for a raw additive preview. Initial bonuses are included automatically only when a path is analyzed. Not an in-game simulation.</p><div class="balanceLayout"><div><div id="pathCount"></div><button id="clearPath">Clear path</button><div id="pathList"></div><button id="balance">Analyze selected traits</button></div><div id="details"></div></div></section></div><div id="traitMenu" class="traitMenu" hidden></div><div class="overlay" id="createOverlay" hidden><section class="dialog compact"><div class="dialogHead"><h2 id="createTitle">New trait</h2><button id="closeCreate">Close</button></div><p id="createHint" class="notice"></p><label>Display name<input id="createName"></label><label>Token<input id="createToken"></label><label class="onHold">Description <span class="holdLabel">On hold</span><textarea id="createDesc" rows="2" disabled placeholder="Currently unavailable"></textarea></label><div class="positionEdit"><label>X<input type="number" id="createX" step="1"></label><label>Y<input type="number" id="createY" step="1"></label></div><label>Localization file<select id="createLoc"></select></label><label class="inlineCheck"><input type="checkbox" id="rememberLoc" checked> Remember for this MIO</label><label class="inlineCheck"><input type="checkbox" id="inheritIcon" checked> Copy source icon</label><label class="inlineCheck"><input type="checkbox" id="inheritEquipment"> Copy source equipment</label><label class="inlineCheck"><input type="checkbox" id="inheritOnComplete"> Copy On Complete</label><label class="inlineCheck"><input type="checkbox" id="inheritAI"> Copy AI Will Do</label><label class="inlineCheck"><input type="checkbox" id="inheritModifiers"> Copy modifiers</label><p class="notice">Review the changes before applying.</p><button id="confirmCreate">Create draft</button></section></div><div class="overlay" id="iconOverlay" hidden><section class="dialog"><div class="dialogHead"><h2>Icon library</h2><button id="closeIcons">Close</button></div><div class="actionrow"><input id="iconQuery" type="search" placeholder="Search GFX identifiers…"><select id="iconCategory"><option value="all">All categories</option><option value="air">Air</option><option value="land">Land</option><option value="naval">Naval</option><option value="other">Other</option></select><label><input id="allIcons" type="checkbox"> All GFX</label><label><input id="availableIcons" type="checkbox" checked> Available only</label><button id="iconPrev">Previous</button><button id="iconNext">Next</button><span id="iconCount"></span></div><div id="iconLibrary"></div></section></div><div id="connectionMenu" class="traitMenu" hidden></div><div id="rawEditorOverlay" class="overlay" hidden><section class="dialog rawDialog"><div class="dialogHead"><div><h2>Trait Code Editor</h2><small id="rawEditorTitle"></small></div><button id="rawEditorClose">Collapse ↙</button></div><div id="rawExpandedHost"></div></section></div><dialog id="settingsDialog" aria-labelledby="settingsTitle"><div class="scopeDialogHead"><div><h2 id="settingsTitle">MIO Settings</h2><small id="settingsTarget"></small></div><button id="settingsClose">Cancel</button></div><div id="settingsFields"></div><div id="settingsStatus" role="status"></div><div class="scopeDialogFoot"><small>Stage changes, then Review Diff / Apply All.</small><button id="settingsStage" disabled>Update Draft</button></div></dialog><dialog id="scopeDialog" aria-labelledby="scopeTitle"><div class="scopeDialogHead"><div class="scopeDialogIdentity"><span id="scopeTargetType" class="scopeTargetType"></span><h2 id="scopeTitle">Equipment Scope</h2><div id="scopeSubtitle"></div><small id="scopeParentMio" hidden></small><div id="scopeTargetList" hidden></div></div><button id="scopeClose">Cancel</button></div><div id="scopeCatalogueLabel" class="scopeCatalogueLabel"></div><div id="scopeControls"><label id="scopeInheritLabel"><input id="scopeInherit" type="checkbox"> Inherit MIO scope</label><input id="scopeSearch" type="search" placeholder="Search name or ID…" aria-label="Search equipment"><select id="scopeKind" aria-label="Equipment kind"><option value="all">All kinds</option><option value="group">Groups</option><option value="category">Type categories</option><option value="archetype">Archetypes</option><option value="equipment">Equipment</option></select><label id="scopeCompatibleLabel"><input id="scopeCompatible" type="checkbox" checked> Compatible only</label></div><div class="scopeBody"><section><div id="scopeRows"></div><div class="scopeCatalogueFoot"><small id="scopePage"></small><button id="scopeExpandAll" title="Expand all matching sections">Expand all</button><button id="scopeCollapseAll" title="Collapse all sections">Collapse all</button></div></section><aside><h3 id="scopeSelectedTitle">Selected Scope</h3><div id="scopeSelected"></div><div id="scopeMemberPanel" hidden><h3 id="scopeMembersTitle">Group / category members</h3><div id="scopeMembers"></div></div></aside></div><div id="scopeFeedback" role="status"></div><div class="scopeDialogFoot"><small id="scopeDraftHint">Changes are staged only. Apply All writes the source.</small><button id="scopeStage" disabled>Update Scope</button></div></dialog><dialog id="diagnosticDialog" aria-labelledby="diagnosticTitle"><div class="diagHead"><div><h2 id="diagnosticTitle">Diagnostics &amp; Validation</h2><small id="diagScope"></small></div><button id="diagClose">Close</button></div><div class="diagTools"><button id="diagCurrent" aria-pressed="true">Current MIO</button><button id="diagWorkspace" aria-pressed="false">Workspace Audit</button><button id="diagScan">Scan All</button><select id="diagSeverity" aria-label="Severity"><option value="all">All severities</option><option value="error">Errors</option><option value="warning">Warnings</option><option value="info">Information</option></select><input id="diagSearch" type="search" placeholder="Filter issues…" aria-label="Filter diagnostics"></div><div id="diagCounts" class="diagCounts"></div><div id="diagStatus" role="status"></div><div class="diagBody"><div id="diagOrganizations" hidden></div><div id="diagIssues"></div></div><div class="diagFoot">Read-only checks based on indexed MD sources. Unknown identifiers are not proof of invalid game code.</div></dialog><dialog id="gamePreviewDialog" aria-labelledby="gamePreviewTitle"><div class="gamePreviewHead"><div><h2 id="gamePreviewTitle">Game Preview</h2><small id="gamePreviewStatus">Read-only · static layout</small></div><div class="gamePreviewTools"><button id="gamePreviewMinus" title="Zoom out">−</button><span id="gamePreviewZoom">100%</span><button id="gamePreviewPlus" title="Zoom in">+</button><button id="gamePreviewFit">Fit</button><button id="gamePreviewActual">100%</button><button id="gamePreviewReload">Reload art</button><button id="gamePreviewClose">Back to Designer</button></div></div><div class="gamePreviewBody"><section class="gamePreviewCanvas"><img id="gamePreviewBackground" alt="" hidden><div id="gamePreviewScroll" tabindex="0" aria-label="Scroll game tree"><svg id="gamePreviewTree" xmlns="http://www.w3.org/2000/svg" aria-label="Read-only game-style MIO tree"></svg></div></section><aside class="gamePreviewDetails"><div id="gamePreviewTraitDetails"></div><details id="gamePreviewAssetDetails"><summary>Original assets &amp; fidelity</summary><div id="gamePreviewAssetReport"></div></details><div class="gamePreviewDisclaimer">Static layout preview. Runtime visibility, unlocking, effects, and game-generated connections are not simulated.</div></aside></div></dialog><script nonce="${nonce}" src="${web.asWebviewUri(vscode.Uri.joinPath(media,'routing087.js'))}"></script><script nonce="${nonce}" src="${web.asWebviewUri(vscode.Uri.joinPath(media,'tree.js'))}"></script></body></html>`;
    let org='',generation=0,dead=false,ready=false,outline=[],outlineVersion=-1,selectedId=null,followRequest=null,scanning=false,localIds=new Set(),editing=false,pendingReview=null,locRevision=0;
    const pendingLocSync=new Set();
    const sameDoc=e=>e.document.uri.toString()===doc.uri.toString();
    function codeColumn(uri=doc.uri){
      const target=uri.toString(),treeColumn=panel.viewColumn,groups=vscode.window.tabGroups?.all||[];
      const other=groups.filter(g=>g.viewColumn!==undefined&&g.viewColumn!==treeColumn);
      const hasFile=(g,u)=>g.tabs.some(t=>t.input?.uri?.toString()===u&&!(t.input?.viewType));
      return other.find(g=>hasFile(g,target))?.viewColumn
        ??other.find(g=>hasFile(g,doc.uri.toString()))?.viewColumn
        ??vscode.window.visibleTextEditors.find(e=>e.viewColumn!==undefined&&e.viewColumn!==treeColumn&&e.document.uri.toString()===target)?.viewColumn
        ??other[0]?.viewColumn
        ??vscode.window.visibleTextEditors.find(e=>e.viewColumn!==undefined&&e.viewColumn!==treeColumn)?.viewColumn;
    }
    async function openCode(d,selection){
      const column=codeColumn(d.uri);
      if(column===undefined){vscode.window.showInformationMessage?.('Open a separate code editor group to view source without replacing the tree.');return;}
      return vscode.window.showTextDocument(d,{viewColumn:column,preview:false,preserveFocus:true,...(selection?{selection}:{})});
    }
    const dirtyListener=s=>{if(s===session&&ready)send({type:'status',message:'Source changed • Rescan to refresh catalogue'});};listeners.add(dirtyListener);
    const locPrefKey='mdMioStudio.loc:'+doc.uri.toString();let locPrefs=context.workspaceState.get(locPrefKey,{})||{};
    const guideKey='mdMioStudio.guides:'+doc.uri.toString();let guidePrefs=context.workspaceState.get(guideKey,{})||{};
    const uiKey='mdMioStudio.ui:'+doc.uri.toString();let uiPrefs=context.workspaceState.get(uiKey,{})||{};
    const reviewKey='mdMioStudio.review:'+doc.uri.toString();let reviews=context.workspaceState.get(reviewKey,{})||{};
    const draftKey='mdMioStudio.draft:'+doc.uri.toString();let draft=context.workspaceState.get(draftKey,null)||null;
    const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
    let draftInfo=null,draftError='',navigationInfo=null,traitClip=null,groupClip=null,headingNavigation=null,diagnosticSnapshot=null,diagnosticTicket=0;
    const locHighlight=vscode.window.createTextEditorDecorationType({isWholeLine:true,backgroundColor:new vscode.ThemeColor('editor.findMatchHighlightBackground'),borderWidth:'0 0 0 3px',borderStyle:'solid',borderColor:new vscode.ThemeColor('focusBorder'),overviewRulerColor:new vscode.ThemeColor('editorOverviewRuler.findMatchForeground'),overviewRulerLane:vscode.OverviewRulerLane.Center});
    const decoratedLocEditors=new Set();
    const formKey=draftKey+':input';let pendingInput=context.workspaceState.get(formKey,null)||null,inputWrites=Promise.resolve();
    function rememberInput(next){pendingInput=next;inputWrites=inputWrites.catch(()=>{}).then(()=>context.workspaceState.update(formKey,next));return inputWrites;}
    async function clearInput(id){if(id===undefined||pendingInput?.id===id)await rememberInput(null);}
    async function persistDraft(next){await context.workspaceState.update(draftKey,next);draft=next;}
    function snapshot(value){if(!value)return null;const {history,...rest}=value;return JSON.parse(JSON.stringify(rest));}
    function draftContent(value){return JSON.stringify([value.text,value.locations,value.names,value.created,value.headingNames||{},value.rememberLoc||'']);}
    function boundedHistory(items){const kept=items.slice(-20);let bytes=kept.reduce((n,a)=>n+Buffer.byteLength(JSON.stringify(a)),0);while(kept.length>1&&bytes>16*1024*1024){bytes-=Buffer.byteLength(JSON.stringify(kept.shift()));}return kept;}
    async function recordDraft(next,previous,initialToken){
      const prior=previous||newBatch(next.original,initialToken||null);
      if(draftContent(prior)===draftContent(next))return false;
      next.history={undo:boundedHistory([...(previous?.history?.undo||[]),snapshot(prior)]),redo:[]};await persistDraft(next);return true;
    }
    async function stepDraft(direction){
      if(!draft?.batch||pendingInput)throw new Error('Finish or correct pending inspector input before using draft history');
      const history=draft.history||{undo:[],redo:[]},from=history[direction]||[],other=direction==='undo'?'redo':'undo';if(!from.length)return;
      const next=snapshot(from[from.length-1]);next.history={[direction]:from.slice(0,-1),[other]:boundedHistory([...(history[other]||[]),snapshot(draft)])};
      await persistDraft(next);selectedId=next.token;draftError='';headingNavigation=null;
    }
    async function draftRender(baseInfo){
      if(!draft||draft.org!==org)return;
      const changed=draft.base!==digest(doc.getText());
      if(draft.batch){await batchRender(changed,baseInfo);return;}
      const info=await engine.call('inspect',{text:draft.text,organization:org});
      const t=info.traits.find(t=>t.id===draft.token);
      if(!t)throw new Error('Draft trait missing');
      Object.assign(t,{display_name:draft.name,description:draft.description,localized:true,draft:true});
      draftInfo=info;
      send({type:'draftState',info,token:draft.token,stale:changed,warnings:draft.warnings||[],files:[path.basename(doc.uri.fsPath),path.basename(draft.locFile)],summary:{modifiers:Object.values(t.bonuses).reduce((a,b)=>a+Object.keys(b).length,0),links:t.parents.length+t.exclusive.length,keys:draft.description?2:1},name:draft.name});
    }
    async function batchRender(stale,baseInfo){
      const info=await engine.call('inspect',{text:draft.text,organization:org,loc_overrides:Object.fromEntries(Object.entries(draft.locations||{}).map(([rel,plan])=>[rel,plan.next]))});
      const original=!stale&&baseInfo?baseInfo:await engine.call('inspect',{text:draft.original,organization:org});
      if(draft.mioLoc?.key===info.name)info.display_name=draft.mioLoc.name;
      const old=new Map(original.traits.map(t=>[t.id,t]));const changed=[];
      for(const t of info.traits){const prior=old.get(t.id),loc=draft.names[t.id];if(loc)Object.assign(t,{display_name:loc.name,description:loc.description,localized:true});if(!prior||prior.raw!==t.raw||loc){t.draft=true;t.newDraft=!prior;changed.push(t.id);}}
      const deleted=original.traits.filter(t=>!info.traits.some(n=>n.id===t.id)).map(t=>t.id);
      const overview={added:changed.filter(id=>!old.has(id)),modified:changed.filter(id=>old.has(id)),deleted,positions:info.traits.filter(t=>old.has(t.id)&&(old.get(t.id).ax!==t.ax||old.get(t.id).ay!==t.ay||old.get(t.id).relative!==t.relative)).map(t=>t.id),dependencies:info.traits.filter(t=>old.has(t.id)&&(JSON.stringify(old.get(t.id).rules)!==JSON.stringify(t.rules)||JSON.stringify(old.get(t.id).exclusive)!==JSON.stringify(t.exclusive))).map(t=>t.id)};
      const headingIdentity=h=>JSON.stringify([h.text,h.x,!!h.editable]);const remaining=new Map();for(const h of original.headers||[]){const key=headingIdentity(h);remaining.set(key,(remaining.get(key)||0)+1);}let addedHeadings=0;for(const h of info.headers||[]){const key=headingIdentity(h),count=remaining.get(key)||0;const loc=draft.headingNames?.[h.text];if(loc)Object.assign(h,{label:loc.name,localized:true,loc_sources:[loc.path]});if(count)remaining.set(key,count-1);if(!count||loc){h.draft=true;addedHeadings++;}}const headingChanges=Math.max(addedHeadings,[...remaining.values()].reduce((a,b)=>a+b,0));
      let conflict=stale;for(const [rel,plan] of Object.entries(draft.locations)){try{if(digest((await locDocument(rel)).getText())!==plan.base)conflict=true;}catch{conflict=true;}}
      draftInfo=info;
      send({type:'draftState',batch:true,info,token:draft.token,stale:conflict,lastError:draftError,canUndo:!!draft.history?.undo?.length,canRedo:!!draft.history?.redo?.length,hasChanges:draft.text!==draft.original||Object.keys(draft.locations).length>0,warnings:info.warnings||[],errors:info.errors.filter(e=>!original.errors.includes(e)),files:[...(draft.text!==draft.original?[path.basename(doc.uri.fsPath)]:[]),...Object.keys(draft.locations).map(rel=>path.basename(rel))],summary:{changed:changed.length,deleted:deleted.length,created:changed.filter(id=>!old.has(id)).length,headings:headingChanges,scopeChanged:JSON.stringify(original.scope)!==JSON.stringify(info.scope),mioSettings:!!(draft.mioLoc?.key===info.name)||original.settings_signature!==info.settings_signature,newMio:draft.newMio?.id||null},overview,name:'Unsaved Changes'});
    }
    function newBatch(text,token){return {batch:true,org,base:digest(text),original:text,text,token,locations:{},names:{},created:{},headingNames:{},warnings:[]};}
    async function batchLoc(next,t,name,description,preferred='',fresh=false){
      if(typeof name!=='string'||!name.trim()||typeof description!=='string')throw new Error('Enter a valid name and description');
      const entries={},existing={};const prior=next.names[t.id];
      if(fresh||name.trim()!==(prior?.name??t.display_name)||(!t.localized&&!prior))entries[t.name]=name.trim();
      // Description is on hold. Preserve existing or previously staged localization; never generate a new description here.
      if(!Object.keys(entries).length)return;
      const info=await engine.call('inspect',{text:next.text,organization:org});const shared=info.traits.filter(a=>a.name===t.name);
      if(!fresh&&shared.length>1&&await vscode.window.showWarningMessage('This localization key is shared. Update every reference?','Apply','Cancel')!=='Apply')throw new Error('Shared localization edit canceled');
      const source=t.loc_sources||[],desc=t.desc_sources||[];
      if(!fresh){existing[t.name]=source;existing[t.name+'_desc']=desc;}
      if(prior?.paths)for(const [key,rel] of Object.entries(prior.paths))existing[key]=[rel];
      const plans=await locPlans(entries,existing,preferred||prior?.paths?.[t.name]||(source.length===1?source[0]:''),[t.name,t.name+'_desc',...((await engine.call('inspect',{text:next.text,organization:org})).traits.filter(a=>a.editable).flatMap(a=>[a.name,a.name+'_desc']))],next.locations);
      if(!plans)throw new Error('Localization staging canceled');const paths={...(prior?.paths||{})};
      for(const plan of plans){const rel=relativeLoc(plan.d);const old=next.locations[rel];next.locations[rel]={base:old?.base||digest(plan.d.getText()),next:plan.next};for(const key of Object.keys(plan.entries))paths[key]=rel;}
      for(const a of shared.length?shared:[t])next.names[a.id]={name:name.trim(),description:fresh?'':(prior?.description??t.description??''),paths};
    }
    async function stageHeading(next,info,fields,m){
      const action=m.modAction,existing=info.headers[m.index],priorKey=existing?.text;
      if(action!=='add'&&!existing?.editable)throw new Error('Heading is inherited or missing');
      const key=m.key||priorKey;
      if(action==='edit'&&typeof m.name==='string'&&key!==priorKey)throw new Error('Keep the original heading localization key');
      const result=await engine.call('header',{...fields,action,index:m.index,key,x:m.x});
      if(action==='delete'||typeof m.name!=='string')return result;
      const name=m.name.trim();if(!name)throw new Error('Enter a heading display name');
      next.headingNames??={};const old=next.headingNames[key];
      const paths=old?[old.path]:(await engine.call('loc_key_sources',{keys:[key]}))[key]||[];
      if(action==='add'&&(paths.length||info.headers.some(h=>h.text===key)||next.headingNames[key]))throw new Error('Heading key already exists: '+key);
      if(action==='edit'&&name===(old?.name??existing.label)&&existing.localized)return result;
      if(action==='edit'&&info.headers.filter(h=>h.text===key).length>1&&await vscode.window.showWarningMessage('This heading localization key is shared. Update every reference?','Apply','Cancel')!=='Apply')throw new Error('Shared heading edit canceled');
      const anchors=[...info.headers.map(h=>h.text),...info.traits.filter(t=>t.editable).flatMap(t=>[t.name,t.name+'_desc'])];
      const plans=await locPlans({[key]:name},{[key]:paths},m.locFile||old?.path||paths[0]||locPrefs[org]||'',anchors,next.locations);
      if(!plans?.length)throw new Error('Heading localization staging canceled');
      for(const plan of plans){const rel=relativeLoc(plan.d),saved=next.locations[rel];next.locations[rel]={base:saved?.base||digest(plan.d.getText()),next:plan.next};next.headingNames[key]={name,path:rel,fresh:old?.fresh??!paths.length};}
      return result;
    }
    async function removeStagedNewLocalization(next,id){
      const paths=next.names[id]?.paths||{};
      for(const [key,rel] of Object.entries(paths)){
        const plan=next.locations[rel];if(!plan)continue;
        const d=await locDocument(rel),base=d.getText();
        if(digest(base)!==plan.base)throw new Error('Localization changed: '+rel+' — draft preserved');
        if(resolveKey(indexLines(base),key))throw new Error('New trait localization key now exists: '+key);
        const row=resolveKey(indexLines(plan.next),key);
        if(row)plan.next=plan.next.slice(0,row.start)+plan.next.slice(row.after);
        if(plan.next===base)delete next.locations[rel];
      }
    }
    async function checkGroupDeleteReferences(ids,remainingText){
      if(!ids.length)return;
      const escaped=ids.map(id=>id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
      const pattern=new RegExp('(^|[^A-Za-z0-9_.:-])(?:'+escaped.join('|')+')(?=$|[^A-Za-z0-9_.:-])');
      const files=await vscode.workspace.findFiles(new vscode.RelativePattern(vscode.Uri.file(session.root),'**/military_industrial_organization/organizations/*.txt'),'**/.git/**');
      const docs=new Map((vscode.workspace.textDocuments||[]).map(d=>[d.uri.toString(),d]));
      if(pattern.test(remainingText))throw new Error('Possible reference to deleted trait in current MIO file');
      for(const uri of files){
        if(uri.toString()===doc.uri.toString())continue;
        const raw=docs.get(uri.toString())?.getText()??await fs.promises.readFile(uri.fsPath,'utf8');
        if(pattern.test(raw))throw new Error('Possible reference to deleted trait in '+path.basename(uri.fsPath));
      }
    }
    async function checkNewOrganization(id){
      if(typeof id!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(id))throw new Error('Invalid MIO identifier');
      const files=await vscode.workspace.findFiles(new vscode.RelativePattern(vscode.Uri.file(session.root),'**/military_industrial_organization/organizations/*.txt'),'**/.git/**');
      const docs=new Map((vscode.workspace.textDocuments||[]).map(d=>[d.uri.toString(),d]));docs.set(doc.uri.toString(),doc);
      const all=new Map(files.map(u=>[u.toString(),u]));all.set(doc.uri.toString(),doc.uri);
      for(const u of all.values()){const raw=docs.get(u.toString())?.getText()??await fs.promises.readFile(u.fsPath,'utf8');if((await engine.call('list',{text:raw})).includes(id))throw new Error('MIO already exists in '+path.basename(u.fsPath));}
    }
    async function stageMioName(next,key,name,fresh,sources){
      if(typeof name!=='string'||!name.trim())throw new Error('Enter a display name');
      const old=next.mioLoc;const existing=(await engine.call('loc_key_sources',{keys:[key]}))[key]||[];
      if(fresh&&existing.length)throw new Error('Localization key already exists: '+key);
      if(!fresh&&!old&&existing.length&&await vscode.window.showWarningMessage('Update this localization key in every reference?','Apply','Cancel')!=='Apply')throw new Error('Localization edit canceled');
      const plans=await locPlans({[key]:name.trim()},{[key]:old?.key===key?[old.path]:sources},old?.path||locPrefs[org]||'',[key,...(draftInfo?.traits||navigationInfo?.traits||[]).map(t=>t.name)],next.locations);
      if(!plans)throw new Error('Localization staging canceled');
      for(const plan of plans){const rel=relativeLoc(plan.d);next.locations[rel]={base:next.locations[rel]?.base||digest(plan.d.getText()),next:plan.next};next.mioLoc={key,name:name.trim(),path:rel,fresh:fresh||!existing.length||!!old?.fresh};}
    }
    async function batchStage(m,text,unchanged){
      if(draft&&!draft.batch)throw new Error('Apply or discard the draft from 0.7.6 before starting unified editing');
      if(draft)await draftCheckBase();
      if(pendingInput&&pendingInput.base!==digest(text))throw new Error('Source changed since input was entered; discard the pending input to continue');
      const previous=draft;const next=draft?snapshot(draft):newBatch(text,m.trait);
      const action=m.action;if(action==='mioSettings'||action==='newMio')throw new Error('MIO Settings and New MIO are on hold until after 1.0');if(previous?.newMio)throw new Error('Apply, undo or discard the staged new MIO before editing other items');if(action==='advanced_parent')throw new Error('N-of-M graphical editing is on hold; use Raw Code');const fields={text:next.text,organization:org,trait:String(m.trait)},info=await engine.call('inspect',fields),t=info.traits.find(t=>t.id===m.trait);let result;delete next.lastHeading;
      if(action==='mioSettings'||action==='traitLogic'){
        const mode=action==='mioSettings'?'organization':'trait';
        if(mode==='trait'&&(!t?.editable||t.initial))throw new Error('Select local non-initial trait');
        const details=await engine.call('settings_details',{...fields,mode});
        result=await engine.call('settings_edit',{...fields,mode,changes:m.changes||{}});next.text=result.text;
        if(mode==='organization'&&typeof m.displayName==='string'&&m.displayName.trim()!==(next.mioLoc?.name??details.name)){
          if(details.readOnly||details.fields.find(f=>f.key==='name')?.origin==='inherited')throw new Error('Inherited name: edit source or choose a local name key first');
          await stageMioName(next,details.nameKey,m.displayName,false,details.nameSources);
        }
        next.token=t?.id||next.token||null;
      }else if(action==='newMio'){
        if(previous||pendingInput)throw new Error('Apply or discard current changes before creating a MIO');
        await checkNewOrganization(m.token);
        result=await engine.call('create_org',{text:next.text,token:m.token,fields:m.fields});next.text=result.text;
        next.newMio={id:result.id,name:String(m.displayName||'').trim()};
        await stageMioName(next,result.id,m.displayName,true,[]);
        next.token=null;
      }else if(action==='scopeEdit'){
        result=await engine.call('scope_edit',{...fields,mode:m.mode,ids:m.ids,targets:m.targets,expectedScope:m.expectedScope,expectedTraits:m.expectedTraits});next.text=result.text;next.token=t?.id||next.token||null;
      }else if(action==='groupMove'||action==='groupDelete'||action==='groupPaste'){
        if(action==='groupPaste'){
          if(!groupClip||groupClip.org!==org||(m.clipRequest!==undefined&&groupClip.request!==m.clipRequest))throw new Error('Copy traits from this organization first');
          result=await engine.call('group_paste',{...fields,clips:groupClip.items,dx:m.dx,dy:m.dy});next.text=result.text;
          for(const row of result.entries){await checkNewToken(row.id);const c=groupClip.items.find(c=>c.id===row.source);next.created[row.id]=true;await batchLoc(next,{id:row.id,name:row.id,loc_sources:[],desc_sources:[]},c.name+' Copy',c.description,c.locFile||locPrefs[org]||'',true);}
          next.token=result.entries[0].id;
        }else{
          result=await engine.call(action==='groupMove'?'group_move':'group_delete',{...fields,moves:m.moves,ids:m.ids});next.text=result.text;if(action==='groupDelete')await checkGroupDeleteReferences(m.ids,next.text);if(action==='groupDelete')for(const id of m.ids){if(next.created[id])await removeStagedNewLocalization(next,id);delete next.created[id];delete next.names[id];}
          next.token=action==='groupMove'?m.moves[0].id:null;
        }
      }else if(action==='create'){
        await checkNewToken(m.token);if(!m.locFile)throw new Error('Choose a localization file');
        if(m.mode==='paste'&&(!traitClip||traitClip.org!==org))throw new Error('Copy a trait from this organization first');
        result=await engine.call('create',{...fields,token:m.token,x:m.x,y:m.y,mode:m.mode,source_raw:m.mode==='paste'?traitClip.raw:undefined,inherit_icon:!!m.inheritIcon,inherit_equipment:!!m.inheritEquipment,inherit_on_complete:!!m.inheritOnComplete,inherit_ai:!!m.inheritAI,inherit_modifiers:!!m.inheritModifiers});
        next.text=result.text;next.token=result.selected;next.created[result.selected]=true;
        await batchLoc(next,{id:result.selected,name:result.selected,loc_sources:[],desc_sources:[]},m.name,m.description,m.locFile,true);
        if(m.rememberLoc)next.rememberLoc=m.locFile;
      }else if(action==='header'){
        result=await stageHeading(next,info,fields,m);next.text=result.text;
        if(m.modAction!=='delete'){const key=m.key||info.headers[m.index]?.text,priorLabel=previous?.headingNames?.[key]?.name??info.headers[m.index]?.label;next.lastHeading={key,org,preferLoc:typeof m.name==='string'&&(m.modAction==='add'||m.name.trim()!==priorLabel)};}
        if(t)next.token=t.id;
      }else{
        if(!t?.editable||t.initial)throw new Error('Select local non-initial trait');
        if(action==='localization'){
          await batchLoc(next,t,m.name,m.description);
        }else if(action==='pickEquipment'){
          let all=[],offset=0;do{const page=await engine.call('library',{...fields,kind:'equipment',offset});all.push(...page.rows);offset+=page.limit;if(offset>=page.total)break;}while(offset<10000);
          const ids=new Set(t.scope);const options=all.map(r=>({label:r.id,description:r.source,picked:ids.has(r.id)}));for(const id of ids)if(!all.some(r=>r.id===id))options.push({label:id,description:'Unverified existing scope',picked:true});const chosen=await vscode.window.showQuickPick(options,{canPickMany:true,placeHolder:'Draft equipment scope'});if(!chosen)return;result=await engine.call('equipment',{...fields,ids:chosen.map(c=>c.label)});
        }else if(action==='form'){
          const f=m.form;if(!f||typeof f.name!=='string'||!f.name.trim()||typeof f.description!=='string'||!Array.isArray(f.values)||f.values.length>200)throw new Error('Invalid draft form');
          if(f.localizationChanged!==false&&(f.name!==(next.names[t.id]?.name??t.display_name)))await batchLoc(next,t,f.name,f.description);
          if(f.values.length){result=await engine.call('patch',{...fields,values:f.values});fields.text=result.text;}
          if(!f.position||!Number.isSafeInteger(f.position.x)||!Number.isSafeInteger(f.position.y))throw new Error('Invalid draft coordinates');
          if(f.position&&(f.position.x!==t.ax||f.position.y!==t.ay)){result=await engine.call('patch',{...fields,x:f.position.x,y:f.position.y});fields.text=result.text;}
          if(f.dependencies){result=await engine.call('dependencies',{...fields,dependencies:f.dependencies});fields.text=result.text;}
          if(f.raw!==undefined){if(f.values.length||f.dependencies||f.position.x!==t.ax||f.position.y!==t.ay)throw new Error('Stage raw code separately from structured edits');result=await engine.call('raw_edit',{...fields,raw:f.raw});fields.text=result.text;}
        }else if(['icon','modifier','modifier_batch','dependencies','advanced_parent','move','values','raw','equipment'].includes(action)){
          if(['dependencies','advanced_parent'].includes(action)&&m.expectedRaw!==undefined&&m.expectedRaw!==t.raw)throw new Error('Trait dependencies changed; reconnect using the current tree');
          if(action==='raw'&&m.expectedRaw!==undefined&&m.expectedRaw!==t.raw)throw new Error('Trait code changed since editing began; reset or reopen the editor');
          const op=action==='raw'?'raw_edit':['move','values'].includes(action)?'patch':action,args={...fields};for(const k of ['icon','block','key','value','items','dependencies','advanced','x','y','values','raw','ids'])if(m[k]!==undefined)args[k]=m[k];if(action==='modifier')args.action=m.modAction;result=await engine.call(op,args);
        }else throw new Error('Unsupported staged operation');
        if(result)next.text=result.text;next.token=t.id;
      }
      if(!unchanged())throw new Error('Source changed; staged operation rejected');
      if(!await recordDraft(next,previous,m.trait)){if(!draft)send({type:'draftClosed'});return;}selectedId=next.token;headingNavigation=null;if(next.lastHeading)await navigateHeading(next.lastHeading);
    }
    async function batchApply(m,text,version,unchanged){
      if(draft)await draftCheckBase();if(m.form){await batchStage({action:'form',trait:m.trait,form:m.form},text,unchanged);await clearInput(m.inputId);}if(pendingInput)throw new Error('Pending input has not been validated; correct it before Apply');
      if(!draft?.batch)return;
      if(session.dirty){await catalogue(session,true);for(const d of vscode.workspace.textDocuments||[])if(relativeLoc(d))await syncLoc(d);}
      if(!unchanged())throw new Error('Source changed during validation; draft preserved');
      const current=await engine.call('inspect',{text,organization:org}),next=await engine.call('inspect',{text:draft.text,organization:org});
      const added=next.errors.filter(e=>!current.errors.includes(e));if(added.length)throw new Error(added.join('; '));
      if(draft.newMio){await checkNewOrganization(draft.newMio.id);const created=await engine.call('inspect',{text:draft.text,organization:draft.newMio.id});if(created.errors.length)throw new Error(created.errors.join('; '));}
      if(draft.mioLoc?.fresh&&(await engine.call('loc_key_sources',{keys:[draft.mioLoc.key]}))[draft.mioLoc.key]?.length)throw new Error('New MIO localization key now exists: '+draft.mioLoc.key);
      await checkGroupDeleteReferences(current.traits.filter(t=>t.editable&&!t.initial&&!next.traits.some(n=>n.id===t.id)).map(t=>t.id),draft.text);
      for(const token of Object.keys(draft.created)){await checkNewToken(token);const t=next.traits.find(a=>a.id===token);if(!t||t.loc_sources.length||t.desc_sources.length)throw new Error('New trait localization key now exists: '+token);}
      const freshHeadings=Object.entries(draft.headingNames||{}).filter(([,h])=>h.fresh).map(([k])=>k);if(freshHeadings.length){const sources=await engine.call('loc_key_sources',{keys:freshHeadings});for(const key of freshHeadings)if(sources[key]?.length)throw new Error('New heading localization key now exists: '+key);}
      const changes=[{d:doc,version,old:text,next:draft.text}];
      for(const [rel,plan] of Object.entries(draft.locations)){const d=await locDocument(rel),old=d.getText();if(digest(old)!==plan.base)throw new Error('Localization changed: '+rel+' — draft preserved');changes.push({d,version:d.version,old,next:plan.next});}
      const ok=m.review?await previewApply(changes,'Apply all draft changes?',unchanged):await applyPlans(changes,unchanged);
      if(ok){const token=draft.token,remember=draft.rememberLoc,loc=draft.names[token]?.paths,heading=draft.lastHeading,newMio=draft.newMio?.id;await clearDraft();if(newMio){org=newMio;localIds.clear();selectedId=null;followRequest=null;headingNavigation=null;return;}selectedId=token;followRequest=heading?null:{org,id:token};if(remember){locPrefs={...locPrefs,[org]:remember};await context.workspaceState.update(locPrefKey,locPrefs);}if(heading){await navigateHeading(heading);return;}if(loc){const rel=Object.values(loc)[0];if(rel){try{const d=await locDocument(rel),key=Object.keys(loc).find(k=>loc[k]===rel),row=resolveKey(indexLines(d.getText()),key);if(row){const pos=d.positionAt(row.valueStart);await openCode(d,new vscode.Range(pos,pos));}}catch(e){send({type:'navStatus',message:'Applied; localization navigation unavailable: '+e.message});}}}await openCode(doc);}
    }
    async function clearDraft(){headingNavigation=null;draftError='';await persistDraft(null);draftInfo=null;send({type:'draftClosed'});}
    async function draftCheckBase(){if(!draft||draft.org!==org||draft.base!==digest(doc.getText()))throw new Error('Source changed since draft creation. Discard and recreate the draft.');}
    async function stagePending(fields){
      if(fields===undefined)return draft;
      if(!fields||typeof fields.name!=='string'||!fields.name.trim()||typeof fields.description!=='string'||!Array.isArray(fields.values)||fields.values.length>200)throw new Error('Enter a valid draft name and modifier values');
      let next={...draft,name:fields.name.trim()};
      if(fields.values.length){
        const result=await engine.call('patch',{text:next.text,organization:org,trait:next.token,values:fields.values});
        next={...next,text:result.text,warnings:result.warnings||[]};
      }
      return next;
    }
    async function checkNewToken(token){
      if(typeof token!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(token))throw new Error('Invalid token');
          const escaped=token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const pattern=new RegExp('\\btoken\\s*=\\s*"?'+escaped+'(?=$|[^A-Za-z0-9_.:-])');
      const files=await vscode.workspace.findFiles(new vscode.RelativePattern(vscode.Uri.file(session.root),'**/military_industrial_organization/organizations/*.txt'),'**/.git/**');
      const docs=new Map((vscode.workspace.textDocuments||[]).map(d=>[d.uri.toString(),d]));docs.set(doc.uri.toString(),doc);
      for(const uri of files){const raw=docs.get(uri.toString())?.getText()??await fs.promises.readFile(uri.fsPath,'utf8');if(pattern.test(raw))throw new Error('Token already used in '+path.basename(uri.fsPath));}
    }
    function send(data){if(!dead)web.postMessage(data);}
    function headingSourceRange(nav){
      if(nav.org!==org||outlineVersion!==doc.version)return null;
      const matches=(outline.find(o=>o.id===org)?.headers||[]).filter(h=>h.key===nav.key);
      return matches.length===1?new vscode.Range(doc.positionAt(matches[0].start),doc.positionAt(matches[0].end)):null;
    }
    function headingLocRange(d,nav){
      if(!nav.path||relativeLoc(d)!==nav.path)return null;
      try{const row=resolveKey(indexLines(d.getText()),nav.key);return row?new vscode.Range(d.positionAt(row.start),d.positionAt(row.end)):null;}catch{return null;}
    }
    function revealHeadingVisible(nav,scroll=false){
      if(!nav||nav.org!==org)return;
      const visible=vscode.window.visibleTextEditors;
      for(const editor of decoratedLocEditors){if(!visible.includes(editor))editor.setDecorations?.(locHighlight,[]);}decoratedLocEditors.clear();
      for(const editor of visible){const source=sameDoc(editor),rel=relativeLoc(editor.document);if(!source&&!rel)continue;const range=source?headingSourceRange(nav):headingLocRange(editor.document,nav);editor.setDecorations?.(source?highlight:locHighlight,range?[range]:[]);if(range){if(!source)decoratedLocEditors.add(editor);if(scroll)editor.revealRange?.(range,vscode.TextEditorRevealType.InCenterIfOutsideViewport);}}
    }
    async function navigateHeading(target){
      try{
        const version=doc.version;const currentOutline=await engine.call('outline',{text:doc.getText()});
        if(dead||version!==doc.version||target.org!==org)return;
        outline=currentOutline;outlineVersion=version;
        const paths=(await engine.call('loc_key_sources',{keys:[target.key]}))[target.key]||[];
        if(dead||version!==doc.version||target.org!==org)return;
        const nav={...target,path:paths.length===1?paths[0]:null};headingNavigation=nav;
        let destination=doc,range=headingSourceRange(nav);
        if(nav.preferLoc&&nav.path){const d=await locDocument(nav.path),locRange=headingLocRange(d,nav);if(locRange){destination=d;range=locRange;}}
        if(!range&&nav.path){const d=await locDocument(nav.path),locRange=headingLocRange(d,nav);if(locRange){destination=d;range=locRange;}}
        if(!range){revealHeadingVisible(nav);send({type:'navStatus',message:'Heading has no unique committed source range yet'});return;}
        const editor=await openCode(destination,range);revealHeadingVisible(nav,true);
        if(editor){const source=sameDoc(editor);editor.setDecorations?.(source?highlight:locHighlight,[range]);if(!source)decoratedLocEditors.add(editor);editor.revealRange?.(range,vscode.TextEditorRevealType.InCenterIfOutsideViewport);}
      }catch(e){send({type:'navStatus',message:'Heading source navigation unavailable: '+e.message});}
    }
    function sourceRange(id){const group=outline.find(o=>o.id===org);const matches=group?.traits.filter(t=>t.id===id)||[];if(outlineVersion!==doc.version||matches.length!==1||!localIds.has(id))return null;return new vscode.Range(doc.positionAt(matches[0].start),doc.positionAt(matches[0].end));}
    function localizationRanges(d,t){
      if(!t)return [];const rel=relativeLoc(d);if(!rel)return [];const ranges=[];
      try{const rows=indexLines(d.getText());for(const [key,paths] of [[t.name,t.loc_sources],[t.name+'_desc',t.desc_sources]]){if(paths?.length!==1||paths[0]!==rel)continue;const row=resolveKey(rows,key);if(row)ranges.push(new vscode.Range(d.positionAt(row.start),d.positionAt(row.end)));}}catch{}return ranges;
    }
    function revealLocalization(id,scroll=false){
      const t=navigationInfo?.traits.find(a=>a.id===id);const visible=vscode.window.visibleTextEditors;
      for(const editor of decoratedLocEditors){if(!visible.includes(editor))editor.setDecorations?.(locHighlight,[]);}decoratedLocEditors.clear();
      for(const editor of visible){if(!relativeLoc(editor.document))continue;const ranges=localizationRanges(editor.document,t);editor.setDecorations?.(locHighlight,ranges);if(ranges.length){decoratedLocEditors.add(editor);if(scroll&&cfg.get('revealCode',true))editor.revealRange?.(ranges[0],vscode.TextEditorRevealType.InCenterIfOutsideViewport);}}
    }
    function reveal(id){
      if(headingNavigation){revealHeadingVisible(headingNavigation,true);return;}
      selectedId=id;const range=sourceRange(id);
      for(const editor of vscode.window.visibleTextEditors.filter(sameDoc)){
        editor.setDecorations(highlight,range?[range]:[]);
        if(range&&cfg.get('revealCode',true))editor.revealRange(new vscode.Range(range.start,range.start),vscode.TextEditorRevealType.InCenterIfOutsideViewport);
      }
      revealLocalization(id,true);if(!range&&id&&!draft?.created?.[id])send({type:'navStatus',message:'Inherited or ambiguous trait • no local source range'});
    }
    function follow(editor){
      if(draft||editing||!ready||!panel.visible||!sameDoc(editor)||!cfg.get('followCursor',true)||outlineVersion!==doc.version)return;
      const pos=doc.offsetAt(editor.selection.active), group=outline.find(o=>pos>=o.start&&pos<o.end);if(!group)return;
      const t=group.traits.find(t=>pos>=t.start&&pos<t.end);if(!t)return;headingNavigation=null;
      if(group.id!==org){org=group.id;localIds.clear();followRequest={org,id:t.id};send({type:'invalid',message:'Synchronizing code…'});refresh();}
      else if(followRequest){followRequest={org,id:t.id};}else if(selectedId!==t.id){selectedId=t.id;send({type:'selectTrait',trait:t.id});const r=sourceRange(t.id);if(r)editor.setDecorations(highlight,[r]);revealLocalization(t.id,true);}
    }
    let refreshFlight=null,refreshQueued=false;
    function refresh(){
      if(!ready||dead||editing)return Promise.resolve();
      refreshQueued=true;
      if(refreshFlight){++generation;return refreshFlight;}
      refreshFlight=(async()=>{while(refreshQueued&&!dead&&ready&&!editing){refreshQueued=false;await refreshOnce();}})().finally(()=>{refreshFlight=null;});
      return refreshFlight;
    }
    async function refreshOnce(){
      if(!ready||dead||editing)return;const ticket=++generation;
      try{while(pendingLocSync.size){await Promise.all([...pendingLocSync]);if(ticket!==generation||dead||editing)return;}}catch(e){if(ticket===generation)send({type:'invalid',message:e.message});return;}
      if(ticket!==generation||dead||editing)return;
      const text=doc.getText(),version=doc.version;
      try{
        const nextOutline=outlineVersion===version?outline:await engine.call('outline',{text});if(ticket!==generation||version!==doc.version||dead)return;
        outline=nextOutline;outlineVersion=version;const ids=outline.map(o=>o.id);if(!ids.includes(org))org=draft&&ids.includes(draft.org)?draft.org:pendingInput&&ids.includes(pendingInput.org)?pendingInput.org:ids[0]||'';
        if(draft&&!ids.includes(draft.org)){send({type:'draftOrphan',message:'The draft MIO no longer exists in source. Discard the saved draft to continue.'});}
        const currentOrg=org,info=org?await engine.call('inspect',{text,organization:org}):null;
        if(ticket!==generation||version!==doc.version||dead||editing)return;
        navigationInfo=info;localIds=new Set((info?.traits||[]).filter(t=>t.editable).map(t=>t.id));const pending=followRequest?.org===currentOrg?followRequest.id:null;followRequest=null;
        if(pending)selectedId=pending;
        if(selectedId&&!info?.traits.some(t=>t.id===selectedId))selectedId=null;
        send({type:'state',ids,org,info,version,reviews:reviews[org]||{},selected:selectedId,locRevision,guides:guidePrefs[org]||null,uiPrefs});
        if(headingNavigation?.org===org){revealHeadingVisible(headingNavigation,false);}else{headingNavigation=null;const range=selectedId?sourceRange(selectedId):null;for(const editor of vscode.window.visibleTextEditors.filter(sameDoc))editor.setDecorations(highlight,range?[range]:[]);if(pending&&selectedId)reveal(selectedId);else revealLocalization(selectedId,false);}if(draft?.org===org)await draftRender(info);if(pendingInput?.org===org)send({type:'restoreInput',input:pendingInput,stale:pendingInput.base!==digest(text)});
      }catch(e){if(ticket===generation){send({type:'invalid',message:e.message});if(draft||pendingInput)send({type:'draftOrphan',message:'Source cannot be parsed. Draft preserved; fix the source or discard the draft.'});}}
    }
    async function scan(force=false){
      if(scanning)return;scanning=true;ready=false;++generation;
      send({type:'invalid',message:session.summary&&!force?'Loading cached catalogue…':'Scanning MD source…'});
      try{const s=await catalogue(session,force);for(const d of vscode.workspace.textDocuments||[])if(relativeLoc(d)&&d.isDirty!==false)await syncLoc(d);ready=true;send({type:'status',message:`${s.organizations} MIOs • ${s.modifiers} observed modifiers • ${s.errors.length} scan errors${Number.isFinite(s.scan_ms)?` • ${(s.scan_ms/1000).toFixed(2)}s`:''}${session.dirty?' • Rescan needed':''}`});await refresh();}
      catch(e){send({type:'invalid',message:e.message});}finally{scanning=false;}
    }
    function relativeLoc(d){if(d.uri.scheme!=='file')return null;const rel=path.relative(session.root,d.uri.fsPath).split(path.sep).join('/');return /^(?:localisation|localization)\//i.test(rel)&&/\.ya?ml$/i.test(rel)&&!rel.split('/').includes('..')?rel:null;}
    async function syncLoc(d){
      const rel=relativeLoc(d);if(!rel)return;
      const version=d.version,prev=session.locVersions.get(rel);if(prev?.doc===d&&prev.version===version)return prev.promise;
      const text=d.getText();if(!/^\s*l_english\s*:/m.test(text.replace(/^\uFEFF/,'')))return;
      const record={doc:d,version,promise:null};record.promise=engine.call('loc_sync',{path:rel,text}).catch(e=>{if(session.locVersions.get(rel)===record)session.locVersions.delete(rel);throw e;});session.locVersions.set(rel,record);return record.promise;
    }
    async function locDocument(rel){
      const p=path.resolve(session.root,rel);const actual=fs.realpathSync(p),root=fs.realpathSync(session.root);const r=path.relative(root,actual);
      if(r.startsWith('..'+path.sep)||path.isAbsolute(r)||!fs.statSync(actual).isFile())throw new Error('Localization must be a real file inside the MD workspace');
      const d=await vscode.workspace.openTextDocument(vscode.Uri.file(p));if(!relativeLoc(d))throw new Error('Invalid localization destination');return d;
    }
    function replaceDoc(edit,d,old,next){let a=0,b=0;while(a<old.length&&a<next.length&&old[a]===next[a])a++;while(b<old.length-a&&b<next.length-a&&old[old.length-1-b]===next[next.length-1-b])b++;if(old!==next)edit.replace(d.uri,new vscode.Range(d.positionAt(a),d.positionAt(old.length-b)),next.slice(a,next.length-b));}
    async function locPlans(entries,existing={},preferred='',anchors=[],staged={}){
      const options=(await engine.call('loc_files')).filter(rel=>/^(localisation|localization)\//i.test(rel)&&fs.existsSync(path.resolve(session.root,rel)));if(!options.length)throw new Error('No editable English localization file found. Open the full MD workspace and Rescan.');
      const plans=new Map();let fallback=preferred;
      for(const [key,value] of Object.entries(entries)){
        const paths=existing[key]||[];if(paths.length>1)throw new Error('Duplicate localization key: '+key+'; resolve it in source first');
        let rel=paths[0];if(!rel){if(!fallback){const choice=await vscode.window.showQuickPick(options.map(x=>({label:x})),{placeHolder:'Choose existing English localization file'});if(!choice)return null;fallback=choice.label;}rel=fallback;}
        if(!options.includes(rel))throw new Error('Localization source not editable or missing; rescan the workspace: '+rel);
        if(!plans.has(rel)){const d=await locDocument(rel);const saved=staged[rel];if(saved&&digest(d.getText())!==saved.base)throw new Error('Localization changed: '+rel+' — draft preserved');plans.set(rel,{d,version:d.version,old:saved?.next??d.getText(),entries:{},expected:new Set()});}const plan=plans.get(rel);plan.entries[key]=value;if(paths.length)plan.expected.add(key);
      }
      for(const plan of plans.values()){
        const lines=indexLines(plan.old);let explicit;
        if(Object.keys(plan.entries).some(k=>!plan.expected.has(k))&&!lines.some(r=>anchors.includes(r.key))){
          const choice=await vscode.window.showQuickPick(lines.filter(r=>r.key||/^\uFEFF?[ \t]*l_english:/.test(r.body)).map(r=>({label:r.body.trim().slice(0,200),description:'Insert directly after this line',start:r.start})),{placeHolder:'No related MIO entry found. Select the insertion line.'});if(!choice)return null;explicit=choice.start;
        }
        Object.assign(plan,planLocalization(plan.old,plan.entries,plan.expected,anchors,explicit));
      }return [...plans.values()];
    }
    function addPlan(edit,c){
      if(c.edits){for(const e of [...c.edits].reverse()){const start=c.d.positionAt(e.start),end=c.d.positionAt(e.end);if(e.start===e.end&&edit.insert)edit.insert(c.d.uri,start,e.value);else edit.replace(c.d.uri,new vscode.Range(start,end),e.value);}}
      else replaceDoc(edit,c.d,c.old,c.next);
    }
    async function applyPlans(changes,guard=()=>true){
      const active=changes.filter(c=>c.old!==c.next);if(!active.length)return false;
      if(dead||!guard()||active.some(c=>c.d.version!==c.version||c.d.getText()!==c.old))throw new Error('File changed during edit; retry');
      const edit=new vscode.WorkspaceEdit();for(const c of active)addPlan(edit,c);if(!await vscode.workspace.applyEdit(edit))throw new Error('VS Code rejected edit');
      for(const c of active)if(relativeLoc(c.d))try{await syncLoc(c.d);}catch(e){send({type:'status',message:'Edit applied; localization index requires Rescan: '+e.message});}return true;
    }
    async function previewApply(changes,title,guard=()=>true){
      const active=changes.filter(c=>c.old!==c.next);if(!active.length)return false;
      const tabs=vscode.window.tabGroups;
      if(tabs?.all.some(g=>g.viewColumn!==undefined)&&codeColumn()===undefined){const answer=await vscode.window.showWarningMessage('No separate code group is open. Apply without opening Diff?','Apply','Cancel');return answer==='Apply'&&await applyPlans(active,guard);}
      // The legacy fallback is used only when a host does not provide tab APIs.
      if(!vscode.Uri.parse||!vscode.workspace.registerTextDocumentContentProvider||!vscode.commands.executeCommand){
        const choice=await vscode.window.showWarningMessage(title,{modal:true,detail:active.map(c=>path.basename(c.d.uri.fsPath)).join('\n')},'Apply');
        return choice==='Apply'&&await applyPlans(active,guard);
      }
      const id=crypto.randomBytes(10).toString('hex'), keys=new Set();
      try{
        for(const [i,c] of active.entries()){
          if(dead)return false;
          const base=encodeURIComponent(path.basename(c.d.uri.fsPath)), before=vscode.Uri.parse(`${diffScheme}:/${id}/${i}/before/${base}`), after=vscode.Uri.parse(`${diffScheme}:/${id}/${i}/after/${base}`);
          diffContents.set(before.toString(),c.old);diffContents.set(after.toString(),c.next);keys.add(before.toString());keys.add(after.toString());
          await vscode.commands.executeCommand('vscode.diff',before,after,`MIO Review · ${path.basename(c.d.uri.fsPath)}`,{preview:false,viewColumn:codeColumn(c.d.uri)??panel.viewColumn,preserveFocus:true});
        }
        if(dead)return false;
        let choice;
        if(tabs&&panel.reveal){
          choice=await new Promise(resolve=>{
            pendingReview={id,resolve};
            send({type:'reviewProposal',id,title,files:active.map(c=>path.basename(c.d.uri.fsPath))});
            panel.reveal(panel.viewColumn,false);
          });
        }else choice=await vscode.window.showWarningMessage(title+' Review the diff tabs; then Apply or Cancel.','Apply','Cancel');
        if(choice!=='Apply'||dead)return false;
        return await applyPlans(active,guard);
      }finally{
        pendingReview=null;
        try{
          if(tabs){
            const owned=tabs.all.flatMap(g=>g.tabs).filter(t=>t.input?.original&&t.input?.modified&&keys.has(t.input.original.toString())&&keys.has(t.input.modified.toString()));
            if(owned.length)await tabs.close(owned,true);
          }
        }finally{
          // Retain data only for a proposal tab which the host declined to close.
          const open=tabs?new Set(tabs.all.flatMap(g=>g.tabs).flatMap(t=>[t.input?.original?.toString(),t.input?.modified?.toString()])):new Set();
          for(const key of keys)if(!open.has(key))diffContents.delete(key);
          send({type:'reviewClosed',id});
          if(!dead&&panel.reveal)panel.reveal(panel.viewColumn,false);
        }
      }
    }
    let timer;
    function scheduleRefresh(){if(dead)return;clearTimeout(timer);timer=setTimeout(refresh,150);}
    const change=vscode.workspace.onDidChangeTextDocument(e=>{
      if(e.contentChanges&&!e.contentChanges.length)return;
      if(relativeLoc(e.document)){
        ++generation;++locRevision;send({type:'invalid',message:'Synchronizing code…'});
        const work=syncLoc(e.document);pendingLocSync.add(work);
        work.then(()=>{pendingLocSync.delete(work);scheduleRefresh();},err=>{pendingLocSync.delete(work);send({type:'invalid',message:err.message});});return;
      }
      if(e.document===doc){++generation;send({type:'invalid',message:'Synchronizing code…'});scheduleRefresh();}
    });
    const cursor=vscode.window.onDidChangeTextEditorSelection(e=>follow(e.textEditor));
    const visibleEditors=vscode.window.onDidChangeVisibleTextEditors(()=>{if(panel.visible&&selectedId)reveal(selectedId);});
    const panelState=panel.onDidChangeViewState(()=>{if(panel.visible&&selectedId)reveal(selectedId);});
    const messages=web.onDidReceiveMessage(async m=>{let ownsEdit=false;try{
      if(m.type==='reviewDecision'){
        if(pendingReview?.id===m.id&&['Apply','Cancel'].includes(m.choice)){const p=pendingReview;pendingReview=null;p.resolve(m.choice);}return;
      }
      if(m.type==='rememberInput'){
        if(draft?.newMio||typeof m.id!=='string'||m.org!==org||m.version!==doc.version||!m.form||typeof m.trait!=='string')return;
        await rememberInput({id:m.id,org,trait:m.trait,base:pendingInput?.base??digest(doc.getText()),form:m.form});return;
      }
      if(editing)return;
      if(m.type==='ready'){if(ready)await refresh();else await scan(false);return;}
      if(m.type==='scan'){await scan(true);return;}
      if(m.type==='side'){await openCode(doc);if(selectedId)reveal(selectedId);return;}
      if(!ready)return;
      if(m.type==='uiPrefs'){
        const next={...uiPrefs};if(typeof m.showScope==='boolean')next.showScope=m.showScope;if(typeof m.diagnosticMarkers==='boolean')next.diagnosticMarkers=m.diagnosticMarkers;if(['classic','smart'].includes(m.routingMode))next.routingMode=m.routingMode;if(typeof m.reviewColors==='boolean')next.reviewColors=m.reviewColors;if(Number.isInteger(m.rawHeight))next.rawHeight=Math.max(140,Math.min(420,m.rawHeight));uiPrefs=next;await context.workspaceState.update(uiKey,uiPrefs);return;
      }
      if(m.type==='settingsCopyLogic'){
        try{if(m.org!==org||m.version!==doc.version)throw new Error('Source changed; reopen settings');const data=await engine.call('settings_copy_logic',{text:draft?.batch?draft.text:doc.getText(),organization:org,source:m.source,field:m.field});if(!dead)send({type:m.type,request:m.request,data});}catch(e){if(!dead)send({type:m.type,request:m.request,error:e.message});}return;
      }
      if(m.type==='settingsInitial'||m.type==='settingsIcon'){
        try{
          if(m.org!==org||m.version!==doc.version)throw new Error('Source changed; reopen settings');
          const data=m.type==='settingsInitial'?await engine.call('settings_initial_modifier',{raw:m.raw,action:m.action,block:m.block,key:m.key,value:m.value}):await engine.call('settings_icon_preview',{icon:m.icon});
          if(!dead)send({type:m.type,request:m.request,data});
        }catch(e){if(!dead)send({type:m.type,request:m.request,error:e.message});}return;
      }
      if(m.type==='settingsDetails'){
        try{if(m.mode!=='trait')throw new Error('MIO Settings and New MIO are on hold until after 1.0');if(m.org!==org||m.version!==doc.version||pendingInput)throw new Error('Source changed; reopen settings');const data=m.mode==='new'?await engine.call('settings_options',{}):await engine.call('settings_details',{text:draft?.batch?draft.text:doc.getText(),organization:org,mode:m.mode,trait:m.trait});if(draft?.mioLoc?.key===data.nameKey)data.name=draft.mioLoc.name;if(!dead)send({type:'settingsDetails',request:m.request,data});}catch(e){if(!dead)send({type:'settingsDetails',request:m.request,error:e.message});}return;
      }
      if(m.type==='scopeCatalogue'){
        try{const data=await engine.call('scope_catalogue',{});if(!dead)send({type:'scopeCatalogue',request:m.request,data});}catch(e){if(!dead)send({type:'scopeCatalogue',request:m.request,error:e.message});}return;
      }
      if(m.type==='diagnosticAudit'){
        if(!Number.isSafeInteger(m.request))return;
        const ticket=++diagnosticTicket,version=doc.version,revision=locRevision,draftAtStart=draft,source=path.relative(session.root,doc.uri.fsPath).split(path.sep).join('/');
        const effective=draft?.org===org?draft.text:doc.getText(),loc_overrides=Object.fromEntries(Object.entries(draft?.locations||{}).map(([rel,plan])=>[rel,plan.next]));
        diagnosticSnapshot=null;
        try{
          const data=await engine.call('diagnostic_audit',{source,text:effective,loc_overrides});
          if(dead||ticket!==diagnosticTicket)return;
          if(doc.version!==version||locRevision!==revision||draft!==draftAtStart){send({type:'diagnosticAudit',request:m.request,error:'Source or Draft changed during audit. Scan again.'});return;}
          diagnosticSnapshot={data,version,revision,draft:draftAtStart,source};
          send({type:'diagnosticAudit',request:m.request,data,stale:session.dirty,usesDraft:!!draftAtStart});
        }catch(e){if(!dead&&ticket===diagnosticTicket)send({type:'diagnosticAudit',request:m.request,error:e.message});}
        return;
      }
      if(m.type==='diagnosticNavigate'){
        // Accept only current-document targets or an actual indexed audit row.
        const token=typeof m.trait==='string'?m.trait:null,key=typeof m.organization==='string'?m.organization:'';
        let target=doc;
        if(m.scope==='workspace'){
          const snap=diagnosticSnapshot;if(!snap||snap.version!==doc.version||snap.revision!==locRevision||snap.draft!==draft){send({type:'diagnosticNav',message:'Audit is stale. Scan again before navigating.'});return;}
          const item=snap.data.organizations.find(a=>a.organization===key&&a.source===m.source);
          if(!item){send({type:'diagnosticNav',message:'No unambiguous indexed source for this issue.'});return;}
          if(item.source!==snap.source){
            const candidate=path.resolve(session.root,item.source);
            try{const actual=fs.realpathSync(candidate),root=fs.realpathSync(session.root),rel=path.relative(root,actual);if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||!isMio(vscode.Uri.file(actual))||!fs.statSync(actual).isFile())throw Error('Not a local MIO file');target=await vscode.workspace.openTextDocument(vscode.Uri.file(actual));}
            catch{send({type:'diagnosticNav',message:'Source is archive-only, missing, or outside the workspace: '+item.source});return;}
          }
        }else if(m.scope!=='current'||key!==org){return;}
        try{
          const list=await engine.call('outline',{text:target.getText()}),matches=list.filter(a=>a.id===key),group=matches.length===1?matches[0]:null;
          const matchesTrait=group?.traits.filter(a=>a.id===token)||[],span=matchesTrait.length===1?matchesTrait[0]:group;
          const range=span?new vscode.Range(target.positionAt(span.start),target.positionAt(span.end)):undefined;
          await openCode(target,range);send({type:'diagnosticNav',message:matchesTrait.length===1?'Opened source trait.':group?'Opened organization; trait is inherited, new in Draft, or ambiguous.':'Opened source; exact range unavailable.'});
        }catch{await openCode(target);send({type:'diagnosticNav',message:'Opened source; parsing prevented exact navigation.'});}
        return;
      }
      if(m.type==='gamePreviewAssets'){
        // On hold: do not resolve or decode assets from the UI until the preview is redesigned.
        return;
      }
      if(m.type==='guides'){
        if(m.org!==org||![m.x,m.y].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=100000)||typeof m.showX!=='boolean'||typeof m.showY!=='boolean')return;
        guidePrefs={...guidePrefs,[org]:{x:m.x,y:m.y,showX:m.showX,showY:m.showY}};await context.workspaceState.update(guideKey,guidePrefs);return;
      }
      if(m.type==='org'){if(draft||pendingInput){send({type:'draftBlocked',message:'Apply or discard the current draft before switching MIO.'});return;}if(!outline.some(o=>o.id===m.org))return;org=String(m.org);headingNavigation=null;localIds.clear();selectedId=null;followRequest=null;for(const e of vscode.window.visibleTextEditors.filter(sameDoc))e.setDecorations(highlight,[]);await refresh();return;}
      if(m.type==='draftDiscard'){editing=true;ownsEdit=true;if(m.confirm&&await vscode.window.showWarningMessage('Discard all unsaved draft changes?',{modal:true,detail:'No MD source files will be changed.'},'Discard')!=='Discard')return;await clearInput();await clearDraft();return;}
      if(m.version!==doc.version||m.org!==org||(m.locRevision!==undefined&&m.locRevision!==locRevision)||pendingLocSync.size)throw new Error('Document changed; retry after refresh');
      if(m.type==='select'){headingNavigation=null;if(draft?.batch){draft.token=String(m.trait);reveal(draft.token);return;}reveal(String(m.trait));return;}
      const text=doc.getText(),version=doc.version,organization=org,localizationRevision=locRevision;
      const unchanged=()=>doc.version===version&&org===organization&&locRevision===localizationRevision;
      if(m.type==='connectionValidate'){
        const source=draft?.batch?draft.text:text;
        const options=Array.isArray(m.options)?m.options.slice(0,4):[];
        const results={};
        for(const option of options){if(!['all_parents','any_parent','mutually_exclusive','remove','advanced_parent'].includes(option.kind))continue;
          if(option.kind==='advanced_parent'){results[option.kind]={valid:false,error:'N-of-M graphical editing is on hold; use Raw Code'};continue;}
          try{await engine.call('dependencies',{text:source,organization:org,trait:m.trait,dependencies:option.dependencies,advanced:option.advanced});results[option.kind]={valid:true};}
          catch(e){results[option.kind]={valid:false,error:e.message};}
        }
        if(unchanged())send({type:'connectionValidate',request:m.request,results});return;
      }
      if(m.type==='rawValidate'||m.type==='rawOptions'){
        const source=draft?.batch?draft.text:text;try{const data=await engine.call(m.type==='rawValidate'?'raw_validate':'raw_options',{text:source,organization:org,trait:m.trait,raw:m.raw,query:m.query});if(unchanged())send({type:m.type,request:m.request,valid:true,warnings:data.warnings,options:m.type==='rawOptions'?data:undefined});}catch(e){if(unchanged())send({type:m.type,request:m.request,valid:false,error:e.message});}return;
      }
      if(m.type==='openHeading'){await navigateHeading({org,key:String(m.key),preferLoc:m.preferLoc!==false});return;}
      if(m.type==='copyGroup'){
        const info=await engine.call('inspect',{text:draft?.batch?draft.text:text,organization:org}),ids=m.ids;if(!Array.isArray(ids)||!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw new Error('Select 1–100 local traits');
        const items=ids.map(id=>{const t=info.traits.find(t=>t.id===id);if(!t?.editable||t.initial)throw new Error('Select local non-initial traits');const loc=draft?.names?.[id];return {id,raw:t.raw,name:loc?.name??t.display_name,description:loc?.description??t.description,x:t.ax,y:t.ay,parents:t.parents,exclusive:t.exclusive,relative:t.relative,locFile:loc?.paths?.[t.name]||(t.loc_sources.length===1?t.loc_sources[0]:'')};});
        if(!unchanged())return;groupClip={org,items,request:m.request};send({type:'groupCopied',request:m.request,clip:{org,items:items.map(({raw,locFile,...v})=>v)}});return;
      }
      if(m.type==='copyTrait'){
        const info=await engine.call('inspect',{text:draft?.batch?draft.text:text,organization:org}),t=info.traits.find(t=>t.id===m.trait);if(!t?.editable||t.initial)throw new Error('Select a local non-initial trait to copy');if(!unchanged())return;
        const loc=draft?.names?.[t.id];traitClip={org,id:t.id,raw:t.raw,name:loc?.name??t.display_name,description:loc?.description??t.description,x:t.ax,y:t.ay};send({type:'traitCopied',clip:{org,id:t.id,name:traitClip.name,description:traitClip.description,x:t.ax,y:t.ay}});return;
      }
      if(m.type==='headingOptions'){
        const source=draft?.batch?draft.text:text,info=await engine.call('inspect',{text:source,organization:org});const stagedKeys=Object.keys(draft?.headingNames||{});const data=await engine.call('heading_options',{text:source,organization:org,staged_keys:stagedKeys});const options=(await engine.call('loc_files')).filter(rel=>/^(localisation|localization)\//i.test(rel)&&fs.existsSync(path.resolve(session.root,rel)));const preferred=[...Object.values(draft?.headingNames||{}).map(h=>h.path),...info.headers.flatMap(h=>h.loc_sources?.length===1?h.loc_sources:[]),locPrefs[org],...info.traits.flatMap(t=>t.loc_sources?.length===1?t.loc_sources:[])].find(rel=>options.includes(rel))||'';if(unchanged())send({type:'headingOptions',request:m.request,key:data.key,options,preferred});return;
      }
      if(m.type==='draftHistory'){
        editing=true;ownsEdit=true;if(m.direction!=='undo'&&m.direction!=='redo')throw new Error('Invalid draft history direction');await stepDraft(m.direction);return;
      }
      if(m.type==='batchStage'||m.type==='batchApply'){
        editing=true;ownsEdit=true;draftError='';
        if(m.type==='batchStage'){await batchStage(m,text,unchanged);if(m.action==='form')await clearInput(m.inputId);}else if(draft?.batch||(!draft&&m.form))await batchApply(m,text,version,unchanged);return;
      }
      if(m.type==='draftApply'){
        editing=true;ownsEdit=true;await draftCheckBase();const pending=await stagePending(m.pendingFields);if(!unchanged())throw new Error('Source changed; retry');await persistDraft(pending);await checkNewToken(draft.token);
        const info=await engine.call('inspect',{text,organization});const next=await engine.call('inspect',{text:draft.text,organization});
        const added=next.errors.filter(e=>!info.errors.includes(e));if(added.length)throw new Error(added.join('; '));
        const entries={[draft.token]:draft.name};if(draft.description)entries[draft.token+'_desc']=draft.description;
        // Re-run the existing create validator against the current catalogue: rejects token/localization collisions.
        await engine.call('create',{text,organization,...draft.create});
        const plans=await locPlans(entries,{},draft.locFile,info.traits.filter(tr=>tr.editable).flatMap(tr=>[tr.name,tr.name+'_desc']));if(!plans)return;
        const changes=[{d:doc,version,old:text,next:draft.text},...plans];
        const ok=m.review?await previewApply(changes,'Apply draft trait?',unchanged):await applyPlans(changes,unchanged);
        if(ok){const token=draft.token;if(draft.rememberLoc&&plans.length){locPrefs={...locPrefs,[organization]:relativeLoc(plans[0].d)};await context.workspaceState.update(locPrefKey,locPrefs);}await clearDraft();selectedId=token;followRequest={org,id:token};await openCode(doc);}
        return;
      }
      if(m.type==='draftEdit'){
        editing=true;ownsEdit=true;await draftCheckBase();const action=m.action;
        let next={...await stagePending(m.pendingFields)};const fields={text:next.text,organization,trait:next.token};let result;
        if(action==='localization'){if(typeof m.name!=='string'||!m.name.trim()||typeof m.description!=='string')throw new Error('Enter a name and description');next.name=m.name.trim();}
        else if(action==='pickEquipment'){
          const info=await engine.call('inspect',fields),t=info.traits.find(t=>t.id===draft.token);
          let all=[],offset=0;do{const page=await engine.call('library',{...fields,kind:'equipment',offset});all.push(...page.rows);offset+=page.limit;if(offset>=page.total)break;}while(offset<10000);
          const ids=new Set(t.scope);const options=all.map(r=>({label:r.id,description:r.source,picked:ids.has(r.id)}));
          const chosen=await vscode.window.showQuickPick(options,{canPickMany:true,placeHolder:'Draft equipment scope (empty = all)'});if(!chosen)return;
          result=await engine.call('equipment',{...fields,ids:chosen.map(c=>c.label)});
        }else if(['icon','modifier','modifier_batch','dependencies','move','values','raw'].includes(action)){
          const op=['move','values','raw'].includes(action)?'patch':action;
          const args={...fields};for(const k of ['icon','block','key','value','items','dependencies','x','y','values','raw'])if(m[k]!==undefined)args[k]=m[k];if(action==='modifier')args.action=m.modAction;
          result=await engine.call(op,args);
        }else throw new Error('Unsupported draft edit');
        if(!unchanged())throw new Error('Source changed; retry');
        if(result){next.text=result.text;next.warnings=result.warnings||[];}
        await persistDraft(next);return;
      }
      if(draft&&!['library','select','createOptions','balance','openLoc','review'].includes(m.type))throw new Error('Apply or discard the current draft first.');
      if(['localization','create','delete','icon','equipment','modifier','pickEquipment','pickModifier','modifier_batch','move','raw','values','dependencies','header'].includes(m.type)){editing=true;ownsEdit=true;}
      if(m.type==='review'){
        if(!['pending','approved','rejected'].includes(m.status)||typeof m.notes!=='string'||typeof m.trait!=='string')throw new Error('Invalid review');
        const info=await engine.call('inspect',{text,organization});if(!info.traits.some(t=>t.id===m.trait))throw new Error('Unknown trait');
        if(doc.version!==version||org!==organization)throw new Error('Document changed; retry review');
        reviews={...reviews,[org]:{...(reviews[org]||{}),[m.trait]:{status:m.status,notes:m.notes.slice(0,10000)}}};await context.workspaceState.update(reviewKey,reviews);send({type:'reviewSaved',reviews:reviews[org]});return;
      }
      if(m.type==='library'){const fields={text:draft?.text||text,organization,trait:String(m.trait)};const data=await engine.call('library',{...fields,kind:m.kind,query:String(m.query||'').slice(0,200),all:!!m.all,available:!!m.available,category:m.category,offset:Number(m.offset)||0,block:m.block});if(doc.version===version&&org===organization)send({type:'library',data,request:m.request});return;}
      if(['createOptions','library','modifier_batch','localization','openLoc','create','delete','icon','equipment','modifier','pickEquipment','pickModifier'].includes(m.type)){
        const fields={text:draft?.batch?draft.text:text,organization,trait:String(m.trait)},info=await engine.call('inspect',fields),t=info.traits.find(t=>t.id===m.trait);
        if(m.type==='createOptions'){
          const options=(await engine.call('loc_files')).filter(rel=>/^(localisation|localization)\//i.test(rel)&&fs.existsSync(path.resolve(session.root,rel)));
          const parent=t?.loc_sources?.length===1?t.loc_sources[0]:'';
          const counts=new Map();for(const tr of info.traits)if(tr.loc_sources?.length===1)counts.set(tr.loc_sources[0],(counts.get(tr.loc_sources[0])||0)+1);
          const best=[...counts].sort((a,b)=>b[1]-a[1]);const inferred=best.length&&(best.length===1||best[0][1]>best[1][1])?best[0][0]:'';
          const preferred=[parent,locPrefs[organization],inferred].find(x=>options.includes(x))||'';
          if(doc.version===version&&org===organization)send({type:'createOptions',options,preferred,request:m.request});return;
        }
        if(m.type==='openLoc'){headingNavigation=null;if(!t||t.loc_sources.length!==1)throw new Error('No unique localization source');const d=await locDocument(t.loc_sources[0]);const row=resolveKey(indexLines(d.getText()),t.name);if(!row)throw new Error('Localization key missing; rescan first');const range=new vscode.Range(d.positionAt(row.start),d.positionAt(row.end));const editor=await openCode(d,range);if(editor){editor.setDecorations?.(locHighlight,localizationRanges(d,t));decoratedLocEditors.add(editor);editor.revealRange?.(range,vscode.TextEditorRevealType.InCenterIfOutsideViewport);}return;}
        if(m.type==='localization'){
          if(!t?.editable||t.initial)throw new Error('Select local non-initial trait');const entries={},existing={};if(typeof m.name!=='string'||!m.name.trim()||typeof m.description!=='string')throw new Error('Enter a name and description');if(m.name!==t.display_name||!t.localized)entries[t.name]=m.name;existing[t.name]=t.loc_sources;existing[t.name+'_desc']=t.desc_sources;
          if(!Object.keys(entries).length)return;
          const plans=await locPlans(entries,existing,t.loc_sources.length===1?t.loc_sources[0]:'',[t.name,t.name+'_desc']);if(!plans)return;
          if(info.traits.filter(tr=>tr.name===t.name).length>1&&await vscode.window.showWarningMessage('This localization key is shared by multiple traits. Update every reference?','Apply','Cancel')!=='Apply')return;
          await applyPlans(plans,unchanged);return;
        }
        if(m.type==='pickEquipment'){
          if(!t?.editable||t.initial)throw new Error('Select local non-initial trait');let all=[],offset=0;do{const page=await engine.call('library',{...fields,kind:'equipment',offset});all.push(...page.rows);offset+=page.limit;if(offset>=page.total)break;}while(offset<10000);
          const ids=new Set(t.scope);const options=all.map(r=>({label:r.id,description:r.source,picked:ids.has(r.id)}));for(const id of ids)if(!all.some(r=>r.id===id))options.push({label:id,description:'Unverified existing scope',picked:true});const chosen=await vscode.window.showQuickPick(options,{canPickMany:true,placeHolder:'Limit trait equipment (empty = all organization equipment)'});if(!chosen)return;m={...m,type:'equipment',ids:chosen.map(c=>c.label)};
        }
        if(m.type==='pickModifier'){
          if(!t?.editable||t.initial)throw new Error('Select local non-initial trait');const block=await vscode.window.showQuickPick(['equipment_bonus','production_bonus','organization_modifier'],{placeHolder:'Modifier block'});if(!block)return;let all=[],offset=0;do{const page=await engine.call('library',{...fields,kind:'modifier',block,offset});all.push(...page.rows);offset+=page.limit;if(offset>=page.total)break;}while(offset<10000);const choice=await vscode.window.showQuickPick(all.filter(r=>!Object.hasOwn(t.bonuses[block]||{},r.id)).map(r=>({label:r.id,description:r.source})),{placeHolder:'Select an observed MD modifier (manual library, not suggestions)'});if(!choice)return;const value=await vscode.window.showInputBox({prompt:'Modifier value',value:'0.00',validateInput:v=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)?null:'Enter a number'});if(value===undefined)return;m={...m,type:'modifier',block,key:choice.label,value,action:'add'};
        }
        if(m.type==='create'&&(!m.name?.trim()||typeof m.description!=='string'))throw new Error('Enter a valid trait name');
        if(m.type==='delete'||m.type==='create'){
          if(m.type==='delete'&&(!t?.editable||t.initial))throw new Error('Select local non-initial trait');
          const token=m.type==='delete'?t.id:m.token;if(typeof token!=='string'||!/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(token))throw new Error('Invalid token');
          const escaped=token.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
          const pattern=m.type==='delete'?new RegExp('(^|[^A-Za-z0-9_.:-])'+escaped+'(?=$|[^A-Za-z0-9_.:-])'):new RegExp('\\btoken\\s*=\\s*"?'+escaped+'(?=$|[^A-Za-z0-9_.:-])');
          const files=await vscode.workspace.findFiles(new vscode.RelativePattern(vscode.Uri.file(session.root),'**/military_industrial_organization/organizations/*.txt'),'**/.git/**');
          const docs=new Map((vscode.workspace.textDocuments||[]).map(d=>[d.uri.toString(),d]));docs.set(doc.uri.toString(),doc);
          for(const uri of files){let raw=docs.get(uri.toString())?.getText()??await fs.promises.readFile(uri.fsPath,'utf8');if(uri.toString()===doc.uri.toString()&&m.type==='delete'){const range=sourceRange(t.id);if(!range)throw new Error('Trait range missing');raw=raw.slice(0,doc.offsetAt(range.start))+raw.slice(doc.offsetAt(range.end));}if(pattern.test(raw))throw new Error((m.type==='delete'?'Possible reference':'Token already used')+' in '+path.basename(uri.fsPath));}
        }
        const op=m.type;const r=await engine.call(op,{...fields,token:m.token,x:m.x,y:m.y,mode:m.mode,icon:m.icon,ids:m.ids,block:m.block,key:m.key,action:m.action,value:m.value,items:m.items,inherit_icon:!!m.inheritIcon,inherit_equipment:!!m.inheritEquipment,inherit_on_complete:!!m.inheritOnComplete,inherit_ai:!!m.inheritAI,inherit_modifiers:!!m.inheritModifiers});
        if(op==='create'&&m.draft){if(!unchanged())throw new Error('Source changed; retry');if(!m.locFile||!(await engine.call('loc_files')).includes(m.locFile))throw new Error('Select an existing English localization file');const create={trait:m.trait,token:m.token,x:m.x,y:m.y,mode:m.mode,inherit_icon:!!m.inheritIcon,inherit_equipment:!!m.inheritEquipment,inherit_on_complete:!!m.inheritOnComplete,inherit_ai:!!m.inheritAI,inherit_modifiers:!!m.inheritModifiers};await persistDraft({org,base:digest(text),text:r.text,token:r.selected,name:m.name.trim(),description:'',locFile:m.locFile,rememberLoc:!!m.rememberLoc,create,warnings:r.warnings||[]});return;}
        let plans=[];if(op==='create'){const entries={[r.selected]:m.name};plans=await locPlans(entries,{},typeof m.locFile==='string'?m.locFile:(t?.loc_sources?.length===1?t.loc_sources[0]:locPrefs[organization]||''),info.traits.filter(tr=>tr.editable).flatMap(tr=>[tr.name,tr.name+'_desc']));if(!plans)return;}
        if(!unchanged())throw new Error('Document changed; retry');
        if(await previewApply([{d:doc,version,old:text,next:r.text},...plans],op==='delete'?'Delete trait? Localization is retained.':'Apply '+op+' change?',unchanged)){if(op==='create'&&m.rememberLoc&&plans.length){locPrefs={...locPrefs,[organization]:relativeLoc(plans[0].d)};await context.workspaceState.update(locPrefKey,locPrefs);}selectedId=r.selected;followRequest=r.selected?{org,id:r.selected}:null;}return;
      }
      if(['move','raw','values','dependencies','header'].includes(m.type)){
        const fields={text,organization,trait:String(m.trait)};let op='patch';
        if(m.type==='dependencies'){op='dependencies';fields.dependencies=m.dependencies;}else if(m.type==='header'){op='header';fields.action=m.action;fields.index=m.index;fields.key=m.key;fields.x=m.x;}else if(m.type==='move'){if(!Number.isSafeInteger(m.x)||!Number.isSafeInteger(m.y))throw new Error('Invalid coordinates');fields.x=m.x;fields.y=m.y;}else if(m.type==='values'){if(!Array.isArray(m.values)||m.values.length>200)throw new Error('Invalid modifier edit');fields.values=m.values;}else{if(typeof m.raw!=='string'||!m.raw.trim())throw new Error('Empty trait edit');fields.raw=m.raw;}
        const r=await engine.call(op,fields);
        if(dead||!unchanged())throw new Error('Document changed; edit rejected');
        await applyPlans([{d:doc,version,old:text,next:r.text}],unchanged);
      }else if(m.type==='balance'){
        const r=await engine.call(m.type,{text:draft?.batch?draft.text:text,organization,trait:m.trait,selected:Array.isArray(m.selected)?m.selected:[]});if(doc.version===version&&org===organization)send({type:'details',data:r,request:m.request});
      }
    }catch(e){if(['batchStage','batchApply','draftEdit','draftApply'].includes(m.type))draftError=e.message;send({type:'error',message:e.message});if(!ownsEdit)await refresh();}finally{if(ownsEdit){editing=false;clearTimeout(timer);await refresh();}}});
    panel.onDidDispose(()=>{dead=true;locHighlight.dispose();decoratedLocEditors.clear();if(pendingReview){pendingReview.resolve('Cancel');pendingReview=null;}clearTimeout(timer);listeners.delete(dirtyListener);change.dispose();messages.dispose();cursor.dispose();visibleEditors.dispose();panelState.dispose();for(const e of vscode.window.visibleTextEditors.filter(sameDoc))e.setDecorations(highlight,[]);});
  }};
  context.subscriptions.push(vscode.window.registerCustomEditorProvider('mdMioStudio.tree',provider,{supportsMultipleEditorsPerDocument:false,webviewOptions:{retainContextWhenHidden:true}}),vscode.commands.registerCommand('mdMioStudio.openSide',openSide),vscode.commands.registerCommand('mdMioStudio.open',async()=>{const doc=vscode.window.activeTextEditor?.document;if(doc)await vscode.commands.executeCommand('vscode.openWith',doc.uri,'mdMioStudio.tree');else vscode.window.showInformationMessage('Open an MD organization TXT file first.');}));
}
module.exports={activate};
