const api=acquireVsCodeApi(), $=id=>document.getElementById(id), svg=$('tree'), NS='http://www.w3.org/2000/svg';
let scanStatus='Ready',lastOrg=null,lastTrait=null,state=null,trait=null,checks=new Set(),view=[-300,-100,1000,700],gesture=null,baseWidth=1000,overview=[0,0,1,1],busy=true,gridOn=true,balanceRequest=0;let sx=206,sy=136,W=176,H=100,cardMode='compact',connectMode=false,modRequest=0,modQueue=[],modTrait=null,modTimer=null,createRequest=0;
function el(tag,attrs={},text){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;}
function html(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
let draft=null,baseInfo=null,traitClipboard=null,headingRequest=0,headingKeyEdited=false;let groupSelection=new Set(),visualClip=null,placement=null,rawTarget=null,rawPending=false,rawTimer=null,rawValidation=0,rawCompletion=0,lastPointer=null;let groupEditCamera=false,copyPreview=new Map();let rawHistory={undo:[],redo:[],last:null},rawValid=false,rawStatus='',clipRequest=0,clipIntent=null,clipTimer=null,clipboardFlash=false,copyHighlightIds=new Set(),alignmentPreview=null;const ADVANCED_PARENT_EDITING=false;let highlightDependencies=false,searchMatches=[],searchIndex=0,advancedTimer=null;let selectedEdge=null,connectionRequest=0,connectionContext=null,copyPending=false,pasteAfterCopy=false,rawHeight=220,rawCollapsed=false,reviewColors=true,resizeTimer=null,restoringSize=false;let proposal=null,guideValues={x:9,y:0,showX:true,showY:true};
const stagedActions=new Set(['create','localization','pickEquipment','icon','modifier','modifier_batch','dependencies','advanced_parent','move','values','raw','equipment','header','groupMove','groupDelete','groupPaste','scopeEdit','mioSettings','traitLogic','newMio']);
let autoTimer=null,formDirty=false,formError='',autoFlight=false,queuedAction=null,inputId=null,flightId=null,applying=false,restoring=false,preserveCamera=false;
function currentForm(){
 const f={name:$('locName').value,description:trait?.description||'',localizationChanged:$('locName').value!==$('locName').dataset.original,positionInput:[$('posX').value,$('posY').value],values:[...$('modifiers').querySelectorAll('input:not(:disabled)')].filter(n=>n.value!==n.dataset.original).map(n=>({block:n.dataset.block,key:n.dataset.key,value:n.value}))};
 if($('posX').value!==''&&$('posY').value!=='')f.position={x:Number($('posX').value),y:Number($('posY').value)};
 const deps={};let changed=false;for(const g of $('deps').querySelectorAll('[data-kind]')){const k=g.dataset.kind;deps[k]=[...g.querySelectorAll('input[type=checkbox]:checked')].map(c=>c.value);const prev=k==='mutually_exclusive'?[...trait.exclusive]:trait.rules.filter(r=>r.kind===k).flatMap(r=>r.tokens);if(JSON.stringify([...deps[k]].sort())!==JSON.stringify(prev.sort()))changed=true;}
 if(changed)f.dependencies=deps;
 if($('raw').value!==normalizeRaw(trait?.raw))f.raw=trait?.raw?.includes('\r\n')?$('raw').value.replace(/\n/g,'\r\n'):$('raw').value;
 return f;
}
function post(type,extra={}){api.postMessage({type,version:state?.version,locRevision:state?.locRevision,org:state?.org,trait:trait?.id,...extra});}
function statusDraft(text){$('draftStatus').textContent=text;}
function historyButtons(){const blocked=busy||formDirty||!!proposal||!draft?.batch;$('draftUndo').disabled=$('headingUndo').disabled=blocked||!draft?.canUndo;$('draftRedo').disabled=$('headingRedo').disabled=blocked||!draft?.canRedo;$('headingApplyAll').disabled=blocked||draft?.stale||!!draft?.errors?.length||draft?.hasChanges===false;}
function draftHistory(direction){if(rawDirty()){rawBlocked();return;}if(busy||formDirty||proposal||!draft?.batch||!(direction==='undo'?draft.canUndo:draft.canRedo))return;busy=true;historyButtons();statusDraft(direction==='undo'?'Undoing draft change…':'Redoing draft change…');post('draftHistory',{direction});}
$('draftUndo').onclick=$('headingUndo').onclick=()=>draftHistory('undo');$('draftRedo').onclick=$('headingRedo').onclick=()=>draftHistory('redo');$('headingApplyAll').onclick=()=>{if(!busy&&draft&&!$('headingApplyAll').disabled){$('headingOverlay').hidden=true;send('draftApply');}};
const INTEGER_KEYS=new Set(['military_industrial_organization_task_capacity']),UNIT_STEP_KEYS=new Set(['military_industrial_organization_task_capacity','carrier_size','entrenchment']);
function modifierKind(key){return key==='custom_modifier_tooltip'?'text':INTEGER_KEYS.has(key)?'integer':'decimal';}
function validModifier(key,value){return typeof value==='string'&&(modifierKind(key)==='text'?/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(value):modifierKind(key)==='integer'?/^[+-]?\d+$/.test(value):/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value)));}
function modifierStep(key,original){return UNIT_STEP_KEYS.has(key)?1:Math.max(0.000001,10**(-Math.max(2,(String(original).split('.')[1]||'').length)));}
function flushForm(){clearTimeout(autoTimer);if(!formDirty||busy||proposal||!trait?.editable||trait.initial)return false;const form=currentForm();if(!form.name.trim()||form.values.some(v=>!validModifier(v.key,v.value))||!form.position||!Number.isSafeInteger(form.position.x)||!Number.isSafeInteger(form.position.y)){statusDraft('Invalid form — correct fields before applying');$('status').textContent='Invalid draft form';return false;}autoFlight=true;flightId=inputId;busy=true;statusDraft('Saving draft…');post('batchStage',{action:'form',form,inputId});return true;}
function scheduleForm(){if(draft?.summary?.newMio)return;if(rawDirty()){rawBlocked();return;}if(restoring||!trait?.editable||trait.initial||proposal||applying||draft&&!draft.batch)return;formDirty=true;formError='';historyButtons();$('draftBar').hidden=false;statusDraft('Unsaved input…');$('draftApply').disabled=$('draftReview').disabled=!!draft?.stale;inputId=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);post('rememberInput',{id:inputId,form:currentForm()});clearTimeout(autoTimer);autoTimer=setTimeout(flushForm,350);}
function send(type,extra={}){
 if(draft?.summary?.newMio&&stagedActions.has(type)){$('status').textContent='Apply, undo or discard the staged new MIO first';return;}
 if(rawDirty()&&!rawPending&&['select','org','scan','draftApply','draftDiscard','delete',...stagedActions].includes(type)){if(type==='org'){$('org').value=state.org;busy=false;}rawBlocked();return;}
 if(proposal&&type!=='reviewDecision')return;
 if(type==='delete'&&(draft||formDirty)){$('status').textContent='Apply or discard staged trait changes before this operation';return;}
 if(type==='org'&&(draft||formDirty)){$('org').value=state.org;busy=false;$('status').textContent='Apply or discard changes before switching MIO';return;}
 if(draft&&!draft.batch){if(stagedActions.has(type)&&type!=='create'){if((extra.trait||trait?.id)!==draft.token)return;extra={...extra,modAction:extra.action,action:type,pendingFields:currentForm()};type='draftEdit';}else if(!['draftApply','draftDiscard','library','ready','reviewDecision','side'].includes(type))return;else if(type==='draftApply')extra={...extra,pendingFields:currentForm()};}
 else if(type==='draftApply'){if(formDirty){const f=currentForm();extra={...extra,form:f,inputId};autoFlight=true;flightId=inputId;clearTimeout(autoTimer);}type='batchApply';}
 else if(stagedActions.has(type)){if(formDirty){queuedAction={type,extra};if(!flushForm()){$('status').textContent='Correct pending draft input first';queuedAction=null;}return;}extra={...extra,modAction:extra.action,action:type};type='batchStage';}
 if(['batchStage','batchApply','draftEdit','draftApply','draftDiscard'].includes(type)){busy=true;historyButtons();applying=type==='batchApply'||type==='draftApply';if(applying){$('fields').inert=true;preserveCamera=true;}statusDraft('Working…');}
 post(type,extra);
}
function title(t){if(!t)return '';if(t.localized)return t.display_name;if(t.initial)return 'Initial trait';let key=t.name||t.id;let prefix=(state?.org||'')+'_';if(key.startsWith(prefix))key=key.slice(prefix.length);return key.replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());}
function bounds(ts){if(!ts.length)return [-100,-80,200,160];const xs=ts.map(t=>t.ax*sx),ys=ts.map(t=>t.ay*sy);const hs=state?.info?.headers||[];xs.push(...hs.map(h=>h.x*sx));return [Math.min(...xs)-W/2-50,Math.min(...ys)-H/2-100,Math.max(...xs)-Math.min(...xs)+W+100,Math.max(...ys)-Math.min(...ys)+H+145];}
function camera(){svg.setAttribute('viewBox',view.join(' '));renderGrid();$('zoomlevel').textContent=Math.round(100*baseWidth/view[2])+'%';const r=$('minimap').querySelector('.viewport');if(r){r.setAttribute('x',view[0]);r.setAttribute('y',view[1]);r.setAttribute('width',view[2]);r.setAttribute('height',view[3]);}}
let cameraFrame=0;function scheduleCamera(){if(!cameraFrame)cameraFrame=requestAnimationFrame(()=>{cameraFrame=0;camera();});}
function fitCamera(bounds,width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<32||height<32||!bounds.every(Number.isFinite)||bounds[2]<=0||bounds[3]<=0)return null;
 const [x,y,w,h]=bounds,aspect=width/height;
 if(aspect<0.05||aspect>20)return null;
 const fw=Math.max(w,h*aspect),fh=fw/aspect;
 return [x+(w-fw)/2,y+(h-fh)/2,fw,fh];
}
let fitPending=true,lastViewport=null;
function fit(){
 const ts=state?.info?.traits||[];if(!ts.length){fitPending=true;return;}
 const rect=svg.getBoundingClientRect(),next=fitCamera(bounds(ts),rect.width,rect.height);
 if(!next){fitPending=true;return;}
 fitPending=false;lastViewport=[rect.width,rect.height];view=next;baseWidth=next[2];camera();
}
function resizeCamera(){
 if(!state?.info?.traits?.length)return;
 const rect=svg.getBoundingClientRect(),next=fitCamera(bounds(state.info.traits),rect.width,rect.height);
 if(!next)return;
 if(fitPending||!lastViewport){fit();return;}
 if(Math.abs(rect.width-lastViewport[0])<0.5&&Math.abs(rect.height-lastViewport[1])<0.5)return;
 const [x,y,w,h]=view,level=baseWidth/w;
 if(!Number.isFinite(level)||level<=0){fit();return;}
 const nw=next[2]/level,nh=next[3]/level;
 view=[x+(w-nw)/2,y+(h-nh)/2,nw,nh];baseWidth=next[2];lastViewport=[rect.width,rect.height];camera();
}
if(typeof ResizeObserver!=='undefined'){const cameraObserver=new ResizeObserver(resizeCamera);cameraObserver.observe(svg);}

function lines(str){const out=[];let row='';for(const word of str.split(/\s+/)){if(row&&row.length+word.length+1>23){out.push(row);row='';}row+=(row?' ':'')+word;}if(row)out.push(row);return out.length>2?[out[0],out[1].slice(0,20)+'…']:out.map(x=>x.length>24?x.slice(0,22)+'…':x);}
let routingMode='classic',routingPlan=new Map(),routingEdges=[],routingMoveKey=null;
function route(p,t){const x=p.ax*sx,y=p.ay*sy,xx=t.ax*sx,yy=t.ay*sy;if(y===yy)return `M${x+Math.sign(xx-x)*W/2} ${y} H${xx-Math.sign(xx-x)*W/2}`;const sign=Math.sign(yy-y),start=y+sign*H/2,end=yy-sign*H/2,mid=(start+end)/2;return `M${x} ${start} V${mid} H${xx} V${end}`;}
function guideValid(v){return Number.isSafeInteger(v)&&Math.abs(v)<=100000;}
function syncGuideInputs(){for(const axis of ['x','y']){const cap=axis.toUpperCase(),visible=guideValues['show'+cap];$('guide'+cap).value=guideValues[axis];$('guide'+cap).disabled=!visible;$('toggleGuide'+cap).setAttribute('aria-pressed',String(visible));}}
function saveGuides(){syncGuideInputs();send('guides',{...guideValues});}
function renderGuides(){
 const g=svg.querySelector('#guideLayer');if(!g)return;g.replaceChildren();const [x,y,w,h]=view;
 for(const axis of ['x','y']){
  if(!guideValues['show'+axis.toUpperCase()])continue;
  const pos=(guideValues[axis]+.5)*(axis==='x'?sx:sy), d=axis==='x'?`M${pos} ${y} V${y+h}`:`M${x} ${pos} H${x+w}`;
  const hit=el('path',{d,class:'guideHit '+axis+'GuideHit'}),line=el('path',{d,class:axis+'LimitLine guideLine'});
  const start=e=>{if(e.button!==0||busy)return;e.stopPropagation();gesture={kind:'guide',axis,start:guideValues[axis],x:e.clientX,y:e.clientY};svg.setPointerCapture(e.pointerId);};
  hit.addEventListener('pointerdown',start);g.append(line,hit);
  const p=axis==='x'?{x:pos+7,y:y+32}:{x:x+7,y:pos-8};const label=el('text',{...p,class:'guideLabel'},axis.toUpperCase()+': '+guideValues[axis]);g.append(label);
 }
}
function renderGrid(){
 const g=svg.querySelector('#gridLayer');if(!g)return;g.replaceChildren();renderGuides();if(!gridOn)return;
 if(trait)g.append(el('rect',{x:trait.ax*sx-sx/2,y:trait.ay*sy-sy/2,width:sx,height:sy,class:'gridSelection'}));
 const [x,y,w,h]=view,stepX=Math.max(1,Math.ceil(w/sx/85)),stepY=Math.max(1,Math.ceil(h/sy/85));
 for(let i=Math.floor(x/sx/stepX)*stepX;i*sx<=x+w+sx;i+=stepX){g.append(el('path',{d:`M${i*sx} ${y} V${y+h}`,class:'gridline'}),el('text',{x:i*sx+6,y:y+18,class:'gridlabel'},String(i)));}
 for(let j=Math.floor(y/sy/stepY)*stepY;j*sy<=y+h+sy;j+=stepY){g.append(el('path',{d:`M${x} ${j*sy} H${x+w}`,class:'gridline'}),el('text',{x:x+7,y:j*sy-6,class:'gridlabel'},String(j)));}
}
function makeNode(t){const review=state.reviews?.[t.id]?.status||'pending';const g=el('g',{transform:`translate(${t.ax*sx} ${t.ay*sy})`,'data-id':t.id,class:`node ${t.editable&&!t.initial?'editable':'inherited'} ${trait?.id===t.id?'active':''} ${review} ${t.draft?'draftNode':''} ${t.special_background?'specialTrait':''}`,tabindex:0,role:'button','aria-label':title(t)});g.append(el('rect',{x:-W/2-5,y:-H/2-5,width:W+10,height:H+10,rx:11,class:'selectionRing','pointer-events':'none'}),el('rect',{x:-W/2-10,y:-H/2-10,width:W+20,height:H+20,rx:14,class:'draftRing','pointer-events':'none'}),el('rect',{x:-W/2,y:-H/2,width:W,height:H,class:'nodebody'}),el('rect',{x:-19,y:-H/2+7,width:38,height:38,rx:7,class:'iconframe'}));if(t.preview?.data)g.append(el('image',{x:-17,y:-H/2+9,width:34,height:34,href:t.preview.data}));else g.append(el('text',{x:0,y:-H/2+32,class:'fallback','text-anchor':'middle'},t.initial?'I':'?'));const name=lines(title(t));name.forEach((v,i)=>g.append(el('text',{x:0,y:-H/2+63+i*15,'text-anchor':'middle'},v)));if(cardMode==='detailed')appendCardModifiers(g,t);g.append(el('text',{x:-W/2+8,y:H/2-8,class:'nodecaption'},t.newDraft?'UNSAVED DRAFT':t.draft?'MODIFIED DRAFT':t.initial?'INITIAL':t.editable?'LOCAL':'INHERITED'),el('text',{x:W/2-8,y:H/2-8,class:'nodecaption','text-anchor':'end'},checks.has(t.id)?'✓ PATH':review==='approved'?'APPROVED':review==='rejected'?'REJECTED':!t.initial?'NEEDS REVIEW':''),el('title',{},`${title(t)}\n${t.id}${t.special_background?'\nSpecial trait background':''}\nIcon: ${t.preview?.status||'unavailable'}${cardMode!=='compact'?'\n'+modifierLines(t).join('\n'):''}`));if(!t.initial){for(const [side,cx,cy] of [['top',0,-H/2],['right',W/2,0],['bottom',0,H/2],['left',-W/2,0]]){const handle=el('circle',{cx,cy,r:8,class:'connectionHandle','data-side':side,role:'button','aria-label':'Connect from '+title(t)+' — '+side});handle.append(el('title',{},'Drag to connect ('+side+')'));g.append(handle);}g.classList.toggle('connectModeNode',connectMode);}g.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();if(!busy&&!formDirty&&!rawDirty()&&(!draft||draft.batch)){if(!groupSelection.has(t.id)){groupSelection.clear();select(t,true);}showTraitMenu(e,t);}});g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();groupSelection.clear();select(t,true);}});g.addEventListener('pointerdown',e=>{if(e.button!==0||busy||(draft&&!draft.batch&&t.id!==draft.token))return;if(rawDirty()){e.stopPropagation();rawBlocked();return;}if(formDirty){flushForm();return;}e.stopPropagation();svg.focus({preventScroll:true});clearEdgeSelection();const direct=e.target.classList.contains('connectionHandle');if((e.ctrlKey||e.metaKey)&&t.editable&&!t.initial&&!direct){toggleGroup(t);return;}if(!groupSelection.has(t.id))groupSelection.clear();select(t,true);if(e.altKey&&!connectMode&&!direct&&t.editable&&!t.initial){const ts=groupSelection.size>1&&groupSelection.has(t.id)?groupItems():[t];if(ts.length>100){$('status').textContent='Duplicate supports up to 100 traits';return;}gesture={kind:'duplicate',x:e.clientX,y:e.clientY,items:ts.map(clipPreview),dx:0,dy:0};svg.setPointerCapture(e.pointerId);return;}if((connectMode||direct)&&(!draft||draft.batch)&&!t.initial){const ids=groupSelection.has(t.id)&&groupSelection.size>1?[...groupSelection]:[t.id];if(ids.length>100){$('status').textContent='Connect up to 100 traits at a time';return;}gesture={kind:'connect',id:t.id,ids,side:direct?e.target.dataset.side:null};svg.setPointerCapture(e.pointerId);return;}if(t.editable&&!t.initial){if(groupSelection.size>1&&groupSelection.has(t.id)){gesture={kind:'group',x:e.clientX,y:e.clientY,items:groupItems().map(a=>({id:a.id,x:a.ax,y:a.ay})),dx:0,dy:0};svg.setPointerCapture(e.pointerId);return;}gesture={kind:'node',id:t.id,x:e.clientX,y:e.clientY,ax:t.ax,ay:t.ay};svg.setPointerCapture(e.pointerId);}});return g;}
function draw(){svg.replaceChildren();const defs=el('defs');for(const [id,color] of [['requiredArrow','#8796a2'],['alternativeArrow','#d1b275'],['advancedArrow','#b39ddb'],['dragArrow','#69b5df']]){const marker=el('marker',{id,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:5,markerHeight:5,orient:'auto-start-reverse'});marker.append(el('path',{d:'M0 0 L10 5 L0 10 Z',fill:color}));defs.append(marker);}svg.append(defs);svg.append(el('g',{id:'gridLayer','pointer-events':'none'}),el('g',{id:'guideLayer'}));const ts=state?.info?.traits||[], map=new Map(ts.map(t=>[t.id,t]));routingEdges=collectRoutingEdges(ts);routingMoveKey=null;planRouting(ts);for(const e of routingEdges)drawEdge(map.get(e.from),map.get(e.to),e.kind,e.style,e.index,e.rule);
const headingY=Math.min(0,...ts.map(t=>t.ay*sy))-H/2-27;
for(const h of state?.info?.headers||[]){const g=el('g',{class:'headingNode'+(h.draft?' draftHeading':''),transform:`translate(${h.x*sx} ${headingY})`});const label=h.localized?h.label:h.text.replace(/_header$/,'').replace(/_/g,' ');const short=label.length>36?label.slice(0,34)+'…':label;g.addEventListener('pointerdown',e=>{if(e.button!==0||busy||formDirty||placement)return;e.stopPropagation();post('openHeading',{key:h.text,preferLoc:true});});g.append(el('text',{'text-anchor':'middle'},short),el('path',{d:'M-75 9 H75'}),el('title',{},label+'\n'+h.text));svg.append(g);}
for(const t of ts)svg.append(makeNode(t));
const mini=$('minimap');mini.replaceChildren();overview=bounds(ts);mini.setAttribute('viewBox',overview.join(' '));for(const t of ts)mini.append(el('rect',{x:t.ax*sx-W/2,y:t.ay*sy-H/2,width:W,height:H,rx:6,fill:t.id===trait?.id?'#69b5df':'#71808a',opacity:.8,'data-mini-id':t.id}));mini.append(el('rect',{class:'viewport',fill:'none',stroke:'#d1b275','stroke-width':3,'vector-effect':'non-scaling-stroke'}));camera();refreshSelection();refreshEdgeSelection();refreshDiagnosticMarkers();refreshScopeVisuals();if(placement)renderPlacement();}
function tagList(target,items){target.replaceChildren();if(!items.length){target.append(html('div','All organization equipment','notice'));return;}for(const x of items)target.append(html('span',x,'tag'));}
function refreshSelection(){refreshDependencyHighlight();for(const n of svg.querySelectorAll('.node')){n.classList.toggle('active',n.dataset.id===trait?.id);n.classList.toggle('groupSelected',groupSelection.has(n.dataset.id));n.classList.toggle('copiedNode',copyHighlightIds.has(n.dataset.id));}syncGroupToolbar();for(const n of $('minimap').querySelectorAll('[data-mini-id]'))n.setAttribute('fill',n.dataset.miniId===trait?.id?'#69b5df':'#71808a');renderGrid();}
function select(t,notify=false,redraw=false){if(rawDirty()&&!rawPending&&t?.id!==rawTarget?.id){rawBlocked();if(redraw)draw();return;}if(draft&&!draft.batch&&t?.id!==draft.token)return;if(formDirty){if(t?.id!==trait?.id)flushForm();return;}if(modTrait!==t?.id){modQueue=[];modTrait=null;$('modLibrary').hidden=true;}if(t?.id!==trait?.id)clearCopyHighlight();trait=t;lastTrait=t?.id||null;$('trait').textContent=t?title(t):'Select a trait';$('empty').hidden=!!t;$('fields').hidden=!t;$('meta').textContent=t?`${t.draft?'Unsaved Draft':t.editable?'Local trait':'Inherited · read-only'} · ${t.localized?'Localized name':'Token fallback'}`:'';$('openRawEditor').disabled=!t?.editable||t.initial;$('traitLogic').disabled=true;if(t){$('iconkey').textContent=t.icon||'No icon';$('iconstatus').textContent=t.preview?.status||'Unavailable';$('preview').hidden=!t.preview?.data;if(t.preview?.data)$('preview').src=t.preview.data;else $('preview').removeAttribute('src');$('description').textContent=t.description||'';fillNewFields(t);$('position').textContent=`X ${t.ax} · Y ${t.ay}${t.relative?' · relative to '+t.relative:''}`;$('raw').value=t.raw||'';$('raw').disabled=true;$('apply').disabled=!t.editable;$('posX').value=t.ax;$('posY').value=t.ay;$('posX').disabled=$('posY').disabled=$('savepos').disabled=!t.editable||t.initial;const r=state.reviews?.[t.id]||{};$('review').value=r.status||'pending';$('notes').value=r.notes||'';const mods=$('modifiers');mods.replaceChildren();for(const [block,values] of Object.entries(t.bonuses)){mods.append(html('div',block.replace(/_/g,' '),'subhead'));for(const [key,value] of Object.entries(values)){const row=html('label',undefined,'kv');row.append(html('span',key.replace(/_/g,' ')));const input=document.createElement('input');const kind=modifierKind(key);input.type=kind==='text'?'text':'number';if(kind!=='text')input.step=kind==='integer'?'1':'any';input.className='numericValue';input.title=key+' = '+String(value);input.value=String(value);input.dataset.block=block;input.dataset.key=key;input.dataset.original=String(value);input.disabled=!t.editable||typeof value!=='string'||(kind!=='text'&&!Number.isFinite(Number(value)));const control=html('div',undefined,'stepper');if(kind==='text'){control.append(input);control.classList.add('textModifier');}else for(const delta of [-1,1]){const b=html('button',delta<0?'−':'+');b.type='button';b.disabled=input.disabled;b.title=delta<0?'Decrease value':'Increase value';b.onclick=()=>{if(!Number.isFinite(Number(input.value))||input.value==='')return;const step=modifierStep(key,input.dataset.original);if(kind==='integer'&&!validModifier(key,input.value))return;input.value=String(Number((Number(input.value)+delta*step).toFixed(10)));scheduleForm();};if(delta<0)control.append(b,input);else control.append(b);}const remove=html('button','×','removeMod');remove.title='Remove modifier';remove.disabled=!t.editable||t.initial;remove.onclick=()=>send('modifier',{action:'remove',block,key});row.append(control,remove);mods.append(row);}}if(!mods.children.length)mods.append(html('p','No modifiers defined. Use Add modifier to select from the MD catalogue.','notice'));$('savevalues').disabled=!t.editable||!mods.querySelector('input:not(:disabled)');renderDependencies(t);}syncRawTarget(t);if(redraw)draw();else{refreshSelection();refreshTraitScopeVisual();}if(notify&&t)send('select',{trait:t.id});}
function renderDependencies(t){
 const deps=$('deps');deps.replaceChildren();const can=t.editable&&!t.initial;$('savedeps').disabled=!can;
 for(const [key,label] of [['all_parents','All parents'],['any_parent','Any parent'],['mutually_exclusive','Mutually exclusive']]){
  const selected=new Set(key==='mutually_exclusive'?t.exclusive:t.rules.filter(r=>r.kind===key).flatMap(r=>r.tokens));
  const d=html('details',undefined,'depGroup');d.dataset.kind=key;d.open=true;d.append(html('summary',label+' · '+selected.size));const search=document.createElement('input');search.type='search';search.placeholder='Filter traits…';search.className='depSearch';search.disabled=!can;d.append(search);const list=html('div',undefined,'depOptions');
  for(const other of state.info.traits.filter(a=>a.id!==t.id&&!a.initial)){const row=html('label',undefined,'depOption');const c=document.createElement('input');c.type='checkbox';c.value=other.id;c.checked=selected.has(other.id);c.disabled=!can||(key==='mutually_exclusive'&&!other.editable);c.onchange=()=>{d.querySelector('summary').textContent=label+' · '+d.querySelectorAll('input[type=checkbox]:checked').length;scheduleForm();};row.append(c,html('span',title(other)+(other.editable?'':' · inherited')));list.append(row);selected.delete(other.id);}
  for(const id of selected){const row=html('label',undefined,'depOption');const c=document.createElement('input');c.type='checkbox';c.value=id;c.checked=true;c.disabled=!can;row.append(c,html('span',id+' · unresolved'));list.append(row);}
  search.oninput=()=>{for(const r of list.children)r.hidden=!r.textContent.toLowerCase().includes(search.value.toLowerCase());};d.append(list);deps.append(d);
 }
 const groups=t.rules.filter(r=>r.kind==='parent');for(const [index,r] of groups.entries()){const row=html('div',undefined,'advancedGroupRow');row.append(html('span',`N-of-M group ${index+1}: ${r.needed} of ${r.tokens.length}`));const edit=html('button','Edit');edit.disabled=!can||!ADVANCED_PARENT_EDITING;if(!ADVANCED_PARENT_EDITING){edit.textContent='On Hold';edit.title='N-of-M editing is deferred; use Raw Code';}edit.onclick=e=>openAdvancedParents(e,t,index);row.append(edit);deps.append(row);}const add=html('button','+ N-of-M group');add.disabled=!can||!ADVANCED_PARENT_EDITING;if(!ADVANCED_PARENT_EDITING){add.textContent='+ N-of-M group (On Hold)';add.title='Deferred until after 1.0.0';}add.onclick=e=>openAdvancedParents(e,t,null);deps.append(add);
}
function renderHeaders(){const list=$('headingList');list.replaceChildren();for(const [i,h] of (state?.info?.headers||[]).entries()){
 const row=html('div',undefined,'headingRow');const label=html('strong',h.label||h.text);const name=document.createElement('input');name.type='text';name.value=h.localized?h.label:'';name.placeholder='Display name';name.disabled=!h.editable;const x=document.createElement('input');x.type='number';x.step='1';x.value=h.x;x.disabled=!h.editable;const save=html('button','Update draft');save.disabled=!h.editable;save.onclick=()=>{if(!busy&&x.value!==''){$('headingError').textContent='';send('header',{action:'edit',index:i,key:h.text,name:name.value.trim()||undefined,x:Number(x.value),locFile:$('headingLoc').value});}};const del=html('button','Remove');del.disabled=!h.editable;del.onclick=()=>{if(!busy)send('header',{action:'delete',index:i});};const open=html('button','Open source');open.onclick=()=>{if(!busy)post('openHeading',{key:h.text,preferLoc:true});};row.append(label,html('small',(h.draft?'Unsaved Draft · ':'')+(h.localized?'Localized':h.editable?'Key fallback':'Inherited')+' · '+h.text),name,x,save,del,open);list.append(row);}}
