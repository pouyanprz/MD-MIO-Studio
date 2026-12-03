"""Read-only process bridge. All file writes are handled by the VS Code host."""
import json, sys, pathlib, re, math
from functools import lru_cache
from game_preview085 import game_preview_assets
from diagnostics090 import report as diagnostic_report, audit as diagnostic_audit
from scope091 import catalogue as scope_catalogue, scope_edit
from settings094 import settings_details, settings_edit, create_org, options as settings_options, initial_modifier, copy_logic
from group080 import group_move, group_delete, group_paste, raw_checked, raw_options
from edit060 import edit_trait, catalogue_rows, localized_entries, patch_loc, unescape_loc, multiline_block, source_eol, field_indent, insert_fields, modifier_value, validate_typed_changes
from core import Catalogue, parse, children, inspect, patch_trait, balance, get, val, words, BONUS

def integer(v):
    if isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) or v%1 or abs(v)>100000: raise ValueError('Expected integer coordinate')
    return int(v)

def edit_lists(raw, updates):
    n=parse(raw)[0]; edits=[]; additions=[]
    for key,ids in updates.items():
        matches=[a for a in children(n) if a.key==key]
        if len(matches)>1:raise ValueError('Duplicate dependency block: '+key)
        if matches:
            a=matches[0]; old=children(a)
            if not isinstance(a.value,list) or any(t.key or not isinstance(t.value,str) for t in old):raise ValueError('Unsupported dependency syntax: '+key)
            if words(children(n),key)==ids:continue
            # Retain comments and spacing within existing blocks by editing only token spans.
            if ids and '#' not in raw[a.vs:a.ve]:
                edits.append((a.vs,a.ve,multiline_block(ids,field_indent(raw,a),source_eol(raw))))
                continue
            if old:
                edits.append((old[0].start,old[0].end,(source_eol(raw)+field_indent(raw,a)+'\t').join(ids)))
                edits.extend((t.start,t.end,'') for t in old[1:])
            elif ids:edits.append((a.ve-1,a.ve-1,source_eol(raw)+source_eol(raw).join(field_indent(raw,a)+'\t'+i for i in ids)+source_eol(raw)+field_indent(raw,a)))
            if not ids:
                # Remove empty block unless it contains comments; preserve comments outside.
                comments=re.findall(r'#[^\n]*',raw[a.start:a.end]); edits=[e for e in edits if not(a.start<=e[0]<a.end)]
                edits.append((a.start,a.end,('\n\t\t'.join(comments)+'\n\t\t') if comments else ''))
        elif ids:additions.append(key+' = '+multiline_block(ids,eol=source_eol(raw)))
    for a,b,v in sorted(edits,reverse=True):raw=raw[:a]+v+raw[b:]
    return insert_fields(raw,additions) if additions else raw

def patch_dependencies(fragment,info,req):
    by={t['id']:t for t in info['traits']}
    target=by.get(req['trait']); deps=req['dependencies']; keys=('all_parents','any_parent','mutually_exclusive')
    if not target or not target['editable'] or target['initial']:raise ValueError('Select a local non-initial trait')
    if set(deps)!=set(keys):raise ValueError('Invalid dependency fields')
    for key,ids in deps.items():
        if not isinstance(ids,list) or any(not isinstance(i,str) or i not in by or i==target['id'] or by[i]['initial'] for i in ids) or len(set(ids))!=len(ids):raise ValueError('Invalid dependency selection')
        if any(not re.fullmatch(r'[\w.:-]+',i) for i in ids):raise ValueError('Unsupported token syntax')
    if set(deps['all_parents']) & set(deps['mutually_exclusive']):raise ValueError('Required parent cannot be mutually exclusive')
    if deps['any_parent'] and set(deps['any_parent'])<=set(deps['mutually_exclusive']):raise ValueError('All alternative parents are mutually exclusive')
    if set(deps['all_parents']) & set(deps['any_parent']):raise ValueError('A parent cannot be in both groups')
    advanced={p for rule in target['rules'] if rule['kind']=='parent' for p in rule['tokens']}
    for key in ('all_parents','any_parent'):
        previous={p for rule in target['rules'] if rule['kind']==key for p in rule['tokens']}
        if (set(deps[key])-previous)&advanced:raise ValueError('Parent already belongs to advanced N-of-M rule; edit in source')
    def reaches(node,wanted,seen):
        if node==wanted:return True
        if node in seen or node not in by:return False
        return any(reaches(p,wanted,seen|{node}) for p in by[node]['parents'])
    for p in (set(deps['all_parents']+deps['any_parent'])-set(target['parents'])):
        if reaches(p,target['id'],set()):raise ValueError('Connection would create a prerequisite cycle')
    for p in set(deps['mutually_exclusive'])-set(target['exclusive']):
        other=by[p]
        if any(target['id'] in rule['tokens'] and len(set(rule['tokens'])-(set(other['exclusive'])|{target['id']}))<rule['needed'] for rule in other['rules']):raise ValueError('Other trait requires this trait; cannot exclude it')
        if any(p in rule['tokens'] and len(set(rule['tokens'])-set(deps['mutually_exclusive']))<rule['needed'] for rule in target['rules'] if rule['kind']=='parent'):raise ValueError('Advanced parent rule would become impossible; cannot exclude this trait')
    edits=[(target['start'],target['end'],edit_lists(target['raw'],deps))]
    for other in by.values():
        if other is target:continue
        desired=other['id'] in deps['mutually_exclusive']; actual=target['id'] in other['exclusive']
        if desired==actual:continue
        if not other['editable'] or other['initial']:raise ValueError('Reciprocal exclusion requires editing a local non-initial trait: '+other['id'])
        ids=[i for i in other['exclusive'] if i!=target['id']]+([target['id']] if desired else [])
        edits.append((other['start'],other['end'],edit_lists(other['raw'],{'mutually_exclusive':ids})))
    for a,b,v in sorted(edits,reverse=True):fragment=fragment[:a]+v+fragment[b:]
    return fragment

