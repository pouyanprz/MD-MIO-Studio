"""Synthetic Chromium smoke: the real webview script, no full MD checkout required."""
import pathlib, sys, re, os
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'engine'))
from core import Catalogue
from bridge import run
cat=Catalogue()
org='ORG'
source='''ORG = {
 allowed = { always = yes }
 trait = { token = A name = A position = { x = 0 y = 0 } }
 trait = { token = B name = B position = { x = 1 y = 0 } all_parents = { A } }
 trait = { token = C name = C position = { x = 4 y = 3 } }
}'''
info=run({'op':'inspect','text':source,'organization':org},cat)
markup=re.search(r'web.html=\x60(.*?)\x60;\n',(root/'extension.js').read_text(),re.S)[1]
markup=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]+>','',markup)
markup=re.sub(r'\$\{web.asWebviewUri\(vscode.Uri.joinPath\(media,\'([^\']+)\'\)\)\}',lambda m:(root/'media'/m[1]).as_uri(),markup)
markup=markup.replace('<body>','<body><script>window.sent=[];window.acquireVsCodeApi=()=>({postMessage:m=>window.sent.push(m)});</script>')
markup=re.sub(r'<link rel="stylesheet"[^>]+>',lambda _:'<style>'+ (root/'media/style.css').read_text()+''' :root{--vscode-editor-background:#1e1e1e;--vscode-sideBar-background:#252526;--vscode-editor-foreground:#ddd;--vscode-descriptionForeground:#aaa;--vscode-editorWidget-background:#292e34;--vscode-input-background:#333;--vscode-input-foreground:#eee;--vscode-button-secondaryBackground:#363d45;--vscode-font-family:Arial;--vscode-editor-font-family:monospace}</style>''',markup)
markup=re.sub(r'<script(?:\s+nonce="[^"]*")?\s+src="[^"]+"></script>',lambda _:'<script>'+ (root/'media/tree.js').read_text()+'</script>',markup)
with sync_playwright() as pw:
 kw={'args':['--no-sandbox','--disable-dev-shm-usage']}
 if os.environ.get('CHROMIUM_PATH'):kw['executable_path']=os.environ['CHROMIUM_PATH']
 browser=pw.chromium.launch(**kw);page=browser.new_page(viewport={'width':1500,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(markup)
 def dispatch(m):page.evaluate('(data)=>window.dispatchEvent(new MessageEvent("message",{data}))',m)
 def last(kind=None):
  return page.evaluate('(kind)=>kind?sent.filter(m=>m.type===kind).at(-1):sent.at(-1)',kind)
 def state(inf=info,selected=None):dispatch({'type':'state','org':org,'ids':[org],'info':inf,'version':1,'reviews':{},'selected':selected})
 def node(i):return page.locator('[data-id="'+i+'"] .nodebody')
 def point(x,y):
  return page.evaluate('([x,y])=>{const p=new DOMPoint(x*sx,y*sy).matrixTransform(svg.getScreenCTM());return [p.x,p.y]}',[x,y])
 def click_point(x,y):page.mouse.click(*point(x,y))
 state()
 assert page.locator('.node').count()==3,errors
 node('A').click();node('B').click(modifiers=['Control']);assert page.locator('.groupSelected').count()==2,errors
 assert page.locator('#groupToolbar').is_visible()
 page.keyboard.press('ArrowDown');req=last('batchStage');assert req['action']=='groupMove' and len(req['moves'])==2 and all(m['y']==1 for m in req['moves']),req
 state(info,'B')
 page.locator('#tree').focus();page.keyboard.press('Control+c');req=last('copyGroup');assert set(req['ids'])=={'A','B'},req
 clip={'org':org,'items':[{'id':'A','name':'A','description':'','x':0,'y':0,'parents':[]},{'id':'B','name':'B','description':'','x':1,'y':0,'parents':['A']}]}
 dispatch({'type':'groupCopied','clip':clip,'request':req['request']});assert page.locator('.copiedNode').count()==2
 page.wait_for_timeout(120)
 page.keyboard.press('Control+v');page.mouse.move(*point(0,0));assert page.locator('#ghostPlacement').get_attribute('class')=='ghostInvalid'
 page.mouse.move(*point(1,1));assert page.locator('#ghostPlacement').get_attribute('class')=='ghostValid';assert page.locator('#ghostPlacement .ghostBody').count()==2;assert page.locator('#ghostPlacement .ghostEdge').count()==1
 page.keyboard.press('Escape');assert page.locator('#ghostPlacement').count()==0
 page.keyboard.press('Control+v');click_point(1,1);req=last('batchStage');assert req['action']=='groupPaste' and req['dx']==1 and req['dy']==1,req
 state(info,'A')
 # Contextual selection does not resize or pan the canvas.
 camera_before=page.locator('#tree').get_attribute('viewBox')
 node('A').click(button='right');page.get_by_role('button',name='Select descendants',exact=True).click();assert page.locator('.groupSelected').count()==2
 assert page.locator('#tree').get_attribute('viewBox')==camera_before
 page.locator('#alignH').hover();assert page.locator('#alignmentPreview').count()==1
 page.locator('#tree').focus();page.keyboard.press('Escape');assert page.locator('#alignmentPreview').count()==0
 node('B').click(button='right');page.get_by_role('button',name='Select prerequisites',exact=True).click();assert page.locator('.groupSelected').count()==2
 page.locator('#tree').focus();page.keyboard.press('Control+d');req=last('copyGroup');assert set(req['ids'])=={'A','B'}
 dispatch({'type':'groupCopied','clip':clip,'request':req['request']});req=last('batchStage');assert req['action']=='groupPaste' and req['dx']==0 and req['dy']==1,req
 state(info,'A')
 node('A').click(button='right');page.get_by_role('button',name='Select connected branch',exact=True).click();assert page.locator('.groupSelected').count()==2
 a=point(0,0);b=point(1,1);page.keyboard.down('Alt');page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=6)
 assert page.locator('#ghostPlacement').get_attribute('class')=='ghostValid'
 page.mouse.up();page.keyboard.up('Alt');req=last('copyGroup');assert set(req['ids'])=={'A','B'},req
 dispatch({'type':'groupCopied','clip':clip,'request':req['request']});req=last('batchStage');assert req['action']=='groupPaste' and req['dx']==1 and req['dy']==1,req
 state(info,'A');page.locator('[data-tab=advanced]').click();assert page.locator('#rawInlineHost #rawEditorText').is_visible();page.locator('#openRawEditor').click();assert page.locator('#rawEditorOverlay').is_visible()
 req=last('rawValidate');dispatch({'type':'rawValidate','request':req['request'],'valid':True,'warnings':[]});assert page.locator('#rawUpdateDraft').is_disabled()
 assert page.locator('#rawPaint .raw-key').count()>0;assert page.locator('#rawLineNumbers').inner_text().strip()=='1'
 ed=page.locator('#rawEditorText');ed.fill('trait = {\n token = A\n name = A\n position = { x = 0 y = 0 }\n}');ed.press('Home');ed.press('Tab');assert '\t' in ed.input_value()
 page.locator('#rawFormat').click();assert '\n\ttoken = A' in ed.input_value();formatted=ed.input_value();page.locator('#rawEditorClose').click();assert page.locator('#rawInlineHost #rawEditorText').input_value()==formatted;page.locator('#rawUndo').click();assert ed.input_value()!=formatted;page.locator('#openRawEditor').click();page.locator('#rawRedo').click();assert ed.input_value()==formatted
 ed.press('Control+f');assert page.locator('#rawFindBar').is_visible();page.locator('#rawFindText').fill('x = 0');page.locator('#rawReplaceText').fill('x = 2');page.locator('#rawReplaceAll').click();assert 'x = 2' in ed.input_value();ed.press('Control+z');assert 'x = 0' in ed.input_value();ed.press('Control+y');assert 'x = 2' in ed.input_value()
 page.wait_for_timeout(450);req=last('rawValidate');assert 'x = 2' in req['raw'];dispatch({'type':'rawValidate','request':req['request'],'valid':True,'warnings':[]})
 page.locator('#rawUpdateDraft').click();req=last('batchStage');assert req['action']=='raw' and 'x = 2' in req['raw'],req
 new=run({'op':'raw_edit','text':source,'organization':org,'trait':'A','raw':req['raw']},cat);draft_info=run({'op':'inspect','text':new['text'],'organization':org},cat)
 dispatch({'type':'draftState','batch':True,'info':draft_info,'token':'A','stale':False,'errors':[],'warnings':[],'files':['test.txt'],'summary':{'changed':1,'created':0,'deleted':0},'canUndo':True,'canRedo':False,'hasChanges':True})
 assert page.locator('#rawEditorOverlay').is_visible();page.locator('#rawEditorClose').click();assert page.locator('#rawEditorOverlay').is_hidden();assert page.locator('#rawInlineHost #sharedRawEditor').count()==1;assert page.locator('#draftUndo').is_enabled();page.locator('#tree').focus();page.keyboard.press('Escape');assert page.locator('#draftBar').is_visible();assert not any(m['type']=='draftDiscard' for m in page.evaluate('sent'));assert not errors,errors
 browser.close();print('PASS: real webview selection, alignment preview, Ctrl+D, Alt+drag, ghost clipboard, shared inline/expanded raw history, keyboard undo/redo and safe Escape')