function pathChanged(){balanceRequest++;$('details').replaceChildren();renderPath();draw();}
function renderPath(){const list=$('pathList');list.replaceChildren();const ts=(state?.info?.traits||[]).filter(t=>!t.initial);$('pathCount').textContent=`${checks.size} / ${ts.length} selected`;$('balance').disabled=!checks.size||busy;for(const t of ts){const row=html('label',undefined,'depOption');const c=document.createElement('input');c.type='checkbox';c.checked=checks.has(t.id);c.onchange=()=>{c.checked?checks.add(t.id):checks.delete(t.id);pathChanged();};row.append(c,html('span',title(t)));list.append(row);}}
function zoom(f){if(fitPending){fit();if(fitPending)return;}const [x,y,w,h]=view;const actual=Math.max(.15*baseWidth,Math.min(8*baseWidth,w*f))/w;view=[x+w*(1-actual)/2,y+h*(1-actual)/2,w*actual,h*actual];camera();}
svg.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.12:.89);},{passive:false});svg.addEventListener('pointerdown',e=>{if(e.button===0&&!placement)clearEdgeSelection();if(e.button===0&&e.shiftKey&&!busy&&!formDirty&&!rawDirty()&&!connectMode){const p=treePoint(e);gesture={kind:'box',start:p,end:p};svg.focus({preventScroll:true});svg.setPointerCapture(e.pointerId);renderBox();return;}if(e.button===0||e.button===1){gesture={kind:'pan',x:e.clientX,y:e.clientY,base:[...view],deselect:e.button===0&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!rawDirty()};svg.setPointerCapture(e.pointerId);}});svg.addEventListener('pointermove',e=>{const m=svg.getScreenCTM();if(!m)return;lastPointer=treePoint(e);if(gesture?.kind==='duplicate'){gesture.dx=Math.round((e.clientX-gesture.x)/m.a/sx);gesture.dy=Math.round((e.clientY-gesture.y)/m.d/sy);const a=gesture.items[0];drawGhost(gesture.items,a.x+gesture.dx,a.y+gesture.dy,'Release to duplicate');return;}if(placement){placement.x=Math.round(lastPointer.x/sx);placement.y=Math.round(lastPointer.y/sy);renderPlacement();return;}if(gesture?.kind==='box'){gesture.end=lastPointer;renderBox();return;}if(gesture?.kind==='group'){gesture.dx=Math.round((e.clientX-gesture.x)/m.a/sx);gesture.dy=Math.round((e.clientY-gesture.y)/m.d/sy);renderGroupDrag(gesture);return;}if(gesture?.kind==='guide'){const a=gesture.axis;const delta=a==='x'?(e.clientX-gesture.x)/m.a/sx:(e.clientY-gesture.y)/m.d/sy;const v=gesture.start+Math.round(delta);if(guideValid(v)){guideValues={...guideValues,[a]:v};syncGuideInputs();renderGuides();}}else if(gesture?.kind==='connect'){renderConnectionDrag(gesture,lastPointer);}else if(gesture?.kind==='node'){const g=svg.querySelector('.node.active');const x=gesture.ax+Math.round((e.clientX-gesture.x)/m.a/sx),y=gesture.ay+Math.round((e.clientY-gesture.y)/m.d/sy);if(g)g.setAttribute('transform',`translate(${x*sx} ${y*sy})`);updateLiveEdges([{id:gesture.id,x,y}]);const occupied=state.info.traits.some(t=>t.id!==gesture.id&&!t.initial&&t.ax===x&&t.ay===y);$('dragHint').hidden=false;$('dragHint').textContent=`X ${x} · Y ${y}${occupied?' · Occupied':''}`;$('dragHint').className=occupied?'occupied':'';}else if(gesture?.kind==='pan'){view=[gesture.base[0]-(e.clientX-gesture.x)/m.a,gesture.base[1]-(e.clientY-gesture.y)/m.d,gesture.base[2],gesture.base[3]];scheduleCamera();}});svg.addEventListener('pointercancel',()=>{if(gesture?.kind==='guide'){guideValues={...guideValues,[gesture.axis]:gesture.start};syncGuideInputs();}clearConnectionDrag();gesture=null;$('dragHint').hidden=true;draw();});svg.addEventListener('pointerup',e=>{const g=gesture;gesture=null;$('dragHint').hidden=true;if(g?.kind==='duplicate'){svg.querySelector('#ghostPlacement')?.remove();const m=svg.getScreenCTM();if(!m)return;const dx=Math.round((e.clientX-g.x)/m.a/sx),dy=Math.round((e.clientY-g.y)/m.d/sy);if((dx||dy)&&validGroupPositions(g.items.map(a=>({x:a.x+dx,y:a.y+dy}))))requestCopy(g.items.map(t=>t.id),{dx,dy});else if(dx||dy)$('status').textContent='Duplicate position occupied';return;}if(g?.kind==='pan'&&g.deselect&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<4){groupSelection.clear();select(null,false);refreshSelection();return;}if(g?.kind==='box'){finishBox(g);return;}if(g?.kind==='group'){if(g.dx||g.dy)stageGroupMove(g.items.map(a=>({id:a.id,x:a.x+g.dx,y:a.y+g.dy})));else draw();return;}if(g?.kind==='guide'){saveGuides();return;}if(g?.kind==='connect'){const p=treePoint(e),target=connectionTarget(p);clearConnectionDrag();if(target&&!g.ids.includes(target.id)&&(connectionTypes.some(([,kind])=>connectionPlan(g.ids,target.id,null,kind).valid)||advancedDragPossible(g.ids,target.id)))connectionMenu(e,g.ids,target.id);else if(target)$('status').textContent='No valid connection type for this target';return;}if(g?.kind==='node'){const m=svg.getScreenCTM();if(!m)return;const x=g.ax+Math.round((e.clientX-g.x)/m.a/sx),y=g.ay+Math.round((e.clientY-g.y)/m.d/sy);if(x!==g.ax||y!==g.ay){moveTo(g.id,x,y);}else draw();}});$('minimap').addEventListener('pointerdown',e=>{const m=$('minimap').getScreenCTM();if(!m)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());view[0]=p.x-view[2]/2;view[1]=p.y-view[3]/2;camera();});
$('plus').onclick=()=>zoom(.8);$('minus').onclick=()=>zoom(1.25);$('fit').onclick=fit;$('scan').onclick=()=>send('scan');$('side').onclick=()=>send('side');$('toggleInspector').onclick=()=>{const hidden=document.body.classList.toggle('inspectorHidden');$('toggleInspector').setAttribute('aria-pressed',String(!hidden));};$('org').onchange=()=>{if(!busy){busy=true;send('org',{org:$('org').value});}};$('apply').onclick=()=>{if(formDirty){flushForm();return;}if(!busy)send('raw',{raw:$('raw').value});};$('balance').onclick=()=>{if(!busy&&checks.size){$('details').textContent='Analyzing…';send('balance',{selected:[...checks],request:++balanceRequest});}};
for(const a of ['x','y']){const cap=a.toUpperCase(),key='show'+cap,field=$('guide'+cap);$('toggleGuide'+cap).onclick=()=>{if(busy)return;guideValues={...guideValues,[key]:!guideValues[key]};renderGuides();saveGuides();};field.onchange=()=>{const v=Number(field.value);if(!busy&&guideValues[key]&&field.value!==''&&guideValid(v)){guideValues={...guideValues,[a]:v};renderGuides();saveGuides();}else syncGuideInputs();};}
$('grid').onclick=()=>{gridOn=!gridOn;$('grid').setAttribute('aria-pressed',String(gridOn));renderGrid();};
function requestHeadingOptions(){if($('headingOverlay').hidden)return;$('addHeading').disabled=true;post('headingOptions',{request:++headingRequest});}
$('headers').onclick=()=>{renderHeaders();$('headingError').textContent='';$('headingOverlay').hidden=false;headingKeyEdited=false;requestHeadingOptions();};$('closeHeaders').onclick=()=>{$('headingOverlay').hidden=true;};$('headingKey').oninput=()=>headingKeyEdited=true;$('headingName').oninput=()=>{$('headingPreview').textContent=$('headingName').value;};$('addHeading').onclick=()=>{if(busy)return;const name=$('headingName').value.trim(),key=$('headingKey').value.trim(),x=Number($('headingX').value),locFile=$('headingLoc').value;if(!name||!/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(key)||$('headingX').value===''||!Number.isSafeInteger(x)||!locFile){$('headingError').textContent='Enter a display name, valid key, integer column and localization file.';return;}$('headingError').textContent='';headingKeyEdited=false;send('header',{action:'add',key,name,x,locFile});};
$('balancePanel').onclick=()=>{renderPath();$('balanceOverlay').hidden=false;};$('closeBalance').onclick=()=>{$('balanceOverlay').hidden=true;};$('clearPath').onclick=()=>{checks.clear();pathChanged();};
function moveTo(id,x,y){if(formDirty){flushForm();draw();return;}if(busy||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)){draw();return;}if(state.info.traits.some(t=>t.id!==id&&!t.initial&&t.ax===x&&t.ay===y)){$('status').textContent='Position already occupied';draw();return;}send('move',{trait:id,x,y});}
$('savepos').onclick=()=>{if(formDirty){flushForm();return;}if(trait&&$('posX').value!==''&&$('posY').value!=='')moveTo(trait.id,Number($('posX').value),Number($('posY').value));};
$('savedeps').onclick=()=>{if(formDirty){flushForm();return;}if(busy||!trait)return;const dependencies={};for(const d of $('deps').querySelectorAll('[data-kind]'))dependencies[d.dataset.kind]=[...d.querySelectorAll('input[type=checkbox]:checked')].map(c=>c.value);send('dependencies',{dependencies});};
svg.addEventListener('keydown',e=>{if(!trait?.editable||trait.initial||busy||rawDirty()||placement)return;const shift={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(shift){e.preventDefault();if(groupSelection.size>1)stageGroupMove(groupItems().map(t=>({id:t.id,x:t.ax+shift[0],y:t.ay+shift[1]})));else moveTo(trait.id,trait.ax+shift[0],trait.ay+shift[1]);}});
$('savevalues').onclick=()=>{if(formDirty){flushForm();return;}if(busy)return;const values=[...$('modifiers').querySelectorAll('input:not(:disabled)')].filter(n=>n.value!==n.dataset.original).map(n=>({block:n.dataset.block,key:n.dataset.key,value:n.value}));if(values.length)send('values',{values});};$('savereview').onclick=()=>{if(!busy)send('review',{status:$('review').value,notes:$('notes').value});};
function renderBalance(data){const d=$('details');d.replaceChildren();d.append(html('div',`${data.selected} / ${data.total_traits} selected`));for(const x of data.issues||[])d.append(html('div',x));const groups=new Map();for(const x of data.totals||[]){if(!groups.has(x.scope))groups.set(x.scope,[]);groups.get(x.scope).push(x);}for(const [scope,rows] of groups){const g=html('details',undefined,'balanceGroup');g.append(html('summary',scope.replace(/_/g,' ')+' · '+rows.length));for(const x of rows){const row=html('div',undefined,'balanceRow');row.append(html('span',x.modifier.replace(/_/g,' ')),html('b',String(x.sum)));g.append(row);}d.append(g);}d.append(html('div',data.note||''));}
function refreshDraftCards(oldInfo,newInfo){if(!oldInfo||!newInfo||oldInfo.traits.length!==newInfo.traits.length||JSON.stringify(oldInfo.headers)!==JSON.stringify(newInfo.headers))return false;const old=new Map(oldInfo.traits.map(t=>[t.id,t]));for(const t of newInfo.traits){const prior=old.get(t.id);if(!prior||prior.ax!==t.ax||prior.ay!==t.ay||JSON.stringify(prior.rules)!==JSON.stringify(t.rules)||JSON.stringify(prior.exclusive)!==JSON.stringify(t.exclusive))return false;}for(const t of newInfo.traits){if(JSON.stringify(old.get(t.id))===JSON.stringify(t))continue;const node=[...svg.querySelectorAll('.node')].find(n=>n.dataset.id===t.id);if(!node)return false;node.replaceWith(makeNode(t));}refreshSelection();return true;}
function draftLabels(active){const hide=active&&draft?.batch;for(const id of ['saveLoc','savepos','savevalues','savedeps','apply'])$(id).hidden=!!hide;const labels={saveLoc:['Apply localization','Update draft localization'],savepos:['Apply','Update draft position'],savevalues:['Apply modifier values','Update draft values'],modApply:['Apply selected','Add to draft'],savedeps:['Apply dependencies','Update draft links'],apply:['Apply manual trait edit','Update draft code']};for(const [id,pair] of Object.entries(labels))$(id).textContent=pair[active?1:0];}
for(const id of ['locName','modifiers','posX','posY'])$(id).addEventListener('input',scheduleForm);
$('deps').addEventListener('change',e=>{if(e.target.type==='checkbox')scheduleForm();});
$('draftApply').onclick=()=>{if(!busy&&(draft||formDirty))send('draftApply');};
$('draftReview').onclick=()=>{if(!busy&&(draft||formDirty))send('draftApply',{review:true});};
$('draftDiscard').onclick=()=>{if(!applying&&!proposal&&(draft||formDirty)){clearTimeout(autoTimer);queuedAction=null;send('draftDiscard',{confirm:true});}};
document.addEventListener('keydown',e=>{if($('settingsDialog').open||$('scopeDialog').open||$('diagnosticDialog').open||!$('rawEditorOverlay').hidden)return;const key=e.key.toLowerCase(),textTarget=e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])');if(!textTarget&&selectedEdge&&key==='delete'&&treeShortcutsAvailable(true)){e.preventDefault();e.stopImmediatePropagation();removeSelectedEdge();return;}if(!textTarget&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('connectionMenu').hidden&&['1','2','3','4'].includes(key)){const b=$('connectionMenu').querySelector('[data-shortcut="'+key+'"]');if(b&&!b.disabled){e.preventDefault();e.stopImmediatePropagation();b.click();}return;}if(e.key==='Escape'&&!textTarget){hideClipboardFeedback();if(pasteAfterCopy){pasteAfterCopy=false;e.preventDefault();e.stopImmediatePropagation();return;}if(selectedEdge||!$('connectionMenu').hidden){e.preventDefault();e.stopImmediatePropagation();clearEdgeSelection();return;}if(placement||gesture||alignmentPreview){e.preventDefault();e.stopImmediatePropagation();cancelPlacement();gesture=null;alignmentPreview=null;draw();return;}if(!proposal&&['createOverlay','headingOverlay','iconOverlay','balanceOverlay','traitMenu','connectionMenu'].every(id=>$(id).hidden)){e.preventDefault();e.stopImmediatePropagation();if(connectMode){connectMode=false;$('connect').setAttribute('aria-pressed','false');draw();}else if(!rawDirty()){groupSelection.clear();select(null,false);refreshSelection();}return;}}if(!textTarget&&(e.ctrlKey||e.metaKey)&&!e.altKey&&treeShortcutsAvailable()&&['c','v','a','d'].includes(key)&&(svg.contains(document.activeElement)||(key==='c'&&selectionIds().length&&!window.getSelection()?.toString())||(key==='v'&&(visualClip||copyPending))||(key==='d'&&selectionIds().length))){e.preventDefault();e.stopPropagation();if(key==='c')copySelected();else if(key==='v')pasteCopied();else if(key==='d')duplicateSelection();else{groupSelection=new Set((state?.info?.traits||[]).filter(t=>t.editable&&!t.initial).map(t=>t.id));if(!groupSelection.has(trait?.id)&&groupItems()[0])select(groupItems()[0],true);refreshSelection();}return;}if(!textTarget&&key==='delete'&&svg.contains(document.activeElement)&&treeShortcutsAvailable()){e.preventDefault();deleteSelection();return;}if(draft?.batch&&!textTarget&&(e.ctrlKey||e.metaKey)&&!e.altKey&&(key==='z'||key==='y')){e.preventDefault();e.stopPropagation();draftHistory(key==='y'||e.shiftKey?'redo':'undo');return;}if(e.ctrlKey&&e.key==='Enter'&&(draft||formDirty)&&!proposal){e.preventDefault();$('draftApply').click();}});
function decideProposal(choice){if(!proposal||proposal.deciding)return;proposal.deciding=true;$('proposalApply').disabled=$('proposalCancel').disabled=true;send('reviewDecision',{id:proposal.id,choice});}
$('proposalApply').onclick=()=>decideProposal('Apply');$('proposalCancel').onclick=()=>decideProposal('Cancel');
window.addEventListener('message',e=>{const m=e.data;if(m.type==='connectionValidate'){handleConnectionValidation(m);return;}if(m.type==='rawValidate'||m.type==='rawOptions'){handleRawResponse(m);return;}if(m.type==='groupCopied'){if(m.clip.org!==state?.org||m.request!==clipRequest)return;copyPending=false;visualClip={...m.clip,request:m.request,items:m.clip.items.map(t=>({...t,preview:copyPreview.get(t.id)?.preview}))};const queuedPaste=pasteAfterCopy;pasteAfterCopy=false;const intent=clipIntent;clipIntent=null;if(intent){busy=false;if(intent.org!==state.org||intent.version!==state.version){$('status').textContent='Source changed; duplicate canceled';return;}finishDuplicate(intent);}else{showClipboard();if(queuedPaste)pasteCopied();}refreshSelection();return;}if(m.type==='traitCopied'){traitClipboard=m.clip;$('status').textContent='Copied '+m.clip.name;return;}if(m.type==='headingOptions'){if(m.request!==headingRequest||$('headingOverlay').hidden)return;if(!headingKeyEdited)$('headingKey').value=m.key;const previous=$('headingLoc').value;$('headingLoc').replaceChildren();const blank=html('option','Choose English localization file…');blank.value='';$('headingLoc').append(blank);for(const rel of m.options){const o=html('option',rel);o.value=rel;$('headingLoc').append(o);}$('headingLoc').value=m.options.includes(previous)?previous:m.preferred||'';$('addHeading').disabled=!m.options.length;return;}if(m.type==='restoreInput'){if(!m.input||(!m.stale&&inputId===m.input.id))return;const t=state?.info?.traits.find(a=>a.id===m.input.trait);if(!t){formDirty=true;$('draftBar').hidden=false;$('draftApply').disabled=$('draftReview').disabled=true;statusDraft('Pending input belongs to a missing trait — discard to continue');return;}restoring=true;formDirty=false;select(t,false,true);const f=m.input.form;$('locName').value=f.name;$('locDesc').value='';for(const n of $('modifiers').querySelectorAll('input:not(:disabled)')){const v=f.values.find(v=>v.block===n.dataset.block&&v.key===n.dataset.key);if(v)n.value=v.value;}if(f.positionInput){$('posX').value=f.positionInput[0];$('posY').value=f.positionInput[1];}if(f.dependencies)for(const g of $('deps').querySelectorAll('[data-kind]'))for(const c of g.querySelectorAll('input[type=checkbox]'))c.checked=(f.dependencies[g.dataset.kind]||[]).includes(c.value);if(f.raw!==undefined)$('raw').value=f.raw;inputId=m.input.id;formDirty=true;restoring=false;$('draftBar').hidden=false;statusDraft(m.stale?'Source changed — pending input preserved':'Restored pending input');if(m.stale){$('draftApply').disabled=$('draftReview').disabled=true;}else{clearTimeout(autoTimer);autoTimer=setTimeout(flushForm,350);}return;}if(m.type==='draftOrphan'){$('draftOverview').hidden=true;busy=false;applying=false;$('fields').inert=false;draft={token:null,stale:true};$('draftBar').hidden=false;$('draftSummary').textContent=m.message;$('draftApply').disabled=$('draftReview').disabled=true;return;}if(m.type==='draftClosed'){$('draftOverview').hidden=true;$('draftOverview').open=false;groupEditCamera=false;rawPending=false;rawTarget=null;rawValid=false;if(!$('rawEditorOverlay').hidden)closeRawEditor();$('fields').inert=false;formDirty=false;autoFlight=false;applying=false;inputId=null;flightId=null;$('draftApply').disabled=$('draftReview').disabled=false;queuedAction=null;clearTimeout(autoTimer);draft=null;historyButtons();draftLabels(false);$('draftBar').hidden=true;if(state&&baseInfo)state.info=baseInfo;return;}if(m.type==='draftBlocked'){busy=false;$('status').textContent=m.message;$('org').value=state.org;return;}if(m.type==='draftState'){closeTraitSearch();renderDraftOverview(m);clearEdgeSelection();if(rawPending){rawPending=false;rawTarget=null;rawValid=false;}groupSelection=new Set([...groupSelection].filter(id=>m.info.traits.some(t=>t.id===id&&t.editable&&!t.initial)));$('fields').inert=false;const oldInfo=state.info;const saved=autoFlight&&flightId===inputId;autoFlight=false;applying=false;if(saved&&!formError)formDirty=false;draft=m;state.info=m.info;busy=!!proposal;$('draftBar').hidden=false;$('draftSummary').textContent=m.batch?`${m.summary.changed} modified/new · ${m.summary.created} new · ${m.summary.deleted} deleted${m.summary.headings?' · '+m.summary.headings+' heading changes':''}${m.summary.scopeChanged?' · organization scope changed':''}${m.summary.mioSettings?' · MIO settings changed':''}${m.summary.newMio?' · New MIO: '+m.summary.newMio:''} · ${m.files.join(' + ')}`:`${m.name} · 1 trait · ${m.summary.modifiers} modifiers · ${m.summary.links} links · ${m.summary.keys} localization keys`;$('draftTitle').textContent=m.batch?'Unsaved Changes':'Unsaved Draft';const warnings=[...(m.stale?['Source or localization changed — draft preserved.']:[]),...(m.errors||[]),...(m.warnings||[])];$('draftWarnings').textContent=warnings.join('\n');$('draftWarningCount').textContent=warnings.length+' diagnostics';$('draftWarningsBox').hidden=!warnings.length;$('draftApply').disabled=$('draftReview').disabled=m.stale||!!m.errors?.length||m.hasChanges===false;historyButtons();statusDraft(m.stale?'Conflict detected':m.lastError||formError||(formDirty?'Saving pending input…':m.hasChanges===false?'No staged changes — Redo available':'Draft saved locally'));const t=m.info.traits.find(t=>t.id===m.token)||m.info.traits.find(t=>t.id===lastTrait);if(!formDirty){select(t||null,false,false);if(!refreshDraftCards(oldInfo,m.info))draw();if(!preserveCamera&&!groupEditCamera&&t?.newDraft&&!oldInfo?.traits.some(a=>a.id===t.id)){const x=t.ax*sx,y=t.ay*sy;if(x<view[0]||x>view[0]+view[2]||y<view[1]||y>view[1]+view[3]){view[0]=x-view[2]/2;view[1]=y-view[3]/2;camera();}}}else if(!formError){clearTimeout(autoTimer);autoTimer=setTimeout(flushForm,350);}if(!$('headingOverlay').hidden){renderHeaders();requestHeadingOptions();}draftLabels(true);$('stats').textContent=`${baseInfo?.traits.length||0} traits + ${m.batch?m.summary.created:1} new drafts${m.batch?' · '+(m.summary.changed-m.summary.created)+' modified':''}`;if(!m.batch&&t){for(const id of ['childTrait','siblingTrait','duplicateTrait','deleteTrait','openLoc','savereview'])$(id).disabled=true;}preserveCamera=false;groupEditCamera=false;if(queuedAction&&!formDirty&&!formError){const q=queuedAction;queuedAction=null;send(q.type,q.extra);}return;}if(m.type==='reviewProposal'){proposal={id:m.id,deciding:false};busy=true;gesture=null;$('proposalTitle').textContent=m.title;$('proposalFiles').textContent=m.files.join(' · ')+' — review the Diff tabs';$('proposalApply').disabled=$('proposalCancel').disabled=false;$('proposalBar').hidden=false;return;}if(m.type==='reviewClosed'){if(proposal?.id===m.id){proposal=null;$('proposalBar').hidden=true;}return;}if(m.type==='state'){closeTraitSearch();clearEdgeSelection();if(m.uiPrefs){applyUiPrefs(m.uiPrefs);}const changed=lastOrg!==m.org;if(changed){hideClipboardFeedback();copyPending=false;pasteAfterCopy=false;groupSelection.clear();visualClip=null;placement=null;lastPointer=null;clipIntent=null;clipboardFlash=false;syncGroupToolbar();}else if(!draft)groupSelection=new Set([...groupSelection].filter(id=>m.info?.traits.some(t=>t.id===id&&t.editable&&!t.initial)));if(rawTarget&&!rawPending&&(rawTarget.version!==m.version||rawTarget.org!==m.org)&&rawDirty()){rawTarget.stale=true;setRawStatus('Source changed — reset input before editing','rawInvalid');rawValid=false;syncRawButtons();}const id=Object.hasOwn(m,'selected')?m.selected:(changed?null:lastTrait),selectionChanged=id!==lastTrait;lastOrg=m.org;baseInfo=m.info;const prevInfo=state?.info;state=m;if(draft&&!changed&&prevInfo)state.info=prevInfo;busy=!!proposal;if(changed){guideValues={x:guideValid(m.guides?.x)?m.guides.x:9,y:guideValid(m.guides?.y)?m.guides.y:Math.ceil(Math.max(0,...(m.info?.traits||[]).map(t=>t.ay))),showX:m.guides?.showX!==false,showY:m.guides?.showY!==false};syncGuideInputs();}if($('status').textContent==='Synchronizing code…')$('status').textContent=scanStatus;if(changed)checks.clear();else checks=new Set([...checks].filter(id=>m.info?.traits.some(t=>t.id===id&&!t.initial)));balanceRequest++;$('details').textContent='';if(!$('headingOverlay').hidden&&!draft){renderHeaders();requestHeadingOptions();}if(!$('balanceOverlay').hidden)renderPath();$('org').replaceChildren(...m.ids.map(id=>{const o=html('option',id);o.value=id;return o;}));$('org').value=m.org;$('orgtitle').textContent=m.info?.display_name!==m.info?.id?m.info?.display_name:(m.org||'').replace(/_/g,' ');$('stats').textContent=`${m.info?.traits.length||0} traits · ${(m.info?.scope||[]).length} equipment scopes · ${m.info?.capacity||'default'} task capacity`;$('problemcount').textContent=`Diagnostics · ${m.info?.errors.length||0} errors · ${m.info?.warnings.length||0} warnings`;$('problems').textContent=[...(m.info?.errors||[]).map(x=>'ERROR: '+x),...(m.info?.warnings||[]).map(x=>'WARNING: '+x)].join('\n');if(!draft&&!formDirty){applying=false;$('fields').inert=false;select(m.info?.traits.find(t=>t.id===id)||null,false,true);}else busy=!!proposal;if(changed)fit();if(selectionChanged&&m.selected&&trait&&!draft&&!formDirty&&!preserveCamera&&!groupEditCamera){const x=trait.ax*sx,y=trait.ay*sy;if(x<view[0]||x>view[0]+view[2]||y<view[1]||y>view[1]+view[3]){view[0]=x-view[2]/2;view[1]=y-view[3]/2;camera();}}if(!draft&&!formDirty)preserveCamera=false;}else if(m.type==='selectTrait'){if(!busy&&!rawDirty()){const t=state?.info?.traits.find(t=>t.id===m.trait);if(t&&t.id!==trait?.id){select(t);const x=t.ax*sx,y=t.ay*sy;if(x-W/2<view[0]||x+W/2>view[0]+view[2]||y-H/2<view[1]||y+H/2>view[1]+view[3]){view[0]=x-view[2]/2;view[1]=y-view[3]/2;camera();}}}}else if(m.type==='navStatus'){$('status').textContent=m.message;}else if(m.type==='invalid'){busy=true;gesture=null;$('status').textContent=m.message;$('problems').textContent=m.message;}else if(m.type==='status'){scanStatus=m.message;$('status').textContent=m.message;}else if(m.type==='details'){if(m.request===balanceRequest)renderBalance(m.data);}else if(m.type==='createOptions'){if(creation&&m.request===createRequest){$('createLoc').replaceChildren();const blank=html('option','Choose English localization file…');blank.value='';$('createLoc').append(blank);for(const rel of m.options){const o=html('option',rel);o.value=rel;$('createLoc').append(o);}$('createLoc').value=m.preferred||'';$('confirmCreate').disabled=false;}}else if(m.type==='library'){if(m.request===iconRequest)renderIconLibrary(m.data);if(m.request===-modRequest)renderModResults(m.data);}else if(m.type==='reviewSaved'){state.reviews=m.reviews;draw();$('status').textContent='Review saved locally';}else if(m.type==='error'){copyPending=false;pasteAfterCopy=false;if(clipIntent)clipIntent=null;preserveCamera=false;groupEditCamera=false;if(rawPending){rawPending=false;rawValid=false;setRawStatus(m.message,'rawInvalid');syncRawButtons();}$('fields').inert=false;applying=false;if(autoFlight){autoFlight=false;formError=m.message;queuedAction=null;formDirty=true;}statusDraft(m.message);if(!$('headingOverlay').hidden)$('headingError').textContent=m.message;$('status').textContent=m.message;$('diagnostics').open=true;$('problems').textContent=m.message;busy=!!proposal;syncRawButtons();}});

let activeTab='general',creation=null,iconOffset=0,iconRequest=0,iconTotal=0,iconTimer=null,iconTrait=null;
function tab(name){if(rawDirty()&&name!=='advanced'){rawBlocked();return;}activeTab=name;for(const b of $('inspectorTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tab===name));for(const e of $('fields').querySelectorAll('[data-section]'))e.hidden=e.dataset.section!==name;if(name==='advanced'&&rawTarget){paintRaw();if(!rawValid&&!rawTarget.stale)requestRawValidation();syncRawButtons();}}
for(const b of $('inspectorTabs').querySelectorAll('button'))b.onclick=()=>tab(b.dataset.tab);tab('general');
function fillNewFields(t){$('locName').value=t.localized?t.display_name:title(t);$('locDesc').value='';$('locName').dataset.original=$('locName').value;$('locDesc').dataset.original=$('locDesc').value;$('locKey').textContent=t.name+' · '+(t.loc_sources||[]).join(', ');$('locDesc').disabled=true;for(const id of ['locName','saveLoc'])$(id).disabled=!t.editable||t.initial;$('openLoc').disabled=(t.loc_sources||[]).length!==1;for(const id of ['changeIcon','editEquipment','duplicateTrait','deleteTrait','addModifier'])$(id).disabled=!t.editable||t.initial;for(const id of ['childTrait','siblingTrait'])$(id).disabled=t.initial;}
$('saveLoc').onclick=()=>{if(formDirty){flushForm();return;}if(!busy&&trait)send('localization',{name:$('locName').value,description:trait?.description||''});};$('openLoc').onclick=()=>{if(!busy&&trait)send('openLoc');};$('editEquipment').onclick=()=>openScopeEditor('traits',trait?[trait.id]:[]);$('addModifier').onclick=()=>{if(!busy&&trait?.editable&&!trait.initial){modTrait=trait.id;modQueue=[];$('modLibrary').hidden=false;$('modQuery').value='';renderModQueue();requestMods();$('modQuery').focus();}};$('deleteTrait').onclick=()=>{if(!busy&&trait)send('delete');};
function nextCell(x,y,mode){const used=(a,b)=>state.info.traits.some(t=>!t.initial&&t.ax===a&&t.ay===b);let count=0;while(used(x,y)&&count++<1000){if(mode==='child')y++;else x++;}return [x,y];}
function copySelected(){requestCopy(selectionIds());}
function pasteCopied(point=null){if(copyPending&&!clipIntent){pasteAfterCopy=true;return;}if(!visualClip||visualClip.request!==clipRequest||visualClip.org!==state?.org||busy||formDirty||proposal||rawDirty()){$('status').textContent='Copy local traits from this organization first';return;}const first=visualClip.items[0];placement={x:point?.[0]??(lastPointer?Math.round(lastPointer.x/sx):first.x+1),y:point?.[1]??(lastPointer?Math.round(lastPointer.y/sy):first.y),clip:visualClip};hideClipboardFeedback();svg.focus({preventScroll:true});renderPlacement();}
function startCreate(mode='new',point=null){if((draft&&!draft.batch)||busy||formDirty||!state?.info)return;const t=trait;if(!['new','paste'].includes(mode)&&(!t||t.initial))return;if(mode==='paste'&&(!traitClipboard||traitClipboard.org!==state.org))return;let x=point?.[0]??Math.round((view[0]+view[2]/2)/sx),y=point?.[1]??Math.round((view[1]+view[3]/2)/sy);if(mode==='paste'){x=point?.[0]??traitClipboard.x+1;y=point?.[1]??traitClipboard.y;}else if(mode!=='new'){x=t.ax+(mode==='child'?0:1);y=t.ay+(mode==='child'?1:0);}[x,y]=nextCell(x,y,mode);creation={mode,trait:mode==='paste'?traitClipboard.id:t?.id,org:state.org,version:state.version,tokenEdited:false};$('createTitle').textContent=({new:'New trait',child:'Add child trait',sibling:'Add sibling trait',duplicate:'Duplicate trait',paste:'Paste copied trait'})[mode];$('createHint').textContent=mode==='child'?'Parent: '+title(t):mode==='duplicate'||mode==='paste'?'Copies code and modifiers; excludes mutual exclusion and relative position links.':mode==='sibling'?'Copies ordinary parent requirements only.':'No parent initially.';$('createName').value=mode==='paste'?traitClipboard.name+' Copy':mode==='duplicate'?title(t)+' Copy':'';$('createDesc').value='';$('createDesc').disabled=true;$('createX').value=x;$('createY').value=y;generateToken();$('createLoc').replaceChildren(html('option','Loading localization files…'));$('confirmCreate').disabled=true;for(const id of ['inheritIcon','inheritEquipment','inheritOnComplete','inheritAI','inheritModifiers']){$(id).disabled=['new','duplicate','paste'].includes(mode);$(id).checked=mode==='paste'||mode==='duplicate'||(mode==='child'&&id!=='inheritModifiers')||(mode==='sibling'&&id==='inheritIcon'&&!!t?.icon);}if(mode!=='paste'&&!t?.icon)$('inheritIcon').checked=false;send('createOptions',{trait:mode==='new'?null:creation.trait,request:++createRequest});$('createOverlay').hidden=false;$('createName').focus();}
function generateToken(){if(!creation||creation.tokenEdited)return;const part=$('createName').value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');let token=part?state.org+'_'+part:'';if(creation.mode==='paste'&&token){const base=token;let n=2;while(state.info.traits.some(t=>t.id===token))token=base+'_'+n++;}$('createToken').value=token;}
$('createName').oninput=generateToken;$('createToken').oninput=()=>{if(creation)creation.tokenEdited=true;};$('closeCreate').onclick=()=>{$('createOverlay').hidden=true;creation=null;};$('newTrait').onclick=()=>startCreate();$('childTrait').onclick=()=>startCreate('child');$('siblingTrait').onclick=()=>startCreate('sibling');$('duplicateTrait').onclick=()=>startCreate('duplicate');
$('confirmCreate').onclick=()=>{if(!creation||busy)return;const token=$('createToken').value.trim(),name=$('createName').value.trim(),x=Number($('createX').value),y=Number($('createY').value);if(!name||!/^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/.test(token)||!$('createX').value||!$('createY').value||!Number.isSafeInteger(x)||!Number.isSafeInteger(y)){$('createHint').textContent='Enter a valid name, token and integer coordinates.';return;}if(creation.org!==state.org||creation.version!==state.version){$('createHint').textContent='Source changed; reopen this dialog.';return;}if(state.info.traits.some(t=>t.id===token||(!t.initial&&t.ax===x&&t.ay===y))){$('createHint').textContent='Token or position already exists.';return;}if(!$('createLoc').value){$('createHint').textContent='Select an English localization file.';return;}send('create',{draft:true,mode:creation.mode,trait:creation.trait,name,token,x,y,description:'',locFile:$('createLoc').value,rememberLoc:$('rememberLoc').checked,inheritIcon:!$('inheritIcon').disabled&&$('inheritIcon').checked,inheritEquipment:!$('inheritEquipment').disabled&&$('inheritEquipment').checked,inheritOnComplete:!$('inheritOnComplete').disabled&&$('inheritOnComplete').checked,inheritAI:!$('inheritAI').disabled&&$('inheritAI').checked,inheritModifiers:!$('inheritModifiers').disabled&&$('inheritModifiers').checked});$('createOverlay').hidden=true;creation=null;};
function showTraitMenu(e,t){const menu=$('traitMenu');menu.replaceChildren();const options=t?[['Add child trait',()=>startCreate('child'),!t.initial],['Add sibling trait',()=>startCreate('sibling'),!t.initial],['Duplicate with options…',()=>startCreate('duplicate'),t.editable&&!t.initial],['Select descendants',()=>selectBranch(t,'down'),true],['Select prerequisites',()=>selectBranch(t,'up'),true],['Select connected branch',()=>selectBranch(t,'both'),true],['Copy selection',copySelected,selectionIds().length>0],['Duplicate selection',duplicateSelection,selectionIds().length>0],['Paste copied trait',()=>pasteCopied(),visualClip?.org===state.org],['Browse icons',openIcons,t.editable&&!t.initial],['Delete selection',deleteSelection,selectionIds().length>0]]:[['New trait here',()=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());startCreate('new',[Math.round(p.x/sx),Math.round(p.y/sy)]);},true],['Paste copied trait here',()=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());pasteCopied([Math.round(p.x/sx),Math.round(p.y/sy)]);},visualClip?.org===state.org]];for(const [label,action,enabled] of options){const b=html('button',label);b.disabled=!enabled;b.onclick=()=>{menu.hidden=true;action();};menu.append(b);}menu.hidden=false;menu.style.left=Math.max(0,Math.min(e.clientX,window.innerWidth-menu.offsetWidth-5))+'px';menu.style.top=Math.max(0,Math.min(e.clientY,window.innerHeight-menu.offsetHeight-5))+'px';}
svg.addEventListener('contextmenu',e=>{e.preventDefault();if(!busy&&!formDirty&&!rawDirty()&&(!draft||draft.batch)&&state?.info)showTraitMenu(e,null);});document.addEventListener('pointerdown',e=>{if(!e.target.closest('#traitMenu'))$('traitMenu').hidden=true;});document.addEventListener('keydown',e=>{if($('settingsDialog').open||$('scopeDialog').open||$('diagnosticDialog').open||!$('rawEditorOverlay').hidden)return;if(e.key==='Escape'){if(proposal){decideProposal('Cancel');return;}$('traitMenu').hidden=true;$('createOverlay').hidden=true;$('iconOverlay').hidden=true;}});
function openIcons(){if(busy||!trait?.editable||trait.initial)return;iconTrait=trait.id;iconOffset=0;$('iconQuery').value='';$('allIcons').checked=false;$('iconOverlay').hidden=false;requestIcons();}
function requestIcons(){$('iconLibrary').textContent='Loading previews…';send('library',{kind:'icon',query:$('iconQuery').value,all:$('allIcons').checked,available:$('availableIcons').checked,category:$('iconCategory').value,offset:iconOffset,request:++iconRequest});}
function renderIconLibrary(data){if($('iconOverlay').hidden)return;iconTotal=data.total;$('iconCount').textContent=data.total?`${data.offset+1}–${Math.min(data.total,data.offset+data.limit)} / ${data.total}`:'No icons';$('iconPrev').disabled=iconOffset===0;$('iconNext').disabled=iconOffset+data.limit>=data.total;const lib=$('iconLibrary');lib.replaceChildren();for(const r of data.rows){if($('availableIcons').checked&&!r.preview.data)continue;const b=html('button',undefined,'iconTile');b.title=r.id+'\n'+r.source+'\n'+r.preview.status;if(r.preview.data){const img=html('img');img.src=r.preview.data;img.alt='';b.append(img);}else b.append(html('span','?','iconMissing'));b.append(html('span',r.id.replace(/^GFX_(?:generic_mio_trait_icon_|generic_mio_department_icon_|)/,'').replace(/_/g,' ')));if(!r.preview.data)b.append(html('small',r.preview.status));b.disabled=!r.preview.data;b.onclick=()=>{if(trait?.id===iconTrait&&!busy&&r.preview.data){send('icon',{icon:r.id});$('iconOverlay').hidden=true;}};lib.append(b);}if(!lib.children.length)lib.append(html('p',data.total?'No renderable icons on this page. Try Next, disable Available only, or check the game root.':'No matching icons. Check the game root and Rescan.','notice'));}
$('changeIcon').onclick=openIcons;$('preview').onclick=openIcons;$('closeIcons').onclick=()=>{$('iconOverlay').hidden=true;};$('iconQuery').oninput=()=>{clearTimeout(iconTimer);iconOffset=0;iconTimer=setTimeout(requestIcons,220);};$('allIcons').onchange=()=>{iconOffset=0;requestIcons();};$('iconPrev').onclick=()=>{iconOffset=Math.max(0,iconOffset-36);requestIcons();};$('iconNext').onclick=()=>{if(iconOffset+36<iconTotal){iconOffset+=36;requestIcons();}};
function closeTraitSearch(){$('traitSearchResults').hidden=true;$('traitSearch').setAttribute('aria-expanded','false');}
function renderTraitSearch(reset=true){
 const input=$('traitSearch'),list=$('traitSearchResults'),q=input.value.trim().toLowerCase();if(!q||!state?.info){closeTraitSearch();return;}
 if(reset){searchMatches=state.info.traits.filter(t=>title(t).toLowerCase().includes(q)||t.id.toLowerCase().includes(q));searchIndex=0;}
 list.replaceChildren(html('small',searchMatches.length+' matching traits'));list.hidden=false;input.setAttribute('aria-expanded','true');
 for(const [i,t] of searchMatches.entries()){const btn=html('button',undefined,'searchResult');btn.classList.toggle('searchActive',i===searchIndex);btn.append(html('span',title(t)),html('small',t.id));btn.onmousedown=e=>e.preventDefault();btn.onclick=()=>jumpToTrait(t.id);list.append(btn);}
 list.querySelector('.searchActive')?.scrollIntoView({block:'nearest'});
}
function jumpToTrait(id){
 const t=state?.info?.traits.find(a=>a.id===id);if(!t||busy||formDirty||rawDirty()||proposal||draft&&!draft.batch)return;
 groupSelection.clear();select(t,true);if(trait?.id!==id)return;view[0]=t.ax*sx-view[2]/2;view[1]=t.ay*sy-view[3]/2;camera();closeTraitSearch();svg.focus({preventScroll:true});
}
$('traitSearch').oninput=()=>renderTraitSearch();$('traitSearch').onfocus=()=>renderTraitSearch();
$('traitSearch').onkeydown=e=>{
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeTraitSearch();return;}
 if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return;e.preventDefault();e.stopPropagation();
 if($('traitSearchResults').hidden){renderTraitSearch();if(e.key!=='Enter')return;}
 if(e.key==='Enter'){if(searchMatches[searchIndex])jumpToTrait(searchMatches[searchIndex].id);return;}
 if(searchMatches.length){searchIndex=(searchIndex+(e.key==='ArrowDown'?1:-1)+searchMatches.length)%searchMatches.length;renderTraitSearch(false);}
};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.traitSearchWrap'))closeTraitSearch();});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='f'&&!e.target?.closest?.('input,textarea,select,[contenteditable]')&&treeShortcutsAvailable()){e.preventDefault();e.stopPropagation();$('traitSearch').focus();$('traitSearch').select();}});
$('highlightDeps').onclick=()=>{highlightDependencies=!highlightDependencies;$('highlightDeps').setAttribute('aria-pressed',String(highlightDependencies));refreshDependencyHighlight();};
function refreshDependencyHighlight(){
 const active=highlightDependencies&&trait?.id,ts=state?.info?.traits||[],by=new Map(ts.map(t=>[t.id,t])),down=new Map(),edges=new Set(),nodes=new Set();
 for(const t of ts)for(const p of t.parents||[]){if(!down.has(p))down.set(p,[]);down.get(p).push(t.id);}
 if(active){for(const direction of ['up','down']){const queue=[active],seen=new Set();while(queue.length){const id=queue.pop();if(seen.has(id)||!by.has(id))continue;seen.add(id);nodes.add(id);for(const n of direction==='up'?by.get(id).parents||[]:down.get(id)||[]){edges.add(JSON.stringify(direction==='up'?[n,id]:[id,n]));queue.push(n);}}}}
 for(const n of svg.querySelectorAll('.node'))n.classList.toggle('dependencyDim',!!active&&!nodes.has(n.dataset.id));
 for(const n of svg.querySelectorAll('.edge,.advancedCount'))n.classList.toggle('dependencyDim',!!active&&(n.dataset.kind==='mutually_exclusive'||!edges.has(JSON.stringify([n.dataset.from,n.dataset.to]))));
}
function renderDraftOverview(m){
 const d=$('draftOverview'),content=$('draftOverviewContent');d.hidden=!m.batch||!m.overview;content.replaceChildren();if(d.hidden)return;
 for(const [key,label] of [['added','Added'],['modified','Modified'],['deleted','Deleted'],['positions','Position changes'],['dependencies','Dependency changes']]){
   const ids=m.overview[key]||[],section=html('details');section.append(html('summary',label+' · '+ids.length));if(ids.length){for(const id of ids){const t=m.info.traits.find(a=>a.id===id),row=html('div',t?title(t):id);row.title=id;section.append(row);}}else section.append(html('small','None'));content.append(section);
 }
 content.append(html('small','Heading changes: '+(m.summary.headings||0)));content.append(html('small','Files: '+m.files.join(' · ')));
}