def patch_advanced_parent(fragment,info,req):
    """Edit one explicit parent group; keep unrelated groups and fields intact."""
    by={t['id']:t for t in info['traits']}
    t=by.get(req['trait']); spec=req.get('advanced')
    if not t or not t['editable'] or t['initial']:raise ValueError('Select a local non-initial trait')
    if not isinstance(spec,dict) or set(spec)!={'index','tokens','needed'}:raise ValueError('Invalid advanced parent fields')
    index,ids,needed=spec['index'],spec['tokens'],spec['needed']
    raw=t['raw']; nodes=children(parse(raw)[0]); groups=[n for n in nodes if n.key=='parent']
    if index is not None and (type(index) is not int or not 0<=index<len(groups)):raise ValueError('Advanced parent group changed')
    if not isinstance(ids,list) or len(ids)>100 or any(not isinstance(i,str) or not re.fullmatch(r'[\w.:-]+',i) or i not in by or i==t['id'] or by[i]['initial'] for i in ids) or len(set(ids))!=len(ids):raise ValueError('Invalid advanced parent selection')
    if type(needed) is not int or (ids and not 1<=needed<=len(ids)) or (not ids and (index is None or needed!=0)):raise ValueError('Required count must be between 1 and the number of parents')
    old=groups[index] if index is not None else None
    if old is not None:
        ns=children(old)
        if not isinstance(old.value,list) or len([a for a in ns if a.key=='traits'])!=1 or len([a for a in ns if a.key=='num_parents_needed'])>1 or any(a.key not in ('traits','num_parents_needed') for a in ns):raise ValueError('Unsupported parent group; edit in Raw Code')
        list_node=get(ns,'traits'); count_node=get(ns,'num_parents_needed')
        if not isinstance(list_node.value,list) or any(a.key or not isinstance(a.value,str) for a in children(list_node)) or (count_node and not isinstance(count_node.value,str)):raise ValueError('Unsupported parent group syntax')
    if ids:
        def reaches(start):
            pending=[start]; seen=set()
            while pending:
                node=pending.pop()
                if node==t['id']:return True
                if node in seen:continue
                seen.add(node);pending.extend(by.get(node,{}).get('parents',[]))
            return False
        if any(reaches(p) for p in set(ids)-set(t['parents'])):raise ValueError('Connection would create a prerequisite cycle')
        excluded=set(t['exclusive'])|{p for p in ids if t['id'] in by[p]['exclusive']}
        eligible=set(ids)-excluded
        if len(eligible)<needed:raise ValueError('Too few eligible parents after mutual exclusions')
        # A disjoint exclusive pair reduces the upper bound by one; reject only proven impossible selections.
        remaining=set(eligible); upper=len(remaining)
        for p in sorted(eligible):
            if p not in remaining:continue
            pair=next((q for q in sorted(remaining-{p}) if q in by[p]['exclusive'] or p in by[q]['exclusive']),None)
            if pair is not None:remaining.remove(p);remaining.remove(pair);upper-=1
        if upper<needed:raise ValueError('Selected parents exclude each other; required count cannot be reached')
        # Existing groups may overlap; never silently convert other parent rules.
        if index is None and any(set(r['tokens'])==set(ids) and r['needed']==needed for r in t['rules']):raise ValueError('Equivalent parent rule already exists')
    if old is None:
        raw=insert_fields(raw,['parent = { traits = { '+' '.join(ids)+' } num_parents_needed = '+str(needed)+' }'])
    elif not ids:
        # Keep comments when removing a group. Unsupported structures are rejected above.
        comments=[m.group() for m in re.finditer(r'"(?:\\.|[^"\\])*"|#[^\r\n]*',raw[old.start:old.end]) if m.group().startswith('#')]
        kept=(source_eol(raw)+field_indent(raw,old)).join(comments)+(source_eol(raw)+field_indent(raw,old) if comments else '')
        raw=raw[:old.start]+kept+raw[old.end:]
    else:
        edits=[]
        if words(children(old),'traits')!=ids:
            # Patch only list token spans, preserving inline comments.
            items=children(list_node)
            if items:
                edits.append((items[0].start,items[0].end,' '.join(ids)))
                edits.extend((a.start,a.end,'') for a in items[1:])
            else:edits.append((list_node.ve-1,list_node.ve-1,' '+' '.join(ids)+' '))
        if count_node:
            if val(children(old),'num_parents_needed')!=str(needed):edits.append((count_node.vs,count_node.ve,str(needed)))
        elif needed!=1:edits.append((old.ve-1,old.ve-1,' '+source_eol(raw)+field_indent(raw,old)+'\tnum_parents_needed = '+str(needed)+source_eol(raw)+field_indent(raw,old)))
        for a,z,v in sorted(edits,reverse=True):raw=raw[:a]+v+raw[z:]
    return fragment[:t['start']]+raw+fragment[t['end']:]

