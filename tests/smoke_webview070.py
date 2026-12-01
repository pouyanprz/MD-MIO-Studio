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
 page.locator('#cardMode').select_option('detailed');assert page.locator('.cardModifier').count()==1
 page.locator('#cardMode').select_option('hover');assert mod.replace('_',' ') in page.locator('[data-id=A] title').text_content()
 page.locator('#cardMode').select_option('compact');page.locator('#connect').click()
 a=page.locator('[data-id=A] .nodebody').bounding_box(); b=page.locator('[data-id=B] .nodebody').bounding_box();page.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2);page.mouse.down();page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2,steps=8);page.mouse.up();assert page.locator('#connectionMenu').is_visible(),errors
 page.locator('#connectionMenu button').filter(has_text='All parents').click()
 assert last()['type']=='dependencies' and last()['trait']=='B' and last()['dependencies']['all_parents']==['A'],last()
 page.locator('#connect').click();page.locator('[data-id=B]').click();page.locator('[data-tab=modifiers]').click();page.locator('#addModifier').click();req=last();assert req['kind']=='modifier';lib=run({'op':'library','text':text,'organization':org,'kind':'modifier','block':req['block']},cat);dispatch({'type':'library','request':req['request'],'data':lib});page.locator('#modResults .modResult button').first.click();page.locator('#modQueue input').first.fill('0.07');page.locator('#modApply').click();assert last()['type']=='modifier_batch' and last()['items'][0]['value']=='0.07'
 page.locator('[data-tab=general]').click();page.locator('#childTrait').click();req=last();assert req['type']=='createOptions';dispatch({'type':'createOptions','request':req['request'],'options':['localisation/english/test.yml'],'preferred':'localisation/english/test.yml'});page.locator('#createName').fill('Test child');assert page.locator('#inheritOnComplete').is_checked();assert page.locator('#inheritAI').is_checked();assert page.locator('#inheritEquipment').is_checked();assert not page.locator('#inheritModifiers').is_checked();assert page.locator('#createLoc').input_value()=='localisation/english/test.yml';page.locator('#confirmCreate').click();assert last()['type']=='create' and last()['draft'] is True and last()['locFile']=='localisation/english/test.yml' and last()['inheritOnComplete'] and last()['inheritAI'] and not last()['inheritModifiers'],last()
 page.locator('#changeIcon').click();req=last();assert req['available'] is True;dispatch({'type':'library','request':req['request'],'data':{'rows':[{'id':'GFX_missing','source':'test','preview':{'status':'texture unavailable'}}],'total':1,'offset':0,'limit':36}});assert page.locator('.iconTile').count()==0;page.locator('#closeIcons').click();assert not errors,errors
 page.locator('#cardMode').select_option('detailed');browser.close();print('PASS: detailed and hover cards, connection drag, inline modifier batch, preselected localization, unavailable icon filter; no webview runtime errors')
