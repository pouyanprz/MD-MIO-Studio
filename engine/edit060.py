"""Conservative span edits for complete trait editing; no direct disk writes."""
import re, pathlib, json
from core import parse, children, get, val, words, walk, BONUS, inspect
ID=re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.:-]*\Z')
LOC=re.compile(r'^([ \t]*)([^\s:#]+):(\d*)[ \t]+"((?:\\.|[^"\\])*)"([ \t]*(?:#[^\r\n]*)?)\r?$',re.M)
def ident(v):
    if not isinstance(v,str) or not ID.fullmatch(v):raise ValueError('Invalid identifier')
    return v
INTEGER_MODIFIERS={'military_industrial_organization_task_capacity'}
TEXT_MODIFIERS={'custom_modifier_tooltip'}
def modifier_value(key,value,cat):
    value=str(value)
    if key in TEXT_MODIFIERS:
        ident(value)
        if len(cat.loc_sources.get(value,[]))!=1:raise ValueError('Choose an existing unique localization key: '+value)
    elif key in INTEGER_MODIFIERS:
        if not re.fullmatch(r'[+-]?\d+',value):raise ValueError(key+' requires an integer')
    elif not re.fullmatch(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)',value):raise ValueError('Invalid numeric modifier value')
    return value
def validate_typed_changes(before,after,cat):
    old={t['id']:t for t in before['traits']}
    for t in after['traits']:
        prior=old.get(t['id'],{}).get('bonuses',{})
        for block,values in t['bonuses'].items():
            for key,value in values.items():
                if key in INTEGER_MODIFIERS|TEXT_MODIFIERS and value!=prior.get(block,{}).get(key):
                    modifier_value(key,value,cat)
def localized_entries(text):
    return [(m[2],m[4]) for m in LOC.finditer(text)]
def escape_loc(v):
    if not isinstance(v,str) or len(v)>10000:raise ValueError('Invalid localization text')
    return v.strip().replace('\\','\\\\').replace('"','\\"').replace('\r\n','\n').replace('\r','\n').replace('\n','\\n')
def unescape_loc(v):return re.sub(r'\\([\\"n])',lambda m:'\n' if m[1]=='n' else m[1],v)
def patch_loc(text,entries,anchor=None):
    if re.findall(r'^\ufeff?[ \t]*(l_[A-Za-z_]+):[ \t]*(?:#[^\r\n]*)?\r?$',text,re.M)!=['l_english']:raise ValueError('Expected a single English localization header')
    edits=[];new=[];eol='\r\n' if '\r\n' in text else '\n'
    for key,value in entries.items():
        ident(key);value=escape_loc(value);matches=[m for m in LOC.finditer(text) if m[2]==key]
        if len(matches)>1:raise ValueError('Duplicate localization key: '+key)
        if matches:edits.append((matches[0].start(4),matches[0].end(4),value))
        else:
            if re.search(r'^[ \t]*'+re.escape(key)+r':',text,re.M):raise ValueError('Unsupported localization syntax: '+key)
            new.append(' '+key+':0 "'+value+'"')
    for a,b,v in sorted(edits,reverse=True):text=text[:a]+v+text[b:]
    if new:
        matches=[m for m in LOC.finditer(text) if anchor and m[2] in (anchor,anchor+'_desc')]
        if matches:
            end=matches[-1].end(); at=text.find('\n',end)
            if at>=0:at+=1;text=text[:at]+eol.join(new)+eol+text[at:]
            else:text+=eol+eol.join(new)+eol
        else:text+=('' if text.endswith(('\n','\r')) else eol)+eol.join(new)+eol
    return text

def multiline_block(items, indent='\t\t', eol='\n'):
    return '{'+eol+eol.join(indent+'\t'+item for item in items)+eol+indent+'}'

def source_eol(raw):
    return '\r\n' if '\r\n' in raw else '\n'

def field_indent(raw,node=None):
    if node:
        prefix=raw[raw.rfind('\n',0,node.start)+1:node.start]
        if prefix and not prefix.strip():return prefix
    return '\t\t'

