"""Static, source-indexed equipment scopes; no fabricated game identifiers."""
import re
from collections import defaultdict
from core import parse, children, get, val, words, inspect

def metadata(node, section, source):
    ns=children(node); t=get(ns,'type')
    types=words(ns,'type') if t and isinstance(t.value,list) else [val(ns,'type')] if t else []
    return {'kind':'archetype' if section=='duplicate_archetypes' or val(ns,'is_archetype')=='yes' else 'equipment',
            'duplicate':section=='duplicate_archetypes','archetype':val(ns,'archetype'),'parent':val(ns,'parent'),
            'types':[x for x in types if x],'interface':val(ns,'interface_category'),'source':source}

def index(cat):
    cached=getattr(cat,'scope_index_cache',None)
    if cached is not None:return cached
    meta=getattr(cat,'equipment_meta',{})
    known=set(cat.equipment)|set(meta)
    categories=defaultdict(set); families=defaultdict(set)
    def inherited(k,field,seen=()):
        if k in seen:return [] if field=='types' else ''
        m=meta.get(k,{})
        if m.get(field):return m[field]
        for ref in (m.get('parent'),m.get('archetype')):
            if ref and ref!=k:
                x=inherited(ref,field,seen+(k,))
                if x:return x
        return [] if field=='types' else ''
    for k,m in meta.items():
        # Duplicate archetypes are independently selectable, not children of the
        # original archetype. Ordinary models belong to their declared archetype.
        if m['kind']=='equipment' and m.get('archetype') in known:families[m['archetype']].add(k)
        for t in inherited(k,'types'):categories[t].add(k)
    atoms={k:{k}|families.get(k,set()) for k in known if k not in categories or k in meta}
    for k,ids in categories.items():
        atoms.setdefault(k,set()).update(ids)
        for i in ids:atoms[k].update(families.get(i,set()))
    data={'meta':meta,'atoms':atoms,'categories':dict(categories),'families':dict(families),'inherited':inherited}
    if cat.fingerprint:cat.scope_index_cache=data
    return data

def expand(cat,items):
    idx=index(cat);out=set()
    def add(k,seen):
        if k in seen:return
        if k in cat.groups:
            for x in cat.groups[k]:add(x,seen|{k})
        else:out.update(idx['atoms'].get(k,{k}))
    for k in items:add(k,set())
    return out

def verified(cat,k,seen=()):
    if k in seen:return False
    if k in cat.groups:return bool(cat.groups[k]) and all(verified(cat,x,seen+(k,)) for x in cat.groups[k])
    return k in index(cat)['atoms']

def finalize(cat):
    # Equipment categories are valid MIO selectors, distinct from research categories.
    idx=index(cat)
    for k,ids in idx['categories'].items():
        if k not in cat.equipment:
            cat.equipment[k]=next((idx['meta'][x]['source'] for x in sorted(ids) if x in idx['meta']),'')
    cat.scope_index_cache=None

def catalogue(cat):
    # One snapshot per scanned catalogue; live localization sync invalidates it.
    if cat.fingerprint and cat.scope_catalogue_cache is not None:
        return cat.scope_catalogue_cache
    idx=index(cat); rows=[]; previews={}; remaining=5*1024*1024
    # Build direct membership once per catalogue request; retain exact fallback order.
    membership=defaultdict(set)
    for group,items in cat.groups.items():
        for item in items:membership[item].add(group)
    for k in sorted(set(idx['atoms'])|set(cat.groups)):
        m=idx['meta'].get(k,{})
        kinds=(['group'] if k in cat.groups else [])+(['category'] if k in idx['categories'] else [])+([m['kind']] if m else ['equipment'] if k in cat.equipment and k not in idx['categories'] else [])
        # Exact source sprite first, then a proven declared group membership,
        # then an ordinary equipment model's archetype. Group art is labelled
        # as such, never presented as an exact equipment texture.
        refs=[('GFX_military_industrial_organization_'+k,'exact',''),('GFX_'+k,'exact','')]
        member_key=m.get('archetype') if m.get('kind')=='equipment' and m.get('archetype') else k
        groups=sorted(membership.get(k,set())|membership.get(member_key,set()),
                      key=lambda g:(len(cat.groups[g]),g))
        if k not in cat.groups and k not in idx['categories']:
            for g in groups:
                refs.extend([('GFX_military_industrial_organization_'+g,'group',g),('GFX_'+g,'group',g)])
        if m.get('archetype') and not m.get('duplicate'):
            a=m['archetype'];refs.extend([('GFX_military_industrial_organization_'+a,'archetype',''),('GFX_'+a,'archetype','')])
        available=[(sprite,origin,group) for sprite,origin,group in refs if sprite in cat.icon_paths]
        icon,origin,icon_group=next((v for v in available if cat.texture_file(v[0])),available[0] if available else ('','',''))
        if icon and icon not in previews:
            p=cat.icon_preview(icon);d=p.get('data','')
            if d and len(d)>remaining:p={'status':'preview budget reached','path':p.get('path','')}
            else:remaining-=len(d)
            previews[icon]=p
        rows.append({'id':k,'label':cat.loc.get(k,k),'kinds':kinds,'domain':idx['inherited'](k,'interface') or '',
            'types':idx['inherited'](k,'types'),'members':cat.groups.get(k,sorted(idx['categories'].get(k,[]))),
            'atoms':sorted(expand(cat,[k])),'verified':verified(cat,k),'sprite':icon,'iconOrigin':origin,'iconGroup':icon_group,
            'source':m.get('source') or cat.equipment.get(k,'')})
    result={'rows':rows,'previews':previews,'fingerprint':cat.fingerprint,
            'note':'Static declared equipment, archetypes, categories and groups. Generated variants and runtime game matching are not simulated.'}
    if cat.fingerprint:cat.scope_catalogue_cache=result
    return result

