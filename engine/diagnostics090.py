"""Read-only, source-aware diagnostics. Does not change legacy edit validation.

Grounded in the MD organizations/documentation.info: alternative parent counts,
reciprocal exclusions, relative position, optional localization/icon fallbacks,
equipment scopes and include overrides. The catalogue is evidence, not the
game's authoritative enum registry.
"""
import collections, copy, math, re, time
from core import parse, children, get, val, words, walk, inspect
from edit060 import INTEGER_MODIFIERS, TEXT_MODIFIERS, localized_entries, unescape_loc

RANK={'error':0,'warning':1,'info':2}
OVERRIDES={'add_trait','remove_trait','override_trait','delete_included_values'}
def source_identity(path):
    s=str(path).replace('\\','/').lstrip('/')
    mark='military_industrial_organization/organizations/'
    i=s.lower().find(mark)
    return s[i:].lower() if i>=0 else s.lower()
def counts(rows):
    c=collections.Counter(r['severity'] for r in rows)
    return {k:c[k] for k in RANK}
def local_catalogue(cat,overrides=None):
    if not overrides:return cat
    c=copy.copy(cat);c.loc_files=dict(cat.loc_files);c.loc=dict(cat.loc);c.loc_sources={k:list(v) for k,v in cat.loc_sources.items()}
    for path,text in overrides.items():
        if not isinstance(path,str) or not isinstance(text,str):continue
        old=c.loc_files.get(path,{})
        if not re.match(r'^\ufeff?\s*l_english\s*:',text):continue
        new=dict(localized_entries(text));c.loc_files[path]=new
        for key in old.keys()|new.keys():
            sources=[p for p,entries in c.loc_files.items() if key in entries]
            if sources:c.loc_sources[key]=sources;c.loc[key]=unescape_loc(c.loc_files[sources[-1]][key])
            else:c.loc_sources.pop(key,None);c.loc.pop(key,None)
    return c

def source_notes(fragment,cat):
    """Report unsupported inheritance features rather than asserting engine parity."""
    seen=set();unsupported=set();runtime=False;missing=set();cycles=set()
    def visit(text,stack):
        nonlocal runtime
        ns=parse(text)
        if not ns:return
        a=children(ns[0])
        unsupported.update(n.key for n in walk(a) if n.key in OVERRIDES)
        runtime|=any(n.key in ('visible','available','on_complete','ai_will_do') for n in walk(a))
        for n in a:
            if n.key!='include':continue
            ref=str(n.value).strip('"')
            if ref in stack:cycles.add(ref);continue
            if ref not in cat.org:missing.add(ref);continue
            if ref in seen:continue
            seen.add(ref);visit(cat.org[ref]['text'],stack+(ref,))
    ns=parse(fragment);visit(fragment,(ns[0].key,) if ns else ())
    return unsupported,runtime,missing,cycles