# Canonical insertion order for newly generated fields only. Existing fields
# and comments are never reordered to enforce this convention.
FIELD_ORDER={k:i for i,k in enumerate(('token','name','icon','all_parents','any_parent','parent','mutually_exclusive','position','relative_position_id','limit_to_equipment_type','equipment_bonus','production_bonus','organization_modifier','on_complete','ai_will_do'))}
IDENTITY={'token','name','icon'}
def insert_fields(raw,fields):
    for field in fields:
        key=field.split('=',1)[0].strip(); n=parse(raw)[0]; ns=children(n); eol=source_eol(raw)
        rank=FIELD_ORDER.get(key,100)
        following=next((x for x in ns if FIELD_ORDER.get(x.key,-1)>rank),None)
        at=following.start if following else n.end-1
        start=raw.rfind('\n',0,at)+1; prefix=raw[start:at]
        # Prefer the actual field indentation, or one tab inside the closing brace.
        indent=next((field_indent(raw,x) for x in ns if not raw[raw.rfind('\n',0,x.start)+1:x.start].strip() and x.start>0 and '\n' in raw[:x.start]),'\t\t')
        if not prefix.strip() and start>0:
            if following:
                # Preserve adjacent standalone comments with the following field.
                while start>0:
                    prev=raw.rfind('\n',0,start-1)+1
                    if not raw[prev:start].lstrip().startswith('#'):break
                    start=prev
                indent=prefix
            else:indent=prefix+'\t'
            # Keep token/name/icon consecutive when a blank separator already exists.
            if key in IDENTITY:
                while start>0:
                    prevline=raw.rfind('\n',0,start-1)+1
                    if raw[prevline:start].strip():break
                    start=prevline
            before=raw[:start]; after=raw[start:]
            prev=next((x for x in reversed(ns) if x.end<=start),None)
            tight_before=key in IDENTITY and prev is not None and prev.key in IDENTITY
            tight_after=key in IDENTITY and following is not None and following.key in IDENTITY
            # Normalize only blank lines touching the inserted field.
            while re.search(r'(?<=\n)[ \t]*\r?\n\Z',before):
                before=re.sub(r'(?<=\n)[ \t]*\r?\n\Z','',before)
            after=re.sub(r'\A(?:[ \t]*\r?\n)+','',after)
            gap_before='' if not prev or tight_before else eol
            gap_after='' if not following or tight_after else eol
            # Rebase generated block indentation if the surrounding trait differs.
            normalized=field.replace('\r\n','\n').split('\n')
            value=eol.join([indent+normalized[0]]+[indent+line[2:] if line.startswith('\t\t') else line for line in normalized[1:]])
            raw=before+gap_before+value+eol+gap_after+after
        else:
            # Compact source: insert at the token boundary, without touching
            # neighboring tokens or comments. New field remains multiline.
            normalized=field.replace('\r\n','\n').split('\n')
            value=eol.join([indent+normalized[0]]+[indent+line[2:] if line.startswith('\t\t') else line for line in normalized[1:]])
            raw=raw[:at]+eol+value+eol+(indent if following else '\t')+raw[at:]
    return raw

def copy_source_trait(fragment,cat,token):
    """Find the unique real local or inherited definition, never synthesize effects."""
    found=[]
    def visit(text,seen):
        org=parse(text)[0]
        if org.key in seen:return
        for node in children(org):
            if node.key=='trait' and val(children(node),'token')==token:
                found.append(text[node.start:node.end])
            elif node.key=='include' and node.value in cat.org:
                visit(cat.org[node.value]['text'],seen|{org.key})
    visit(fragment,set())
    if len(found)!=1:raise ValueError('Parent source missing or ambiguous: '+token)
    return found[0]

def copy_field(raw,key):
    matches=[n for n in children(parse(raw)[0]) if n.key==key]
    if len(matches)>1:raise ValueError('Ambiguous source field: '+key)
    if not matches:return None
    n=matches[0];value=raw[n.vs:n.ve].replace('\r\n','\n');indent=field_indent(raw,n)
    # The generated trait has two tabs at field level; preserve relative nesting.
    if '\n' in value:
        parts=value.split('\n');value='\n'.join([parts[0]]+['\t\t'+line[len(indent):] if line.startswith(indent) else line for line in parts[1:]])
    return value

def replace_field(raw,key,value):
    n=parse(raw)[0]; matches=[m for m in children(n) if m.key==key]
    if len(matches)>1:raise ValueError('Ambiguous field: '+key)
    if matches:
        m=matches[0]
        if value is None:return raw[:m.start]+raw[m.end:]
        return raw[:m.vs]+value+raw[m.ve:]
    if value is None:return raw
    return insert_fields(raw,[key+' = '+value])