function layoutModifierRows(entries,maxWidth,measure,limit=5){
 const wrapped=entries.map(entry=>{const rows=[];let line='';for(const word of entry.split(/\s+/)){const next=line?line+' '+word:word;if(line&&measure(next)>maxWidth){rows.push(line);line=word;}else line=next;}if(line)rows.push(line);return rows.length>=limit?[entry]:rows;});
 if(wrapped.reduce((n,r)=>n+r.length,0)<=limit)return {rows:wrapped.flat(),hidden:0};
 const rows=[];let shown=0;for(const group of wrapped){if(rows.length+group.length>limit-1)break;rows.push(...group);shown++;}return {rows,hidden:entries.length-shown};
}
let modifierMeasure=null;
function appendCardModifiers(g,t){
 if(!modifierMeasure)modifierMeasure=document.createElement('canvas').getContext('2d');
 const width=W-20,measure=s=>{if(!modifierMeasure)return s.length*6.8;modifierMeasure.font='12px '+getComputedStyle(svg).fontFamily;return modifierMeasure.measureText(s).width;};
 const result=layoutModifierRows(modifierLines(t),width,measure);const rows=[...result.rows];if(result.hidden)rows.push('+ '+result.hidden+' more');
 for(const [i,s] of rows.entries()){const n=el('text',{x:-W/2+10,y:-H/2+102+i*18,class:'cardModifier'},s);if(measure(s)>width){n.setAttribute('textLength',width);n.setAttribute('lengthAdjust','spacingAndGlyphs');}g.append(n);}
}
function modifierLines(t){return Object.entries(t.bonuses||{}).flatMap(([block,values])=>Object.entries(values).map(([k,v])=>`${block==='equipment_bonus'?'E':block==='production_bonus'?'P':'O'} · ${k.replace(/_/g,' ')}: ${typeof v==='string'?v:'[complex]'}`));}
function remapCardCamera(view,baseWidth,oldX,oldY,newX,newY){
 const [x,y,w,h]=view,ratio=newX/oldX;
 const cx=(x+w/2)*ratio,cy=(y+h/2)*newY/oldY;
 const width=w*ratio,height=h*ratio;
 return {view:[cx-width/2,cy-height/2,width,height],baseWidth:baseWidth*ratio};
}
$('cardMode').onchange=()=>{
 const next=$('cardMode').value;
 if(next===cardMode)return;
 const [newX,newY,newW,newH]=next==='detailed'?[300,250,268,220]:[206,136,176,100];
 if(fitPending){cardMode=next;[sx,sy,W,H]=[newX,newY,newW,newH];draw();fit();return;}
 const mapped=remapCardCamera(view,baseWidth,sx,sy,newX,newY);
 cardMode=next;[sx,sy,W,H]=[newX,newY,newW,newH];view=mapped.view;baseWidth=mapped.baseWidth;draw();
};
$('connect').onclick=()=>{clearEdgeSelection();connectMode=!connectMode;$('connect').setAttribute('aria-pressed',String(connectMode));draw();};

