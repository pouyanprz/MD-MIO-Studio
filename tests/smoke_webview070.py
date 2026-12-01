import sys,re,pathlib,tempfile,json,os
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1];sys.path.insert(0,str(root/'engine'))
from core import Catalogue
from bridge import run
cat=Catalogue();cat.scan(os.environ['MD_TEST_SOURCE'])
block,mod=next(iter(cat.mods)).split(':',1)
text=f'ORG = {{ allowed = {{ always = yes }} trait = {{ token = A name = A position = {{ x = 0 y = 0 }} {block} = {{ {mod} = 0.05 }} }} trait = {{ token = B name = B position = {{ x = 1 y = 1 }} }} trait = {{ token = C name = C position = {{ x = 2 y = 1 }} all_parents = {{ A }} }} }}';org='ORG';info=run({'op':'inspect','text':text,'organization':org},cat)
html=re.search(r'web.html=`(.*?)`;\n', (root/'extension.js').read_text(),re.S)[1];html=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]+>','',html);html=re.sub(r'\$\{web.asWebviewUri\(vscode.Uri.joinPath\(media,\'([^\']+)\'\)\)\}',lambda m:(root/'media'/m[1]).as_uri(),html);html=html.replace('nonce="${nonce}"','');html=html.replace('<body>','<body><script>window.sent=[];window.acquireVsCodeApi=()=>({postMessage:m=>window.sent.push(m)});</script>');html=html.replace('</head>','<style>:root{--vscode-editor-background:#1e1e1e;--vscode-sideBar-background:#252526;--vscode-editor-foreground:#ddd;--vscode-descriptionForeground:#aaa;--vscode-editorWidget-background:#292e34;--vscode-input-background:#333;--vscode-input-foreground:#eee;--vscode-button-secondaryBackground:#363d45;--vscode-font-family:Arial}</style></head>');
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1200,'height':900});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(re.sub(r'<link rel="stylesheet"[^>]+>',lambda _: '<style>'+ (root/'media/style.css').read_text()+'</style>',re.sub(r'<script\s+src="[^"]+"></script>',lambda _: '<script>'+ (root/'media/tree.js').read_text()+'</script>',html)))
 def dispatch(data):page.evaluate('(data)=>window.dispatchEvent(new MessageEvent("message",{data}))',data)
 def last():return page.evaluate('sent.at(-1)')
 def staged_state(next_text,selected,created=0):
  next_info=run({'op':'inspect','text':next_text,'organization':org},cat)
  originals={t['id']:t for t in info['traits']}
  for t in next_info['traits']:
   old=originals.get(t['id']);t['draft']=not old or old['raw']!=t['raw'];t['newDraft']=not old
  dispatch({'type':'draftState','batch':True,'info':next_info,'token':selected,'stale':False,'warnings':[],'errors':[],'files':['test.txt'],'summary':{'changed':sum(t['draft'] for t in next_info['traits']),'created':created,'deleted':0},'name':'Unsaved Changes'})
  return next_info
 dispatch({'type':'state','org':org,'ids':[org],'info':info,'version':1,'reviews':{}})
 assert page.locator('.node').count()==3;assert page.locator('.xLimitLine').count()==1;assert page.locator('.xLimitLine').get_attribute('d').startswith('M1957 ');assert page.locator('.yLimitLine').count()==1
 assert page.locator('#guideY').input_value()=='1'
 page.locator('#guideX').fill('3');page.locator('#guideX').press('Tab');assert last()['type']=='guides' and last()['x']==3
 page.locator('#guideY').fill('2');page.locator('#guideY').press('Tab');assert last()['type']=='guides' and last()['y']==2
 assert page.locator('.xLimitLine').get_attribute('d').startswith('M721 ');assert ' 340 H' in page.locator('.yLimitLine').get_attribute('d')
 page.locator('#toggleGuideX').click();assert page.locator('.xLimitLine').count()==0 and page.locator('.yLimitLine').count()==1;assert last()['showX'] is False and last()['showY'] is True
 page.locator('#toggleGuideY').click();assert page.locator('.guideLine').count()==0 and page.locator('.guideHit').count()==0;assert page.locator('#guideX').is_disabled() and page.locator('#guideY').is_disabled();assert last()['showX'] is False and last()['showY'] is False
 assert page.locator('.gridline').count()>0
 page.locator('#grid').click();assert page.locator('.gridline').count()==0 and page.locator('.guideLine').count()==0
 page.locator('#toggleGuideX').click();assert page.locator('.xLimitLine').count()==1 and page.locator('.yLimitLine').count()==0;assert page.locator('#guideX').input_value()=='3';assert page.locator('.gridline').count()==0
 page.locator('#toggleGuideY').click();assert page.locator('#guideY').input_value()=='2';page.locator('#grid').click()
 page.locator('#plus').click();page.locator('#plus').click()
 def cam():
  x,y,w,h=map(float,page.locator('#tree').get_attribute('viewBox').split())
  return ((x+w/2,y+h/2),w/h,page.locator('#zoomlevel').text_content())
 before=cam()
 page.locator('#cardMode').select_option('detailed');assert page.locator('.cardModifier').count()==1
 after=cam();assert after[2]==before[2];assert abs(after[0][0]/300-before[0][0]/206)<1e-8;assert abs(after[0][1]/250-before[0][1]/136)<1e-8;assert abs(after[1]-before[1])<1e-8
 page.locator('#cardMode').select_option('hover');assert mod.replace('_',' ') in page.locator('[data-id=A] title').text_content()
 returned=cam();assert returned[2]==before[2];assert all(abs(a-b)<1e-8 for a,b in zip(returned[0],before[0]))
 page.locator('#cardMode').select_option('compact');page.locator('#connect').click()
 a=page.locator('[data-id=A] .nodebody').bounding_box(); b=page.locator('[data-id=B] .nodebody').bounding_box();page.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2);page.mouse.down();page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2,steps=8);page.mouse.up();assert page.locator('#connectionMenu').is_visible(),errors
 page.locator('#connectionMenu button').filter(has_text='All parents').click()
 assert last()['type']=='batchStage' and last()['action']=='dependencies' and last()['trait']=='B' and last()['dependencies']['all_parents']==['A'],last()
 req=last();new=run({'op':'dependencies','text':text,'organization':org,'trait':'B','dependencies':req['dependencies']},cat);text=new['text'];staged_state(text,'B');page.locator('#connect').click();page.locator('[data-id=B]').click();page.locator('[data-tab=modifiers]').click();page.locator('#addModifier').click();req=last();assert req['kind']=='modifier';lib=run({'op':'library','text':text,'organization':org,'kind':'modifier','block':req['block']},cat);dispatch({'type':'library','request':req['request'],'data':lib});page.locator('#modResults .modResult button').first.click();page.locator('#modQueue input').first.fill('0.07');page.locator('#modApply').click();assert last()['type']=='batchStage' and last()['action']=='modifier_batch' and last()['items'][0]['value']=='0.07'
 req=last();new=run({'op':'modifier_batch','text':text,'organization':org,'trait':'B','items':req['items']},cat);text=new['text'];staged_state(text,'B');page.locator('[data-tab=general]').click();page.locator('#childTrait').click();req=last();assert req['type']=='createOptions';dispatch({'type':'createOptions','request':req['request'],'options':['localisation/english/test.yml'],'preferred':'localisation/english/test.yml'});page.locator('#createName').fill('Test child');assert page.locator('#inheritOnComplete').is_checked();assert page.locator('#inheritAI').is_checked();assert page.locator('#inheritEquipment').is_checked();assert not page.locator('#inheritModifiers').is_checked();assert page.locator('#createLoc').input_value()=='localisation/english/test.yml';page.locator('#confirmCreate').click();assert last()['type']=='batchStage' and last()['action']=='create' and last()['locFile']=='localisation/english/test.yml' and last()['inheritOnComplete'] and last()['inheritAI'] and not last()['inheritModifiers'],last()
 req=last();staged=run({'op':'create','text':text,'organization':org,'trait':req['trait'],'mode':req['mode'],'token':req['token'],'x':req['x'],'y':req['y']},cat);draft_info=run({'op':'inspect','text':staged['text'],'organization':org},cat);draft_trait=next(t for t in draft_info['traits'] if t['id']==req['token']);draft_trait.update({'draft':True,'newDraft':True,'localized':True,'display_name':req['name']});dispatch({'type':'draftState','batch':True,'info':draft_info,'token':req['token'],'stale':False,'warnings':[],'errors':[],'files':['test.txt','test.yml'],'summary':{'changed':1,'created':1,'deleted':0},'name':req['name']});assert page.locator('.draftNode').count()==1;assert page.locator('#draftBar').is_visible();page.locator('#draftDiscard').click();assert last()['type']=='draftDiscard' and last()['confirm'] is True;dispatch({'type':'draftClosed'});dispatch({'type':'state','org':org,'ids':[org],'info':info,'version':1,'reviews':{},'selected':'B'});
 page.locator('#changeIcon').click();req=last();assert req['available'] is True;dispatch({'type':'library','request':req['request'],'data':{'rows':[{'id':'GFX_missing','source':'test','preview':{'status':'texture unavailable'}}],'total':1,'offset':0,'limit':36}});assert page.locator('.iconTile').count()==0;page.locator('#closeIcons').click();assert not errors,errors
 page.locator('#cardMode').select_option('detailed');browser.close();print('PASS: detailed and hover cards, connection drag, inline modifier batch, preselected localization, unavailable icon filter; no webview runtime errors')
