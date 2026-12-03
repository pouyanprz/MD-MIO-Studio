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
markup=re.sub(r'<script(?:\s+nonce="[^"]*")?\s+src="[^"]*/([^/"]+\.js)"></script>',lambda m:'<script>'+ (root/'media'/m[1]).read_text()+'</script>',markup)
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
 assert page.locator('.toolbarGroup').count()==4
 page.locator('#traitSearch').fill('');page.locator('#traitSearch').fill('B');assert page.locator('#traitSearchResults .searchResult').count()==1;page.locator('#traitSearch').press('Enter');assert page.locator('[data-id="B"].active').count()==1;page.locator('#highlightDeps').click();assert page.locator('[data-id="C"].dependencyDim').count()==1;page.locator('#highlightDeps').click();assert page.locator('.dependencyDim').count()==0
 state()
 heights=[page.locator('#'+k).bounding_box()['height'] for k in ['org','toggleInspector','side','scan']];assert max(heights)-min(heights)<=1,heights
 node('A').click();node('B').click(modifiers=['Control']);assert page.locator('.groupSelected').count()==2,errors
 assert page.locator('#groupToolbar').is_visible()
 page.keyboard.press('ArrowDown');req=last('batchStage');assert req['action']=='groupMove' and len(req['moves'])==2 and all(m['y']==1 for m in req['moves']),req
 state(info,'B')
 page.locator('#tree').focus();page.keyboard.press('Control+c');req=last('copyGroup');assert set(req['ids'])=={'A','B'},req
 clip={'org':org,'items':[{'id':'A','name':'A','description':'','x':0,'y':0,'parents':[]},{'id':'B','name':'B','description':'','x':1,'y':0,'parents':['A']}]}
 dispatch({'type':'groupCopied','clip':clip,'request':req['request']});assert page.locator('.copiedNode').count()==2
 page.wait_for_timeout(3200);assert page.locator('.copiedNode').count()==0;assert page.locator('#clipboardToolbar').is_hidden()
 page.keyboard.press('Control+v');page.mouse.move(*point(0,0));assert page.locator('#ghostPlacement').get_attribute('class')=='ghostInvalid'
 page.mouse.move(*point(1,0));assert page.locator('#ghostPlacement .ghostBlocked').count()==1;assert page.locator('#ghostPlacement .ghostFree').count()==1;assert 'Occupied by B' in page.locator('#dragHint').inner_text();assert '1 / 2 blocked' in page.locator('#dragHint').inner_text()
 page.mouse.move(*point(1,1));assert page.locator('#ghostPlacement').get_attribute('class')=='ghostValid';assert page.locator('#ghostPlacement .ghostBody').count()==2;assert page.locator('#ghostPlacement .ghostEdge').count()==1
 page.keyboard.press('Escape');assert page.locator('#ghostPlacement').count()==0;assert page.locator('.copiedNode').count()==0
 page.keyboard.press('Control+v');click_point(1,1);req=last('batchStage');assert req['action']=='groupPaste' and req['dx']==1 and req['dy']==1,req
 assert page.locator('.copiedNode').count()==0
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
 state(info,'A')
 # Direct connect uses a visible handle, not the card body. A+B connect to C as one action.
 node('A').click();node('B').click(modifiers=['Control']);assert page.locator('.groupSelected').count()==2
 assert page.locator('[data-id="A"] .connectionHandle').count()==4
 handle=page.locator('[data-id="A"] .connectionHandle[data-side="right"]');r=handle.bounding_box();page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);page.mouse.down();page.mouse.move(*point(4,3),steps=8)
 assert page.locator('#tempConnection').get_attribute('class')=='connectionValid';assert page.locator('#tempConnection path').count()==2
 start_x=page.evaluate('W/2');assert page.locator('#tempConnection path').first.get_attribute('d').startswith('M'+str(int(start_x))+' 0 L')
 page.mouse.up();req=last('connectionValidate');assert req['trait']=='C';assert set(req['options'][0]['dependencies']['all_parents'])=={'A','B'}
 dispatch({'type':'connectionValidate','request':req['request'],'results':{o['kind']:{'valid':True} for o in req['options']}});page.keyboard.press('1');req=last('batchStage');assert req['action']=='dependencies' and req['trait']=='C' and set(req['dependencies']['all_parents'])=={'A','B'}
 # N-of-M rendering remains available; graphical mutation is on hold.
 state(info,'C');page.locator('[data-tab=links]').click();assert page.get_by_role('button',name='+ N-of-M group (On Hold)',exact=True).is_disabled()
 adv=run({'op':'advanced_parent','text':source,'organization':org,'trait':'C','advanced':{'index':None,'tokens':['A','B'],'needed':2}},cat);adv_info=run({'op':'inspect','text':adv['text'],'organization':org},cat)
 state(adv_info,'C');assert page.locator('.edge.advancedParent').count()==2;assert page.locator('.advancedCount').text_content()=='2/2'
 page.locator('[data-tab=links]').click();assert page.locator('.advancedGroupRow').get_by_role('button',name='On Hold').is_disabled()
 state(info,'A');page.locator('[data-tab=general]').click()
 # Game Preview remains visible but inactive; no asset request, dialog or edit.
 camera_before=page.locator('#tree').get_attribute('viewBox');selected_before=page.locator('#tree .node.active').get_attribute('data-id');messages_before=page.evaluate("sent.length")
 preview=page.locator('#gamePreview');assert preview.is_visible() and preview.is_disabled()
 assert preview.inner_text()=='Game Preview (On Hold)'
 box=preview.bounding_box();page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2)
 assert page.locator('#gamePreviewDialog').is_hidden()
 # Even direct calls to the old handlers cannot activate the deferred feature.
 page.evaluate("document.getElementById('gamePreview').onclick(); document.getElementById('gamePreviewReload').onclick()")
 dispatch({'type':'gamePreviewAssets','request':1,'data':{}})
 assert page.locator('#gamePreviewDialog').is_hidden()
 assert page.evaluate("sent.length")==messages_before
 assert page.locator('#tree').get_attribute('viewBox')==camera_before
 assert page.locator('#tree .node.active').get_attribute('data-id')==selected_before
 any_source=source.replace('all_parents = { A }','any_parent = { A }');any_info=run({'op':'inspect','text':any_source,'organization':org},cat);state(any_info,'A');assert page.locator('.edge.any[data-from="A"][data-to="B"]').count()==1;assert page.locator('.edge.any').evaluate('(n)=>getComputedStyle(n).strokeDasharray')!='none';assert 'alternativeArrow' in page.locator('.edge.any').get_attribute('marker-end')
 state(info,'A')
 # Live edge route follows a single trait drag and returns to source state on cancel.
 page.locator('#tree').focus();page.keyboard.press('Escape');assert page.locator('.groupSelected').count()==0
 edge=page.locator('.edge[data-from="A"][data-to="B"]');before=edge.get_attribute('d');a=point(0,0);b=point(0,1);page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=6);assert edge.get_attribute('d')!=before
 page.keyboard.press('Escape');page.mouse.up();assert edge.get_attribute('d')==before
 # Diagnostics use the real structured bridge output and independent indicators.
 invalid_source='''ORG={allowed={always=yes}
 trait={token=A position={x=0 y=0} all_parents={MISSING}}
 trait={token=B position={x=1 y=0}}
 }'''
 invalid_info=run({'op':'inspect','text':invalid_source,'organization':org},cat)
 state(invalid_info,'B');page.locator('#diagnosticMarkers').check();assert page.locator('.node[data-id="A"] .diagnosticMarker.error').count()==1
 page.locator('#openDiagnostics').click();assert page.locator('#diagnosticDialog').is_visible();assert 'Dependency target missing: MISSING' in page.locator('#diagIssues').inner_text()
 page.locator('#diagSeverity').select_option('error');assert page.locator('#diagIssues .diagIssue.info').count()==0
 page.locator('#diagIssues .diagIssue').filter(has_text='Dependency target missing').get_by_role('button',name='Trait',exact=True).click()
 assert page.locator('#diagnosticDialog').is_hidden();assert page.locator('.node.active').get_attribute('data-id')=='A'
 page.locator('#openDiagnostics').click();page.locator('#diagScan').click();req=last('diagnosticAudit')
 audit_data=run({'op':'diagnostic_audit','source':'fixture.txt','text':invalid_source},cat)
 dispatch({'type':'diagnosticAudit','request':req['request'],'data':audit_data})
 page.locator('#diagOrganizations .diagOrg').filter(has_text='ORG').click();assert 'Dependency target missing' in page.locator('#diagIssues').inner_text()
 # The selected organization button is replaced during render; focus may be body.
 before_close=page.evaluate("sent.filter(m=>m.type==='batchStage').length")
 before_selection=page.locator('.node.active').get_attribute('data-id')
 page.keyboard.press('Escape');assert page.locator('#diagnosticDialog').is_hidden()
 assert page.locator('.node.active').get_attribute('data-id')==before_selection
 assert page.evaluate("sent.filter(m=>m.type==='batchStage').length")==before_close
 # Also close when an input has focus, and verify that Designer shortcuts do not fire.
 page.locator('#openDiagnostics').click();page.locator('#diagSearch').fill('missing')
 page.keyboard.press('Escape');assert page.locator('#diagnosticDialog').is_hidden()
 assert page.locator('.node.active').get_attribute('data-id')==before_selection
 page.locator('#openDiagnostics').click();page.locator('#diagSearch').fill('')
 page.locator('#diagClose').click();assert page.locator('#diagnosticDialog').is_hidden()
 page.locator('#diagnosticMarkers').uncheck();assert page.locator('.diagnosticMarker').count()==0
 state(info,'A')
 # Source-backed scope editor, visual indicators and compatible equipment filtering.
 cat._index_input('common/units/equipment/scope.txt',b'equipments={ frame={is_archetype=yes type=fighter interface_category=interface_category_air} model_1={archetype=frame} rotor={is_archetype=yes type=helicopter} ship={is_archetype=yes type=naval} }')
 cat._index_input('common/equipment_groups/scope.txt',b'aviation={equipment_type={frame rotor}}')
 from scope091 import finalize
 finalize(cat)
 # Fixture image is a local synthetic PNG, not game artwork.
 cat.icon_paths['GFX_frame']='gfx/interface/mio/fixture.png';cat.icons['GFX_frame']='fixture.gfx'
 cat.icon_cache['GFX_frame']={'status':'resolved','path':'gfx/interface/mio/fixture.png','data':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+V0AAAAASUVORK5CYII='}
 scoped_source='''ORG={allowed={always=yes} equipment_type={aviation}
 trait={token=A position={x=0 y=0} limit_to_equipment_type={frame}}
 trait={token=B position={x=1 y=0} limit_to_equipment_type={rotor}}
 trait={token=C position={x=4 y=3} all_parents={A}}
 }'''
 scoped_info=run({'op':'inspect','text':scoped_source,'organization':org},cat)
 state(scoped_info,'A');page.locator('[data-tab=general]').click();page.locator('#editOrgScope').click()
 req=last('scopeCatalogue');assert req
 dispatch({'type':'scopeCatalogue','request':req['request'],'data':run({'op':'scope_catalogue'},cat)})
 assert page.locator('#scopeDialog').is_visible()
 page.locator('#scopeExpandAll').click();assert page.locator('#scopeRows input[aria-label="ship"]').is_enabled()
 assert page.locator('#scopeRows input[aria-label="aviation"]').is_checked()
 assert page.locator('#scopeRows .scopeSection').count()>=3
 assert page.locator('#scopePrev').count()==0
 assert page.locator('#scope').count()==0
 assert page.locator('#organizationScope').evaluate('(n)=>getComputedStyle(n).overflowX')=='visible'
 assert page.locator('#organizationScope .scopeMioIcon').count()==1
 assert page.locator('#organizationScope .scopeMioIcon').get_attribute('aria-label')=='Aviation — aviation'
 assert page.locator('#organizationScope').inner_text() in ('','G','—')
 assert page.locator('#scopeTitle').inner_text()=='MIO Equipment Scope'
 assert page.locator('#scopeTargetType').inner_text()=='MIO'
 assert page.locator('#scopeStage').inner_text()=='Update MIO Scope'
 assert page.locator('#scopeParentMio').is_hidden()
 assert page.locator('#scopeInheritLabel').is_hidden()
 assert page.locator('#scopeCatalogueLabel').inner_text()=='Complete MD Equipment Catalogue'
 assert page.locator('#showScope').evaluate('(n)=>!!n.closest(".scopeBar")')
 assert page.locator('#scopeSearch').evaluate('(n)=>getComputedStyle(n).backgroundColor')=='rgb(51, 51, 51)'
 page.locator('#scopeCollapseAll').click();assert page.locator('#scopeRows details[open]').count()==0
 page.locator('#scopeSearch').fill('ship');assert page.locator('#scopeRows input[aria-label="ship"]').is_visible();page.locator('#scopeSearch').fill('');page.locator('#scopeExpandAll').click()
 page.locator('#scopeRows .scopeOption').filter(has_text='Aviation').get_by_role('button',name='Members').click()
 assert 'Frame' in page.locator('#scopeMembers').inner_text() and 'Rotor' in page.locator('#scopeMembers').inner_text()
 page.locator('#scopeRows input[aria-label="aviation"]').uncheck()
 page.locator('#scopeRows input[aria-label="ship"]').check()
 assert page.locator('#scopeStage').is_disabled() and 'Would invalidate' in page.locator('#scopeFeedback').inner_text()
 page.keyboard.press('Escape');assert page.locator('#scopeDialog').is_hidden()
 page.locator('#editEquipment').click();assert page.locator('#scopeDialog').is_visible()
 assert page.locator('#scopeTitle').inner_text()=='Trait Equipment Scope'
 assert page.locator('#scopeTargetType').inner_text()=='TRAIT'
 assert page.locator('#scopeSubtitle').inner_text()=='A'
 assert page.locator('#scopeParentMio').is_visible()
 assert page.locator('#scopeParentMio').inner_text()=='Parent MIO: ORG'
 assert page.locator('#scopeStage').inner_text()=='Update Trait Scope'
 assert page.locator('#scopeInheritLabel').is_visible()
 page.locator('#scopeExpandAll').click();assert page.locator('#scopeRows input[aria-label="frame"]').is_checked()
 assert page.locator('#scopeRows input[aria-label="ship"]').count()==0
 page.locator('#scopeCompatible').uncheck();page.locator('#scopeExpandAll').click();assert page.locator('#scopeRows input[aria-label="ship"]').is_disabled()
 page.locator('#scopeRows input[aria-label="frame"]').uncheck()
 page.locator('#scopeRows input[aria-label="model_1"]').check();assert page.locator('#scopeStage').is_enabled()
 page.locator('#scopeStage').click();req=last('batchStage');assert req['action']=='scopeEdit' and req['ids']==['model_1'] and req['targets']==['A']
 assert req['expectedScope']==['aviation'] and req['expectedTraits']=={'A':['frame']}
 state(scoped_info,'A')
 camera_before=page.locator('#tree').get_attribute('viewBox');page.locator('#showScope').check()
 assert page.locator('.scopeCardIcons').count()==3
 assert page.locator('.node[data-id="A"] .scopeCardIcons image').count()==1
 assert page.locator('#tree').get_attribute('viewBox')==camera_before
 page.locator('#scopeFilter').select_option('frame')
 assert page.locator('.node[data-id="B"].scopeDim').count()==1 and page.locator('.node[data-id="C"].scopeDim').count()==0
 page.locator('#scopeFilter').select_option('');page.locator('#showScope').uncheck();assert page.locator('.scopeCardIcons').count()==0
 page.locator('#editEquipment').click();page.locator('#scopeInherit').check();page.locator('#scopeStage').click();req=last('batchStage');assert req['ids']==[]
 # The icon strip remains present independently of Show Scope and opens the complete editor.
 state(scoped_info,'A');assert page.locator('#organizationScope .scopeMioIcon').count()==1
 page.locator('#organizationScope .scopeMioIcon').click();assert page.locator('#scopeFilter').input_value()=='aviation'
 page.locator('#organizationScope .scopeMioIcon').click();assert page.locator('#scopeFilter').input_value()==''
 # All scopes remain available via the compact overflow button.
 wide_info={**scoped_info,'scope':['aviation','frame','rotor','model_1','fighter','helicopter','ship','naval','fixture_extra']}
 state(wide_info,'A');assert page.locator('#organizationScope .scopeMioIcon').count()==8
 assert page.locator('#organizationScope .scopeMioMore').inner_text()=='+1'
 page.locator('#organizationScope .scopeMioMore').click();assert page.locator('#scopeTitle').inner_text()=='MIO Equipment Scope'
 assert page.locator('#scopeSelected .scopeSelectedRow').count()==9
 page.keyboard.press('Escape');assert page.locator('#scopeDialog').is_hidden()
 state(scoped_info,'A')
 node('A').click();node('B').click(modifiers=['Control']);page.locator('#groupScope').click()
 assert page.locator('#scopeTitle').inner_text()=='Bulk Trait Equipment Scope'
 assert page.locator('#scopeStage').inner_text()=='Update 2 Trait Scopes'
 assert 'A' in page.locator('#scopeTargetList').inner_text() and 'B' in page.locator('#scopeTargetList').inner_text()
 assert page.locator('#scopeParentMio').inner_text()=='Parent MIO: ORG'
 page.keyboard.press('Escape');assert page.locator('#scopeDialog').is_hidden()
 page.locator('#tree').focus();page.keyboard.press('Escape')
 state(info,'A')
 # MIO Settings and New MIO are separate targets; focused settings stage only.
 cat._index_input('history/states/405-Test.txt',b'state={ id=405 }')
 cat._index_input('common/country_tags/test.txt',b'PER="countries/Iran.txt"')
 cat._index_input('common/technologies/test.txt',b'technologies={ tech_a={categories={CAT_fixture}} }')
 cat.loc.update({'STATE_405':'Fixture state','PER':'Iran','tech_a':'Fixture technology'})
 cat.org['VISUAL_FIXTURE']={'text':'VISUAL_FIXTURE={allowed={original_tag=PER always=yes} available={FROM={owns_state=405 has_tech=tech_a}}}','tokens':set(),'source':'fixture'}
 cat.settings_reference_cache=None
 state(scoped_info,'A')
 page.locator('#mioSettings').click();req=last('settingsDetails');assert req['mode']=='organization'
 details=run({'op':'settings_details','text':scoped_source,'organization':org,'mode':'organization'},cat)
 dispatch({'type':'settingsDetails','request':req['request'],'data':details})
 assert page.locator('#settingsTitle').inner_text()=='MIO Settings'
 assert page.locator('#setting_name').is_disabled()
 page.locator('.settingsTabs').get_by_role('button',name='Research',exact=True).click()
 research_row=page.locator('.settingRow').filter(has=page.locator('#setting_research_categories'))
 assert page.locator('#setting_research_categories').is_hidden()
 research_row.get_by_role('checkbox',name='CAT_fixture',exact=True).check()
 page.get_by_role('spinbutton',name='Research bonus (%)').fill('5')
 page.locator('.settingsTabs').get_by_role('button',name='Conditions',exact=True).click()
 available_row=page.locator('.settingRow').filter(has=page.locator('#setting_available'))
 assert page.locator('#setting_available').is_hidden()
 available_row.locator('summary').filter(has_text='+ Add condition').click()
 available_row.get_by_label('Condition type').select_option('owns_state')
 available_row.get_by_label('Condition value search').fill('Fixture state')
 available_row.get_by_label('Condition value',exact=True).select_option('405')
 available_row.get_by_role('button',name='Add condition',exact=True).click()
 assert 'Owns state: Fixture state' in available_row.inner_text()
 available_row.locator('summary').filter(has_text='+ Add condition').click()
 available_row.get_by_label('Condition type').select_option('has_tech')
 available_row.get_by_label('Condition value search').fill('Fixture technology')
 available_row.get_by_label('Condition value',exact=True).select_option('tech_a')
 available_row.get_by_role('button',name='Add condition',exact=True).click()
 assert 'Has technology: Fixture technology' in available_row.inner_text()
 page.locator('.settingsTabs').get_by_role('button',name='General',exact=True).click()
 page.locator('#setting_task_capacity').fill('4.5')
 page.locator('#settingsStage').click();req=last('batchStage');assert req['action']=='mioSettings'
 dispatch({'type':'error','message':'Task capacity requires a nonnegative integer'});state(scoped_info,'A')
 assert page.locator('#settingsDialog').is_visible();assert page.locator('#setting_task_capacity').input_value()=='4.5'
 assert req['changes']['research_categories']['value'].strip()=='{\n\tCAT_fixture\n}'
 assert req['changes']['research_bonus']['value']=='0.05'
 assert 'owns_state = 405' in req['changes']['available']['value'] and 'has_tech = tech_a' in req['changes']['available']['value']
 page.locator('#setting_task_capacity').fill('4');page.locator('#settingsStage').click();req=last('batchStage');assert req['action']=='mioSettings' and req['changes']['task_capacity']=={'expected':None,'value':'4'}
 dispatch({'type':'draftClosed'});state(scoped_info,'A')
 page.locator('[data-tab=general]').click();page.locator('#traitLogic').click();req=last('settingsDetails');assert req['mode']=='trait'
 dispatch({'type':'settingsDetails','request':req['request'],'data':run({'op':'settings_details','text':scoped_source,'organization':org,'mode':'trait','trait':'A'},cat)})
 page.locator('#setting_special_trait_background').select_option('yes');page.locator('#settingsStage').click();req=last('batchStage');assert req['action']=='traitLogic' and req['changes']['special_trait_background']['value']=='yes'
 special=run({'op':'settings_edit','text':scoped_source,'organization':org,'mode':'trait','trait':'A','changes':req['changes']},cat)
 dispatch({'type':'draftClosed'});state(run({'op':'inspect','text':special['text'],'organization':org},cat),'A')
 assert page.locator('.node.specialTrait[data-id="A"]').count()==1
 page.locator('#newMio').click();req=last('settingsDetails');assert req['mode']=='new'
 dispatch({'type':'settingsDetails','request':req['request'],'data':run({'op':'settings_options'},cat)})
 assert page.locator('#settingsTitle').inner_text()=='Create New MIO'
 page.locator('#setting_token').fill('NEW_ORG');page.locator('#setting_displayName').fill('New organization')
 page.locator('#setting_allowed').fill('{ always = yes }')
 page.locator('#setting_equipment_type').fill('{ frame }')
 page.locator('#settingsStage').click();req=last('batchStage');assert req['action']=='newMio' and req['token']=='NEW_ORG' and req['fields']['equipment_type']=='{ frame }'
 dispatch({'type':'draftClosed'});state(info,'A')
 # Smart routing: unrelated blocker changes an edge during a snapped drag.
 routing_source='''ORG = {
 allowed = { always = yes }
 trait = { token = A name = A position = { x=0 y=0 } }
 trait = { token = B name = B position = { x=0 y=3 } all_parents={ A } }
 trait = { token = C name = C position = { x=0 y=1 } }
 }'''
 routing_info=run({'op':'inspect','text':routing_source,'organization':org},cat)
 state(routing_info,'C');page.locator('#fit').click()
 edge=page.locator('.edge[data-from="A"][data-to="B"]');classic=edge.get_attribute('d');camera_before=page.locator('#tree').get_attribute('viewBox')
 page.locator('#routingMode').select_option('smart');assert last('uiPrefs')['routingMode']=='smart';smart=edge.get_attribute('d');assert smart!=classic;assert page.locator('#tree').get_attribute('viewBox')==camera_before
 assert smart==page.locator('.edgeHit[data-from="A"][data-to="B"]').get_attribute('d')
 assert page.locator('.edge.routingFallback').count()==0
 # Verify against the actual routed SVG path and blocker body, not a screenshot.
 assert page.evaluate("""() => {const e=document.querySelector('.edge[data-from="A"][data-to="B"]');for(let i=0;i<e.getTotalLength();i+=2){const p=e.getPointAtLength(i);if(Math.abs(p.x)<88&&Math.abs(p.y-136)<50)return false;}return true;}""")
 a=point(0,1);b=point(2,1);page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=6);assert edge.get_attribute('d')!=smart;page.keyboard.press('Escape');page.mouse.up();assert edge.get_attribute('d')==smart
 page.locator('#routingMode').select_option('classic');assert edge.get_attribute('d')==classic;assert last('uiPrefs')['routingMode']=='classic'
 # Shared trunk is selectable without accidentally removing either parent.
 shared_source='''ORG = {
 allowed = { always = yes }
 trait = { token = A name = A position = { x=-1 y=0 } }
 trait = { token = C name = C position = { x=1 y=0 } }
 trait = { token = B name = B position = { x=0 y=2 } all_parents={ A C } }
 }'''
 shared_info=run({'op':'inspect','text':shared_source,'organization':org},cat)
 state(shared_info,'B');page.locator('#fit').click();page.locator('#routingMode').select_option('smart')
 # Both links have a common vertical final trunk at x=0, y=136..222.
 loc=page.evaluate("""() => {let p=new DOMPoint(0,180).matrixTransform(document.getElementById('tree').getScreenCTM());return [p.x,p.y]}""")
 previous=page.evaluate("sent.filter(m=>m.type==='batchStage').length")
 page.mouse.click(*loc);assert page.locator('#connectionMenu .connectionTitle').inner_text()=='Choose connection'
 assert page.locator('#connectionMenu .connectionOption').count()==2
 page.keyboard.press('Delete');assert page.evaluate("sent.filter(m=>m.type==='batchStage').length")==previous
 page.locator('#connectionMenu .connectionOption').filter(has_text='A → B').click()
 req=last('connectionValidate');assert req['trait']=='B';dispatch({'type':'connectionValidate','request':req['request'],'results':{o['kind']:{'valid':True} for o in req['options']}})
 assert page.locator('.edge.edgeSelected[data-from="A"][data-to="B"]').count()==1
 page.keyboard.press('Delete');req=last('batchStage');assert req['action']=='dependencies' and req['trait']=='B' and req['dependencies']['all_parents']==['C']
 state(info,'A');page.locator('#routingMode').select_option('classic');page.locator('#fit').click()
 # Click the A→B line; Delete removes the link, never the trait.
 hit=page.locator('.edgeHit[data-from="A"][data-to="B"]');box=hit.bounding_box();page.mouse.click(box['x']+box['width']/2,box['y']+box['height']/2);req=last('connectionValidate');assert req['trait']=='B';dispatch({'type':'connectionValidate','request':req['request'],'results':{o['kind']:{'valid':True} for o in req['options']}});assert page.locator('.edge.edgeSelected').count()==1
 page.keyboard.press('Delete');req=last('batchStage');assert req['action']=='dependencies' and req['trait']=='B' and req['dependencies']['all_parents']==[]
 state(info,'A')
 # Copy/paste must work when a non-text inspector control has focus, but not inside text.
 page.locator('#tree').focus();page.keyboard.press('Escape');node('A').click();page.locator('#fit').focus();page.keyboard.press('Control+c');req=last('copyGroup');assert req['ids']==['A'],req
 page.keyboard.press('Control+v');single={'org':org,'items':[clip['items'][0]]};dispatch({'type':'groupCopied','clip':single,'request':req['request']});assert page.locator('#ghostPlacement').count()==1;assert page.locator('.copiedNode').count()==0;page.keyboard.press('Escape');assert page.locator('.copiedNode').count()==0
 old_count=page.evaluate("sent.filter(m=>m.type==='copyGroup').length");page.locator('#locName').focus();page.keyboard.press('Control+c');assert page.evaluate("sent.filter(m=>m.type==='copyGroup').length")==old_count
 assert page.locator('#locDesc').is_disabled()
 state(info,'A');page.locator('[data-tab=advanced]').click();assert page.locator('#rawInlineHost #rawEditorText').is_visible();page.locator('#showReviewColors').uncheck();assert page.locator('#tree.hideReviewColors').count()==1;page.locator('#showReviewColors').check();assert page.locator('#tree.hideReviewColors').count()==0;resize=page.locator('.inlineResizeHandle');resize.scroll_into_view_if_needed();r=resize.bounding_box();wrap=page.locator('#rawInlineHost .rawEditWrap');assert abs(wrap.bounding_box()['height']-220)<2;assert r['width']<=12;notes=page.locator('.notesGrip');assert abs(notes.bounding_box()['width']-r['width'])<1;notes.scroll_into_view_if_needed();n=notes.bounding_box();initial_note_height=page.locator('#notes').bounding_box()['height'];page.mouse.move(n['x']+n['width']/2,n['y']+n['height']/2);page.mouse.down();page.mouse.move(n['x']+n['width']/2,n['y']+n['height']/2+40,steps=4);page.mouse.up();assert abs(page.locator('#notes').bounding_box()['height']-initial_note_height-40)<3;notes.focus();page.keyboard.press('End');assert abs(page.locator('#notes').bounding_box()['height']-300)<2;notes.focus();page.keyboard.press('Home');assert abs(page.locator('#notes').bounding_box()['height']-64)<2;resize.scroll_into_view_if_needed();r=resize.bounding_box();page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2);page.mouse.down();page.mouse.move(r['x']+r['width']/2,r['y']+r['height']/2-300,steps=5);page.mouse.up();assert last('uiPrefs')['rawHeight']==140;assert abs(wrap.bounding_box()['height']-140)<2;resize.focus();page.keyboard.press('End');assert last('uiPrefs')['rawHeight']==420;assert abs(wrap.bounding_box()['height']-420)<2;resize.focus();page.keyboard.press('Home');assert last('uiPrefs')['rawHeight']==140;page.locator('#rawCollapse').click();assert page.locator('#rawInlineHost').is_hidden();page.locator('#rawCollapse').click();assert page.locator('#rawInlineHost #rawEditorText').is_visible();page.locator('#openRawEditor').click();assert page.locator('#rawEditorOverlay').is_visible()
 req=last('rawValidate');dispatch({'type':'rawValidate','request':req['request'],'valid':True,'warnings':[]});assert page.locator('#rawUpdateDraft').is_disabled()
 assert page.locator('#rawPaint .raw-key').count()>0;assert page.locator('#rawLineNumbers').inner_text().strip()=='1'
 ed=page.locator('#rawEditorText');ed.fill('trait = {\n token = A\n name = A\n position = { x = 0 y = 0 }\n}');ed.press('Home');ed.press('Tab');assert '\t' in ed.input_value()
 page.locator('#rawFormat').click();assert '\n\ttoken = A' in ed.input_value();formatted=ed.input_value();page.locator('#rawEditorClose').click();assert page.locator('#rawInlineHost #rawEditorText').input_value()==formatted;page.locator('#rawUndo').click();assert ed.input_value()!=formatted;page.locator('#openRawEditor').click();page.locator('#rawRedo').click();assert ed.input_value()==formatted
 ed.press('Control+f');assert page.locator('#rawFindBar').is_visible();page.locator('#rawFindText').fill('x = 0');page.locator('#rawReplaceText').fill('x = 2');page.locator('#rawReplaceAll').click();assert 'x = 2' in ed.input_value();ed.press('Control+z');assert 'x = 0' in ed.input_value();ed.press('Control+y');assert 'x = 2' in ed.input_value()
 page.wait_for_timeout(450);req=last('rawValidate');assert 'x = 2' in req['raw'];dispatch({'type':'rawValidate','request':req['request'],'valid':True,'warnings':[]})
 page.locator('#rawUpdateDraft').click();req=last('batchStage');assert req['action']=='raw' and 'x = 2' in req['raw'],req
 new=run({'op':'raw_edit','text':source,'organization':org,'trait':'A','raw':req['raw']},cat);draft_info=run({'op':'inspect','text':new['text'],'organization':org},cat)
 dispatch({'type':'draftState','batch':True,'info':draft_info,'token':'A','stale':False,'errors':[],'warnings':[],'files':['test.txt'],'summary':{'changed':1,'created':0,'deleted':0},'overview':{'added':[],'modified':['A'],'deleted':[],'positions':['A'],'dependencies':[]},'canUndo':True,'canRedo':False,'hasChanges':True})
 assert page.locator('#rawEditorOverlay').is_visible();page.locator('#rawEditorClose').click();assert page.locator('#rawEditorOverlay').is_hidden();assert page.locator('#draftOverview').is_visible();page.locator('#draftOverview>summary').click();assert 'Position changes · 1' in page.locator('#draftOverviewContent').inner_text();page.locator('#draftOverview>summary').click();assert page.locator('#rawInlineHost #sharedRawEditor').count()==1;assert page.locator('#draftUndo').is_enabled();page.locator('#tree').focus();page.keyboard.press('Escape');assert page.locator('#draftBar').is_visible();assert not any(m['type']=='draftDiscard' for m in page.evaluate('sent'));assert not errors,errors
 browser.close();print('PASS: real webview selection, alignment preview, Ctrl+D, Alt+drag, ghost clipboard, shared inline/expanded raw history, keyboard undo/redo and safe Escape')