function edgeMatches(n,edge){return edge&&n.dataset.from===edge.from&&n.dataset.to===edge.to&&n.dataset.kind===edge.kind&&(edge.kind!=='parent'||Number(n.dataset.group)===edge.index);}
function refreshEdgeSelection(){for(const n of svg.querySelectorAll('.edge'))n.classList.toggle('edgeSelected',!!edgeMatches(n,selectedEdge));}
function clearEdgeSelection(){clearTimeout(advancedTimer);selectedEdge=null;connectionContext=null;connectionRequest++;$('connectionMenu').hidden=true;refreshEdgeSelection();}
function treeShortcutsAvailable(allowConnectionMenu=false){
 return !$('settingsDialog').open&&!$('scopeDialog').open&&!$('diagnosticDialog').open&&!$('gamePreviewDialog').open&&!proposal&&!busy&&!rawDirty()&&!formDirty&&['createOverlay','headingOverlay','iconOverlay','balanceOverlay','traitMenu','rawEditorOverlay',...(allowConnectionMenu?[]:['connectionMenu'])].every(id=>$(id).hidden);
}
function drawEdge(p,t,kind,style,index=null,rule=null){
 const result=routeResult(p,t,kind,index),d=result?.d||route(p,t),attrs={'data-from':p.id,'data-to':t.id,'data-kind':kind,...(index===null?{}:{'data-group':index})};
 const path=el('path',{...attrs,d,class:'edge'+style+(result?.fallback?' routingFallback':''),...(kind==='mutually_exclusive'?{}:{'marker-end':'url(#'+(kind==='parent'?'advancedArrow':style.includes('any')?'alternativeArrow':'requiredArrow')+')'})});
 if(rule&&kind==='parent')path.append(el('title',{},rule.needed+' of '+rule.tokens.length+' parents (group '+(index+1)+')'));svg.append(path);if(rule&&kind==='parent'&&p.id===rule.tokens[0]){const label=el('text',{...attrs,class:'advancedCount','text-anchor':'middle','pointer-events':'none'},rule.needed+'/'+rule.tokens.length);svg.append(label);positionAdvancedCount(label,path);}
 const hit=el('path',{...attrs,d,class:'edgeHit'});
 hit.addEventListener('pointerdown',e=>{if(e.button===0){e.stopPropagation();svg.focus({preventScroll:true});}});
 const choose=e=>{e.preventDefault();e.stopPropagation();if(!busy&&!formDirty&&!rawDirty()&&(!draft||draft.batch))chooseRoutedEdge(e,{from:p.id,to:t.id,kind,index});};
 hit.addEventListener('click',choose);hit.addEventListener('contextmenu',choose);svg.append(hit);
}
function positionAdvancedCount(label,path){const p=path.getPointAtLength(path.getTotalLength()*.55);label.setAttribute('x',p.x);label.setAttribute('y',p.y-7);}
function collectRoutingEdges(ts){
 const by=new Map(ts.map(t=>[t.id,t])),out=[];
 for(const t of ts){let advancedIndex=0;for(const rule of t.rules){const index=rule.kind==='parent'?advancedIndex++:null;for(const id of rule.tokens){if(by.has(id))out.push({from:id,to:t.id,kind:rule.kind,index,style:rule.kind==='parent'?' advancedParent':rule.kind==='any_parent'?' any':'',rule});}}
 for(const id of t.exclusive){const p=by.get(id);if(p&&(t.id<id||!p.exclusive.includes(t.id)))out.push({from:id,to:t.id,kind:'mutually_exclusive',index:null,style:' exclusive'});}}
 return out;
}
function routeResult(p,t,kind,index=null){return routingPlan.get(MioRouting.key({from:p.id,to:t.id,kind,index}));}
function planRouting(ts){
 routingPlan=routingMode==='smart'?MioRouting.plan(ts,routingEdges,{sx,sy,W,H}):new Map();
 const count=[...routingPlan.values()].filter(r=>r.fallback).length,notice=$('routingNotice');
 notice.hidden=!count;notice.textContent=count?count+' route(s) unresolved · classic fallback':'';
}
function edgeDescriptor(n){return {from:n.dataset.from,to:n.dataset.to,kind:n.dataset.kind,index:n.dataset.group===undefined?null:Number(n.dataset.group)};}
function chooseRoutedEdge(e,edge){
 function open(choice){
  const t=state?.info?.traits.find(a=>a.id===choice.to);if(!t)return;
  selectedEdge=choice;refreshEdgeSelection();
  if(choice.kind==='parent'){if(!ADVANCED_PARENT_EDITING){$('connectionMenu').hidden=true;$('status').textContent='N-of-M graphical editing is on hold; use Raw Code';}else openAdvancedParents(e,t,choice.index);}
  else connectionMenu(e,[choice.from],choice.to,choice.kind);
 }
 if(routingMode!=='smart'){open(edge);return;}
 const p=treePoint(e),near=[];
 for(const item of routingEdges){const r=routingPlan.get(MioRouting.key(item));if(!r)continue;const distance=MioRouting.distanceToPath(p,r.points);if(distance<=8.01)near.push({item,distance});}
 near.sort((a,b)=>a.distance-b.distance);if(!near.length){open(edge);return;}
 const matches=near.filter(a=>a.distance<=near[0].distance+2).map(a=>a.item);
 if(matches.length===1){const item=matches[0];open({from:item.from,to:item.to,kind:item.kind,index:item.index});return;}
 clearEdgeSelection();const menu=$('connectionMenu');menu.replaceChildren(html('div','Choose connection','connectionTitle'),html('div','Multiple connections share this location','connectionStatus'));
 for(const item of matches){
  const from=state.info.traits.find(t=>t.id===item.from),to=state.info.traits.find(t=>t.id===item.to);
  const button=html('button',undefined,'connectionOption');
  button.append(html('span',undefined,'connectionSwatch '+(item.kind==='parent'?'advancedParent':item.kind)),html('span',title(from)+' → '+title(to)+' · '+item.kind.replace(/_/g,' ')+(item.index===null?'':' '+(item.index+1))));
  button.onclick=()=>open({from:item.from,to:item.to,kind:item.kind,index:item.index});menu.append(button);
 }
 menu.hidden=false;menu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-menu.offsetWidth-5))+'px';menu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-menu.offsetHeight-5))+'px';
}
function updateLiveEdges(moves){
 const changed=new Map(moves.map(m=>[m.id,m])),by=new Map((state?.info?.traits||[]).map(t=>[t.id,t]));
 function pos(id){const t=by.get(id),m=changed.get(id);return m&&t?{...t,ax:m.x,ay:m.y}:t;}
 if(routingMode==='smart'){
  const moveKey=JSON.stringify(moves.map(m=>[m.id,m.x,m.y]));if(moveKey===routingMoveKey)return;
  routingMoveKey=moveKey;planRouting([...by.keys()].map(pos));
 }
 for(const n of svg.querySelectorAll('.edge[data-from],.edgeHit[data-from]')){
   const {from,to,kind,index}=edgeDescriptor(n);if(routingMode==='classic'&&!changed.has(from)&&!changed.has(to))continue;
   const a=pos(from),b=pos(to);if(a&&b){const r=routeResult(a,b,kind,index);n.setAttribute('d',r?.d||route(a,b));if(n.classList.contains('edge'))n.classList.toggle('routingFallback',!!r?.fallback);}
 }
 const paths=new Map([...svg.querySelectorAll('.edge.advancedParent')].map(n=>[MioRouting.key(edgeDescriptor(n)),n]));
 for(const label of svg.querySelectorAll('.advancedCount')){if(routingMode==='classic'&&!changed.has(label.dataset.from)&&!changed.has(label.dataset.to))continue;const path=paths.get(MioRouting.key(edgeDescriptor(label)));if(path)positionAdvancedCount(label,path);}
}
$('routingMode').onchange=()=>{
 const next=$('routingMode').value;if(!['classic','smart'].includes(next)||busy||gesture||placement||proposal){$('routingMode').value=routingMode;return;}
 if(next===routingMode)return;routingMode=next;clearEdgeSelection();draw();post('uiPrefs',{routingMode});
};
function dependencyLists(t){return {all_parents:t.rules.filter(r=>r.kind==='all_parents').flatMap(r=>r.tokens),any_parent:t.rules.filter(r=>r.kind==='any_parent').flatMap(r=>r.tokens),mutually_exclusive:[...t.exclusive]};}
const connectionTypes=[['All parents','all_parents','1'],['Any parent','any_parent','2'],['Mutually exclusive','mutually_exclusive','3']];
function connectionPlan(ids,to,existing,kind){
 const by=new Map((state?.info?.traits||[]).map(t=>[t.id,t])),target=by.get(to),sources=[...new Set(ids)];
 const invalid=error=>({valid:false,error});
 if(!target?.editable||target.initial)return invalid('Target must be a local non-initial trait');
 if(!sources.length||sources.length>100||sources.some(id=>id===to||!by.has(id)||by.get(id).initial))return invalid('Choose a different non-initial trait');
 if(existing==='parent')return invalid('Advanced N-of-M rule is read-only here');
 const deps=dependencyLists(target),before=JSON.stringify(deps);
 if(existing&&deps[existing])deps[existing]=deps[existing].filter(id=>!sources.includes(id));
 if(kind){
   for(const k of Object.keys(deps))deps[k]=deps[k].filter(id=>!sources.includes(id));
   deps[kind].push(...sources);
 }
 if(Object.keys(deps).every(k=>JSON.stringify([...deps[k]].sort())===JSON.stringify([...JSON.parse(before)[k]].sort())))return invalid('Connection already exists');
 const overlap=(a,b)=>a.some(x=>b.includes(x));
 if(overlap(deps.all_parents,deps.mutually_exclusive)||overlap(deps.all_parents,deps.any_parent))return invalid('Conflicting parent requirements');
 if(deps.any_parent.length&&deps.any_parent.every(id=>deps.mutually_exclusive.includes(id)))return invalid('All alternative parents would be excluded');
 const advanced=new Set(target.rules.filter(r=>r.kind==='parent').flatMap(r=>r.tokens));
 const previous=JSON.parse(before);
 for(const key of ['all_parents','any_parent'])if(deps[key].some(id=>!previous[key].includes(id)&&advanced.has(id)))return invalid('Already part of an advanced N-of-M rule');
 function reaches(start,wanted){const pending=[start],seen=new Set();while(pending.length){const id=pending.pop();if(id===wanted)return true;if(seen.has(id))continue;seen.add(id);pending.push(...(by.get(id)?.parents||[]));}return false;}
 for(const id of [...deps.all_parents,...deps.any_parent])if(!target.parents.includes(id)&&reaches(id,to))return invalid('Prerequisite cycle');
 const changedExclusions=new Set([...deps.mutually_exclusive,...target.exclusive].filter(id=>deps.mutually_exclusive.includes(id)!==target.exclusive.includes(id)));
 for(const id of changedExclusions){
   const other=by.get(id);if(!other?.editable||other.initial)return invalid('Reciprocal exclusion requires a local trait');
   if(deps.mutually_exclusive.includes(id)){
     if(other.rules.some(r=>r.needed===r.tokens.length&&r.tokens.includes(to)))return invalid('Other trait requires this trait');
     if(target.rules.some(r=>r.kind==='parent'&&r.needed===r.tokens.length&&r.tokens.includes(id)))return invalid('Advanced prerequisite requires this trait');
   }
 }
 return {valid:true,dependencies:deps};
}
function advancedDragPossible(ids,to){
 if(!ADVANCED_PARENT_EDITING)return false;
 const by=new Map((state?.info?.traits||[]).map(t=>[t.id,t])),target=by.get(to);if(!target?.editable||target.initial||ids.length<2||ids.length>100||ids.includes(to))return false;
 function reaches(start){const pending=[start],seen=new Set();while(pending.length){const id=pending.pop();if(id===to)return true;if(seen.has(id))continue;seen.add(id);pending.push(...(by.get(id)?.parents||[]));}return false;}
 return ids.every(id=>by.has(id)&&!by.get(id).initial&&!reaches(id))&&ids.some(id=>!target.exclusive.includes(id)&&!by.get(id).exclusive.includes(to));
}
function connectionTarget(p){return (state?.info?.traits||[]).find(t=>!t.initial&&Math.abs(t.ax*sx-p.x)<=W/2+8&&Math.abs(t.ay*sy-p.y)<=H/2+8);}
function clearConnectionDrag(){
 svg.querySelector('#tempConnection')?.remove();for(const n of svg.querySelectorAll('.connectValid,.connectInvalid'))n.classList.remove('connectValid','connectInvalid');$('dragHint').hidden=true;
}
function portFor(t,side){
 const x=t.ax*sx,y=t.ay*sy;
 const offsets={top:[0,-H/2,0,-1],bottom:[0,H/2,0,1],left:[-W/2,0,-1,0],right:[W/2,0,1,0]};
 const [dx,dy,nx,ny]=offsets[side]||offsets.bottom;
 return {x:x+dx,y:y+dy,nx,ny};
}
function towardPort(t,p){
 const dx=(p.x-t.ax*sx)/W,dy=(p.y-t.ay*sy)/H;
 return Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'top':'bottom');
}
// A dragged side is a visual starting point, not a persistent MD dependency attribute.
function connectionPreviewPath(from,target,p,side){
 const chosen=side||towardPort(from,p),a=portFor(from,chosen);
 const startX=a.x+a.nx*14,startY=a.y+a.ny*14;
 const b=target&&target.id!==from.id?portFor(target,towardPort(target,{x:startX,y:startY})):p;
 return 'M'+a.x+' '+a.y+' L'+startX+' '+startY+' L'+b.x+' '+b.y;
}
function renderConnectionDrag(g,p){
 const target=connectionTarget(p);if(g.previewTarget!==target?.id||!g.previewPlans){g.previewTarget=target?.id;g.previewPlans=target?connectionTypes.map(([,kind])=>connectionPlan(g.ids,target.id,null,kind)):[];}const plans=g.previewPlans,valid=plans.some(a=>a.valid)||!!target&&advancedDragPossible(g.ids,target.id);
 clearConnectionDrag();
 const layer=el('g',{id:'tempConnection',class:target?(valid?'connectionValid':'connectionInvalid'):'connectionNeutral','pointer-events':'none'});
 for(const id of g.ids){const from=state.info.traits.find(t=>t.id===id);if(!from)continue;
   const d=connectionPreviewPath(from,target,p,id===g.id?g.side:null);
   layer.append(el('path',{d,class:'tempConnection','pointer-events':'none'}));
 }
 svg.append(layer);
 if(target){const node=[...svg.querySelectorAll('.node')].find(n=>n.dataset.id===target.id);node?.classList.add(valid?'connectValid':'connectInvalid');}
 const hint=$('dragHint');hint.hidden=false;hint.className=target&&!valid?'occupied':'';
 hint.textContent=target?(valid?'Release to choose connection type':plans[0]?.error||'Invalid connection'):(g.ids.length>1?g.ids.length+' traits · ':'')+'Drag to another trait';
}
function openAdvancedParents(e,t,index=null,seed=[]){
 if(!ADVANCED_PARENT_EDITING){$('status').textContent='N-of-M graphical editing is on hold; use Raw Code';return;}
 if(!t?.editable||t.initial||busy||formDirty||rawDirty()||proposal||draft&&!draft.batch)return;
 clearTimeout(advancedTimer);const menu=$('connectionMenu'),groups=t.rules.filter(r=>r.kind==='parent'),original=index===null?null:groups[index];
 if(index!==null&&!original)return;
 const ctx={to:t.id,org:state.org,version:state.version,raw:t.raw,request:++connectionRequest,options:{},advancedEditor:true};connectionContext=ctx;
 const selected=new Set(original?.tokens||seed),choose=html('select');choose.setAttribute('aria-label','Advanced parent group');
 for(const [i,r] of groups.entries()){const o=html('option','Group '+(i+1)+' · '+r.needed+' of '+r.tokens.length);o.value=String(i);choose.append(o);}
 const fresh=html('option','New group');fresh.value='new';choose.append(fresh);choose.value=index===null?'new':String(index);choose.onchange=()=>openAdvancedParents(e,t,choose.value==='new'?null:Number(choose.value));
 const count=html('input');count.type='number';count.min=1;count.step=1;count.value=String(original?.needed||Math.max(1,Math.min(2,selected.size)));count.setAttribute('aria-label','Required parents');
 const filter=html('input');filter.type='search';filter.placeholder='Filter parents…';filter.setAttribute('aria-label','Filter parents');
 const list=html('div',undefined,'advancedParentList'),status=html('div','Choose parent traits','connectionStatus'),apply=html('button','Update Draft'),remove=html('button','Remove group');
 apply.disabled=true;remove.disabled=index===null;
 const countLabel=html('label','Required parents ');countLabel.append(count);
 const options=(state.info.traits||[]).filter(a=>!a.initial&&a.id!==t.id);
 const rows=new Map();
 for(const a of options){const row=html('label',undefined,'depOption'),c=html('input');c.type='checkbox';c.checked=selected.has(a.id);c.value=a.id;c.onchange=()=>{if(c.checked)selected.add(a.id);else selected.delete(a.id);validate();};row.append(c,html('span',title(a)));row.title=a.id;rows.set(a.id,row);list.append(row);}
 for(const id of selected)if(!rows.has(id)){const row=html('label',undefined,'depOption'),c=html('input');c.type='checkbox';c.checked=true;c.value=id;c.onchange=()=>{if(c.checked)selected.add(id);else selected.delete(id);validate();};row.append(c,html('span',id+' · unresolved'));rows.set(id,row);list.append(row);}
 filter.oninput=()=>{for(const [id,row] of rows)row.hidden=!(row.textContent+' '+id).toLowerCase().includes(filter.value.toLowerCase());};
 function validate(deleting=false){
   clearTimeout(advancedTimer);ctx.request=++connectionRequest;ctx.options={};apply.disabled=true;count.max=String(Math.max(1,selected.size));
   const needed=deleting?0:Number(count.value),tokens=deleting?[]:[...selected];
   if(!deleting&&(!Number.isInteger(needed)||needed<1||needed>tokens.length)){status.textContent='Select parents and enter a count from 1 to '+tokens.length;return;}
   const advanced={index,tokens,needed};ctx.options.advanced_parent={advanced,button:apply};status.textContent=deleting?'Checking removal…':'Checking source…';
   apply.textContent=deleting?'Confirm remove group':'Update Draft';const request=ctx.request;
   advancedTimer=setTimeout(()=>{if(connectionContext===ctx&&ctx.request===request)post('connectionValidate',{trait:t.id,request,options:[{kind:'advanced_parent',advanced}]});},100);
 }
 count.oninput=()=>validate();remove.onclick=()=>validate(true);apply.onclick=()=>applyConnectionChoice('advanced_parent');
 const cancel=html('button','Cancel');cancel.onclick=clearEdgeSelection;
 const actions=html('div',undefined,'actionrow');actions.append(apply,remove,cancel);
 menu.replaceChildren(html('div','N-of-M · '+title(t),'connectionTitle'),choose,filter,list,countLabel,status,actions);menu.hidden=false;menu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-menu.offsetWidth-5))+'px';menu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-menu.offsetHeight-5))+'px';validate();refreshEdgeSelection();
}
function connectionMenu(e,from,to,existing){
 const ids=Array.isArray(from)?from:[from],b=state.info.traits.find(t=>t.id===to);if(!b||busy||formDirty||rawDirty())return;
 const first=state.info.traits.find(t=>t.id===ids[0]);if(!first||first.initial||b.initial)return;
 if(!existing)selectedEdge=null;
 const menu=$('connectionMenu'),request=++connectionRequest,context={ids,to,existing,request,options:{},raw:b.raw,org:state.org,version:state.version};connectionContext=context;
 menu.replaceChildren(html('div',(ids.length===1?title(first):ids.length+' selected traits')+' → '+title(b),'connectionTitle'));
 const status=html('div',existing==='parent'?'Advanced N-of-M rule: edit in source':'Choose a connection type','connectionStatus');menu.append(status);
 if(existing!=='parent'){
   const choices=[...connectionTypes,...(existing?[['Remove connection','remove','Del']]:[])];
   for(const [label,kind,shortcut] of choices){
     const result=connectionPlan(ids,to,existing,kind==='remove'?null:kind),btn=html('button',undefined,'connectionOption');
     btn.dataset.kind=kind;btn.dataset.shortcut=shortcut;
     btn.append(html('span',undefined,'connectionSwatch '+kind),html('span',label),html('kbd',shortcut));
     btn.disabled=true;
     if(!result.valid){btn.title=result.error;btn.dataset.reason=result.error;}
     else{btn.title='Checking source…';context.options[kind]={dependencies:result.dependencies,button:btn};}
     btn.onclick=()=>applyConnectionChoice(kind);
     menu.append(btn);
   }
   const options=Object.entries(context.options).map(([kind,v])=>({kind,dependencies:v.dependencies}));
   if(options.length){status.textContent='Checking source…';post('connectionValidate',{trait:to,request,options});}
   else status.textContent='No valid connection type';
   if(!existing&&ids.length>=2){const advanced=html('button',undefined,'connectionOption');advanced.dataset.shortcut='4';advanced.append(html('span',undefined,'connectionSwatch advancedParent'),html('span',ADVANCED_PARENT_EDITING?'N-of-M parents…':'N-of-M parents (On Hold)'),html('kbd','4'));advanced.disabled=!advancedDragPossible(ids,b.id);advanced.title=ADVANCED_PARENT_EDITING?'Choose required parent count':'Deferred until after 1.0.0';advanced.onclick=()=>openAdvancedParents(e,b,null,ids);menu.append(advanced);}
 }
 menu.hidden=false;menu.style.left=Math.max(0,Math.min(e.clientX,innerWidth-menu.offsetWidth-5))+'px';menu.style.top=Math.max(0,Math.min(e.clientY,innerHeight-menu.offsetHeight-5))+'px';refreshEdgeSelection();
}
function handleConnectionValidation(m){
 const ctx=connectionContext;if(!ctx||ctx.request!==m.request||ctx.org!==state?.org||ctx.version!==state?.version||$('connectionMenu').hidden)return;
 let valid=0;for(const [kind,v] of Object.entries(ctx.options)){const r=m.results?.[kind];v.valid=!!r?.valid;v.button.disabled=!v.valid;v.button.title=v.valid?'Apply '+kind.replace(/_/g,' '):r?.error||'Validation unavailable';if(v.valid)valid++;}
 $('connectionMenu').querySelector('.connectionStatus').textContent=ctx.advancedEditor?(valid?'Ready to stage':Object.values(ctx.options)[0]?.button.title||'Invalid group'):(valid?'Choose a connection type':'No valid connection type');
}
function applyConnectionChoice(kind){
 const ctx=connectionContext,option=ctx?.options[kind],t=state?.info?.traits.find(t=>t.id===ctx?.to);
 if(!ctx||!option?.valid||busy||formDirty||rawDirty()||ctx.org!==state.org||ctx.version!==state.version||t?.raw!==ctx.raw)return;
 clearEdgeSelection();if(kind==='advanced_parent')send('advanced_parent',{trait:ctx.to,advanced:option.advanced,expectedRaw:ctx.raw});else send('dependencies',{trait:ctx.to,dependencies:option.dependencies,expectedRaw:ctx.raw});
}
function removeSelectedEdge(){
 if(!selectedEdge)return;
 if(selectedEdge.kind==='parent'){$('status').textContent=ADVANCED_PARENT_EDITING?'Use Remove group in the N-of-M editor':'N-of-M graphical editing is on hold; use Raw Code';return;}
 if(connectionContext?.options.remove?.valid)applyConnectionChoice('remove');
 else if(connectionContext?.options.remove?.valid===undefined)$('status').textContent='Checking connection before removal';
 else $('status').textContent='Connection cannot be removed';
}
document.addEventListener('pointerdown',e=>{if(!$('connectionMenu').hidden&&!e.target.closest('#connectionMenu'))clearEdgeSelection();});

function requestMods(offset=0){if(!modTrait||$('modLibrary').hidden)return;$('modResults').textContent='Loading…';send('library',{kind:'modifier',block:$('modBlock').value,query:$('modQuery').value,offset,request:-(++modRequest)});}
function renderModResults(data){if($('modLibrary').hidden||modTrait!==trait?.id)return;const d=$('modResults'),block=$('modBlock').value;d.replaceChildren();for(const r of data.rows){if(Object.hasOwn(trait.bonuses?.[block]||{},r.id))continue;const row=html('div',undefined,'modResult');const b=html('button','+');b.title=r.source;b.disabled=modQueue.some(m=>m.block===block&&m.key===r.id);b.onclick=()=>{modQueue.push({block,key:r.id,value:modifierKind(r.id)==='text'?'':modifierKind(r.id)==='integer'?'0':'0.00'});b.disabled=true;renderModQueue();};row.append(html('span',r.id.replace(/_/g,' ')),b);d.append(row);}if(!d.children.length)d.append(html('small','No matching unused modifiers'));const nav=html('div',undefined,'actionrow');if(data.offset){const prev=html('button','Previous');prev.onclick=()=>requestMods(Math.max(0,data.offset-data.limit));nav.append(prev);}if(data.offset+data.limit<data.total){const next=html('button','Next');next.onclick=()=>requestMods(data.offset+data.limit);nav.append(next);}d.append(nav);}
function renderModQueue(){const d=$('modQueue');d.replaceChildren();for(const m of modQueue){const row=html('div',undefined,'modResult');const n=html('input');const kind=modifierKind(m.key);n.type=kind==='text'?'text':'number';if(kind!=='text')n.step=kind==='integer'?'1':'any';else n.placeholder='Existing localization key';n.value=m.value;n.oninput=()=>m.value=n.value;const b=html('button','×');b.onclick=()=>{modQueue=modQueue.filter(x=>x!==m);renderModQueue();requestMods();};row.append(html('span',m.key.replace(/_/g,' ')+' · '+m.block.replace('_bonus','').replace('_modifier','')),n,b);d.append(row);}$('modApply').disabled=!modQueue.length;}
$('modClose').onclick=()=>{$('modLibrary').hidden=true;modQueue=[];modTrait=null;};$('modBlock').onchange=()=>requestMods();$('modQuery').oninput=()=>{clearTimeout(modTimer);modRequest++;$('modResults').textContent='Searching…';modTimer=setTimeout(requestMods,180);};$('modApply').onclick=()=>{if(busy||!modQueue.length||modQueue.some(m=>!validModifier(m.key,m.value)))return;send('modifier_batch',{items:modQueue});$('modLibrary').hidden=true;modQueue=[];modTrait=null;};$('iconCategory').onchange=$('availableIcons').onchange=()=>{iconOffset=0;requestIcons();};