def report(fragment,info,cat,include_textures=True,loc_overrides=None):
    cat=local_catalogue(cat,loc_overrides)
    rows=[];seen=set();org=info['id'];ts=info['traits'];by={t['id']:t for t in ts}
    def add(severity,category,code,message,trait=None,detail=None):
        k=(severity,category,code,message,trait,detail)
        if k in seen:return
        seen.add(k);row={'severity':severity,'category':category,'code':code,'message':message,'organization':org}
        if trait:row['trait']=trait
        if detail:row['detail']=detail
        rows.append(row)
    unsupported,runtime,missing,cycles=source_notes(fragment,cat)
    incomplete=bool(unsupported or missing or cycles)
    structural='warning' if incomplete else 'error'
    for ref in sorted(missing):add('warning','Includes','include_unverified','Included organization not indexed: '+ref,detail='Check source completeness.')
    for ref in sorted(cycles):add('error','Includes','include_cycle','Include cycle: '+ref)
    if unsupported:add('info','Includes','include_partial','Inheritance features not fully interpreted: '+', '.join(sorted(unsupported)),detail='Effective-tree structural findings are downgraded to warnings.')
    if runtime:add('info','Conditions','runtime','Runtime triggers, effects and AI weights are not evaluated.')
    if not cat.loc_files:add('info','Localization','loc_unindexed','No English localization sources indexed; key checks skipped.')
    if not cat.icons:add('info','Graphics','gfx_unindexed','No sprite definitions indexed; icon checks skipped.')
    if not cat.equipment and not cat.groups:add('info','Equipment','equipment_unindexed','Equipment and group catalogues unavailable; identifier checks limited.')
    if not cat.categories:add('info','Research','research_unindexed','Research category catalogue unavailable; checks skipped.')
    if not cat.mods:add('info','Modifiers','modifier_unindexed','No observed MIO modifiers indexed; identifier checks skipped.')
    if not get(cat.resolve(fragment)[0],'allowed'):add(structural,'Structure','allowed','Missing mandatory allowed block.')
    if any(not t['id'] for t in ts):add(structural,'Structure','missing_token','Trait missing mandatory token.')
    for token,n in collections.Counter(t['id'] for t in ts if t['id']).items():
        if n>1:add(structural,'Structure','duplicate_token','Duplicate trait token: '+token,token,detail='Source navigation is ambiguous.')
    # Country-specific localization is permitted by MD documentation. A country
    # prefix match is evidence of a candidate, not proof for every owner.
    prefix_keys=None
    def loc(key,trait=None,allow_prefix=True):
        nonlocal prefix_keys
        if not key or not cat.loc_files:return
        if key in cat.loc:
            if len(set(cat.loc_sources.get(key,[])))>1:add('warning','Localization','duplicate_loc','Localization key appears in multiple indexed files: '+key,trait)
            return
        if allow_prefix:
            if prefix_keys is None:prefix_keys={k[4:] for k in cat.loc if re.match(r'^[A-Z0-9]{3}_',k)}
            if key in prefix_keys:return
        add('warning','Localization','loc_unverified','Localization key not found in indexed English sources: '+key,trait,detail='Country-specific or external sources may supply it.')
    def graphic(key,trait=None):
        if not key or not cat.icons:return # optional icon has documented game fallback
        if key not in cat.icons:
            add('warning','Graphics','sprite_unverified','Sprite not found in indexed definitions: '+key,trait);return
        tex=cat.icon_paths.get(key)
        if not tex:
            add('info','Graphics','texture_unindexed','Texture mapping not indexed for sprite: '+key,trait);return
        if include_textures and not cat.texture_file(key):
            add('warning','Graphics','texture_unverified','Texture not found in configured MD / HOI4 roots: '+tex,trait,detail=key)
        elif include_textures and key in cat.icon_cache and cat.icon_cache[key].get('status')=='Texture decode failed':
            add('warning','Graphics','texture_decode','Texture preview could not be decoded: '+tex,trait)
    def equipment(key,trait=None):
        if key not in cat.equipment and key not in cat.groups:
            if cat.equipment or cat.groups:add('warning','Equipment','equipment_unverified','Equipment or group not indexed: '+key,trait)
            return False
        if key not in cat.groups:return True
        pending=[(key,())];checked=set();ok=True
        while pending:
            k,anc=pending.pop()
            if k in anc:
                add('warning','Equipment','group_cycle','Equipment group cycle involving: '+k,trait);ok=False;continue
            if k in checked:continue
            checked.add(k)
            if k in cat.groups:
                if not cat.groups[k]:
                    add('warning','Equipment','group_empty','Indexed equipment group has no members: '+k,trait);ok=False
                pending.extend((m,anc+(k,)) for m in cat.groups[k])
            elif k not in cat.equipment:
                add('warning','Equipment','group_member_unverified','Group member not indexed: '+k,trait,detail=key);ok=False
        return ok
    loc(info['name']);graphic(info['icon'])
    scope_known=all([equipment(k) for k in info['scope']])
    for key in info['categories']:
        if cat.categories and key not in cat.categories:add('warning','Research','category_unverified','Research category not indexed: '+key)
    for h in info.get('headers',[]):loc(h['text'])
    effective,_=cat.resolve(fragment)
    # Match effective raw nodes in order, including inherited traits.
    trait_nodes=[n for n in effective if n.key in ('trait','initial_trait')]
    pos=collections.defaultdict(list);valid_rules={};missing_refs=False
    for i,t in enumerate(ts):
        token=t['id'];a=children(trait_nodes[i]) if i<len(trait_nodes) else []
        if not t['initial']:
            explicit=val(a,'name');loc(explicit or org+'_'+token,token)
            p=get(a,'position')
            if p:
                for axis in ('x','y'):
                    raw=val(children(p),axis,'0')
                    try:
                        num=float(raw)
                        if not math.isfinite(num):raise ValueError()
                        if num%1:add('warning','Positions','fractional_position','Non-integer trait grid coordinate: '+axis+' = '+raw,token)
                    except (ValueError,TypeError):add('warning','Positions','position_unverified','Grid coordinate not a finite numeric literal: '+axis+' = '+raw,token)
            if all(math.isfinite(t[k]) for k in ('ax','ay')):pos[(t['ax'],t['ay'])].append(token)
        elif val(a,'name'):loc(val(a,'name'),token)
        graphic(t['icon'],token)
        known=all([equipment(k,token) for k in t['scope']])
        if t['scope'] and not cat.expand(t['scope'])<=cat.expand(info['scope']):
            add('warning','Equipment','scope_outside','Trait equipment scope not a verified subset of organization scope.',token,detail='Check equipment categories and groups.' if known and scope_known else 'Some equipment identifiers are unverified.')
        for block,mods in t['bonuses'].items():
            for key,v in mods.items():
                if cat.mods and block+':'+key not in cat.mods:add('warning','Modifiers','modifier_unverified','Modifier not observed in indexed MIOs: '+block+' / '+key,token)
                if key in TEXT_MODIFIERS:
                    if isinstance(v,str):loc(v.strip('"'),token,False)
                    else:add('warning','Modifiers','modifier_value','Expected localization key for '+key,token)
                    continue
                try:
                    value=float(v)
                    if not math.isfinite(value):raise ValueError()
                    if key in INTEGER_MODIFIERS and value%1:add('warning','Modifiers','modifier_integer','Studio integer modifier has a fractional value: '+key,token)
                except (ValueError,TypeError):add('warning','Modifiers','modifier_value','Modifier value is not a finite numeric literal: '+key,token,detail='Scripted variables or unsupported syntax require manual review.')
        if t['relative']:
            visited={token};ref=t['relative']
            while ref:
                if ref in visited:add(structural,'Positions','relative_cycle','Relative position cycle involving: '+ref,token);break
                if ref not in by:add(structural,'Positions','relative_missing','Relative position target missing: '+ref,token);break
                visited.add(ref);ref=by[ref]['relative']
        for ref in dict.fromkeys(t['parents']+t['exclusive']):
            if ref not in by:
                missing_refs=True;add(structural,'Dependencies','missing_dependency','Dependency target missing: '+ref,token)
        for ref in dict.fromkeys(t['exclusive']):
            if ref==token:add(structural,'Dependencies','self_exclusion','Trait excludes itself.',token)
            elif ref in by and token not in by[ref]['exclusive']:add(structural,'Dependencies','asymmetric_exclusion','Mutually exclusive link is not reciprocal: '+ref,token)
        rules=[]
        for r in t['rules']:
            ids=set(r['tokens']);n=r['needed']
            if not isinstance(n,(int,float)) or not math.isfinite(n) or n<1 or n%1 or n>len(ids):
                add(structural,'Dependencies','parent_count','Invalid required parent count: '+str(n)+' of '+str(len(ids)),token);missing_refs=True;continue
            if len(ids)!=len(r['tokens']):add('warning','Dependencies','duplicate_parent','Parent rule repeats the same trait token.',token)
            eligible=ids-{token}-set(t['exclusive'])
            eligible={ref for ref in eligible if ref not in by or token not in by[ref]['exclusive']}
            if len(eligible)<n:add(structural,'Dependencies','parent_exclusion','Too few eligible parents after excluding self and mutually exclusive traits.',token)
            rules.append((ids,int(n)))
        valid_rules[token]=rules
    for coordinate,ids in pos.items():
        if len(ids)>1:
            for token in dict.fromkeys(ids):add(structural,'Positions','position_collision','Multiple traits share grid position '+str(coordinate[0])+', '+str(coordinate[1])+'.',token,detail=', '.join(ids))
    # A monotone reachability pass handles Any Parent / N-of-M correctly.
    # It ignores runtime conditions and mutual exclusions, so failure is a
    # conservative structural finding, while success is not proof of playability.
    if not missing_refs and len(by)==len(ts):
        reachable={t['id'] for t in ts if t['initial']}
        remaining=set(by)-reachable
        while remaining:
            now={k for k in remaining if all(len(ids&reachable)>=need for ids,need in valid_rules[k])}
            if not now:break
            remaining-=now;reachable|=now
        for k in sorted(remaining):add(structural,'Dependencies','unreachable','No structurally reachable parent path.',k,detail='Runtime requirements and effects are not simulated.')
    # Legacy inspection considers every prerequisite edge in cycle detection.
    # Report that difference explicitly instead of pretending an optional cycle is impossible.
    for e in info.get('errors',[]):
        if e.startswith('Prerequisite cycle involving '):
            k=e.removeprefix('Prerequisite cycle involving ')
            if not any(r['code']=='unreachable' for r in rows):add('warning','Dependencies','optional_cycle','Prerequisite graph contains a cycle; alternate paths may remain reachable.',k,detail='Existing edit validation still uses its original conservative cycle check.')
    rows.sort(key=lambda r:(RANK[r['severity']],r['category'],r.get('trait',''),r['code'],r['message']))
    return {'issues':rows,'counts':counts(rows),'incomplete':incomplete}