def catalogue_rows(cat,info,req):
    kind=req['kind'];query=str(req.get('query','')).lower().strip().replace(' ','_');offset=max(0,int(req.get('offset',0)));limit=36
    if kind=='icon':
        used=set(cat.mio_icons); pool=sorted(cat.icons)
        if not req.get('all'):pool=[k for k in pool if k in used or 'mio_trait_icon' in k.lower() or 'mio_department_icon' in k.lower()]
        pool=[k for k in pool if query in k.lower()]
        category=req.get('category','all')
        def group(k):
            k=k.lower()
            if any(w in k for w in ('aircraft','airplane','plane','heli','air_','fighter','bomber','aviation','transport_air')):return 'air'
            if any(w in k for w in ('ship','naval','submarine','carrier','fleet','torpedo','cruiser','destroyer')):return 'naval'
            if any(w in k for w in ('tank','infantry','artillery','armor','armour','vehicle','land','missile','gun','_aa_')):return 'land'
            return 'other'
        if category!='all':pool=[k for k in pool if group(k)==category]
        if req.get('available'):pool=[k for k in pool if cat.texture_file(k) and not (k in cat.icon_cache and not cat.icon_cache[k].get('data'))]
        rows=[{'id':k,'source':cat.icons[k],'preview':cat.icon_preview(k)} for k in pool[offset:offset+limit]]
    elif kind=='equipment':
        scope=cat.expand(info['scope']); pool=sorted(k for k in set(cat.equipment)|set(cat.groups) if cat.expand([k])<=scope and query in k.lower());rows=[{'id':k,'source':cat.equipment.get(k,'Equipment group')} for k in pool[offset:offset+limit]]
    elif kind=='modifier':
        block=req.get('block');pool=sorted(k for k in cat.mods if k.startswith(str(block)+':') and query in k.lower());rows=[{'id':k.split(':',1)[1],'source':cat.mods[k]} for k in pool[offset:offset+limit]]
    else:raise ValueError('Unknown library')
    return {'rows':rows,'total':len(pool),'offset':offset,'limit':limit}

