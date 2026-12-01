"""Atomic, source-preserving group operations and conservative raw-code validation."""
import re
from core import parse, children, get, val, words, walk, inspect, TOKEN, BONUS
from edit060 import replace_field, ident, validate_typed_changes, source_eol, multiline_block, field_indent

def coord(v):
    if type(v) is not int or abs(v)>100000: raise ValueError('Expected integer coordinate')
    return v

def local_traits(info,ids):
    if not isinstance(ids,list) or not 1<=len(ids)<=100 or len(set(ids))!=len(ids):raise ValueError('Select 1–100 distinct traits')
    by={t['id']:t for t in info['traits']}
    if any(i not in by or not by[i]['editable'] or by[i]['initial'] for i in ids):raise ValueError('Select local non-initial traits')
    return [by[i] for i in ids]

def checked(before,fragment,cat):
    after=inspect(fragment,cat)
    validate_typed_changes(before,after,cat)
    added=set(after['errors'])-set(before['errors'])
    if added:raise ValueError('New validation errors: '+'; '.join(sorted(added)))
    return after

def replace_spans(text,edits):
    for a,b,v in sorted(edits,reverse=True):text=text[:a]+v+text[b:]
    return text

def position(raw,x,y):
    # Preserve comments and other fields inside a position block when possible.
    p=get(children(parse(raw)[0]),'position')
    if p:
        ns=children(p); edits=[]
        for key,value in [('x',x),('y',y)]:
            matches=[n for n in ns if n.key==key]
            if len(matches)!=1 or not isinstance(matches[0].value,str):raise ValueError('Unsupported position block')
            n=matches[0];edits.append((n.vs,n.ve,str(value)))
        return replace_spans(raw,edits)
    return replace_field(raw,'position','{ x = '+str(x)+' y = '+str(y)+' }')

def group_move(fragment,info,cat,req):
    moves=req.get('moves')
    if not isinstance(moves,list) or not all(isinstance(m,dict) for m in moves):raise ValueError('Invalid group movement')
    ids=[m.get('id') for m in moves];selected=local_traits(info,ids)
    targets={m['id']:(coord(m['x']),coord(m['y'])) for m in moves}
    by={t['id']:t for t in info['traits']}
    edits=[]
    for t in selected:
        x,y=targets[t['id']];r=t['relative']
        if r:
            if r not in by:raise ValueError('Missing relative position parent')
            px,py=targets.get(r,(by[r]['ax'],by[r]['ay']));x-=px;y-=py
        if int(x)!=x or int(y)!=y:raise ValueError('Fractional relative position')
        raw=position(t['raw'],coord(int(x)),coord(int(y)))
        edits.append((t['start'],t['end'],raw))
    result=replace_spans(fragment,edits);after=checked(info,result,cat)
    for t in after['traits']:
        desired=targets.get(t['id'],(by[t['id']]['ax'],by[t['id']]['ay']))
        if (t['ax'],t['ay'])!=desired:raise ValueError('Relative-position dependency would move an unselected trait; select the dependent traits too')
    return result

def group_delete(fragment,info,cat,req):
    ts=local_traits(info,req.get('ids'));ids={t['id'] for t in ts}
    for t in info['traits']:
        if t['id'] not in ids and (ids.intersection(t['parents']+t['exclusive']) or t['relative'] in ids):raise ValueError('Trait is referenced by: '+t['id'])
    result=replace_spans(fragment,[(t['start'],t['end'],'') for t in ts]);checked(info,result,cat);return result

def raw_checked(fragment,info,cat,req):
    t=local_traits(info,[req.get('trait')])[0];raw=req.get('raw')
    if not isinstance(raw,str) or not raw.strip() or len(raw)>1000000:raise ValueError('Expected one non-empty trait block')
    end=0
    for m in TOKEN.finditer(raw):
        if m.start()!=end:raise ValueError('Invalid character or unterminated quoted string')
        end=m.end()
    if end!=len(raw):raise ValueError('Invalid character or unterminated quoted string')
    parsed=parse(raw)
    if len(parsed)!=1 or parsed[0].key!='trait' or not isinstance(parsed[0].value,list):raise ValueError('Expected exactly one trait block')
    ns=children(parsed[0])
    if any(not n.key for n in ns):raise ValueError('Expected field assignments in trait')
    original=children(parse(t['raw'])[0])
    for key in ('token','name'):
        matches=[n for n in ns if n.key==key]; prior=[n for n in original if n.key==key]
        if len(matches)!=len(prior) or len(matches)>1 or val(ns,key)!=val(original,key):raise ValueError('Keep token and localization key unchanged in Raw Code')
    result=replace_spans(fragment,[(t['start'],t['end'],raw.strip())]);after=checked(info,result,cat)
    return result,after

