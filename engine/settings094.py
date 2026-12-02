"""Conservative source-span settings edits. Runtime trigger/effect semantics are not evaluated."""
import re
from core import parse, children, get, val, words, inspect, BONUS
from edit060 import ident, source_eol, field_indent, modifier_value, validate_typed_changes
from scope091 import verified

ORG_FIELDS=('name','icon','background','task_capacity','research_bonus','research_categories','allowed','available','visible','initial_trait','ai_will_do','on_design_team_assigned_to_tech','on_design_team_assigned_to_variant','on_industrial_manufacturer_assigned','on_tech_research_cancelled','on_tech_research_completed','on_industrial_manufacturer_unassigned')
TRAIT_FIELDS=('available','visible','on_complete','ai_will_do','special_trait_background')
SCALARS={'name','icon','background','task_capacity','research_bonus','special_trait_background'}
COMPLEX={'override_trait','add_trait','delete_included_values','remove_trait'}
def root(raw):
    ns=parse(raw)
    if len(ns)!=1 or not ns[0].key or not isinstance(ns[0].value,list):raise ValueError('Expected one definition block')
    return ns[0]
def local_fields(raw,keys):
    ns=children(root(raw));out={}
    for k in keys:
        a=[n for n in ns if n.key==k]
        if len(a)>1:raise ValueError('Duplicate field: '+k+'; use source editor')
        if a:out[k]=raw[a[0].vs:a[0].ve]
    return out
def source_fields(raw,cat,seen=()):
    n=root(raw);ns=children(n);out={}
    if n.key in seen:raise ValueError('Include cycle')
    includes=[val([a],'include') for a in ns if a.key=='include']
    for inc in includes:
        if inc not in cat.org:raise ValueError('Missing include: '+inc)
        for k,r in source_fields(cat.org[inc]['text'],cat,seen+(n.key,)).items():
            out.setdefault(k,{**r,'origin':'inherited'})
    for k,v in local_fields(raw,ORG_FIELDS).items():
        out[k]={'value':v,'origin':'overridden' if k in out else 'local','source':n.key}
    return out
def settings_details(raw,info,cat,mode,trait=None):
    if mode=='trait':
        t=next((x for x in info['traits'] if x['id']==trait),None)
        if not t or not t['editable'] or t['initial']:raise ValueError('Select a local non-initial trait')
        local=local_fields(t['raw'],TRAIT_FIELDS);effective={k:{'value':v,'origin':'local','source':t['id']} for k,v in local.items()}
        keys=TRAIT_FIELDS
    elif mode=='organization':
        local=local_fields(raw,ORG_FIELDS);effective=source_fields(raw,cat);keys=ORG_FIELDS
    else:raise ValueError('Unknown settings mode')
    fields=[{'key':k,'local':local.get(k),'value':effective.get(k,{}).get('value',''),'origin':effective.get(k,{}).get('origin','missing'),'source':effective.get(k,{}).get('source',''),'scalar':k in SCALARS} for k in keys]
    complex_include=any(x.key in COMPLEX for x in children(root(raw))) or len([x for x in children(root(raw)) if x.key=='include'])>1
    return {'fields':fields,'nameKey':info['name'],'name':cat.loc.get(info['name'],info['name']),'nameSources':cat.loc_sources.get(info['name'],[]),'includes':info['includes'],'readOnly':mode=='organization' and complex_include,
            'research':sorted(cat.categories),'researchLabels':{k:cat.loc.get(k,k) for k in cat.categories},
            'icons':sorted(cat.mio_icons & set(cat.icons)),'organization':info['id']}
def parse_value(k,v):
    if not isinstance(v,str) or len(v)>100000 or not v.strip():raise ValueError('Invalid field: '+k)
    v=v.strip()
    ns=parse(k+' = '+v)
    if len(ns)!=1 or ns[0].key!=k or ns[0].end!=len(k+' = '+v):raise ValueError('Expected exactly one complete value: '+k)
    n=ns[0]
    if (k in SCALARS)==isinstance(n.value,list):raise ValueError('Wrong value type: '+k)
    return n