def audit(cat,source='',text=None,loc_overrides=None,limit=60):
    """Audit the indexed snapshot plus the current editor (or its staged Draft).
    No files are modified. Avoid decorating every trait or decoding textures.
    """
    started=time.perf_counter();c=local_catalogue(cat,loc_overrides);c=copy.copy(c);c.org=dict(cat.org)
    entries=dict(c.org);issues=[];source_id=source_identity(source)
    if text is not None:
        entries={k:v for k,v in entries.items() if source_identity(v['source'])!=source_id}
        try:
            ns=parse(text)
            current=collections.defaultdict(list)
            for n in ns:
                if n.key and isinstance(n.value,list):current[n.key].append(n)
            for key,nodes in current.items():
                if len(nodes)>1 or key in entries:
                    issues.append({'severity':'error' if len(nodes)>1 else 'warning','category':'Structure','code':'duplicate_organization','message':'Organization token occurs more than once: '+key,'organization':key,'source':source})
                n=nodes[-1];entries[key]={'source':source,'text':text[n.start:n.end],'tokens':set()}
        except (ValueError,RecursionError) as e:
            issues.append({'severity':'error','category':'Structure','code':'parse','message':str(e),'organization':'','source':source})
    c.org=entries;results=[];totals=collections.Counter();limit=max(1,min(100,int(limit)))
    # Scanner errors can include non-MIO files. Keep them separate from organization counts.
    for message in cat.errors:
        issues.append({'severity':'warning','category':'Catalogue','code':'scan_error','message':message,'organization':''})
    for key,item in sorted(entries.items()):
        try:
            info=inspect(item['text'],c);result=report(item['text'],info,c,True)
            rows=result['issues']
        except (ValueError,RecursionError,TypeError,KeyError,OverflowError) as e:
            rows=[{'severity':'warning','category':'Structure','code':'inspect_failed','message':'Could not inspect indexed MIO: '+str(e),'organization':key}]
        for row in rows:row['source']=item['source']
        tally=counts(rows);totals.update(tally)
        results.append({'organization':key,'source':item['source'],'counts':tally,'issues':rows[:limit],'omitted':max(0,len(rows)-limit)})
    totals.update(counts(issues))
    return {'organizations':results,'counts':{k:totals[k] for k in RANK},'catalogueIssues':issues[:200],
            'omittedCatalogueIssues':max(0,len(issues)-200),'indexed':len(entries),'elapsedMs':round((time.perf_counter()-started)*1000),
            'note':'Indexed effective MIO definitions + current editor/Draft; not a full HOI4 runtime validator. Other unsaved editors, duplicate definitions shadowed in the catalogue, and unindexed sources are not exhaustive.'}