def group_paste(fragment,info,cat,req,document):
    clips=req.get('clips')
    if not isinstance(clips,list) or not 1<=len(clips)<=100:raise ValueError('Copy 1–100 local traits')
    dx,dy=coord(req.get('dx')),coord(req.get('dy'))
    ids=[ident(c['id']) for c in clips]
    if len(set(ids))!=len(ids):raise ValueError('Duplicate clipboard trait')
    used={t['id'] for t in info['traits']}|set(cat.loc_sources)
    for o in cat.org.values():used.update(o['tokens'])
    used.update(val(children(n),'token') for n in walk(parse(document)) if n.key in ('trait','initial_trait'))
    mapping={}
    for i in ids:
        base=i+'_copy';key=base;n=2
        while key in used or key+'_desc' in used:key=base+'_'+str(n);n+=1
        mapping[i]=key;used.update((key,key+'_desc'))
    entries=[];raws=[];eol=source_eol(fragment);org=parse(fragment)[0]
    for c in clips:
        raw=c.get('raw');parsed=parse(raw) if isinstance(raw,str) and len(raw)<=1000000 else []
        if len(parsed)!=1 or parsed[0].key!='trait' or val(children(parsed[0]),'token')!=c['id']:raise ValueError('Invalid copied trait')
        ns=children(parsed[0]);scope=words(ns,'limit_to_equipment_type');icon=val(ns,'icon')
        if scope and not cat.expand(scope)<=cat.expand(info['scope']):raise ValueError('Copied equipment outside organization scope')
        if icon and icon not in cat.icons:raise ValueError('Copied icon is not indexed')
        # Only remap structural trait references, never arbitrary effect/trigger strings.
        edits=[]
        def remap_list(node,internal_only=False):
            if not isinstance(node.value,list) or any(v.key or not isinstance(v.value,str) for v in children(node)):raise ValueError('Unsupported copied dependency list')
            for v in children(node):
                key=v.value.strip('"')
                if key in mapping:edits.append((v.vs,v.ve,('"'+mapping[key]+'"') if v.value.startswith('"') else mapping[key]))
                elif internal_only:edits.append((v.start,v.end,''))
        for node in ns:
            if node.key in ('all_parents','any_parent','mutually_exclusive'):remap_list(node,node.key=='mutually_exclusive')
            elif node.key=='parent':
                for child in children(node):
                    if child.key=='traits':remap_list(child)
        raw=replace_spans(raw,edits)
        key=mapping[c['id']]
        raw=replace_field(raw,'token',key);raw=replace_field(raw,'name',key)
        relative=val(ns,'relative_position_id')
        if relative in mapping:raw=replace_field(raw,'relative_position_id',mapping[relative])
        else:
            raw=replace_field(raw,'relative_position_id',None)
            raw=position(raw,coord(coord(c['x'])+dx),coord(coord(c['y'])+dy))
        raws.append(raw.replace('\r\n','\n').replace('\n',eol))
        entries.append({'id':key,'source':c['id']})
    at=org.end-1;line=fragment.rfind('\n',0,at)+1
    if line>0 and not fragment[line:at].strip():at=line
    result=fragment[:at]+eol+eol.join('\t'+r+eol for r in raws)+fragment[at:]
    after=checked(info,result,cat);by={t['id']:t for t in after['traits']}
    for c in clips:
        t=by[mapping[c['id']]]
        if (t['ax'],t['ay'])!=(c['x']+dx,c['y']+dy):raise ValueError('Copied relative position cannot be preserved')
    return result,entries

def raw_options(fragment,info,cat,req):
    q=str(req.get('query','')).lower()[:100]
    if not q:return []
    keys={n.key for n in walk(parse(fragment)) if n.key}
    keys.update(k.split(':',1)[1] for k in cat.mods)
    keys.update(cat.equipment);keys.update(cat.groups);keys.update(cat.icons);keys.update(cat.categories)
    keys.update(t['id'] for t in info['traits'])
    return sorted((k for k in keys if k.lower().startswith(q)),key=lambda k:(len(k),k))[:40]