def edit_trait(fragment,info,cat,req):
    op=req['op']; by={t['id']:t for t in info['traits']}; t=by.get(req.get('trait')); local=t and t['editable'] and not t['initial']; n=parse(fragment)[0]; chosen=req.get('token'); result_id=None
    if op=='create':
        token=ident(chosen)
        if token in by or any(token in v.get('tokens',set()) for v in cat.org.values()):raise ValueError('Token already exists in indexed MIOs')
        if token in cat.loc_sources or token+'_desc' in cat.loc_sources:raise ValueError('Generated localization key already exists; choose a different token')
        x,y=req['x'],req['y']
        if type(x) is not int or type(y) is not int or max(abs(x),abs(y))>100000:raise ValueError('Invalid coordinates')
        if any(not a['initial'] and (a['ax'],a['ay'])==(x,y) for a in by.values()):raise ValueError('Position already occupied')
        mode=req.get('mode','new'); eol=source_eol(fragment)
        if mode not in ('new','child','sibling','duplicate','paste'):raise ValueError('Invalid creation mode')
        if mode in ('duplicate','paste'):
            if mode=='duplicate':
                if not local:raise ValueError('Only local non-initial traits can be duplicated')
                raw=t['raw']
            else:
                raw=req.get('source_raw');parsed=parse(raw) if isinstance(raw,str) and len(raw)<=1000000 else []
                if len(parsed)!=1 or parsed[0].key!='trait' or not isinstance(parsed[0].value,list):raise ValueError('Invalid copied trait')
                source=children(parsed[0]);scope=words(source,'limit_to_equipment_type');icon=val(source,'icon')
                if scope and not cat.expand(scope)<=cat.expand(info['scope']):raise ValueError('Copied equipment outside organization scope')
                if icon and icon not in cat.icons:raise ValueError('Copied icon is not indexed')
            for k,v in [('token',token),('name',token),('relative_position_id',None),('mutually_exclusive',None),('position','{ x = '+str(x)+' y = '+str(y)+' }')]:raw=replace_field(raw,k,v)
            if req.get('icon'):
                if req['icon'] not in cat.icons:raise ValueError('Unknown icon')
                raw=replace_field(raw,'icon',ident(req['icon']))
        else:
            if mode!='new' and (not t or t['initial']):raise ValueError('Select a non-initial source trait')
            fields={'token':token,'name':token,'position':'{ x = '+str(x)+' y = '+str(y)+' }'}
            if mode=='child':fields['all_parents']=multiline_block([ident(t['id'])])
            elif mode=='sibling':
                for k in ('all_parents','any_parent'):
                    ids=[i for r in t['rules'] if r['kind']==k for i in r['tokens']]
                    if ids:fields[k]=multiline_block(list(map(ident,ids)))
                if any(r['kind']=='parent' for r in t['rules']):raise ValueError('Advanced parent rules require manual creation')
            icon=req.get('icon') or (t['icon'] if mode!='new' and req.get('inherit_icon') else None)
            if icon:
                if icon not in cat.icons:raise ValueError('Unknown icon')
                fields['icon']=ident(icon)
            if mode!='new' and req.get('inherit_equipment') and t['scope']:
                if not cat.expand(t['scope'])<=cat.expand(info['scope']):raise ValueError('Parent scope outside organization equipment')
                fields['limit_to_equipment_type']=multiline_block(list(map(ident,t['scope'])))
            if mode!='new':
                keys=(list(BONUS) if req.get('inherit_modifiers') else [])+(['on_complete'] if req.get('inherit_on_complete') else [])+(['ai_will_do'] if req.get('inherit_ai') else [])
                if keys:
                    source=copy_source_trait(fragment,cat,t['id'])
                    for key in keys:
                        value=copy_field(source,key)
                        if value is not None:fields[key]=value
            lines=['trait = {'];previous=None
            for key in sorted(fields,key=lambda k:FIELD_ORDER[k]):
                if previous is not None and not (key in IDENTITY and previous in IDENTITY):lines.append('')
                lines.append('\t\t'+key+' = '+fields[key]);previous=key
            lines.append('\t}');raw='\n'.join(lines)
        raw=raw.replace('\r\n','\n').replace('\n',eol)
        # Insert a complete trait without consuming any existing source text.
        at=n.end-1;line=fragment.rfind('\n',0,at)+1
        if line>0 and not fragment[line:at].strip():
            before=fragment[:line]
            # Keep exactly one blank line before the new trait without touching
            # any preceding field/comment or the organization's closing brace.
            while re.search(r'(?<=\n)[ \t]*\r?\n\Z',before):
                before=re.sub(r'(?<=\n)[ \t]*\r?\n\Z','',before)
            return before+eol+'\t'+raw+eol+fragment[line:],token
        return fragment[:at]+eol*2+'\t'+raw+eol+fragment[at:],token
    if not local:raise ValueError('Select a local non-initial trait')
    raw=t['raw']
    if op=='delete':
        refs=[a['id'] for a in by.values() if a is not t and (t['id'] in a['parents']+a['exclusive'] or a['relative']==t['id'])]
        if refs:raise ValueError('Trait is referenced by: '+', '.join(refs))
        return fragment[:t['start']]+fragment[t['end']:],None
    if op=='icon':
        icon=ident(req['icon']);
        if icon not in cat.icons:raise ValueError('Undefined icon')
        raw=replace_field(raw,'icon',icon)
    elif op=='equipment':
        ids=req['ids'];
        if not isinstance(ids,list) or len(ids)!=len(set(ids)) or any(k not in cat.equipment and k not in cat.groups for k in ids):raise ValueError('Unknown or duplicate equipment')
        if not cat.expand(ids)<=cat.expand(info['scope']):raise ValueError('Equipment outside organization scope')
        # Preserve comments in existing list via shared span editor.
        from bridge import edit_lists
        raw=edit_lists(raw,{'limit_to_equipment_type':ids})
    elif op=='modifier':
        block,key=req['block'],ident(req['key']); action=req['action'];
        if block not in BONUS:raise ValueError('Unknown modifier block')
        if action=='add' and block+':'+key not in cat.mods:raise ValueError('Modifier not observed in MD source')
        bn=[a for a in children(parse(raw)[0]) if a.key==block]
        if len(bn)>1:raise ValueError('Ambiguous modifier block')
        if bn and not isinstance(bn[0].value,list):raise ValueError('Unsupported modifier block')
        exists=[a for a in children(bn[0]) if a.key==key] if bn else []
        if action=='add':
            value=modifier_value(key,req['value'],cat)
            if exists:raise ValueError('Duplicate modifier')
            if bn:
                a=bn[0]; eol=source_eol(raw); indent=field_indent(raw,a)
                at=a.ve-1; line=raw.rfind('\n',a.vs,at)+1
                if line>a.vs and not raw[line:at].strip():
                    raw=raw[:line]+indent+'\t'+key+' = '+value+eol+raw[line:]
                elif '#' not in raw[a.vs:a.ve] and all(x.key and isinstance(x.value,str) for x in children(a)):
                    body=[raw[x.start:x.end] for x in children(a)]+[key+' = '+value]
                    raw=raw[:a.vs]+multiline_block(body,indent,eol)+raw[a.ve:]
                else:
                    raw=raw[:at]+eol+indent+'\t'+key+' = '+value+eol+indent+raw[at:]
            else:raw=replace_field(raw,block,multiline_block([key+' = '+value],eol=source_eol(raw)))
        elif action=='remove':
            if len(exists)!=1:raise ValueError('Modifier missing or ambiguous')
            a=exists[0];raw=raw[:a.start]+raw[a.end:]
        else:raise ValueError('Invalid modifier operation')
    else:raise ValueError('Unsupported edit')
    return fragment[:t['start']]+raw+fragment[t['end']:],t['id']
