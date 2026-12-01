// Integration simulation with real Python bridge, mocked VS Code host APIs.
const assert=require('node:assert/strict'),path=require('node:path'),Module=require('node:module');
const child=require('node:child_process'),originalSpawn=child.spawn;const calls=[];
child.spawn=(...args)=>{const p=originalSpawn(...args),w=p.stdin.write.bind(p.stdin);p.stdin.write=(data,...rest)=>{try{calls.push(JSON.parse(data));}catch{}return w(data,...rest);};return p;};
function event(){const f=new Set();return {on(fn){f.add(fn);return {dispose(){f.delete(fn);}};},fire(x){return Promise.all([...f].map(fn=>fn(x)));}};}
class Uri {constructor(fsPath){this.fsPath=fsPath;this.scheme='file';}toString(){return this.fsPath;}static joinPath(u,...p){return new Uri(path.join(u.fsPath,...p));}}
class Range {constructor(start,end){this.start=start;this.end=end;}}
const changes=event(),cursor=event(),visible=event(),fs=event(),commands=new Map(),output=[];let provider,options;
const root=process.env.MD_TEST_SOURCE;assert(root,'MD_TEST_SOURCE required');
const vscode={Uri,Range,ThemeColor:class{},OverviewRulerLane:{Center:2},TextEditorRevealType:{InCenterIfOutsideViewport:2},ViewColumn:{Beside:-2},workspace:{isTrusted:true,getConfiguration:()=>({get:(k,d)=>d}),getWorkspaceFolder:()=>({uri:new Uri(root)}),createFileSystemWatcher:()=>({dispose(){},onDidChange:fs.on,onDidCreate:fs.on,onDidDelete:fs.on}),onDidChangeTextDocument:changes.on},window:{visibleTextEditors:[],createTextEditorDecorationType:()=>({dispose(){}}),registerCustomEditorProvider:(id,p,o)=>{provider=p;options=o;return {dispose(){}};},onDidChangeTextEditorSelection:cursor.on,onDidChangeVisibleTextEditors:visible.on,showInformationMessage:m=>output.push(m),showTextDocument:async()=>vscode.window.visibleTextEditors[0]},commands:{registerCommand:(id,fn)=>{commands.set(id,fn);return {dispose(){}};},executeCommand:async(...a)=>output.push(a)}};
const load=Module._load;Module._load=function(name,...args){return name==='vscode'?vscode:load.call(this,name,...args);};
const ctx={extensionPath:path.resolve(__dirname,'..'),extensionUri:new Uri(path.resolve(__dirname,'..')),subscriptions:[],workspaceState:{get:(k,d)=>d,update:async()=>{}}};
function document(name){let text='# 😀\nORG_A = { allowed = { always = yes } trait = { token = TRAIT_A position = { x = 1 y = 2 } } trait = { token = TRAIT_B position = { x = 2 y = 2 } } }\nORG_B = { allowed = { always = yes } trait = { token = TRAIT_C position = { x = 1 y = 2 } } }';return {uri:new Uri(path.join(root,'common/military_industrial_organization/organizations',name)),version:1,getText:()=>text,positionAt:n=>n,offsetAt:n=>n,insert(prefix){text=prefix+text;this.version++;}};}
function panel(){const msgs=event(),state=event(),dispose=event(),sent=[];return {visible:true,webview:{cspSource:'mock',asWebviewUri:u=>u.toString(),postMessage:m=>sent.push(m),onDidReceiveMessage:msgs.on},onDidDispose:dispose.on,onDidChangeViewState:state.on,msgs,state,dispose,sent};}
function editor(doc){return {document:doc,viewColumn:1,selection:{active:0},setDecorations:(h,r)=>{thisRange=r;},revealRange:(r)=>{revealed=r;}};}
let thisRange,revealed;const sleep=t=>new Promise(r=>setTimeout(r,t));
(async()=>{try{
 require('../extension').activate(ctx);assert.equal(options.webviewOptions.retainContextWhenHidden,true);
 const doc=document('a.txt'),p=panel();const ed=editor(doc);vscode.window.visibleTextEditors=[ed];vscode.window.activeTextEditor=ed;
 await provider.resolveCustomTextEditor(doc,p);await p.msgs.fire({type:'ready'});assert.equal(p.sent.at(-1).type,'state');assert.equal(calls.filter(c=>c.op==='scan').length,1);
 const sel={type:'select',org:'ORG_A',trait:'TRAIT_A',version:doc.version};await p.msgs.fire(sel);assert.equal(revealed.start,doc.getText().indexOf('trait ='));assert.equal(thisRange.length,1);
 const last=doc.getText().indexOf('token = TRAIT_B');ed.selection.active=last;await cursor.fire({textEditor:ed});assert.equal(p.sent.at(-1).trait,'TRAIT_B');
 p.visible=false;await p.state.fire();p.visible=true;await p.state.fire();await p.msgs.fire({type:'ready'});assert.equal(calls.filter(c=>c.op==='scan').length,1);
 ed.selection.active=doc.getText().indexOf('token = TRAIT_C');await cursor.fire({textEditor:ed});await sleep(250);assert.equal(p.sent.at(-1).org,'ORG_B');assert.equal(p.sent.at(-1).selected,'TRAIT_C');
 doc.insert('# added line\n');await changes.fire({document:doc});await sleep(400);assert.equal(p.sent.at(-1).version,doc.version);await p.msgs.fire({type:'select',org:'ORG_B',trait:'TRAIT_C',version:doc.version});assert.equal(revealed.start,doc.getText().lastIndexOf('trait ='));
 const p2=panel();await provider.resolveCustomTextEditor(document('b.txt'),p2);await p2.msgs.fire({type:'ready'});assert.equal(calls.filter(c=>c.op==='scan').length,1);
 await fs.fire(doc.uri);assert.match(p.sent.at(-1).message,/Rescan/);await p.msgs.fire({type:'scan'});assert.equal(calls.filter(c=>c.op==='scan').length,2);
 await commands.get('mdMioStudio.openSide')();assert.equal(output.at(-1)[0],'vscode.openWith');assert.equal(output.at(-1)[3].viewColumn,-2);
 await p.dispose.fire();await p2.dispose.fire();console.log('PASS: shared scan, hidden tab retention, UTF-16 navigation, cursor following across MIOs, updated source ranges, stale catalogue notice, explicit rescan, side command.');
 }finally{for(const d of ctx.subscriptions.reverse())d.dispose();}})().catch(e=>{console.error(e);process.exitCode=1;});