def scope_edit(fragment,info,cat,req):
    from bridge import edit_lists
    from edit060 import source_eol,field_indent,multiline_block
    ids=req.get('ids');mode=req.get('mode');targets=req.get('targets',[])
    if not isinstance(ids,list) or len(ids)>2000 or any(not isinstance(k,str) or not re.fullmatch(r'[\w.:-]+',k) for k in ids) or len(set(ids))!=len(ids):
        raise ValueError('Invalid or duplicate equipment selection')
    if req.get('expectedScope')!=info['scope']:raise ValueError('Organization scope changed; reopen the editor')
    if mode=='organization':
        if not ids:raise ValueError('Organization scope must not be empty')
        if any(not verified(cat,k) for k in ids if k not in info['scope']):raise ValueError('New scope contains an unverified identifier or group')
        n=parse(fragment)[0];ns=children(n)
        if any(x.key in ('override_trait','add_trait','delete_included_values','remove_trait') for x in ns) or any('Missing include' in w or 'Include cycle' in w for w in info['warnings']):
            raise ValueError('Complex or unresolved include; edit organization scope in source')
        if ids==info['scope']:return fragment
        # Reject shrinking scope if any effective trait has an explicit restriction
        # outside the proposed organization. Do not silently rewrite those traits.
        allowed=expand(cat,ids)
        bad=[t['id'] for t in info['traits'] if t['scope'] and not expand(cat,t['scope'])<=allowed]
        if bad:raise ValueError('Organization scope would invalidate traits: '+', '.join(bad[:30]))
        matches=[a for a in ns if a.key=='equipment_type']
        if len(matches)>1:raise ValueError('Duplicate organization equipment_type')
        if matches:changed=edit_lists(fragment,{'equipment_type':ids})
        else:
            eol=source_eol(fragment);indent='\t';a=next((x for x in ns if x.key in ('research_categories','initial_trait','trait','tree_header_text')),None)
            if a:
                line=fragment.rfind('\n',0,a.start)+1
                at=line if not fragment[line:a.start].strip() and line>0 else a.start
                if at==line:indent=field_indent(fragment,a)
            else:at=n.end-1
            changed=fragment[:at]+('' if at==0 or fragment[at-1]=='\n' else eol)+indent+'equipment_type = '+multiline_block(ids,indent,eol)+eol+fragment[at:]
    elif mode=='traits':
        if not isinstance(targets,list) or not 1<=len(targets)<=100 or any(not isinstance(x,str) for x in targets) or len(set(targets))!=len(targets):raise ValueError('Select 1–100 local traits')
        by={t['id']:t for t in info['traits']};expected=req.get('expectedTraits')
        if not isinstance(expected,dict) or set(expected)!=set(targets):raise ValueError('Missing scope edit baseline')
        chosen=[]
        for k in targets:
            t=by.get(k)
            if not t or not t['editable'] or t['initial']:raise ValueError('Trait is inherited, initial or missing: '+k)
            if t['scope']!=expected[k]:raise ValueError('Trait scope changed; reopen the editor: '+k)
            if any(not verified(cat,x) for x in ids if x not in t['scope']):raise ValueError('New scope contains an unverified identifier or group')
            chosen.append(t)
        if ids and not expand(cat,ids)<=expand(cat,info['scope']):raise ValueError('Equipment outside organization scope')
        changed=fragment
        for t in sorted(chosen,key=lambda x:x['start'],reverse=True):
            raw=edit_lists(t['raw'],{'limit_to_equipment_type':ids})
            changed=changed[:t['start']]+raw+changed[t['end']:]
    else:raise ValueError('Unknown scope edit mode')
    after=inspect(changed,cat)
    if mode=='organization' and after['scope']!=ids:raise ValueError('Unable to verify effective organization scope')
    if mode=='traits' and any(t['scope']!=ids for t in after['traits'] if t['id'] in targets):raise ValueError('Unable to verify effective trait scope')
    added=set(after['errors'])-set(info['errors'])
    if added:raise ValueError('New validation errors: '+'; '.join(sorted(added)))
    return changed