function groupItems(){return (state?.info?.traits||[]).filter(t=>groupSelection.has(t.id)&&t.editable&&!t.initial);}
function toggleGroup(t){if(!groupSelection.size&&trait?.editable&&!trait.initial)groupSelection.add(trait.id);if(groupSelection.has(t.id))groupSelection.delete(t.id);else groupSelection.add(t.id);const active=groupSelection.has(t.id)?t:groupItems()[0];select(active||null,!!active);refreshSelection();}
function syncGroupToolbar(){const n=groupSelection.size;$('groupToolbar').hidden=n<2||!!placement||!!gesture&&gesture.kind==='duplicate';$('groupCount').textContent=n+' selected';$('clipboardToolbar').hidden=!visualClip||!clipboardFlash||!!placement;$('clipboardText').textContent=visualClip?visualClip.items.length+' copied · Ctrl+V to place':'';}
function treePoint(e){const matrix=svg.getScreenCTM();return matrix?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()):new DOMPoint(0,0);}
function renderBox(){svg.querySelector('#selectionBox')?.remove();const g=gesture;if(g?.kind!=='box')return;svg.append(el('rect',{id:'selectionBox',x:Math.min(g.start.x,g.end.x),y:Math.min(g.start.y,g.end.y),width:Math.abs(g.end.x-g.start.x),height:Math.abs(g.end.y-g.start.y),'pointer-events':'none'}));}
function finishBox(g){const x1=Math.min(g.start.x,g.end.x),x2=Math.max(g.start.x,g.end.x),y1=Math.min(g.start.y,g.end.y),y2=Math.max(g.start.y,g.end.y);groupSelection=new Set((state.info.traits||[]).filter(t=>t.editable&&!t.initial&&t.ax*sx>=x1&&t.ax*sx<=x2&&t.ay*sy>=y1&&t.ay*sy<=y2).map(t=>t.id));svg.querySelector('#selectionBox')?.remove();const first=groupItems()[0];select(first||null,!!first);refreshSelection();}
function groupPositionIssues(moves,exclude=[]){
 const excluded=new Set(exclude),occupied=new Map(),counts=new Map();
 for(const t of state?.info?.traits||[])if(!t.initial&&!excluded.has(t.id)){const k=t.ax+','+t.ay;if(!occupied.has(k))occupied.set(k,t);}
 for(const p of moves){const k=p.x+','+p.y;counts.set(k,(counts.get(k)||0)+1);}
 return moves.map(p=>{const k=p.x+','+p.y;if(!guideValid(p.x)||!guideValid(p.y))return 'Invalid grid coordinates';
  if(occupied.has(k))return 'Occupied by '+title(occupied.get(k))+' at '+p.x+', '+p.y;
  if(counts.get(k)>1)return 'Overlaps another copied trait at '+p.x+', '+p.y;
  return '';
 });
}
function validGroupPositions(moves,exclude=[]){return !groupPositionIssues(moves,exclude).some(Boolean);}
function stageGroupMove(moves){if(busy||formDirty||rawDirty()||!moves.length)return;alignmentPreview=null;svg.querySelector('#alignmentPreview')?.remove();if(!validGroupPositions(moves,moves.map(t=>t.id))){$('status').textContent='Group position occupied or invalid';draw();return;}if(moves.every(m=>state.info.traits.some(t=>t.id===m.id&&t.ax===m.x&&t.ay===m.y))){draw();return;}groupEditCamera=true;preserveCamera=true;send('groupMove',{moves});}
function renderGroupDrag(g){const moves=g.items.map(a=>({id:a.id,x:a.x+g.dx,y:a.y+g.dy})),valid=validGroupPositions(moves,moves.map(t=>t.id));for(const n of svg.querySelectorAll('.node')){const a=moves.find(t=>t.id===n.dataset.id);if(a)n.setAttribute('transform','translate('+a.x*sx+' '+a.y*sy+')');}updateLiveEdges(moves);for(const n of svg.querySelectorAll('.node.groupSelected'))n.classList.toggle('collisionPreview',!valid);const hint=$('dragHint');hint.hidden=false;hint.className=valid?'':'occupied';hint.textContent=moves.length+' traits · '+(valid?'Valid position':'Occupied');}
function alignmentMoves(axis,distribute=false){
 const ts=groupItems();if(ts.length<2||busy||formDirty||rawDirty())return [];const dim=axis==='x'?'ax':'ay',other=axis==='x'?'ay':'ax';let moves;
 if(distribute){const sorted=[...ts].sort((a,b)=>a[dim]-b[dim]||a[other]-b[other]);const start=sorted[0][dim],end=sorted.at(-1)[dim];moves=sorted.map((t,i)=>{const v=Math.round(start+(end-start)*i/(sorted.length-1));return {id:t.id,x:axis==='x'?v:t.ax,y:axis==='y'?v:t.ay};});}
 else{const v=ts.find(t=>t.id===trait?.id)?.[dim]??ts[0][dim];moves=ts.map(t=>({id:t.id,x:axis==='x'?v:t.ax,y:axis==='y'?v:t.ay}));}
 return moves;
}
function alignGroup(axis,distribute=false){stageGroupMove(alignmentMoves(axis,distribute));}
function cancelPlacement(){placement=null;svg.querySelector('#ghostPlacement')?.remove();$('dragHint').hidden=true;hideClipboardFeedback();}
function renderPlacement(){if(placement)drawGhost(placement.clip.items,placement.x,placement.y,'Click to place');}
function drawGhost(items,x,y,action){
 svg.querySelector('#ghostPlacement')?.remove();const first=items[0],dx=x-first.x,dy=y-first.y;
 const moves=items.map(t=>({...t,x:t.x+dx,y:t.y+dy}));const issues=groupPositionIssues(moves),blocked=issues.filter(Boolean).length,valid=blocked===0;
 const layer=el('g',{id:'ghostPlacement',class:(valid?'ghostValid':'ghostInvalid')+'', 'data-blocked':blocked,'pointer-events':'none'});const by=new Map(moves.map(t=>[t.id,t]));
 for(const t of moves)for(const id of t.parents||[]){const parent=by.get(id);if(parent)layer.append(el('path',{d:route({ax:parent.x,ay:parent.y},{ax:t.x,ay:t.y}),class:'ghostEdge'}));}
 for(const [i,t] of moves.entries()){const issue=issues[i],node=el('g',{transform:'translate('+t.x*sx+' '+t.y*sy+')','data-ghost-id':t.id,class:issue?'ghostBlocked':'ghostFree'});node.append(el('rect',{x:-W/2,y:-H/2,width:W,height:H,rx:6,class:'ghostBody'}));if(issue){node.append(el('title',{},issue),el('text',{x:W/2-8,y:-H/2+17,'text-anchor':'end',class:'ghostCollisionMark'},'!'));}if(t.preview)node.append(el('image',{x:-17,y:-H/2+8,width:34,height:34,href:t.preview,opacity:.8}));for(const [i,s] of lines(t.name+' Copy').entries())node.append(el('text',{x:0,y:(t.preview?-H/2+62:-4)+i*15,'text-anchor':'middle'},s));layer.append(node);}
 svg.append(layer);const hint=$('dragHint');hint.hidden=false;hint.className=valid?'':'occupied';hint.textContent=valid?action+' · '+moves.length+' trait(s) · Esc cancels':blocked+' / '+moves.length+' blocked · '+moves[issues.findIndex(Boolean)].name+': '+issues.find(Boolean)+(blocked>1?' · +'+(blocked-1)+' more':'')+' · Esc cancels';
}
svg.addEventListener('pointerdown',e=>{if(!placement||e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();const p=treePoint(e),first=placement.clip.items[0],dx=Math.round(p.x/sx)-first.x,dy=Math.round(p.y/sy)-first.y;const moves=placement.clip.items.map(t=>({x:t.x+dx,y:t.y+dy}));if(!validGroupPositions(moves)){placement.x=Math.round(p.x/sx);placement.y=Math.round(p.y/sy);renderPlacement();return;}const request=placement.clip.request;cancelPlacement();groupSelection.clear();groupEditCamera=true;preserveCamera=true;send('groupPaste',{dx,dy,clipRequest:request});},true);
$('groupCopy').onclick=copySelected;$('groupClear').onclick=()=>{groupSelection.clear();select(null,false);refreshSelection();};$('groupDelete').onclick=deleteSelection;
$('alignH').onclick=()=>alignGroup('y');$('alignV').onclick=()=>alignGroup('x');$('distributeH').onclick=()=>alignGroup('x',true);$('distributeV').onclick=()=>alignGroup('y',true);
$('clipboardPaste').onclick=()=>pasteCopied();$('clipboardClear').onclick=()=>{cancelPlacement();clipRequest++;copyPending=false;pasteAfterCopy=false;visualClip=null;clipboardFlash=false;refreshSelection();};



function selectionIds(){return groupSelection.size?[...groupSelection]:trait?.editable&&!trait.initial?[trait.id]:[];}
function clipPreview(t){return {id:t.id,name:title(t),x:t.ax,y:t.ay,parents:t.parents||[],preview:t.preview?.data};}
function clearCopyHighlight(){copyHighlightIds.clear();for(const n of svg.querySelectorAll('.copiedNode'))n.classList.remove('copiedNode');}
function hideClipboardFeedback(){clearTimeout(clipTimer);clipboardFlash=false;clearCopyHighlight();syncGroupToolbar();}
function showClipboard(){if(!visualClip)return;clearTimeout(clipTimer);clipboardFlash=true;copyHighlightIds=new Set(visualClip.items.map(t=>t.id));refreshSelection();clipTimer=setTimeout(hideClipboardFeedback,3000);$('status').textContent=visualClip.items.length+' copied · Ctrl+V to place';}
function requestCopy(ids,intent=null){
 if(busy||formDirty||proposal||rawDirty()||!ids.length)return;
 if(ids.length>100){$('status').textContent='Select up to 100 traits for this operation';return;}
 hideClipboardFeedback();const request=++clipRequest;copyPending=true;pasteAfterCopy=false;copyPreview=new Map((state.info.traits||[]).filter(t=>ids.includes(t.id)).map(t=>[t.id,clipPreview(t)]));clipIntent=intent?{...intent,org:state.org,version:state.version}:null;
 if(clipIntent)busy=true;
 post('copyGroup',{ids,request});
}
function finishDuplicate(intent){
 if(!visualClip)return;
 let {dx,dy}=intent;
 if(intent.auto){
   let found=false;for(let distance=1;distance<=30&&!found;distance++){for(const [x,y] of [[distance,0],[0,distance],[-distance,0],[0,-distance]])if(validGroupPositions(visualClip.items.map(t=>({x:t.x+x,y:t.y+y})))){dx=x;dy=y;found=true;break;}}
   if(!found){$('status').textContent='No free nearby position — Ctrl+V to place';showClipboard();return;}
 }
 if(!validGroupPositions(visualClip.items.map(t=>({x:t.x+dx,y:t.y+dy})))){$('status').textContent='Duplicate position occupied';return;}
 groupSelection.clear();hideClipboardFeedback();groupEditCamera=true;preserveCamera=true;send('groupPaste',{dx,dy,clipRequest:visualClip.request});
}
function duplicateSelection(){requestCopy(selectionIds(),{auto:true});}
function deleteSelection(){const ids=selectionIds();if(!busy&&!formDirty&&!rawDirty()&&ids.length&&!placement){if(ids.length>100){$('status').textContent='Select up to 100 traits';return;}send('groupDelete',{ids});}}
function selectBranch(t,direction){
 if(busy||formDirty||rawDirty())return;
 const ts=state.info.traits,by=new Map(ts.map(a=>[a.id,a])),children=new Map();
 for(const a of ts)for(const p of a.parents||[]){if(!children.has(p))children.set(p,[]);children.get(p).push(a.id);}
 const seen=new Set(),queue=[t.id];while(queue.length){const id=queue.pop();if(seen.has(id)||!by.has(id))continue;seen.add(id);if(direction!=='up')queue.push(...(children.get(id)||[]));if(direction!=='down')queue.push(...(by.get(id).parents||[]));}
 groupSelection=new Set(ts.filter(a=>seen.has(a.id)&&a.editable&&!a.initial).map(a=>a.id));select(groupSelection.has(t.id)?t:groupItems()[0]||null,true);refreshSelection();
}
function showAlignment(axis,spread){
 if(placement||gesture)return;
 const moves=alignmentMoves(axis,spread);if(!moves.length)return;
 alignmentPreview=moves;svg.querySelector('#alignmentPreview')?.remove();const valid=validGroupPositions(moves,moves.map(t=>t.id));
 const layer=el('g',{id:'alignmentPreview',class:valid?'ghostValid':'ghostInvalid','pointer-events':'none'});
 for(const p of moves)layer.append(el('rect',{x:p.x*sx-W/2,y:p.y*sy-H/2,width:W,height:H,rx:6,class:'ghostBody'}));
 svg.append(layer);const hint=$('dragHint');hint.hidden=false;hint.className=valid?'':'occupied';hint.textContent=valid?'Preview · click to align':'Alignment would collide';
}
function clearAlignment(){alignmentPreview=null;svg.querySelector('#alignmentPreview')?.remove();if(!placement&&!gesture)$('dragHint').hidden=true;}
for(const [id,axis,spread] of [['alignH','y',false],['alignV','x',false],['distributeH','x',true],['distributeV','y',true]]){
 $(id).addEventListener('pointerenter',()=>showAlignment(axis,spread));$(id).addEventListener('pointerleave',clearAlignment);$(id).addEventListener('focus',()=>showAlignment(axis,spread));$(id).addEventListener('blur',clearAlignment);
}


function applyUiPrefs(prefs){
 scopeShow=prefs.showScope===true;$('showScope').checked=scopeShow;
 diagnosticMarkers=prefs.diagnosticMarkers===true;$('diagnosticMarkers').checked=diagnosticMarkers;
 const next=prefs.routingMode==='smart'?'smart':'classic';if(next!==routingMode){routingMode=next;$('routingMode').value=next;if(state?.info)draw();}else $('routingMode').value=next;
 reviewColors=prefs.reviewColors!==false;$('showReviewColors').checked=reviewColors;svg.classList.toggle('hideReviewColors',!reviewColors);
 const height=Number.isInteger(prefs.rawHeight)?Math.max(140,Math.min(420,prefs.rawHeight)):220;
 // Do not resize an expanded dialog, or overwrite a live resize.
 if(height!==rawHeight&&!rawResizeGesture){rawHeight=height;resizeHandle.setAttribute('aria-valuenow',String(height));if($('rawInlineHost').contains($('sharedRawEditor'))){restoringSize=true;$('sharedRawEditor').querySelector('.rawEditWrap').style.height=height+'px';requestAnimationFrame(()=>restoringSize=false);}}
}
$('showReviewColors').onchange=()=>{reviewColors=$('showReviewColors').checked;svg.classList.toggle('hideReviewColors',!reviewColors);post('uiPrefs',{reviewColors});};
$('rawCollapse').onclick=()=>{if(!$('rawEditorOverlay').hidden)return;rawCollapsed=!rawCollapsed;$('rawInlineHost').hidden=rawCollapsed;$('rawCollapse').textContent=rawCollapsed?'⌄':'⌃';$('rawCollapse').setAttribute('aria-expanded',String(!rawCollapsed));};
const inlineResizeWrap=$('sharedRawEditor').querySelector('.rawEditWrap');
const resizeHandle=html('div',undefined,'inlineResizeHandle cornerGrip');resizeHandle.title='Drag to resize editor';resizeHandle.setAttribute('role','separator');resizeHandle.setAttribute('aria-orientation','horizontal');resizeHandle.setAttribute('aria-label','Resize inline raw editor');resizeHandle.setAttribute('aria-valuemin','140');resizeHandle.setAttribute('aria-valuemax','420');resizeHandle.setAttribute('aria-valuenow','220');resizeHandle.tabIndex=0;inlineResizeWrap.append(resizeHandle);
let rawResizeGesture=null;
resizeHandle.addEventListener('pointerdown',e=>{if(e.button!==0||!$('rawInlineHost').contains(inlineResizeWrap))return;e.preventDefault();rawResizeGesture={start:e.clientY,height:inlineResizeWrap.getBoundingClientRect().height};resizeHandle.setPointerCapture(e.pointerId);});
resizeHandle.addEventListener('pointermove',e=>{if(!rawResizeGesture)return;const h=Math.max(140,Math.min(420,Math.round(rawResizeGesture.height+e.clientY-rawResizeGesture.start)));inlineResizeWrap.style.height=h+'px';});
function endRawResize(){if(!rawResizeGesture)return;rawResizeGesture=null;rawHeight=Math.max(140,Math.min(420,Math.round(parseFloat(inlineResizeWrap.style.height)||220)));resizeHandle.setAttribute('aria-valuenow',String(rawHeight));post('uiPrefs',{rawHeight});}
resizeHandle.addEventListener('pointerup',endRawResize);resizeHandle.addEventListener('pointercancel',endRawResize);resizeHandle.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();rawHeight=e.key==='Home'?140:e.key==='End'?420:Math.max(140,Math.min(420,rawHeight+(e.key==='ArrowDown'?20:-20)));inlineResizeWrap.style.height=rawHeight+'px';resizeHandle.setAttribute('aria-valuenow',String(rawHeight));post('uiPrefs',{rawHeight});});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if($('rawInlineHost').contains(inlineResizeWrap)&&!rawCollapsed)rawScroll();}).observe(inlineResizeWrap);
const notes=$('notes'),notesWrap=notes.parentElement,notesGrip=html('div',undefined,'cornerGrip notesGrip');
notesGrip.title='Drag to resize review notes';notesGrip.setAttribute('role','separator');notesGrip.setAttribute('aria-label','Resize review notes');notesGrip.setAttribute('aria-orientation','horizontal');notesGrip.tabIndex=0;notesWrap.append(notesGrip);
let notesGesture=null;function setNotesHeight(h){const height=Math.max(64,Math.min(300,Math.round(h)));notes.style.height=height+'px';notesGrip.setAttribute('aria-valuenow',String(height));}
notesGrip.setAttribute('aria-valuemin','64');notesGrip.setAttribute('aria-valuemax','300');notesGrip.setAttribute('aria-valuenow','84');
notesGrip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();notesGesture={y:e.clientY,h:notes.getBoundingClientRect().height};notesGrip.setPointerCapture(e.pointerId);};
notesGrip.onpointermove=e=>{if(notesGesture)setNotesHeight(notesGesture.h+e.clientY-notesGesture.y);};notesGrip.onpointerup=notesGrip.onpointercancel=()=>{notesGesture=null;};
notesGrip.onkeydown=e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();e.stopPropagation();setNotesHeight(e.key==='Home'?64:e.key==='End'?300:notes.getBoundingClientRect().height+(e.key==='ArrowDown'?20:-20));};
function rawText(){return $('rawEditorText');}
function rawTokens(text){const out=[];let end=0;const re=/"(?:\\.|[^"\\])*"|#[^\n]*|[{}]|(?:[<>!?]=|[=<>])|[^\s{}=<>#"]+/g;for(const m of text.matchAll(re)){if(m.index>end)out.push([text.slice(end,m.index),'']);const v=m[0],eq=/\s*=/y;eq.lastIndex=m.index+v.length;const kind=v[0]==='#'?'comment':v[0]==='"'?'string':/^[{}]$/.test(v)?'brace':/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)?'number':eq.test(text)?'key':'';out.push([v,kind]);end=m.index+v.length;}if(end<text.length)out.push([text.slice(end),'']);return out;}
function formatRawIndent(text){
 let depth=0,quoted=false;const eol=text.includes('\r\n')?'\r\n':'\n';
 return text.split(/\r?\n/).map(line=>{const wasQuoted=quoted;let delta=0,leadingClose=0,leading=true;for(let i=0;i<line.length;i++){const ch=line[i];if(quoted){if(ch==='\\'){i++;continue;}if(ch==='"')quoted=false;continue;}if(ch==='#')break;if(ch==='"'){quoted=true;leading=false;continue;}if(ch==='{'){delta++;leading=false;}else if(ch==='}'){delta--;if(leading)leadingClose++;}else if(!/\s/.test(ch))leading=false;}
 const result=wasQuoted||!line.trim()?line:'\t'.repeat(Math.max(0,Math.min(100,depth-leadingClose)))+line.trimStart();depth=Math.max(0,depth+delta);return result;}).join(eol);
}