def patch_header(fragment,info,req):
    action=req['action']; headers=info['headers']; index=req.get('index')
    if action not in ('add','edit','delete'):raise ValueError('Invalid heading action')
    if action!='add':
        if type(index) is not int or not 0<=index<len(headers) or not headers[index]['editable']:raise ValueError('Heading is inherited or missing')
        h=headers[index]; a,b=h['start'],h['end']
        if action=='delete':return fragment[:a]+fragment[b:]
    key=req.get('key'); x=integer(req.get('x'))
    if not isinstance(key,str) or not re.fullmatch(r'[\w.:-]+',key):raise ValueError('Enter an explicit localization key')
    if action=='add':
        n=parse(fragment)[0]; at=n.end-1
        return fragment[:at]+'\n\ttree_header_text = {\n\t\ttext = '+key+'\n\t\tx = '+str(x)+'\n\t}\n'+fragment[at:]
    raw=fragment[a:b]; ns=children(parse(raw)[0]); edits=[]
    for k,v in [('text',key),('x',str(x))]:
        n=get(ns,k)
        if not n or not isinstance(n.value,str):raise ValueError('Unsupported heading syntax')
        edits.append((n.vs,n.ve,v))
    for start,end,v in sorted(edits,reverse=True):raw=raw[:start]+v+raw[end:]
    return fragment[:a]+raw+fragment[b:]

@lru_cache(maxsize=2)
def document_nodes(text):
    # The span-based parser returns read-only nodes in bridge operations.
    return [n for n in parse(text) if n.key and isinstance(n.value,list)]