def verify_field(k,v,old,cat):
    n=parse_value(k,v)
    if k in ('name','icon','background'):
        value=ident(str(n.value).strip('"'))
        if k!='name' and value not in cat.icons:raise ValueError('Unverified sprite: '+value)
    elif k=='task_capacity':
        if not re.fullmatch(r'\d+',str(n.value)):raise ValueError('Task capacity requires a nonnegative integer')
    elif k=='research_bonus':
        if not re.fullmatch(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)',str(n.value)):raise ValueError('Research bonus requires a number')
    elif k=='special_trait_background':
        if n.value not in ('yes','no'):raise ValueError('Special trait background requires yes/no')
    elif k in ('research_categories','equipment_type'):
        ns=children(n)
        if any(x.key or not isinstance(x.value,str) for x in ns):raise ValueError('Expected identifier list: '+k)
        ids=[ident(str(x.value).strip('"')) for x in ns]
        if len(ids)!=len(set(ids)):raise ValueError('Duplicate entries: '+k)
        prior=words([parse_value(k,old)],k) if old else []
        unknown=[x for x in ids if x not in prior and not (x in cat.categories if k=='research_categories' else verified(cat,x))]
        if unknown:raise ValueError('Unverified '+k+': '+', '.join(unknown))
    elif k=='initial_trait':
        prior=children(parse_value(k,old)) if old else []
        fields=children(n)
        for x in fields:
            if x.key not in ('name','limit_to_equipment_type',*BONUS):
                p=get(prior,x.key)
                if not p or p.value!=x.value:raise ValueError('Unsupported initial trait field: '+x.key)
            if x.key in BONUS:
                if not isinstance(x.value,list):raise ValueError('Expected modifier block: '+x.key)
                prev=get(prior,x.key);seen=set()
                for m in children(x):
                    if not m.key or m.key in seen or not isinstance(m.value,str):raise ValueError('Invalid modifier in '+x.key)
                    seen.add(m.key)
                    old_m=get(children(prev),m.key) if prev else None
                    if old_m and old_m.value==m.value:continue
                    if x.key+':'+m.key not in cat.mods:raise ValueError('Unverified modifier: '+m.key)
                    modifier_value(m.key,m.value,cat)
        limits=get(fields,'limit_to_equipment_type')
        if limits:
            for x in words(fields,'limit_to_equipment_type'):
                if not verified(cat,x) and x not in words(prior,'limit_to_equipment_type'):raise ValueError('Unverified initial equipment: '+x)
    return n
def edit_field(raw,k,value,old):
    n=root(raw);ns=children(n);a=get(ns,k)
    if value is None:
        if not a:return raw
        if '#' in raw[a.start:a.end]:raise ValueError('Field contains comments; remove explicitly in source: '+k)
        return raw[:a.start]+raw[a.end:]
    eol=source_eol(raw);value=value.replace('\r\n','\n').replace('\r','\n').replace('\n',eol).strip()
    if a:return raw[:a.vs]+value+raw[a.ve:]
    # Append before the closing brace without moving existing comments or traits.
    at=n.end-1;line=raw.rfind('\n',0,at)+1;prefix=raw[line:at]
    indent=next((field_indent(raw,x) for x in ns if x.start>0 and '\n' in raw[:x.start] and not raw[raw.rfind('\n',0,x.start)+1:x.start].strip()),'\t')
    if not prefix.strip() and line>0:at=line;return raw[:at]+indent+k+' = '+value+eol+raw[at:]
    return raw[:at]+eol+indent+k+' = '+value+eol+raw[at:]
def settings_edit(raw,info,cat,req):
    mode=req.get('mode');t=None
    data=settings_details(raw,info,cat,mode,req.get('trait'))
    if data['readOnly']:raise ValueError('Complex include overrides require source editing')
    if mode=='trait':
        t=next(x for x in info['traits'] if x['id']==req['trait']);fragment=t['raw']
    else:fragment=raw
    fields={r['key']:r for r in data['fields']};changes=req.get('changes')
    if not isinstance(changes,dict) or not set(changes)<=set(fields):raise ValueError('Unsupported settings fields')
    for k,change in changes.items():
        if not isinstance(change,dict) or change.get('expected')!=fields[k]['local'] or 'value' not in change:raise ValueError('Settings changed; reopen editor: '+k)
        v=change['value'];old=fields[k]['local']
        if v==old:continue
        if v is not None:verify_field(k,v,fields[k]['value'],cat)
        fragment=edit_field(fragment,k,v,old)
    changed=raw[:t['start']]+fragment+raw[t['end']:] if t else fragment
    after=inspect(changed,cat)
    added=set(after['errors'])-set(info['errors'])
    if added:raise ValueError('New validation errors: '+'; '.join(sorted(added)))
    validate_typed_changes(info,after,cat)
    return changed
def create_org(text,cat,req):
    token=ident(req.get('token'))
    if token in cat.org or any(n.key==token for n in parse(text)):raise ValueError('Organization identifier already exists: '+token)
    fields=req.get('fields')
    if not isinstance(fields,dict) or not set(fields)<=set(ORG_FIELDS)|{'equipment_type'}:raise ValueError('Unsupported creation fields')
    if not fields.get('allowed'):raise ValueError('Allowed condition is required')
    fields={**fields,'name':token}
    if not fields.get('equipment_type'):raise ValueError('Select equipment scope')
    for k,v in fields.items():verify_field(k,v,None,cat)
    if not words([parse_value('equipment_type',fields['equipment_type'])],'equipment_type'):raise ValueError('Select equipment scope')
    if not children(parse_value('allowed',fields['allowed'])):raise ValueError('Enter an explicit allowed condition')
    eol=source_eol(text)
    order=('allowed','name','icon','background','available','visible','equipment_type','research_categories','research_bonus','task_capacity','initial_trait','ai_will_do',*ORG_FIELDS)
    rows=[]
    for k in dict.fromkeys(order):
        if k in fields:
            value=fields[k].strip().replace('\r\n','\n').replace('\r','\n').replace('\n',eol)
            rows.append('\t'+k+' = '+value)
    raw=token+' = {'+eol+eol.join(rows)+eol+'}'
    info=inspect(raw,cat)
    if info['errors']:raise ValueError('; '.join(info['errors']))
    separator=eol*2 if text and not text.endswith(eol*2) else ''
    return {'text':text+separator+raw+eol,'id':token}