function rawScroll(){const n=rawText();$('rawPaint').scrollTop=n.scrollTop;$('rawPaint').scrollLeft=n.scrollLeft;$('rawLineNumbers').scrollTop=n.scrollTop;}
function paintRaw(){const text=rawText().value,pre=$('rawPaint'),fragment=document.createDocumentFragment();for(const [v,k] of rawTokens(text))fragment.append(html('span',v,k?'raw-'+k:''));fragment.append(document.createTextNode('\n'));pre.replaceChildren(fragment);$('rawLineNumbers').textContent=text.split('\n').map((_,i)=>i+1).join('\n')+'\n';rawScroll();}
function normalizeRaw(text){return (text||'').replace(/\r\n?/g,'\n');}
function rawDirty(){return !!rawTarget&&rawText().value!==normalizeRaw(rawTarget.original);}
function rawPayload(){return rawTarget?.original.includes('\r\n')?rawText().value.replace(/\n/g,'\r\n'):rawText().value;}
function rawBlocked(){$('status').textContent='Update Draft or Reset input in Raw Trait Code first';if(rawTarget){if(rawTarget.stale)setRawStatus('Source changed — reset input before editing','rawInvalid');else setRawStatus('Unstaged input — Update Draft or Reset input');tab('advanced');}}
function setRawStatus(message,cls=''){rawStatus=message;$('rawEditorStatus').textContent=message;$('rawEditorStatus').className=cls;}
function rawSnapshot(){const n=rawText();return {text:n.value,start:n.selectionStart,end:n.selectionEnd};}
function resetRawHistory(){rawHistory={undo:[],redo:[],last:rawSnapshot()};}
function syncRawButtons(){
 const editable=!!rawTarget&&!rawTarget.stale&&!rawPending&&!formDirty&&!proposal&&!busy;rawText().readOnly=!editable;
 for(const id of ['rawFormat','rawSuggest','rawFindToggle'])$(id).disabled=!editable;
 $('rawUndo').disabled=!editable||!rawHistory.undo.length;$('rawRedo').disabled=!editable||!rawHistory.redo.length;
 $('rawUpdateDraft').disabled=!editable||!rawValid||!rawDirty()||busy;$('rawReset').disabled=!rawTarget||rawPending||!rawDirty()&&!rawTarget.stale;
}
function syncRawTarget(t,force=false){
 if(!force&&rawTarget&&rawTarget.id===t?.id&&rawTarget.org===state?.org&&rawTarget.version===state?.version&&rawTarget.original===t?.raw){syncRawButtons();return;}
 if(!force&&rawPending)return;
 if(!force&&rawDirty()&&!rawPending){rawTarget.stale=true;rawValid=false;setRawStatus('Source changed — reset input before editing','rawInvalid');syncRawButtons();return;}
 clearTimeout(rawTimer);rawValidation++;rawCompletion++;rawValid=false;
 rawTarget=t?.editable&&!t.initial?{id:t.id,org:state.org,version:state.version,original:t.raw||''}:null;
 rawText().value=normalizeRaw(t?.raw);$('rawEditorTitle').textContent=t?title(t)+' · '+t.id:'No trait selected';$('rawCompletions').hidden=true;$('rawEditorWarnings').textContent='';
 resetRawHistory();if(activeTab==='advanced'||!$('rawEditorOverlay').hidden)paintRaw();setRawStatus(rawTarget?'Ready':'Read only');
 if(rawTarget&&activeTab==='advanced')requestRawValidation();
 syncRawButtons();
}
function rememberRawEdit(){const snap=rawSnapshot(),old=rawHistory.last;if(old&&old.text!==snap.text){rawHistory.undo.push(old);if(rawHistory.undo.length>100)rawHistory.undo.shift();while(rawHistory.undo.length>1&&rawHistory.undo.reduce((n,a)=>n+a.text.length,0)>2*1024*1024)rawHistory.undo.shift();rawHistory.redo=[];}rawHistory.last=snap;}
function rawStep(direction){if(!rawTarget||rawTarget.stale||rawPending||rawText().readOnly)return;const from=rawHistory[direction],to=rawHistory[direction==='undo'?'redo':'undo'];if(!from.length)return;const n=rawText(),snap=from.pop();to.push(rawSnapshot());n.value=snap.text;n.setSelectionRange(snap.start,snap.end);n.focus();rawHistory.last=rawSnapshot();rawInput(false);}
function requestRawValidation(){if(!rawTarget||rawTarget.stale||rawPending)return;rawValid=false;setRawStatus('Validating…');syncRawButtons();post('rawValidate',{trait:rawTarget.id,raw:rawPayload(),request:++rawValidation});}
function rawInput(record=true){if(!rawTarget||rawTarget.stale||rawPending)return;if(record)rememberRawEdit();paintRaw();rawValid=false;setRawStatus(rawDirty()?'Unstaged input · validating…':'No unstaged changes');$('rawCompletions').hidden=true;rawValidation++;rawCompletion++;syncRawButtons();clearTimeout(rawTimer);rawTimer=setTimeout(()=>{requestRawValidation();const p=rawPrefix();if(p.word.length>=3&&rawText()===document.activeElement)requestRawOptions();},300);}
function rawPrefix(){const n=rawText(),end=n.selectionStart,word=(n.value.slice(0,end).match(/[A-Za-z0-9_.:-]+$/)||[''])[0];return {word,start:end-word.length,end};}
function requestRawOptions(){if(!rawTarget||rawTarget.stale||rawPending)return;const p=rawPrefix();if(!p.word)return;post('rawOptions',{trait:rawTarget.id,query:p.word,request:++rawCompletion});}
function handleRawResponse(m){
 if(!rawTarget||rawTarget.stale||rawPending)return;
 if(m.type==='rawValidate'&&m.request===rawValidation){rawValid=!!m.valid;setRawStatus(m.valid?(rawDirty()?'Syntax valid · unstaged input':'Syntax valid'):m.error||'Invalid code',m.valid?'rawValid':'rawInvalid');$('rawEditorWarnings').textContent=m.valid&&m.warnings?.length?m.warnings.length+' organization diagnostics (including existing warnings)':'';syncRawButtons();}
 if(m.type==='rawOptions'&&m.request===rawCompletion){const p=rawPrefix(),box=$('rawCompletions');box.replaceChildren();for(const name of (m.options||[]).filter(k=>k!==p.word&&k.toLowerCase().startsWith(p.word.toLowerCase()))){const b=html('button',name);b.onclick=()=>{if(rawText().readOnly)return;const current=rawPrefix();rawHistory.last=rawSnapshot();rawText().setRangeText(name,current.start,current.end,'end');rawText().focus();rawInput();};box.append(b);}box.hidden=!box.children.length;}
}
function moveRawEditor(host){const n=rawText(),start=n.selectionStart,end=n.selectionEnd,top=n.scrollTop,left=n.scrollLeft;const wrap=$('sharedRawEditor').querySelector('.rawEditWrap');wrap.style.height=host==='rawInlineHost'?rawHeight+'px':'';$(host).append($('sharedRawEditor'));$('rawInlineHost').hidden=rawCollapsed&&host==='rawInlineHost';n.setSelectionRange(start,end);n.scrollTop=top;n.scrollLeft=left;rawScroll();}
function openRawEditor(){
 if(busy||formDirty||!trait?.editable||trait.initial||rawPending)return;
 syncRawTarget(trait);$('rawEditorOverlay').hidden=false;moveRawEditor('rawExpandedHost');paintRaw();rawText().focus();if(!rawValid&&!rawTarget?.stale)requestRawValidation();syncRawButtons();
}
function closeRawEditor(){moveRawEditor('rawInlineHost');$('rawEditorOverlay').hidden=true;$('rawCompletions').hidden=true;}
function stageRawEditor(){if(!rawTarget||rawTarget.stale||busy||rawPending||formDirty||proposal||!rawValid||!rawDirty())return;rawPending=true;syncRawButtons();send('raw',{trait:rawTarget.id,raw:rawPayload(),expectedRaw:rawTarget.original});}
function rawFind(){const n=rawText(),q=$('rawFindText').value;if(!q)return;let i=n.value.indexOf(q,n.selectionEnd);if(i<0)i=n.value.indexOf(q);if(i<0){setRawStatus('No match');return;}n.focus();n.setSelectionRange(i,i+q.length);}
$('openRawEditor').onclick=openRawEditor;$('rawEditorClose').onclick=()=>{if(!rawPending)closeRawEditor();};$('rawUpdateDraft').onclick=stageRawEditor;$('rawSuggest').onclick=requestRawOptions;
$('rawUndo').onclick=()=>rawStep('undo');$('rawRedo').onclick=()=>rawStep('redo');$('rawReset').onclick=()=>{if(!rawPending)syncRawTarget(state?.info?.traits.find(t=>t.id===rawTarget?.id)||trait,true);};
$('rawFormat').onclick=()=>{if(rawText().readOnly)return;const n=rawText();rawHistory.last=rawSnapshot();n.value=formatRawIndent(n.value);rawInput();};
$('rawFindToggle').onclick=()=>{$('rawFindBar').hidden=!$('rawFindBar').hidden;if(!$('rawFindBar').hidden)$('rawFindText').focus();};
$('rawFindNext').onclick=rawFind;$('rawReplaceOne').onclick=()=>{if(rawText().readOnly)return;const n=rawText(),q=$('rawFindText').value;if(!q)return;if(n.value.slice(n.selectionStart,n.selectionEnd)!==q){rawFind();return;}rawHistory.last=rawSnapshot();n.setRangeText($('rawReplaceText').value,n.selectionStart,n.selectionEnd,'end');rawInput();};
$('rawReplaceAll').onclick=()=>{if(rawText().readOnly)return;const q=$('rawFindText').value;if(!q)return;const n=rawText();rawHistory.last=rawSnapshot();n.value=n.value.split(q).join($('rawReplaceText').value);rawInput();};
rawText().addEventListener('scroll',rawScroll);rawText().addEventListener('beforeinput',e=>{if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){e.preventDefault();rawStep(e.inputType==='historyUndo'?'undo':'redo');}else rawHistory.last=rawSnapshot();});rawText().addEventListener('input',()=>rawInput());
rawText().addEventListener('keydown',e=>{const n=rawText();if(n.readOnly)return;if(e.key==='Tab'){e.preventDefault();rawHistory.last=rawSnapshot();n.setRangeText('\t',n.selectionStart,n.selectionEnd,'end');rawInput();}else if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();rawHistory.last=rawSnapshot();const before=n.value.slice(0,n.selectionStart),line=before.slice(before.lastIndexOf('\n')+1),indent=(line.match(/^[ \t]*/)||[''])[0]+(/\{\s*$/.test(line)?'\t':'');n.setRangeText('\n'+indent,n.selectionStart,n.selectionEnd,'end');rawInput();}});
document.addEventListener('keydown',e=>{if($('settingsDialog').open||$('scopeDialog').open||$('diagnosticDialog').open)return;const expanded=!$('rawEditorOverlay').hidden,inside=$('sharedRawEditor').contains(e.target);if(!expanded&&!inside)return;const ctrl=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();if(ctrl&&(key==='z'||key==='y')&&e.target===rawText()){e.preventDefault();e.stopImmediatePropagation();rawStep(key==='y'||e.shiftKey?'redo':'undo');}else if(ctrl&&e.key==='Enter'){e.preventDefault();e.stopImmediatePropagation();stageRawEditor();}else if(ctrl&&(key==='f'||key==='h')){e.preventDefault();e.stopImmediatePropagation();$('rawFindBar').hidden=false;$(key==='f'?'rawFindText':'rawReplaceText').focus();}else if(ctrl&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();requestRawOptions();}else if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!$('rawCompletions').hidden)$('rawCompletions').hidden=true;else if(expanded&&!rawPending)closeRawEditor();}},true);

send('ready');


// 0.8.5 — Separate read-only preview. Designer coordinates, selection, zoom,
// clipboard and staged edit paths remain untouched.
const gpDialog=$('gamePreviewDialog'),gpTree=$('gamePreviewTree'),gpScroll=$('gamePreviewScroll');
let gpData=null,gpRequest=0,gpScale=1,gpFitMode=false,gpSelection=null,gpOrg=null,gpBounds=[945,665];
const gpReference={treeW:945,treeH:665,entryW:87,entryH:117,scrollX:45,scrollY:25,traitsX:0,traitsY:10,headerY:11,headerH:24,frameX:-29,frameY:-40,iconX:-21,iconY:-32,frame:3};
function gpLayout(){
 const l=gpData?.layout;
 return l&&Object.keys(gpReference).every(k=>Number.isSafeInteger(l[k]))&&l.entryW>0&&l.entryH>0&&l.treeW>0&&l.treeH>0?l:gpReference;
}
function gpFrame(name,frame=1){
 const f=gpData?.assets?.[name]?.frames?.[String(frame)];
 return f&&typeof f.data==='string'&&f.data.startsWith('data:image/png;base64,')&&Number.isFinite(f.width)&&Number.isFinite(f.height)&&f.width>0&&f.height>0?f:null;
}
function gpImage(f,x,y,width=f?.width,height=f?.height,cls=''){
 return f?el('image',{x,y,width,height,href:f.data,class:cls,preserveAspectRatio:'none','pointer-events':'none'}):null;
}
function gpLabel(t){return title(t)||t.id;}
function gpDetails(){
 const out=$('gamePreviewTraitDetails');out.replaceChildren();
 const ts=state?.info?.traits||[],t=ts.find(a=>a.id===gpSelection);
 out.append(html('h3','ORGANIZATION'),html('h2',state?.info?.display_name||state?.org||'MIO'));
 const initial=ts.filter(a=>a.initial);
 if(initial.length){const d=html('div',undefined,'gpInitial');d.append(html('small','Initial bonuses · not a tree node'));for(const a of initial){const btn=html('button',gpLabel(a));btn.onclick=()=>{gpSelection=a.id;gpDetails();gpSelectVisual();};d.append(btn);}out.append(d);}
 if(!t){out.append(html('p','Select or hover a trait to inspect its static data.','gpHint'));return;}
 out.append(html('h3','TRAIT'),html('strong',gpLabel(t)),html('small',t.id,'gpToken'));
 if(t.description)out.append(html('p',t.description,'gpDescription'));
 if(t.initial)out.append(html('p','Initial bonuses apply from the start.','gpHint'));
 else if(t.conditional)out.append(html('p','Contains runtime visibility / availability conditions; not evaluated.','gpHint'));
 if(!t.initial){out.append(html('h3','REQUIREMENTS'));if(!t.rules?.length&&!t.exclusive?.length)out.append(html('p','No explicit parent requirements.','gpHint'));
 for(const r of t.rules||[]){const d=html('div',undefined,'gpRule');d.append(html('strong',r.needed+' of '+r.tokens.length));for(const id of r.tokens)d.append(html('small',gpLabel(ts.find(a=>a.id===id)||{id,name:id})));out.append(d);}
 if(t.exclusive?.length)out.append(html('p','Exclusive: '+t.exclusive.map(id=>gpLabel(ts.find(a=>a.id===id)||{id,name:id})).join(', '),'gpHint'));}
 for(const [block,values] of Object.entries(t.bonuses||{})){out.append(html('h3',block.replace(/_/g,' ').toUpperCase()));for(const [key,value] of Object.entries(values)){const row=html('div',undefined,'gpModifier');row.append(html('span',key.replace(/_/g,' ')),html('strong',typeof value==='string'?value:JSON.stringify(value)));row.title=key;out.append(row);}}
 if(t.scope?.length)out.append(html('p','Equipment: '+t.scope.join(', '),'gpHint'));
}
function gpSelectVisual(){for(const n of gpTree.querySelectorAll('.gpTrait'))n.classList.toggle('gpSelected',n.dataset.id===gpSelection);}
function gpReport(){
 const out=$('gamePreviewAssetReport');out.replaceChildren();const bg=gpFrame('background');
 $('gamePreviewBackground').hidden=!bg;if(bg)$('gamePreviewBackground').src=bg.data;else $('gamePreviewBackground').removeAttribute('src');
 if(!gpData){out.append(html('p','Loading original interface assets…'));return;}
 if(gpData.error){out.append(html('p',gpData.error));$('gamePreviewStatus').textContent='Read-only · artwork unavailable · fallback';return;}
 out.append(html('p','Layout: '+gpData.layoutSource));out.append(html('small',gpData.layoutPath));
 for(const warning of gpData.warnings||[])out.append(html('p',warning,'gpHint'));
 for(const [name,asset] of Object.entries(gpData.assets||{})){
  const row=html('div',undefined,'gpAsset');row.append(html('strong',name+': '+(asset.status==='resolved'?'Original sprite':'Unavailable')),html('small',asset.path||asset.sprite));if(asset.origin)row.append(html('small',asset.origin));if(asset.reason)row.append(html('small',asset.reason));out.append(row);
 }
 const missing=(state?.info?.traits||[]).filter(t=>!t.initial&&!t.preview?.data);
 out.append(html('p',missing.length+' trait icons unresolved.'));if(missing.length){for(const t of missing.slice(0,20))out.append(html('small',t.icon||t.id));if(missing.length>20)out.append(html('small','And '+(missing.length-20)+' more'));}
 const frame=gpFrame('frame',gpLayout().frame);$('gamePreviewStatus').textContent='Read-only · '+(bg&&frame?'original tree artwork':'partial / fallback artwork')+' · '+(draft?'Draft':'Source')+' · static layout';
 out.append(html('p',gpData.note||''));
}
function gpSetScale(scale){
 gpScale=Math.max(.15,Math.min(3,scale));gpTree.setAttribute('width',String(Math.round(gpBounds[0]*gpScale)));gpTree.setAttribute('height',String(Math.round(gpBounds[1]*gpScale)));$('gamePreviewZoom').textContent=Math.round(gpScale*100)+'%';
}
function gpFit(){gpFitMode=true;gpSetScale(Math.min(1,gpScroll.clientWidth/Math.max(1,gpBounds[0]),gpScroll.clientHeight/Math.max(1,gpBounds[1])));gpScroll.scrollLeft=0;gpScroll.scrollTop=0;}
function gpZoom(factor){
 const cx=(gpScroll.scrollLeft+gpScroll.clientWidth/2)/gpScale,cy=(gpScroll.scrollTop+gpScroll.clientHeight/2)/gpScale;gpFitMode=false;gpSetScale(gpScale*factor);gpScroll.scrollLeft=cx*gpScale-gpScroll.clientWidth/2;gpScroll.scrollTop=cy*gpScale-gpScroll.clientHeight/2;
}
function gpRender(){
 if(!gpDialog.open)return;
 const l=gpLayout(),ts=(state?.info?.traits||[]).filter(t=>!t.initial&&Number.isFinite(t.ax)&&Number.isFinite(t.ay)),hs=(state?.info?.headers||[]).filter(h=>Number.isFinite(h.x));
 const minX=Math.min(0,...ts.map(t=>t.ax),...hs.map(h=>h.x)),minY=Math.min(0,...ts.map(t=>t.ay));
 const maxX=Math.max(0,...ts.map(t=>t.ax),...hs.map(h=>h.x)),maxY=Math.max(0,...ts.map(t=>t.ay));
 // Entry dimensions are explicit in GUI. Grid pitch is inferred, not engine-confirmed.
 const cx=t=>l.scrollX+l.traitsX+(t.ax-minX+.5)*l.entryW,cy=t=>l.scrollY+l.traitsY+(t.ay-minY+.5)*l.entryH;
 const width=Math.max(l.treeW,l.scrollX+l.traitsX+(maxX-minX+1)*l.entryW+45),height=Math.max(l.treeH,l.scrollY+l.traitsY+(maxY-minY+1)*l.entryH+30);
 // Avoid pathological malformed coordinates allocating huge DOM scroll surfaces.
 if(!Number.isFinite(width)||!Number.isFinite(height)||width>200000||height>200000){gpTree.replaceChildren(el('text',{x:20,y:30,class:'gpHeading'},'Coordinates exceed preview bounds'));gpBounds=[l.treeW,l.treeH];gpTree.setAttribute('viewBox','0 0 '+gpBounds.join(' '));gpSetScale(1);return;}
 const oldX=gpScroll.scrollLeft,oldY=gpScroll.scrollTop;gpBounds=[width,height];gpTree.setAttribute('viewBox','0 0 '+width+' '+height);gpTree.replaceChildren();
 const frame=gpFrame('frame',l.frame),fw=frame?.width||58,fh=frame?.height||80;
 const exclusiveLine=gpFrame('exclusiveLine');if(exclusiveLine){const defs=el('defs'),pattern=el('pattern',{id:'gpExclusivePattern',patternUnits:'userSpaceOnUse',width:exclusiveLine.width,height:exclusiveLine.height});pattern.append(gpImage(exclusiveLine,0,0));defs.append(pattern);gpTree.append(defs);}
 const by=new Map(ts.map(t=>[t.id,t]));
 function edge(p,t,kind,rule){
  const px=cx(p),py=cy(p),tx=cx(t),ty=cy(t),dx=tx-px,dy=ty-py;
  let d;if(dy===0){const sign=Math.sign(dx)||1;d='M'+(px+l.frameX+(sign>0?fw:0))+' '+(py+l.frameY+fh/2)+' H'+(tx+l.frameX+(sign>0?0:fw));}
  else {const sign=Math.sign(dy),a=py+l.frameY+(sign>0?fh:0),b=ty+l.frameY+(sign>0?0:fh),mid=(a+b)/2;d='M'+px+' '+a+' V'+mid+' H'+tx+' V'+b;}
  if(kind==='exclusive'&&dy===0){
   const line=gpFrame('exclusiveLine'),left=gpFrame('exclusiveArrow',2),right=gpFrame('exclusiveArrow',3),middle=gpFrame('exclusiveArrow',1);
   const from=Math.min(px,tx)+l.frameX+fw,to=Math.max(px,tx)+l.frameX,gap=to-from,y=py+l.frameY+fh/2;
   if(line&&left&&right&&middle&&gap>left.width+right.width){
    gpTree.append(el('rect',{x:from,y:y-line.height/2,width:gap,height:line.height,fill:'url(#gpExclusivePattern)',class:'gpExclusiveArt','pointer-events':'none'}),gpImage(left,from,y-left.height/2),gpImage(right,to-right.width,y-right.height/2),gpImage(middle,(from+to-middle.width)/2,y-middle.height/2));return;
   }
  }
  const pth=el('path',{d,class:'gpEdge '+kind,'data-from':p.id,'data-to':t.id});
  if(rule?.kind==='parent')pth.append(el('title',{},rule.needed+' of '+rule.tokens.length+' parents'));
  gpTree.append(pth);
 }
 for(const t of ts){
  for(const r of t.rules||[])for(const id of r.tokens){const p=by.get(id);if(p&&p!==t)edge(p,t,r.kind==='all_parents'?'required':'alternative',r);}
  for(const id of t.exclusive||[]){const p=by.get(id);if(p&&p!==t&&(t.id<id||!p.exclusive?.includes(t.id)))edge(p,t,'exclusive');}
 }
 for(const h of hs){const label=h.label||h.text;gpTree.append(el('text',{x:l.scrollX+l.traitsX+(h.x-minX+.5)*l.entryW,y:l.headerY+l.headerH*.75,'text-anchor':'middle',class:'gpHeading'},label));}
 for(const t of ts){
  const g=el('g',{transform:'translate('+cx(t)+' '+cy(t)+')',class:'gpTrait','data-id':t.id,tabindex:0,role:'button','aria-label':gpLabel(t)});
  if(frame)g.append(gpImage(frame,l.frameX,l.frameY,fw,fh,'gpTraitFrame'));
  else g.append(el('rect',{x:l.frameX,y:l.frameY,width:fw,height:fh,rx:2,class:'gpFallbackFrame'}));
  if(t.preview?.data?.startsWith('data:image/png;base64,'))g.append(el('image',{x:l.iconX,y:l.iconY,width:42,height:42,href:t.preview.data,preserveAspectRatio:'xMidYMid meet','pointer-events':'none',class:'gpTraitIcon'}));
  else g.append(el('text',{x:l.iconX+21,y:l.iconY+27,'text-anchor':'middle',class:'gpMissingIcon'},'?'));
  g.append(el('rect',{x:l.frameX,y:l.frameY,width:fw,height:fh,rx:2,fill:'transparent',class:'gpHit','pointer-events':'all'}),el('rect',{x:l.frameX,y:l.frameY,width:fw,height:fh,rx:2,class:'gpSelection','pointer-events':'none'}));
  const tooltip=[gpLabel(t),t.id,...(t.description?[t.description]:[]),...(t.conditional?['Runtime conditions not evaluated']:[]),...Object.entries(t.bonuses||{}).flatMap(([block,vals])=>[block.replace(/_/g,' '),...Object.entries(vals).map(([k,v])=>k+': '+v)])].join('\n');
  g.append(el('title',{},tooltip));
  const choose=()=>{gpSelection=t.id;gpSelectVisual();gpDetails();};g.addEventListener('click',choose);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});
  gpTree.append(g);
 }
 gpSelectVisual();gpDetails();gpReport();if(gpFitMode)gpFit();else{gpSetScale(gpScale);gpScroll.scrollLeft=oldX;gpScroll.scrollTop=oldY;}
}
function gpLoad(){
 if(!GAME_PREVIEW_ENABLED||!gpDialog.open)return;
 gpData=null;gpReport();$('gamePreviewStatus').textContent='Read-only · loading game artwork…';post('gamePreviewAssets',{request:++gpRequest});
}
// Feature is on hold. Keep the implementation for a future redesign.
const GAME_PREVIEW_ENABLED=false;
$('gamePreview').onclick=()=>{
 if(!GAME_PREVIEW_ENABLED)return;
 if(!state?.info||busy||formDirty||rawDirty()||proposal||gesture||placement||!treeShortcutsAvailable()){$('status').textContent='Finish pending editing before opening Game Preview';return;}
 gpOrg=state.org;gpSelection=trait?.id||null;gpData=null;gpScale=1;gpFitMode=false;gpDialog.showModal();gpRender();gpScroll.scrollLeft=0;gpScroll.scrollTop=0;gpLoad();
};
$('gamePreviewClose').onclick=()=>gpDialog.close();
$('gamePreviewReload').onclick=gpLoad;$('gamePreviewFit').onclick=gpFit;$('gamePreviewActual').onclick=()=>{gpFitMode=false;gpSetScale(1);};
$('gamePreviewMinus').onclick=()=>gpZoom(1/1.2);$('gamePreviewPlus').onclick=()=>gpZoom(1.2);
gpDialog.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();gpDialog.close();}});
gpDialog.addEventListener('close',()=>{if(gpDialog.open)return;gpRequest++;gpData=null;gpTree.replaceChildren();$('gamePreviewBackground').removeAttribute('src');$('gamePreviewBackground').hidden=true;$('gamePreview').focus({preventScroll:true});});
gpScroll.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();gpZoom(e.deltaY<0?1.12:1/1.12);}},{passive:false});
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(gpDialog.open&&gpFitMode)gpFit();}).observe(gpScroll);
window.addEventListener('message',e=>{
 if(!GAME_PREVIEW_ENABLED)return;
 const m=e.data;if(m.type==='gamePreviewAssets'){if(!gpDialog.open||m.request!==gpRequest)return;gpData=m.data||{error:m.error||'Assets unavailable'};gpRender();return;}
 if(!gpDialog.open)return;
 if(m.type==='invalid'){gpDialog.close();return;}
 if(m.type==='state'||m.type==='draftState'||m.type==='draftClosed'){if(state?.org!==gpOrg){gpDialog.close();return;}gpRender();}
});