def run(req, cat):
    op=req['op']
    if op=='scan': return cat.scan(req['root'],req.get('game_root'),req.get('cache_path'),req.get('full',False))
    if op=='catalog': return cat.summary()
    if op=='scope_catalogue': return scope_catalogue(cat)
    if op=='settings_options': return settings_options(cat)
    if op=='settings_initial_modifier': return initial_modifier(req,cat)
    if op=='settings_icon_preview':
        key=req.get('icon')
        if key not in cat.icons:raise ValueError('Unverified icon')
        return cat.icon_preview(key)
    if op=='game_preview_assets': return game_preview_assets(cat)
    if op=='diagnostic_audit': return diagnostic_audit(cat,req.get('source',''),req.get('text'),req.get('loc_overrides'))
    if op=='loc_files': return sorted(cat.loc_files)
    if op=='loc_key_sources': return {key:cat.loc_sources.get(key,[]) for key in req.get('keys',[])}
    if op=='loc_patch': return patch_loc(req['text'],req['entries'],req.get('anchor'))
    if op=='loc_sync':
        path=req['path']; old=cat.loc_files.get(path,{}); new=dict(localized_entries(req['text']))
        if old==new:return True
        cat.scope_catalogue_cache=None
        # Only changed keys need to be re-resolved; preserve the original file order
        # and duplicate-key semantics without visiting all locale files for every key.
        cat.loc_files[path]=new
        keys={k for k in old.keys()|new.keys() if old.get(k)!=new.get(k)}
        for key in keys:
            sources=[p for p,entries in cat.loc_files.items() if key in entries]
            if sources:cat.loc_sources[key]=sources;cat.loc[key]=unescape_loc(cat.loc_files[sources[-1]][key])
            else:cat.loc_sources.pop(key,None);cat.loc.pop(key,None)
        return True
    text=req['text']
    if op=='create_org': return create_org(text,cat,req)
    nodes=document_nodes(text)
    if op=='list': return [n.key for n in nodes]
    if op=='outline':
        # Python offsets count Unicode code points; VS Code uses UTF-16 code units.
        import bisect
        starts=[0]; extra=[]
        for i,c in enumerate(text):
            if c=='\n': starts.append(i+1)
            if ord(c)>0xffff: extra.append(i)
        def offset(i): return i+bisect.bisect_left(extra,i)
        result=[]
        for n in nodes:
            traits=[]
            for t in children(n):
                if t.key not in ('trait','initial_trait'): continue
                token=next((x.value.strip('"') for x in children(t) if x.key=='token' and isinstance(x.value,str)), '__initial__' if t.key=='initial_trait' else '')
                if token: traits.append({'id':token,'start':offset(t.start),'end':offset(t.end)})
            headers=[{'key':val(children(h),'text'),'start':offset(h.start),'end':offset(h.end)} for h in children(n) if h.key=='tree_header_text']
            result.append({'id':n.key,'start':offset(n.start),'end':offset(n.end),'traits':traits,'headers':headers})
        return result
    matches=[n for n in nodes if n.key==req['organization']]
    if len(matches)!=1: raise ValueError('Organization missing or duplicate')
    n=matches[0]; fragment=text[n.start:n.end]; info=inspect(fragment,cat)
    if op=='inspect':
        info=cat.decorate(info)
        try:info['diagnostics']=diagnostic_report(fragment,info,cat,True,req.get('loc_overrides'))
        except (ValueError,RecursionError,TypeError,KeyError,OverflowError) as e:info['diagnostics']={'issues':[{'severity':'warning','category':'Catalogue','code':'diagnostic_failed','message':'Diagnostics incomplete: '+str(e),'organization':info['id']}],'counts':{'error':0,'warning':1,'info':0},'incomplete':True}
        return info
    if op=='settings_copy_logic': return copy_logic(fragment,info,cat,req)
    if op=='settings_details': return settings_details(fragment,info,cat,req.get('mode'),req.get('trait'))
    if op=='settings_edit':
        changed=settings_edit(fragment,info,cat,req)
        return {'text':text[:n.start]+changed+text[n.end:]}
    if op=='scope_edit':
        changed=scope_edit(fragment,info,cat,req)
        return {'text':text[:n.start]+changed+text[n.end:]}
    if op=='raw_options':return raw_options(fragment,info,cat,req)
    if op in ('raw_validate','raw_edit'):
        changed,after=raw_checked(fragment,info,cat,req)
        return {'text':text[:n.start]+changed+text[n.end:],'warnings':after['warnings'],'errors':[]}
    if op in ('group_move','group_delete','group_paste'):
        entries=[]
        if op=='group_move':changed=group_move(fragment,info,cat,req)
        elif op=='group_delete':changed=group_delete(fragment,info,cat,req)
        else:changed,entries=group_paste(fragment,info,cat,req,text)
        return {'text':text[:n.start]+changed+text[n.end:],'entries':entries}
    if op=='heading_options':
        prefix=req['organization']+'_b'; pattern=re.compile(re.escape(prefix)+r'(\d+)_header(?![\w.:-])'); found=set()
        for k in cat.loc_sources:found.update(int(m.group(1)) for m in pattern.finditer(k))
        for key in req.get('staged_keys',[]):found.update(int(m.group(1)) for m in pattern.finditer(key))
        for h in info['headers']:found.update(int(m.group(1)) for m in pattern.finditer(h['text']))
        for item in cat.org.values():found.update(int(m.group(1)) for m in pattern.finditer(item['text']))
        return {'key':prefix+str(max(found,default=0)+1)+'_header'}
    if op=='suggest': raise ValueError('Modifier suggestions are disabled')
    if op=='library': return catalogue_rows(cat,info,req)
    if op=='modifier_batch':
        items=req.get('items')
        if not isinstance(items,list) or not 1<=len(items)<=200:raise ValueError('Invalid modifier batch')
        changed=fragment
        for item in items:
            if not isinstance(item,dict):raise ValueError('Invalid modifier entry')
            changed,_=edit_trait(changed,inspect(changed,cat),cat,{'op':'modifier','trait':req['trait'],'action':'add','block':item['block'],'key':item['key'],'value':item['value']})
        after=inspect(changed,cat);validate_typed_changes(info,after,cat);added=set(after['errors'])-set(info['errors'])
        if added:raise ValueError('New validation errors: '+'; '.join(sorted(added)))
        return {'text':text[:n.start]+changed+text[n.end:],'selected':req['trait'],'warnings':after['warnings']}
    if op in ('create','delete','icon','equipment','modifier'):
        if op=='create' and any(a.key=='token' and isinstance(a.value,str) and a.value.strip('"')==req.get('token') for a in __import__('core').walk(nodes)):raise ValueError('Token already exists in current file')
        changed,selected=edit_trait(fragment,info,cat,req); after=inspect(changed,cat);validate_typed_changes(info,after,cat)
        added=set(after['errors'])-set(info['errors'])
        if added:raise ValueError('New validation errors: '+'; '.join(sorted(added)))
        return {'text':text[:n.start]+changed+text[n.end:], 'selected':selected,'warnings':after['warnings']}
    if op=='balance': return balance(info,cat,req.get('selected',[]))
    if op in ('patch','dependencies','advanced_parent','header'):
        raw=req.get('raw')
        if 'values' in req:
            t=next((x for x in info['traits'] if x['id']==req['trait'] and x['editable']),None)
            if not t:raise ValueError('Trait is read-only')
            raw=t['raw']; nodes=children(parse(raw)[0]); edits=[]
            for item in req['values']:
                block,key=item['block'],item['key']
                if block not in BONUS:raise ValueError('Unknown modifier block')
                value=modifier_value(key,item['value'],cat)
                candidates=[n for n in nodes if n.key==block]
                if len(candidates)!=1:raise ValueError('Modifier block missing or ambiguous')
                matches=[n for n in children(candidates[0]) if n.key==key]
                if len(matches)!=1 or not isinstance(matches[0].value,str):raise ValueError('Modifier missing or ambiguous')
                edits.append((matches[0].vs,matches[0].ve,value))
            for a,b,v in sorted(edits,reverse=True):raw=raw[:a]+v+raw[b:]
        if op=='dependencies':changed=patch_dependencies(fragment,info,req)
        elif op=='advanced_parent':changed=patch_advanced_parent(fragment,info,req)
        elif op=='header':changed=patch_header(fragment,info,req)
        else:
            if raw is None:
                x,y=integer(req.get('x')),integer(req.get('y'))
                t=next((t for t in info['traits'] if t['id']==req['trait']),None)
                if not t or t['initial']:raise ValueError('Initial trait is not movable')
                if (x,y)!=(t['ax'],t['ay']) and any(a['id']!=t['id'] and not a['initial'] and (a['ax'],a['ay'])==(x,y) for a in info['traits']):raise ValueError('Position already occupied')
                # Reject integer truncation when an unverified fractional relative offset exists.
                integer(x-(t['ax']-t['x']));integer(y-(t['ay']-t['y']))
                changed=patch_trait(fragment,cat,req['trait'],None,x,y)
            else:changed=patch_trait(fragment,cat,req['trait'],raw)

        after=inspect(changed,cat)
        validate_typed_changes(info,after,cat)
        added=set(after['errors'])-set(info['errors'])
        if added: raise ValueError('New validation errors: '+'; '.join(sorted(added)))
        return {'text':text[:n.start]+changed+text[n.end:], 'warnings':after['warnings']}
    raise ValueError('Unknown operation')

if __name__=='__main__':
    sys.stdin.reconfigure(encoding='utf-8',errors='strict')
    sys.stdout.reconfigure(encoding='utf-8',errors='strict')
    cat=Catalogue()
    for line in sys.stdin:
        req={}
        try:
            req=json.loads(line); result=run(req,cat); response={'id':req['id'],'result':result}
        except Exception as exc: response={'id':req.get('id'),'error':str(exc)}
        print(json.dumps(response,ensure_ascii=True),flush=True)