// 0.9.0 diagnostics: independent read-only UI and optional tree markers.
let diagnosticMarkers=false,diagMode='current',diagAudit=null,diagAuditRequest=0,diagAuditPending=false,diagAuditOrg=null,diagAuditStale=false,diagInvalid='',diagAuditError='';
const diagDialog=$('diagnosticDialog');
function diagCurrentReport(){
 if(diagInvalid)return {issues:[{severity:'warning',category:'Source',code:'source_unavailable',message:diagInvalid,organization:state?.org||''}],counts:{error:0,warning:1,info:0}};
 return state?.info?.diagnostics||{issues:[],counts:{error:0,warning:0,info:0}};
}
function refreshDiagnosticMarkers(){
 if(!svg||!state?.info)return;
 for(const n of svg.querySelectorAll('.diagnosticMarker'))n.remove();
 if(!diagnosticMarkers||diagInvalid)return;
 const severity=new Map(),rank={error:0,warning:1,info:2};
 for(const r of diagCurrentReport().issues||[]){if(!r.trait||r.severity==='info')continue;const prev=severity.get(r.trait);if(!prev||rank[r.severity]<rank[prev])severity.set(r.trait,r.severity);}
 for(const n of svg.querySelectorAll('.node')){const level=severity.get(n.dataset.id);if(!level)continue;
  const g=el('g',{class:'diagnosticMarker '+level,transform:'translate('+(W/2-13)+' '+(-H/2+13)+')','pointer-events':'none'});
  g.append(el('circle',{r:9}),el('text',{x:0,y:4,'text-anchor':'middle'},level==='error'?'!':'?'),el('title',{},level==='error'?'Diagnostic error':'Diagnostic warning'));n.append(g);}
}
function diagFooter(){
 const c=diagCurrentReport().counts;$('problemcount').textContent=c.error+' errors · '+c.warning+' warnings · '+c.info+' info';
 $('openDiagnostics').setAttribute('aria-label','Diagnostics: '+$('problemcount').textContent);
 refreshDiagnosticMarkers();
}
function diagSetMode(mode){
 diagMode=mode;$('diagCurrent').setAttribute('aria-pressed',String(mode==='current'));$('diagWorkspace').setAttribute('aria-pressed',String(mode==='workspace'));renderDiagnostics();
}
function diagFilter(rows){
 const level=$('diagSeverity').value,query=$('diagSearch').value.trim().toLowerCase();
 return rows.filter(r=>(level==='all'||r.severity===level)&&(!query||[r.message,r.detail,r.category,r.code,r.trait,r.organization,r.source].some(v=>String(v||'').toLowerCase().includes(query))));
}
function renderDiagnostics(){
 if(!diagDialog.open)return;
 const workspace=diagMode==='workspace',report=workspace?diagAudit:diagCurrentReport(),c=report?.counts||{error:0,warning:0,info:0};
 $('diagScope').textContent=workspace?'Indexed workspace snapshot':(draft?'Staged Draft · ':'Source · ')+(state?.org||'No organization');
 $('diagCounts').replaceChildren();for(const [level,label] of [['error','Errors'],['warning','Warnings'],['info','Information']]){
  const n=html('div',undefined,'diagCount '+level);n.append(html('strong',String(c[level]||0)),html('span',label));$('diagCounts').append(n);}
 $('diagScan').disabled=diagAuditPending||busy&&!diagInvalid;
 $('diagOrganizations').hidden=!workspace;$('diagOrganizations').replaceChildren();$('diagIssues').replaceChildren();
 const out=$('diagIssues'),status=$('diagStatus');
 if(workspace){
  if(diagAuditPending){status.textContent='Auditing indexed MIOs…';return;}
  if(diagAuditError){status.textContent=diagAuditError;return;}
  if(!report){status.textContent='Select Scan All to audit the indexed workspace.';return;}
  status.textContent=report.indexed+' organizations · '+report.elapsedMs+' ms'+(diagAuditStale?' · Snapshot may be stale — Rescan / Scan All':'')+' · '+(report.note||'');
  const list=$('diagOrganizations'),catalogue=html('button','Catalogue / source findings ('+(report.catalogueIssues?.length||0)+')','diagOrg');
  catalogue.setAttribute('aria-pressed',String(diagAuditOrg===null));catalogue.onclick=()=>{diagAuditOrg=null;renderDiagnostics();};list.append(catalogue);
  const items=report.organizations.filter(a=>!$('diagSearch').value.trim()||a.organization.toLowerCase().includes($('diagSearch').value.trim().toLowerCase())||diagFilter(a.issues).length);
  for(const a of items){
   if($('diagSeverity').value!=='all'&&!a.counts[$('diagSeverity').value])continue;
   const btn=html('button',undefined,'diagOrg');btn.append(html('strong',a.organization),html('small',a.counts.error+' E · '+a.counts.warning+' W · '+a.counts.info+' I'));btn.title=a.source;btn.setAttribute('aria-pressed',String(a.organization===diagAuditOrg));btn.onclick=()=>{diagAuditOrg=a.organization;renderDiagnostics();};list.append(btn);
  }
  const selected=report.organizations.find(a=>a.organization===diagAuditOrg);
  if(selected){out.append(html('h3',selected.organization),html('small',selected.source));appendDiagnosticRows(out,diagFilter(selected.issues),true);if(selected.omitted)out.append(html('p',selected.omitted+' additional findings omitted from this workspace summary; open the MIO for the full list.','diagMuted'));}
  else{appendDiagnosticRows(out,diagFilter(report.catalogueIssues||[]),true);if(report.omittedCatalogueIssues)out.append(html('p',report.omittedCatalogueIssues+' additional catalogue findings omitted.','diagMuted'));}
 }else{
  status.textContent=diagInvalid?'Current tree unavailable; source inspection could not complete.':(draft?'Includes staged localization and trait changes. ':'')+'Static source checks only. Runtime conditions are not evaluated.';
  appendDiagnosticRows(out,diagFilter(report.issues||[]),false);
 }
}
function appendDiagnosticRows(out,rows,workspace){
 if(!rows.length){out.append(html('p','No findings match this view.','diagMuted'));return;}
 for(const r of rows){
  const row=html('div',undefined,'diagIssue '+r.severity),body=html('div',undefined,'diagIssueBody'),actions=html('div',undefined,'diagIssueActions');
  body.append(html('small',r.severity.toUpperCase()+' · '+r.category),html('strong',r.message));if(r.trait)body.append(html('small',r.trait,'diagToken'));if(r.detail)body.append(html('p',r.detail));
  if(!workspace&&r.trait&&state?.info?.traits.some(t=>t.id===r.trait)&&!diagInvalid){
   const jump=html('button','Trait');jump.onclick=()=>{if(busy||formDirty||rawDirty()||proposal||draft&&!draft.batch){$('diagStatus').textContent='Finish pending editing before navigating.';return;}diagDialog.close();jumpToTrait(r.trait);};actions.append(jump);
  }
  if(r.organization&&(!workspace||r.source)){
   const source=html('button','Code');source.onclick=()=>post('diagnosticNavigate',{scope:workspace?'workspace':'current',organization:r.organization,source:r.source,trait:r.trait||null});actions.append(source);
  }
  row.append(body,actions);out.append(row);
 }
}
$('openDiagnostics').onclick=()=>{if(!diagDialog.open){diagDialog.showModal();diagSetMode('current');}};
$('diagClose').onclick=()=>diagDialog.close();$('diagCurrent').onclick=()=>diagSetMode('current');$('diagWorkspace').onclick=()=>diagSetMode('workspace');
$('diagSeverity').onchange=renderDiagnostics;$('diagSearch').oninput=renderDiagnostics;
$('diagScan').onclick=()=>{
 if(diagAuditPending||formDirty||rawDirty()||proposal)return;
 diagAuditPending=true;diagAuditError='';diagAudit=null;diagAuditOrg=null;diagAuditStale=false;diagSetMode('workspace');post('diagnosticAudit',{request:++diagAuditRequest});
};
$('diagnosticMarkers').onchange=()=>{diagnosticMarkers=$('diagnosticMarkers').checked;refreshDiagnosticMarkers();post('uiPrefs',{diagnosticMarkers});};
// Modal focus can fall back to document.body when an audit row is re-rendered.
 // Capture Escape before Designer keyboard handlers even when focus is outside the dialog.
 document.addEventListener('keydown',e=>{
  if(!diagDialog.open)return;
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();diagDialog.close();return;}
  if(!diagDialog.contains(e.target)){e.stopImmediatePropagation();return;}
 },true);
 diagDialog.addEventListener('keydown',e=>e.stopPropagation());
 diagDialog.addEventListener('close',()=>{if(!diagDialog.open)$('openDiagnostics').focus({preventScroll:true});});
window.addEventListener('message',e=>{
 const m=e.data;
 if(m.type==='diagnosticAudit'){if(m.request!==diagAuditRequest)return;diagAuditPending=false;diagAudit=m.data||null;diagAuditError=m.error||'';diagAuditStale=!!m.stale;renderDiagnostics();return;}
 if(m.type==='diagnosticNav'){if(diagDialog.open)$('diagStatus').textContent=m.message;return;}
 if(m.type==='invalid'){diagInvalid=m.message;diagAuditStale=true;diagFooter();renderDiagnostics();return;}
 if(m.type==='status'&&m.message?.includes('Rescan')){diagAuditStale=true;renderDiagnostics();}
 if(['state','draftState','draftClosed'].includes(m.type)){
  diagInvalid='';if(diagAudit)diagAuditStale=true;diagFooter();renderDiagnostics();
 }
});

/* 0.9.1: source-backed, independent scope display and staged scope editor. */
let scopeShow=false,scopeRows=new Map(),scopePreviews={},scopeRevision=null,scopeRequest=0,scopeReady=false,scopeError='',scopeFilter='',scopeOrg=null,scopeContext=null;
const scopeDialog=$('scopeDialog'),SCOPE_CHUNK=48;
const scopeRow=id=>scopeRows.get(id)||{id,label:id,kinds:['unverified'],atoms:[id],verified:false,members:[]};
function scopeName(r){if(r.label&&r.label!==r.id)return r.label;return r.id.replace(/^mio_cat_(?:eq_only_|only_)?/,'').replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());}
function scopeSection(r){if(r.kinds.includes('group'))return 'Equipment groups';if(r.kinds.includes('category'))return 'Type categories';const kind=r.kinds.includes('archetype')?'Archetypes':r.kinds.includes('equipment')?'Equipment':'Unverified';const domain=(r.domain||'').replace(/^interface_category_/,'').replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());return kind+(domain?' · '+domain:kind==='Unverified'?'':' · Other');}
function scopeAtoms(ids){return new Set(ids.flatMap(id=>scopeRow(id).atoms||[id]));}
function scopeSubset(ids,org){const allowed=scopeAtoms(org);return [...scopeAtoms(ids)].every(x=>allowed.has(x));}
function scopeTooltip(id){const r=scopeRow(id),p=scopePreviews[r.sprite];return scopeName(r)+'\n'+id+'\n'+r.kinds.join(' / ')+(r.label===r.id?'\nDisplay name derived from ID (no indexed localization)':'')+(r.members.length?'\nMembers: '+r.members.join(', '):'')+(p&&!p.data?'\nTexture unavailable: '+(p.path||p.status):!r.sprite?'\nNo indexed equipment sprite':'')+(r.iconOrigin==='archetype'?'\nArchetype artwork':r.iconOrigin==='group'?'\nEquipment group artwork: '+r.iconGroup:'');}
function scopeIcon(id){
 const r=scopeRow(id),p=scopePreviews[r.sprite],n=html('span',undefined,'scopeIcon');
 if(p?.data){const im=html('img');im.src=p.data;im.alt='';n.append(im);}else n.append(html('span',r.kinds.includes('group')?'G':r.kinds.includes('category')?'C':'—','scopeIconFallback'));
 n.title=scopeTooltip(id);return n;
}
function scopeChip(id,click){
 const r=scopeRow(id),n=html(click?'button':'span',undefined,'scopeChip');n.append(scopeIcon(id),html('span',scopeName(r)));n.title=scopeTooltip(id);if(click)n.onclick=click;return n;
}
function scopeMioIcon(id){
 const r=scopeRow(id),n=html('button',undefined,'scopeMioIcon');
 n.type='button';n.dataset.scopeId=id;n.title=scopeTooltip(id);n.setAttribute('aria-label',scopeName(r)+' — '+id);n.setAttribute('aria-pressed',String(scopeFilter===id));n.append(scopeIcon(id));
 n.onclick=()=>{scopeFilter=scopeFilter===id?'':id;refreshScopeVisuals();};
 return n;
}
function scopeMioName(){return state?.info?.display_name||state?.org||'';}
function requestScopeCatalogue(force=false){
 if(!state?.info)return;
 const revision=(state.info.scope_catalogue_revision||'')+':'+(state.locRevision??'');
 if(!force&&scopeRevision===revision)return;
 scopeRevision=revision;scopeReady=false;scopeError='';post('scopeCatalogue',{request:++scopeRequest});
}
function refreshScopeVisuals(){
 if(!state?.info)return;
 if(scopeOrg!==state.org){scopeOrg=state.org;scopeFilter='';}
 const ids=state.info.scope||[],orgAtoms=scopeAtoms(ids),header=$('organizationScope');
 const focusedId=document.activeElement?.dataset.scopeId;header.replaceChildren();
 // Bound the collapsed strip; every remaining entry is available in the full editor.
 const maxIcons=8;
 for(const id of ids.slice(0,maxIcons))header.append(scopeMioIcon(id));
 if(ids.length>maxIcons){const more=html('button','+'+(ids.length-maxIcons),'scopeMioMore');more.title='View all '+ids.length+' MIO scope entries';more.setAttribute('aria-label',more.title);more.setAttribute('aria-haspopup','dialog');more.onclick=()=>openScopeEditor('organization');header.append(more);}
 if(!ids.length)header.append(html('small','No equipment scope defined'));
 if(focusedId)[...header.querySelectorAll('[data-scope-id]')].find(n=>n.dataset.scopeId===focusedId)?.focus({preventScroll:true});
 $('editOrgScope').title='View and edit '+ids.length+' MIO equipment scope entries';
 $('editOrgScope').disabled=!!draft&&!draft.batch;
 const choices=[...new Set([...ids,...[...scopeRows.values()].filter(r=>r.verified&&r.atoms.length&&r.atoms.every(x=>orgAtoms.has(x))).map(r=>r.id)])];
 if(scopeFilter&&!choices.includes(scopeFilter))scopeFilter='';
 const filter=$('scopeFilter'),filterKey=JSON.stringify(choices.map(id=>[id,scopeName(scopeRow(id))]));if(filter.dataset.key!==filterKey){filter.replaceChildren(new Option('All equipment',''),...choices.map(id=>new Option(scopeName(scopeRow(id)),id)));filter.dataset.key=filterKey;}filter.value=scopeFilter;
 const selected=scopeFilter?scopeAtoms([scopeFilter]):null,match=new Set();
 const by=new Map(state.info.traits.map(t=>[t.id,t]));
 for(const n of svg.querySelectorAll('.node')){
  const t=by.get(n.dataset.id);if(!t)continue;
  const effective=t.scope.length?t.scope:ids;
  const applies=!selected||[...scopeAtoms(effective)].some(x=>selected.has(x));
  if(applies)match.add(t.id);n.classList.toggle('scopeDim',!applies);
  n.querySelector('.scopeCardIcons')?.remove();
  const nodeTitle=[...n.children].find(a=>a.tagName.toLowerCase()==='title');if(nodeTitle){if(!nodeTitle.dataset.original)nodeTitle.dataset.original=nodeTitle.textContent;nodeTitle.textContent=nodeTitle.dataset.original+(scopeShow&&effective.length?'\n'+(t.scope.length?'Restricted scope: ':'Inherits organization scope: ')+effective.map(id=>scopeName(scopeRow(id))+' ['+id+']').join(', '):'');}
  if(!scopeShow||!effective.length)continue;
  const g=el('g',{class:'scopeCardIcons','pointer-events':'none'}),count=Math.min(3,effective.length),start=-W/2+5,top=-H/2+6;
  for(let i=0;i<count;i++){const id=effective[i],p=scopePreviews[scopeRow(id).sprite],xx=start+i*17;
   if(p?.data)g.append(el('image',{href:p.data,x:xx,y:top,width:15,height:15}));
   else{g.append(el('rect',{x:xx,y:top,width:15,height:15,rx:2,class:'scopeGlyph'}),el('text',{x:xx+7.5,y:top+11,'text-anchor':'middle',class:'scopeGlyphText'},scopeRow(id).kinds.includes('group')?'G':'—'));}
  }
  g.append(el('text',{x:start,y:top+26,class:'scopeCardCaption'},(t.scope.length?'':'ALL ') +(effective.length>3?'+'+(effective.length-3):'')),el('title',{},(t.scope.length?'Restricted scope: ':'Inherits organization scope: ')+effective.map(id=>scopeName(scopeRow(id))+' ['+id+']').join(', ')));n.append(g);
 }
 for(const n of svg.querySelectorAll('.edge'))n.classList.toggle('scopeDim',!!selected&&(!match.has(n.dataset.from)||!match.has(n.dataset.to)));
 refreshTraitScopeVisual();
}
function refreshTraitScopeVisual(){
 const panel=$('traitScopeVisual');panel.replaceChildren();
 const ids=state?.info?.scope||[];
 if(trait){panel.append(html('small',trait.scope.length?'Custom scope · '+trait.scope.length+' selected':'Inherits organization scope'));for(const id of (trait.scope.length?trait.scope:ids))panel.append(scopeChip(id));}
}
$('showScope').onchange=()=>{scopeShow=$('showScope').checked;refreshScopeVisuals();post('uiPrefs',{showScope:scopeShow});};
$('scopeFilter').onchange=()=>{scopeFilter=$('scopeFilter').value;refreshScopeVisuals();};
function openScopeEditor(mode,targets=[]){
 if(!state?.info||busy||formDirty||rawDirty()||proposal||gesture||placement||draft&&!draft.batch)return;
 const local=targets.map(id=>state.info.traits.find(t=>t.id===id));
 if(mode==='traits'&&(!local.length||local.length>100||local.some(t=>!t?.editable||t.initial)))return;
 const initial=mode==='organization'?[...state.info.scope]:[...local[0].scope];
 const mixed=mode==='traits'&&local.some(t=>JSON.stringify(t.scope)!==JSON.stringify(initial));
 scopeContext={mode,targets,opener:document.activeElement,org:state.org,version:state.version,expectedScope:[...state.info.scope],expectedTraits:Object.fromEntries(local.map(t=>[t.id,[...t.scope]])),ids:new Set(mixed?[]:initial),mixed,inherit:mode==='traits'&&!mixed&&!initial.length,member:null,expanded:new Set(),collapsed:new Set(),limits:new Map(),expandAll:false};
 $('scopeSearch').value='';$('scopeKind').value='all';$('scopeCompatible').checked=mode==='traits';$('scopeInherit').checked=scopeContext.inherit;
 const isMio=mode==='organization',multiple=!isMio&&local.length>1;
 scopeDialog.dataset.scopeTarget=isMio?'mio':'trait';
 $('scopeInheritLabel').hidden=$('scopeCompatibleLabel').hidden=isMio;
 $('scopeTargetType').textContent=isMio?'MIO':multiple?'MULTIPLE TRAITS':'TRAIT';
 $('scopeTitle').textContent=isMio?'MIO Equipment Scope':multiple?'Bulk Trait Equipment Scope':'Trait Equipment Scope';
 $('scopeSubtitle').textContent=isMio?scopeMioName():multiple?local.length+' selected traits':title(local[0]);
 $('scopeSubtitle').title=isMio?state.org:local.map(t=>t.id).join(', ');
 $('scopeParentMio').hidden=isMio;$('scopeParentMio').textContent='Parent MIO: '+scopeMioName();$('scopeParentMio').title=state.org;
 $('scopeTargetList').hidden=!multiple;$('scopeTargetList').textContent=multiple?local.map(t=>title(t)).join(' · '):'';
 $('scopeCatalogueLabel').textContent=isMio?'Complete MD Equipment Catalogue':'Equipment compatible with this MIO';
 $('scopeStage').textContent=isMio?'Update MIO Scope':multiple?'Update '+local.length+' Trait Scopes':'Update Trait Scope';
 $('scopeDraftHint').textContent=isMio?'Stages the MIO scope only. Apply All writes the source.':'Stages the selected trait scope only. Apply All writes the source.';
 scopeDialog.showModal();if(!scopeReady)requestScopeCatalogue(true);renderScopeEditor();$('scopeSearch').focus();
}
function renderScopeEditor(){
 const c=scopeContext;if(!scopeDialog.open||!c)return;
 const out=$('scopeRows'),sel=$('scopeSelected'),scroll=out.scrollTop,focused=document.activeElement?.getAttribute('aria-label');out.replaceChildren();sel.replaceChildren();
 const q=$('scopeSearch').value.trim().toLowerCase(),kind=$('scopeKind').value;
 if(c.mode==='traits')$('scopeCatalogueLabel').textContent=$('scopeCompatible').checked?'Equipment compatible with this MIO':'All indexed equipment · incompatible entries disabled';
 let rows=[...scopeRows.values()];for(const id of c.ids)if(!scopeRows.has(id))rows.push(scopeRow(id));
 rows=rows.filter(r=>(kind==='all'||r.kinds.includes(kind))&&(!q||[r.id,r.label,scopeName(r),scopeSection(r),...r.kinds,r.domain,...(r.types||[])].some(x=>String(x).toLowerCase().includes(q)))&&(c.mode==='organization'||!$('scopeCompatible').checked||c.ids.has(r.id)||scopeSubset([r.id],c.expectedScope)));
 rows.sort((a,b)=>{const rank=r=>r.kinds.includes('group')?0:r.kinds.includes('category')?1:r.kinds.includes('archetype')?2:3;return rank(a)-rank(b)||a.label.localeCompare(b.label)||a.id.localeCompare(b.id);});
 const sections=new Map();
 for(const r of rows){const key=scopeSection(r);if(!sections.has(key))sections.set(key,[]);sections.get(key).push(r);}
 $('scopePage').textContent=rows.length+' entries · '+sections.size+' sections';
 for(const [key,items] of sections){
  const details=html('details',undefined,'scopeSection'),summary=html('summary',undefined,'scopeSectionTitle');
  const selectedCount=items.filter(r=>c.ids.has(r.id)).length;
  summary.append(html('span',key),html('small',selectedCount?selectedCount+' selected / '+items.length:String(items.length)));
  details.append(summary);out.append(details);
  const expanded=!c.collapsed.has(key)&&(c.expandAll||c.expanded.has(key)||!!q||kind!=='all'||selectedCount>0||c.mode==='traits'&&sections.size<=4);
  details.open=expanded;
  function fill(){
   if(details.querySelector('.scopeSectionContent'))return;
   const content=html('div',undefined,'scopeSectionContent');details.append(content);
   const limit=c.limits.get(key)||SCOPE_CHUNK;
   for(const r of items.slice(0,limit)){
    const row=html('div',undefined,'scopeOption'),check=html('input');check.type='checkbox';check.checked=c.ids.has(r.id);check.setAttribute('aria-label',r.id);
    const compatible=c.mode==='organization'||scopeSubset([r.id],c.expectedScope),retained=c.ids.has(r.id);
    check.disabled=c.inherit||(!retained&&(!compatible||!r.verified));
    const body=html('label',undefined,'scopeOptionLabel');body.title=scopeTooltip(r.id);body.append(check,scopeIcon(r.id));
    const copy=html('span');copy.append(html('strong',scopeName(r)));
    const note=[!compatible?'Outside organization scope':'',!r.verified?'Unverified':''].filter(Boolean).join(' · ');
    if(note)copy.append(html('small',note));body.append(copy);row.append(body);
    check.onchange=()=>{if(check.checked)c.ids.add(r.id);else c.ids.delete(r.id);c.mixed=false;c.expanded.add(key);renderScopeEditor();};
    if(r.members?.length){const button=html('button',String(r.members.length)+' members');button.title='Show declared members';button.setAttribute('aria-label','Members');button.onclick=()=>{c.member=r.id;c.expanded.add(key);renderScopeEditor();};row.append(button);}
    content.append(row);
   }
   if(limit<items.length){const more=html('button','Show '+Math.min(SCOPE_CHUNK,items.length-limit)+' more ('+(items.length-limit)+' remaining)','scopeMore');more.onclick=()=>{c.limits.set(key,limit+SCOPE_CHUNK);c.expanded.add(key);renderScopeEditor();};content.append(more);}
  }
  if(expanded)fill();
  // Toggle after mounting: preserve expansion state only on user activation.
  summary.onclick=()=>{if(details.open){c.expanded.delete(key);c.collapsed.add(key);}else{c.collapsed.delete(key);c.expanded.add(key);fill();}};
 }
 if(!rows.length)out.append(html('p',scopeReady?'No matching equipment.':scopeError||'Loading indexed equipment…'));
 $('scopeSelectedTitle').textContent='Selected Scope ('+(c.inherit?c.expectedScope.length:c.ids.size)+')';
 for(const id of (c.inherit?c.expectedScope:c.ids)){const row=html('div',undefined,'scopeSelectedRow'),del=html('button','×');del.title='Remove '+id;del.disabled=c.inherit;del.onclick=()=>{c.ids.delete(id);c.mixed=false;renderScopeEditor();};row.append(scopeChip(id));if(!c.inherit)row.append(del);sel.append(row);}
 if(c.inherit)sel.append(html('p','Inherits all organization equipment.'));
 else if(c.mixed)sel.append(html('p','Mixed existing scopes. Select a replacement explicitly.'));
 const members=$('scopeMembers');members.replaceChildren();
 $('scopeMemberPanel').hidden=!c.member;
 if(c.member){const r=scopeRow(c.member);$('scopeMembersTitle').textContent=scopeName(r)+' · '+r.members.length+' members';for(const id of r.members){const b=scopeChip(id,()=>{$('scopeSearch').value=id;$('scopeKind').value='all';c.collapsed.clear();$('scopeRows').scrollTop=0;renderScopeEditor();});members.append(b);}}
 const ids=[...c.ids],unknown=ids.filter(id=>!scopeRow(id).verified),outside=c.mode==='traits'&&!scopeSubset(ids,c.expectedScope);
 const overlaps=[];for(let i=0;i<ids.length;i++){const a=scopeAtoms([ids[i]]);if(ids.slice(i+1).some(id=>scopeRow(id).atoms.some(v=>a.has(v))))overlaps.push(ids[i]);}
 const allowed=scopeAtoms(ids),bad=c.mode==='organization'?state.info.traits.filter(t=>t.scope.length&&[...scopeAtoms(t.scope)].some(x=>!allowed.has(x))).map(t=>t.id):[];
 const noChoice=!c.inherit&&!ids.length,notice=scopeError||(!scopeReady?'Loading catalogue…':c.mixed?'Mixed scopes: choose an explicit replacement or Inherit.':bad.length?'Would invalidate: '+bad.join(', '):outside?'Selection contains equipment outside organization scope.':unknown.length?'Existing unverified scope: '+unknown.join(', '):overlaps.length?'Overlapping scope entries: '+overlaps.join(', ')+' (no automatic deletion).':c.inherit?'All organization equipment.':ids.length+' selected · '+allowed.size+' indexed matching selectors');
 out.scrollTop=scroll;if(focused&&focused!=='Search equipment'&&focused!=='Equipment kind'&&document.activeElement===document.body){const checkbox=[...out.querySelectorAll('input')].find(x=>x.getAttribute('aria-label')===focused);checkbox?.focus({preventScroll:true});}
 $('scopeFeedback').textContent=notice;$('scopeStage').disabled=!scopeReady||!!scopeError||c.mixed||noChoice||outside||bad.length>0;
}
$('scopeInherit').onchange=()=>{if(scopeContext){scopeContext.inherit=$('scopeInherit').checked;scopeContext.mixed=false;if(scopeContext.inherit)scopeContext.ids.clear();renderScopeEditor();}};
$('scopeSearch').oninput=$('scopeKind').onchange=$('scopeCompatible').onchange=()=>{if(scopeContext)scopeContext.collapsed.clear();$('scopeRows').scrollTop=0;renderScopeEditor();};
$('scopeExpandAll').onclick=()=>{if(scopeContext){scopeContext.expandAll=true;scopeContext.collapsed.clear();renderScopeEditor();}};
$('scopeCollapseAll').onclick=()=>{if(scopeContext){scopeContext.expandAll=false;scopeContext.expanded.clear();for(const d of $('scopeRows').querySelectorAll('details')){scopeContext.collapsed.add(d.querySelector('summary span').textContent);d.open=false;}}};
$('editOrgScope').onclick=()=>openScopeEditor('organization');$('groupScope').onclick=()=>openScopeEditor('traits',[...groupSelection]);
$('scopeClose').onclick=()=>scopeDialog.close();
$('scopeStage').onclick=()=>{const c=scopeContext;if(!c||$('scopeStage').disabled||busy||state.org!==c.org||state.version!==c.version)return;
 const ids=c.inherit?[]:[...c.ids];scopeDialog.close();send('scopeEdit',{mode:c.mode,ids,targets:c.targets,expectedScope:c.expectedScope,expectedTraits:c.expectedTraits});};
scopeDialog.addEventListener('close',()=>{const opener=scopeContext?.opener;scopeContext=null;if(!scopeDialog.open&&opener?.isConnected)opener.focus({preventScroll:true});});
document.addEventListener('keydown',e=>{if(!scopeDialog.open)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();scopeDialog.close();}else if(!scopeDialog.contains(e.target))e.stopImmediatePropagation();},true);
scopeDialog.addEventListener('keydown',e=>e.stopPropagation());
window.addEventListener('message',e=>{
 const m=e.data;if(m.type==='scopeCatalogue'){
  if(m.request!==scopeRequest)return;
  scopeError=m.error||'';scopeReady=!!m.data&&!scopeError;if(m.data){scopeRows=new Map(m.data.rows.map(r=>[r.id,r]));scopePreviews=m.data.previews||{};}
  refreshScopeVisuals();renderScopeEditor();return;
 }
 if(m.type==='state'||m.type==='draftState'||m.type==='draftClosed'||m.type==='selectTrait'){
  if(scopeDialog.open&&m.type!=='selectTrait')scopeDialog.close();
  if(m.type==='selectTrait'){refreshTraitScopeVisual();return;}
  requestScopeCatalogue();refreshScopeVisuals();
 }else if(m.type==='invalid'&&scopeDialog.open)scopeDialog.close();
});

/* MIO settings, focused Trait Logic and new organization staging. */
let settingsContext=null,settingsRequest=0,settingsInitialRequest=0,settingsIconRequest=0,settingsCopyRequest=0;
const settingsDialog=$('settingsDialog');
const fieldLabels={name:'Name localization key',icon:'Organization icon',background:'Details background',task_capacity:'Task capacity (blank = default)',research_bonus:'Research bonus (blank = default)',research_categories:'Research categories',allowed:'Allowed — country scope',available:'Available — MIO scope (FROM = country)',visible:'Visible — MIO scope (FROM = country)',initial_trait:'Initial bonuses',ai_will_do:'AI weight',on_complete:'On complete',special_trait_background:'Special trait background'};
function settingInput(key,label,value,scalar,origin='missing',source='',disabled=false){
 const wrap=html('section',undefined,'settingRow'),head=html('div',undefined,'settingLabel');
 head.append(html('strong',label),html('small',origin+(source?' · '+source:'')));wrap.append(head);
 const input=html(scalar?'input':'textarea');input.id='setting_'+key;input.setAttribute('aria-label',label);if(!scalar)input.rows=key==='initial_trait'?7:4;input.value=value||'';input.disabled=disabled;wrap.append(input);
 return {wrap,input,head};
}
function sourcePicker(parent,options,onAdd,label){
 const d=html('details',undefined,'settingsPicker');d.append(html('summary',label));const query=html('input');query.type='search';query.placeholder='Search name or ID…';query.setAttribute('aria-label',label+' search');const rows=html('div',undefined,'settingsOptions');d.append(query,rows);parent.append(d);
 function render(){rows.replaceChildren();const q=query.value.toLowerCase();const found=options.filter(a=>a.id.toLowerCase().includes(q)||a.label.toLowerCase().includes(q));for(const a of found.slice(0,80)){const b=html('button',a.label===a.id?a.id:a.label+' · '+a.id);b.type='button';b.onclick=()=>onAdd(a.id);rows.append(b);}if(found.length>80)rows.append(html('small','Refine search · '+found.length+' matches'));if(!found.length)rows.append(html('small','No matches'));}
 query.oninput=render;render();
}
function addToList(input,id){const old=input.value.trim();if(!old){input.value='{ '+id+' }';return;}if(!old.startsWith('{')||!old.endsWith('}'))return;if(old.slice(1,-1).trim().split(/\s+/).includes(id))return;input.value=old.slice(0,-1).trimEnd()+'\n\t'+id+'\n}';}
function openSettings(mode){
 // All focused settings dialogs are on hold until after 1.0.
 if(['trait','organization','new'].includes(mode))return;
 if(busy||formDirty||rawDirty()||proposal||gesture||placement||!state?.info||draft&&!draft.batch)return;
 if(draft?.summary?.newMio){$('status').textContent='Apply, undo or discard the staged new MIO first';return;}
 if(mode==='new'&&draft){$('status').textContent='Apply or discard changes before creating a new MIO';return;}
 if(mode==='trait'&&(!trait?.editable||trait.initial))return;
 settingsContext={mode,org:state.org,version:state.version,trait:trait?.id,rows:new Map(),data:null};
 $('settingsTitle').textContent=mode==='new'?'Create New MIO':mode==='trait'?'Trait Logic':'MIO Settings';
 $('settingsTarget').textContent=mode==='new'?'New organization in current TXT file':mode==='trait'?title(trait)+' · '+state.info.display_name:state.info.display_name;
 $('settingsFields').replaceChildren();$('settingsFields').inert=false;$('settingsClose').disabled=false;$('settingsStatus').textContent='Loading source-backed settings…';$('settingsStage').disabled=true;settingsDialog.showModal();
 post('settingsDetails',{mode:mode==='trait'?'trait':mode==='new'?'new':'organization',request:++settingsRequest});
}
function settingsListPicker(parent,options,input,label){
 const d=html('details',undefined,'settingsPicker');d.append(html('summary',label));const query=html('input');query.type='search';query.placeholder='Search name or ID…';query.setAttribute('aria-label',label+' search');const selected=html('small'),rows=html('div',undefined,'settingsOptions');d.append(query,selected,rows);parent.append(d);
 function current(){const v=input.value.trim();if(!v)return [];if(!/^\{\s*(?:[A-Za-z0-9_][A-Za-z0-9_.:-]*\s*)*\}$/.test(v))return null;return v.slice(1,-1).trim().split(/\s+/).filter(Boolean);}
 function render(){rows.replaceChildren();const ids=current(),q=query.value.toLowerCase();selected.textContent=ids===null?'Complex list: edit source text to preserve comments.':ids.length+' selected';const found=options.filter(a=>a.id.toLowerCase().includes(q)||a.label.toLowerCase().includes(q));for(const a of found){const line=html('label',undefined,'settingsChoice'),check=html('input');check.type='checkbox';check.checked=!!ids?.includes(a.id);check.disabled=input.disabled||ids===null;check.setAttribute('aria-label',a.id);line.append(check,html('span',a.label===a.id?a.id:a.label+' · '+a.id));check.onchange=()=>{const old=current();if(!old)return;const next=check.checked?[...new Set([...old,a.id])]:old.filter(k=>k!==a.id);input.value=next.length?'{\n\t'+next.join('\n\t')+'\n}':'{ }';render();};rows.append(line);}if(!found.length)rows.append(html('small','No matches'));}
 query.oninput=render;input.addEventListener('input',render);d.addEventListener('toggle',()=>{if(d.open)render();});render();
}
// Retain the existing backing input and stage contract. Visual controls never
// rewrite unsupported blocks, comments or unchanged inherited values.
function settingRaw(a,label='Raw code'){
 const d=html('details',undefined,'settingsRaw');d.append(html('summary',label));a.wrap.append(d);d.append(a.input);return d;
}
function numericSetting(a,key){
 const percent=key==='research_bonus',original=a.input.value.trim();
 if(percent){
  const n=html('input');n.type='number';n.step='any';n.placeholder='Game default';n.value=original&&Number.isFinite(Number(original))?String(Number(original)*100):'';n.disabled=a.input.disabled;n.setAttribute('aria-label','Research bonus (%)');
  const row=html('div',undefined,'settingNumeric');row.append(n,html('span','%'));a.wrap.append(row);settingRaw(a,'Exact source value');
  n.oninput=()=>{if(!a.input.disabled)a.input.value=n.value===''?'':String(Number(n.value)/100);};
  a.input.addEventListener('input',()=>{n.value=a.input.value.trim()&&Number.isFinite(Number(a.input.value))?String(Number(a.input.value)*100):'';});
  if(a.override)a.override.addEventListener('change',()=>{n.disabled=a.input.disabled;n.value=a.input.value.trim()?String(Number(a.input.value)*100):'';});
 }else{a.input.setAttribute('inputmode','numeric');a.input.placeholder='Game default';}
}
function conditionControl(c,a,key){
 const refs=c.data.references||{},rootCountry=key==='allowed',raw=settingRaw(a,'Advanced / raw condition');
 const visual=html('div',undefined,'conditionVisual');a.wrap.insertBefore(visual,raw);
 const catalogue=[['always','Always', [{id:'yes',label:'Yes',defined:true},{id:'no',label:'No',defined:true}]],['original_tag','Original country',refs.countries||[]],['owns_state','Owns state',refs.states||[]],['has_tech','Has technology',refs.technologies||[]]].filter(r=>r[2].length&&(refs.typed||[]).includes(r[0]));
 function draw(){
  visual.replaceChildren();const v=a.input.value.trim();
  const summary=html('div',undefined,'conditionSummary');
  // Show familiar simple blocks as readable rows. Anything else is retained
  // verbatim rather than interpreted as a different boolean expression.
  const body=v.startsWith('{')&&v.endsWith('}')?v.slice(1,-1).trim():null;
  const scoped=!rootCountry&&body!==null?body.match(/^FROM\s*=\s*\{\s*([\s\S]*?)\s*\}$/):null;
  const inner=rootCountry?body:scoped?.[1];
  const simple=inner!==null&&inner!==undefined&&/^(?:\s*(?:always|original_tag|owns_state|has_tech)\s*=\s*[\w.:-]+\s*)*$/.test(inner);
  if(!v||body==='')summary.append(html('small',key==='allowed'?'Required country condition':'Game default · no local restriction'));
  else if(simple){
   for(const m of inner.matchAll(/(always|original_tag|owns_state|has_tech)\s*=\s*([\w.:-]+)/g)){
    const row=html('div',undefined,'conditionItem'),def=catalogue.find(r=>r[0]===m[1]),ref=def?.[2].find(x=>x.id===m[2]);
    row.append(html('span', (def?.[1]||m[1])+': '+(ref?.label||m[2])),html('small',m[2]));
    const del=html('button','×');del.title='Remove condition';del.disabled=a.input.disabled;
    del.onclick=()=>{const next=inner.slice(0,m.index)+inner.slice(m.index+m[0].length);a.input.value=next.trim()?(rootCountry?'{ '+next.trim()+' }':'{ FROM = { '+next.trim()+' } }'):(key==='allowed'?'{ }':'');draw();};row.append(del);summary.append(row);
   }
  }else summary.append(html('small','Existing advanced conditions retained. Open Raw condition to inspect or edit.'));
  visual.append(summary);
  if(!catalogue.length){visual.append(html('small','No verified typed condition patterns indexed. Raw editor remains available.'));return;}
  const add=html('details',undefined,'settingsPicker');add.append(html('summary','+ Add condition (AND)'));
  const kind=html('select'),query=html('input'),choice=html('select'),apply=html('button','Add condition'),info=html('small');
  kind.setAttribute('aria-label','Condition type');query.type='search';query.placeholder='Search name or ID…';query.setAttribute('aria-label','Condition value search');choice.setAttribute('aria-label','Condition value');
  for(const [id,label] of catalogue)kind.append(new Option(label,id));
  function refresh(){choice.replaceChildren(new Option('Select…',''));const q=query.value.toLowerCase(),items=catalogue.find(r=>r[0]===kind.value)?.[2]||[];const hits=items.filter(x=>x.id.toLowerCase().includes(q)||x.label.toLowerCase().includes(q));for(const x of hits.slice(0,100))choice.append(new Option(x.label+' · '+x.id+(x.defined?'':' (observed reference)'),x.id));info.textContent=hits.length+' matches'+(hits.length>100?' · refine search':'');apply.disabled=a.input.disabled||!choice.value; }
  query.oninput=kind.onchange=refresh;choice.onchange=()=>apply.disabled=a.input.disabled||!choice.value;refresh();
  apply.onclick=()=>{
   if(a.input.disabled||!choice.value)return;
   const hit=catalogue.find(r=>r[0]===kind.value)?.[2].find(x=>x.id===choice.value);if(!hit)return;
   const clause=kind.value+' = '+hit.id;
   const addition=rootCountry?clause:'FROM = { '+clause+' }';
   const old=a.input.value.trim();
   // Only append a complete clause to an existing outer block. No replacement
   // of the current content, no flattening of OR/NOT or removal of comments.
   if(old&&(!old.startsWith('{')||!old.endsWith('}'))){$('settingsStatus').textContent='Repair the existing raw block first.';return;}
   if(simple&&!rootCountry&&scoped){
    const close=old.lastIndexOf('}',old.length-2);a.input.value=old.slice(0,close)+'\n\t\t'+clause+'\n\t'+old.slice(close);
   }else a.input.value=old?old.slice(0,-1)+'\n\t'+addition+'\n}':'{\n\t'+addition+'\n}';draw();
  };
  add.append(kind,query,choice,info,apply);visual.append(add);
  if((refs.coverage?.states||0)===0)visual.append(html('small','State names require history/states and localization. Observed IDs are labelled.'));
 }
 a.input.addEventListener('input',draw);if(a.override)a.override.addEventListener('change',draw);draw();
}
function showSettingIcon(a,preview){
 if(!a)return;let p=a.wrap.querySelector('.settingsIconPreview');if(!p){p=html('div',undefined,'settingsIconPreview');a.wrap.insertBefore(p,a.input);}
 p.replaceChildren();if(preview?.data){const im=html('img');im.src=preview.data;im.alt='Indexed sprite';p.append(im);}p.append(html('small',preview?.status||'Select a sprite to preview'));
}
function requestSettingIcon(a){
 if(!a.input.value.trim())return showSettingIcon(a,null);
 if(!settingsContext)return;
 settingsContext.iconPending={request:++settingsIconRequest,value:a.input.value.trim()};
 post('settingsIcon',{request:settingsIconRequest,icon:a.input.value.trim()});
}
function renderInitialControls(c,a,rows){
 const old=a.wrap.querySelector('.initialControls');old?.remove();
 const box=html('div',undefined,'initialControls');a.wrap.append(box);box.append(html('small','INITIAL MODIFIERS · Source-backed editor'));
 const block=html('select'),key=html('select'),query=html('input'),value=html('input');query.type='search';query.placeholder='Search modifier…';value.type='text';value.placeholder='Value';
 for(const id of Object.keys(c.data.modifiers||{}))block.append(new Option(id.replace(/_/g,' '),id));
 function keys(){key.replaceChildren(new Option('Select modifier…',''));const q=query.value.toLowerCase();for(const id of (c.data.modifiers?.[block.value]||[]).filter(k=>k.toLowerCase().includes(q)).slice(0,160))key.append(new Option(id,id));}
 block.onchange=query.oninput=keys;keys();
 const tools=html('div',undefined,'initialTools'),add=html('button','Add modifier'),refresh=html('button','Refresh from code');
 add.onclick=()=>{if(!key.value||!value.value.trim()||a.input.disabled)return;requestInitial(c,a,'add',block.value,key.value,value.value.trim());};
 refresh.onclick=()=>requestInitial(c,a,'read');tools.append(block,query,key,value,add,refresh);box.append(tools);
 for(const m of rows||[]){const row=html('div',undefined,'initialModRow'),v=html('input'),set=html('button','Set'),remove=html('button','×');v.value=m.value;v.setAttribute('aria-label',m.key);v.disabled=set.disabled=remove.disabled=a.input.disabled;set.onclick=()=>requestInitial(c,a,'set',m.block,m.key,v.value);remove.onclick=()=>requestInitial(c,a,'remove',m.block,m.key);row.append(html('span',m.block.replace(/_/g,' ')+' · '+m.key),v,set,remove);box.append(row);}
}
function requestInitial(c,a,action,block,key,value){
 if(!settingsContext||c!==settingsContext||action!=='read'&&a.input.disabled)return;
 c.initialPending={request:++settingsInitialRequest,raw:a.input.value,action};post('settingsInitial',{request:settingsInitialRequest,raw:a.input.value,action,block,key,value});
}
function renderSettings(data){
 const c=settingsContext;if(!c||!settingsDialog.open)return;c.data=data;const out=$('settingsFields');out.replaceChildren();c.rows.clear();
 const add=(key,label,value,scalar,origin='missing',source='',disabled=false)=>{const a=settingInput(key,label,value,scalar,origin,source,disabled);out.append(a.wrap);c.rows.set(key,a);return a;};
 if(c.mode==='new'){
  add('token','Unique MIO identifier','',true);add('displayName','Display name','',true);
  add('allowed',fieldLabels.allowed,'',false);add('icon',fieldLabels.icon,'',true);
  add('equipment_type','Equipment scope','',false);add('research_categories',fieldLabels.research_categories,'',false);
  add('task_capacity',fieldLabels.task_capacity,'',true);
  $('settingsStatus').textContent='Select real source IDs; enter Allowed explicitly. Nothing is written until Apply All.';
 }else{
  if(c.mode==='organization'){
   const name=add('displayName','Display name',data.name,true,'localization',data.nameKey,data.readOnly||data.fields.find(f=>f.key==='name')?.origin==='inherited');
   if(data.includes.length)out.append(html('p','Includes: '+data.includes.join(', '),'settingsNote'));
  }
  for(const f of data.fields){
   const readonly=data.readOnly||f.key==='name'||f.origin==='inherited';
   const a=add(f.key,fieldLabels[f.key]||f.key,f.value,f.scalar,f.origin,f.source,readonly);
   if(f.origin==='inherited'&&!data.readOnly&&f.key!=='name'){
    const label=html('label',' Override locally'),check=html('input');check.type='checkbox';label.prepend(check);a.head.append(label);a.override=check;check.onchange=()=>{a.input.disabled=!check.checked;if(!check.checked)a.input.value=f.value;if(f.key==='initial_trait')requestInitial(c,a,'read');};
   }
   if(f.key==='special_trait_background'){
    const pick=html('select');pick.id=a.input.id;pick.setAttribute('aria-label',fieldLabels[f.key]);for(const [v,label] of [['','Default (normal)'],['yes','Special (golden)'],['no','Normal (explicit)']])pick.append(new Option(label,v));if(!['','yes','no'].includes(a.input.value))pick.append(new Option('Existing: '+a.input.value,a.input.value));pick.value=a.input.value;pick.disabled=a.input.disabled;a.input.replaceWith(pick);a.input=pick;
   }
  }
  $('settingsStatus').textContent=data.readOnly?'Complex include — source editing required.':'Blank optional local value removes the field. Conditions/effects are syntax-checked, not executed.';
 }
 const icon=c.rows.get('icon');if(icon){showSettingIcon(icon,data.iconPreview);if(!icon.input.disabled){sourcePicker(icon.wrap,data.icons.map(id=>({id,label:id})),id=>{icon.input.value=id;requestSettingIcon(icon);},'Browse indexed MIO sprites');icon.input.onchange=()=>requestSettingIcon(icon);}}
 const research=c.rows.get('research_categories');if(research){settingsListPicker(research.wrap,data.research.map(id=>({id,label:data.researchLabels[id]||id})),research.input,'Search research categories');research.wrap.querySelector('.settingsPicker').open=true;settingRaw(research,'Advanced / raw research list');}
 for(const key of ['task_capacity','research_bonus']){const a=c.rows.get(key);if(a)numericSetting(a,key);}
 if(c.mode!=='new')for(const key of ['allowed','available','visible']){const a=c.rows.get(key);if(a)conditionControl(c,a,key);}
 const equip=c.rows.get('equipment_type');if(equip)settingsListPicker(equip.wrap,[...scopeRows.values()].filter(r=>r.verified).map(r=>({id:r.id,label:scopeName(r)})),equip.input,'Search equipment catalogue');
 const initial=c.rows.get('initial_trait');if(initial){settingRaw(initial,'Advanced / raw initial trait');renderInitialControls(c,initial,[]);requestInitial(c,initial,'read');}
 for(const [key,a] of c.rows)if(key==='ai_will_do'||key.startsWith('on_')){const d=settingRaw(a,a.input.value.trim()?'Edit existing code':'Add optional block');}
 if(c.mode==='organization'){
  const tabs=html('div',undefined,'settingsTabs'),groups={General:['displayName','name','icon','background','task_capacity'],Research:['research_categories','research_bonus'],Conditions:['allowed','available','visible'],'Initial Bonuses':['initial_trait'],Advanced:data.fields.map(f=>f.key).filter(k=>k==='ai_will_do'||k.startsWith('on_'))};
  function show(key){for(const [id,a] of c.rows)a.wrap.hidden=!groups[key].includes(id);for(const n of tabs.querySelectorAll('button'))n.setAttribute('aria-pressed',String(n.textContent===key));out.scrollTop=0;}
  for(const key of Object.keys(groups)){const btn=html('button',key);btn.onclick=()=>show(key);tabs.append(btn);}out.prepend(tabs);show('General');
 }
 if(c.mode==='trait'&&data.traitSources?.length){
  const copy=html('section',undefined,'settingRow'),source=html('select'),field=html('select'),button=html('button','Copy selected field');
  source.append(new Option('Choose source trait…',''));for(const t of data.traitSources)source.append(new Option(t.label+' · '+t.id,t.id));
  for(const f of data.fields)field.append(new Option(fieldLabels[f.key]||f.key,f.key));
  button.onclick=()=>{if(!source.value)return;c.copyPending={request:++settingsCopyRequest,field:field.value};post('settingsCopyLogic',{request:settingsCopyRequest,source:source.value,field:field.value});};
  copy.append(html('strong','Copy from existing trait'),source,field,button);out.prepend(copy);
 }
 $('settingsStage').textContent=c.mode==='new'?'Stage New MIO':c.mode==='trait'?'Update Trait Draft':'Update MIO Draft';
 $('settingsStage').disabled=c.mode!=='new'&&data.readOnly;
}
$('mioSettings').onclick=()=>openSettings('organization');$('traitLogic').onclick=()=>openSettings('trait');$('newMio').onclick=()=>openSettings('new');
$('settingsClose').onclick=()=>{if(!settingsContext?.staging)settingsDialog.close();};
function stageSettings(type,payload){const c=settingsContext;if(!c)return;c.staging=true;c.failed=false;$('settingsStage').disabled=$('settingsClose').disabled=true;$('settingsFields').inert=true;$('settingsStatus').textContent='Validating and staging changes…';send(type,payload);}
$('settingsStage').onclick=()=>{
 const c=settingsContext;if(!c||!c.data||busy||state.org!==c.org||state.version!==c.version)return;
 const value=k=>c.rows.get(k)?.input.value.trim()||'';
 if(c.mode==='new'){
  const token=value('token'),displayName=value('displayName');if(!token||!displayName||!value('allowed')||!value('equipment_type')){$('settingsStatus').textContent='Identifier, name, Allowed and equipment scope are required.';return;}
  const fields={};for(const k of ['allowed','icon','equipment_type','research_categories','task_capacity'])if(value(k))fields[k]=value(k);
  stageSettings('newMio',{token,displayName,fields});return;
 }
 const changes={};
 for(const f of c.data.fields){const a=c.rows.get(f.key);if(!a||a.input.disabled)continue;const v=a.input.value.trim(),old=(f.local??'').replace(/\r\n/g,'\n').trim();if(f.origin==='inherited'?a.override?.checked:v!==old)changes[f.key]={expected:f.local,value:v||null};}
 const displayName=c.rows.get('displayName')?.input.disabled?undefined:value('displayName');
 if(c.mode==='organization'&&displayName!==undefined&&!displayName){$('settingsStatus').textContent='Enter a display name.';return;}
 stageSettings(c.mode==='trait'?'traitLogic':'mioSettings',{trait:c.trait,changes,displayName});
};
settingsDialog.addEventListener('close',()=>settingsContext=null);
document.addEventListener('keydown',e=>{if(!settingsDialog.open)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(!settingsContext?.staging)settingsDialog.close();}else if(!settingsDialog.contains(e.target))e.stopImmediatePropagation();},true);
settingsDialog.addEventListener('keydown',e=>e.stopPropagation());
window.addEventListener('message',e=>{
 const m=e.data;if(m.type==='settingsDetails'&&settingsDialog.open&&m.request===settingsRequest){if(m.error){$('settingsStatus').textContent=m.error;return;}renderSettings(m.data);return;}
 if(m.type==='settingsCopyLogic'&&settingsDialog.open&&settingsContext?.copyPending?.request===m.request){
  const c=settingsContext,p=c.copyPending;c.copyPending=null;if(m.error){$('settingsStatus').textContent=m.error;return;}
  const a=c.rows.get(p.field);if(a&&!a.input.disabled){a.input.value=m.data.value;a.input.dispatchEvent(new Event('input'));$('settingsStatus').textContent='Copied '+p.field+' into this editor; Update Draft to stage.';}return;
 }
 if(m.type==='settingsInitial'&&settingsDialog.open&&settingsContext?.initialPending?.request===m.request){
  const c=settingsContext,a=c.rows.get('initial_trait'),p=c.initialPending;c.initialPending=null;
  if(!a||a.input.value!==p.raw)return;
  if(m.error){$('settingsStatus').textContent=m.error;return;}
  if(p.action!=='read')a.input.value=m.data.raw;renderInitialControls(c,a,m.data.rows);return;
 }
 if(m.type==='settingsIcon'&&settingsDialog.open&&settingsContext?.iconPending?.request===m.request){
  const c=settingsContext,a=c.rows.get('icon'),p=c.iconPending;c.iconPending=null;if(a&&a.input.value.trim()===p.value)showSettingIcon(a,m.error?{status:m.error}:m.data);return;
 }
 if(m.type==='scopeCatalogue'&&settingsDialog.open&&settingsContext?.mode==='new'&&settingsContext.data){const a=settingsContext.rows.get('equipment_type');if(a){a.wrap.querySelector('.settingsPicker')?.remove();settingsListPicker(a.wrap,[...scopeRows.values()].filter(r=>r.verified).map(r=>({id:r.id,label:scopeName(r)})),a.input,'Search equipment catalogue');}}
 const c=settingsContext;
 if(m.type==='error'&&settingsDialog.open&&c?.staging){c.staging=false;c.failed=true;$('settingsFields').inert=false;$('settingsStage').disabled=$('settingsClose').disabled=false;$('settingsStatus').textContent=m.message;}
 if(settingsDialog.open&&c){
  if(m.type==='invalid'){if(!c.staging)settingsDialog.close();}
  else if(m.type==='state'){if(m.version!==c.version||m.org!==c.org||(!c.staging&&!c.failed))settingsDialog.close();}
  else if(m.type==='draftState'||m.type==='draftClosed'){if(c.staging||!c.failed)settingsDialog.close();}
 }
 if(m.type==='draftState'){
  if(m.info?.display_name)$('orgtitle').textContent=m.info.display_name;
  if(m.summary?.newMio)$('fields').inert=true;
  $('mioSettings').disabled=$('newMio').disabled=true;
 }else if(m.type==='draftClosed'){$('mioSettings').disabled=$('newMio').disabled=true;}
 else if(m.type==='state'&&!draft){$('mioSettings').disabled=$('newMio').disabled=true;}
});
