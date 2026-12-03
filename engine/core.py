"""Lossless span-based Clausewitz reader and MD source catalogue."""
import re, zipfile, pathlib, collections, statistics, hashlib, json, base64, io, os, tempfile, time
from dataclasses import dataclass
TOKEN=re.compile(r'\s+|\#[^\n]*|"(?:\\.|[^"\\])*"|[{}]|(?:[<>!?]=|[=<>])|[^\s{}=<>#"]+')
@dataclass
class Node:
    key:str; value:object; start:int; end:int; vs:int; ve:int

def parse(s):
    # Tokenize each match once: the parser hot path no longer repeatedly calls
    # re.Match.group/start/end when reading the same token.
    ts=[]
    for m in TOKEN.finditer(s):
        value=m.group()
        if not value.isspace() and not value.startswith('#'):ts.append((value,m.start(),m.end()))
    i=0;count=len(ts);operators=('=','>','<','>=','<=','!=','?=')
    def block(nested=False):
        nonlocal i
        out=[]
        while i<count:
            a,start,end=ts[i];i+=1
            if a=='}':
                if not nested:raise ValueError('Unexpected }')
                return out,end
            if a=='{':
                v,e=block(True);out.append(Node('',v,start,e,start,e));continue
            if i<count and ts[i][0] in operators:
                i+=1
                if i>=count:raise ValueError('Missing value for '+a)
                q,qs,qe=ts[i];i+=1
                if q=='{':v,e=block(True)
                elif q=='}':raise ValueError('Missing value for '+a)
                else:v,e=q,qe
                out.append(Node(a,v,start,e,qs,e))
            else:out.append(Node('',a,start,end,start,end))
        if nested:raise ValueError('Unclosed block')
        return out,len(s)
    return block()[0]
def children(n): return n.value if isinstance(n.value,list) else []
def get(ns,k): return next((n for n in ns if n.key==k),None)
def val(ns,k,d=''): 
    n=get(ns,k); return str(n.value).strip('"') if n and isinstance(n.value,str) else d
def words(ns,k):
    n=get(ns,k); return [str(x.value).strip('"') for x in children(n) if not x.key and isinstance(x.value,str)] if n else []
def walk(ns):
    for n in ns:
        yield n
        if isinstance(n.value,list): yield from walk(n.value)
def number(x,d=0):
    try: return float(x)
    except (ValueError,TypeError): return d
BONUS=('equipment_bonus','production_bonus','organization_modifier')
class Catalogue:
    def __init__(self): self.reset()
    def reset(self):
        self.org={}; self.settings_icon_options=None; self.settings_reference_cache=None; self.states={}; self.country_tags={}; self.technology_ids={}; self.equipment={}; self.equipment_meta={}; self.scope_index_cache=None; self.scope_catalogue_cache=None; self.groups={}; self.categories={}; self.icons={}; self.icon_paths={}; self.icon_cache=collections.OrderedDict(); self.icon_cache_bytes=0; self.icon_file_cache={}; self.game_root=None; self.mods={}; self.samples=collections.defaultdict(list); self.loc={}; self.loc_files={}; self.loc_sources={}; self.mio_icons=set(); self.errors=[]; self.files=0; self.fingerprint=''; self.asset_root=None; self.scan_stats={}
    # Cache only parsed source contributions, never executable data or edits. A file's
    # stat signature is checked on every scan, including additions/deletions.
    CACHE_SCHEMA=4
    CACHE_FIELDS=('org','states','country_tags','technology_ids','equipment','equipment_meta','groups','categories','icons','icon_paths','mods','samples','loc_files')
    SOURCE_DIRS={'organizations','equipment','equipment_groups','technologies','modifiers','interface','localisation','localization','states','country_tags'}
    def _index_input(self,path,b):
        self.files+=1; s=b.decode('utf-8-sig',errors='replace'); low=path.lower()
        if low.endswith(('.yml','.yaml')):
            if re.findall(r'^\ufeff?[ \t]*(l_[A-Za-z_]+):[ \t]*(?:#[^\r\n]*)?\r?$',s,re.M)==['l_english']:
                from edit060 import localized_entries, unescape_loc
                self.loc_files[path]=dict(localized_entries(s))
                for key,value in self.loc_files[path].items():
                    self.loc[key]=unescape_loc(value); self.loc_sources.setdefault(key,[]).append(path)
            return
        if low.endswith('.gfx'):
            for m in re.finditer(r'\bname\s*=\s*"?(GFX_[\w.\-]+)"?',s): self.icons[m[1]]=path
            for block in re.finditer(r'\bspriteType\s*=\s*\{([^{}]*)\}',s,re.I):
                name=re.search(r'\bname\s*=\s*"?(GFX_[\w.\-]+)"?',block[1]); tex=re.search(r'\btexturefile\s*=\s*"([^"\r\n]+)"',block[1],re.I)
                if name and tex: self.icon_paths[name[1]]=tex[1]
            return
        if not any('/'+a+'/' in '/'+low for a in ('organizations','equipment','equipment_groups','technologies','modifiers','states','country_tags')): return
        try: ns=parse(s)
        except ValueError as e: self.errors.append(f'{path}: {e}'); return
        if '/organizations/' in '/'+low:
            for n in ns:
                if not n.key or not isinstance(n.value,list): continue
                self.org[n.key]={'source':path,'text':s[n.start:n.end],'tokens':{val(children(t),'token') for t in children(n) if t.key in ('trait','initial_trait')}}
                for item in walk(children(n)):
                    if item.key=='icon' and isinstance(item.value,str):self.mio_icons.add(item.value.strip('"'))
                for t in n.value:
                    if t.key not in ('trait','initial_trait'): continue
                    scope=words(children(t),'limit_to_equipment_type') or words(n.value,'equipment_type')
                    for k in BONUS:
                        bn=get(children(t),k)
                        if bn:
                            for m in children(bn):
                                if m.key and isinstance(m.value,str):
                                    key=k+':'+m.key; self.mods[key]=path
                                    try: self.samples[key].append({'value':float(m.value),'scope':scope,'organization':n.key,'trait':val(children(t),'token','initial_trait'),'source':path})
                                    except ValueError: pass
        elif '/equipment_groups/' in '/'+low:
            for n in ns:
                if n.key: self.groups[n.key]=words(children(n),'equipment_type')
        elif '/equipment/' in '/'+low:
            for n in ns:
                if n.key in ('equipments','duplicate_archetypes'):
                    for e in children(n):
                        if e.key:
                            from scope091 import metadata
                            self.equipment[e.key]=path; self.equipment_meta[e.key]=metadata(e,n.key,path)
        elif '/states/' in '/'+low:
            for n in ns:
                if n.key=='state':
                    sid=val(children(n),'id')
                    if sid.isdigit():self.states[sid]=path
        elif '/country_tags/' in '/'+low:
            for n in ns:
                if re.fullmatch(r'[A-Z0-9]{3}',n.key) and isinstance(n.value,str):self.country_tags[n.key]=path
        elif '/technologies/' in '/'+low:
            for n in ns:
                if n.key=='technologies':
                    for tech in children(n):
                        if tech.key and not tech.key.startswith('@') and isinstance(tech.value,list):self.technology_ids[tech.key]=path
            for n in walk(ns):
                if n.key=='categories':
                    for c in children(n):
                        if not c.key and isinstance(c.value,str): self.categories[c.value]=path
    def _snapshot(self):
        out={k:getattr(self,k) for k in self.CACHE_FIELDS}
        out['org']={k:{**v,'tokens':sorted(v['tokens'])} for k,v in self.org.items()}
        out.update(mio_icons=sorted(self.mio_icons),errors=self.errors,files=self.files)
        return out
    def _merge(self,data,game=False):
        if game:
            # Base game definitions are fallbacks, MD always wins.
            for k,tex in data['icon_paths'].items():
                if k in self.icons or k in self.mio_icons or 'mio' in k.lower() or 'military_industrial_organization' in tex.lower() or k.startswith('GFX_military_industrial_organization_'):
                    self.icon_paths.setdefault(k,tex);self.icons.setdefault(k,data['icons'][k])
            return
        for k in ('equipment','equipment_meta','groups','categories','icons','icon_paths','mods','states','country_tags','technology_ids'):getattr(self,k).update(data[k])
        for k,v in data['org'].items():self.org[k]={**v,'tokens':set(v['tokens'])}
        for k,v in data['samples'].items():self.samples[k].extend(v)
        from edit060 import unescape_loc
        for path,entries in data['loc_files'].items():
            self.loc_files[path]=entries
            for key,value in entries.items():self.loc[key]=unescape_loc(value);self.loc_sources.setdefault(key,[]).append(path)
        self.mio_icons.update(data['mio_icons']);self.errors.extend(data['errors']);self.files+=data['files']
    @staticmethod
    def _signature(p):
        st=p.stat();return [st.st_size,st.st_mtime_ns,st.st_ctime_ns]
    def scan(self,root,game_root=None,cache_path=None,full=False):
        started=time.perf_counter();self.reset();root=pathlib.Path(root).expanduser().resolve();self.asset_root=root;self.game_root=pathlib.Path(game_root).resolve() if game_root else None;h=hashlib.sha256()
        if not root.is_dir():raise ValueError('Source folder does not exist')
        identity=[str(root),str(self.game_root or '')];cached={};cache=pathlib.Path(cache_path) if cache_path else None
        if cache and not full:
            try:
                if cache.stat().st_size>256*1024*1024:raise ValueError('Cache too large')
                data=json.loads(cache.read_text(encoding='utf-8'))
                if data.get('schema')==self.CACHE_SCHEMA and data.get('identity')==identity and isinstance(data.get('entries'),dict):cached=data['entries']
            except (OSError,ValueError,TypeError,KeyError,AttributeError):pass
        records={};hits=misses=0
        def process(key,p,reader,game=False):
            nonlocal hits,misses
            sig=self._signature(p);entry=cached.get(key)
            if isinstance(entry,dict) and entry.get('signature')==sig:
                try:
                    # Snapshot shape checked before merging, corrupt cache falls back to parse.
                    d=entry['data'];assert all(isinstance(d[k],dict) for k in self.CACHE_FIELDS);assert isinstance(d['mio_icons'],list) and isinstance(d['errors'],list) and isinstance(d['files'],int);assert isinstance(entry['digest'],str)
                    assert all(isinstance(v,dict) and isinstance(v['tokens'],list) for v in d['org'].values())
                    assert all(isinstance(v,list) for v in d['samples'].values()) and all(isinstance(v,dict) for v in d['loc_files'].values())
                    if game:assert all(k in d['icons'] for k in d['icon_paths'])
                except (KeyError,TypeError,AssertionError):entry=None
            else:entry=None
            if entry is None:
                part=Catalogue();digest=hashlib.sha256()
                for name,b in reader():
                    digest.update(name.encode());digest.update(b)
                    if game:
                        text=b.decode('utf-8-sig',errors='replace')
                        for block in re.finditer(r'\bspriteType\s*=\s*\{([^{}]*)\}',text,re.I):
                            nm=re.search(r'\bname\s*=\s*"?(GFX_[\w.\-]+)"?',block[1]); tex=re.search(r'\btexturefile\s*=\s*"([^"\r\n]+)"',block[1],re.I)
                            if nm and tex:part.icon_paths.setdefault(nm[1],tex[1]);part.icons.setdefault(nm[1],name)
                    else:part._index_input(name,b)
                entry={'signature':sig,'digest':digest.hexdigest(),'data':part._snapshot()};misses+=1
            else:hits+=1
            records[key]=entry;self._merge(entry['data'],game);h.update(key.encode());h.update(entry['digest'].encode())
        def archive(p):
            with zipfile.ZipFile(p) as z:
                for n in sorted(z.namelist()):
                    if n.lower().endswith(('.txt','.gfx','.yml','.yaml')):yield n,z.read(n)
        for p in sorted(root.glob('*.zip')):process('zip:'+p.name,p,lambda p=p:archive(p))
        # Avoid traversing .git, which can contain thousands of unrelated files. Other
        # directories remain discoverable for nonstandard mod layouts.
        paths=[]
        for directory,dirs,files in os.walk(root):
            dirs[:]=[d for d in dirs if d.lower() not in ('.git','node_modules','__pycache__')]
            parent=pathlib.Path(directory);parts=parent.relative_to(root).parts
            if not self.SOURCE_DIRS.intersection(x.lower() for x in parts):continue
            # Filter names before constructing paths; retain traversal and sorted merge order.
            for name in files:
                if not name.lower().endswith(('.txt','.gfx','.yml','.yaml')):continue
                p=parent/name
                if p.suffix.lower() in ('.txt','.gfx','.yml','.yaml') and p.is_file():paths.append(p)
        for p in sorted(paths):
            rel=p.relative_to(root).as_posix();process('file:'+rel,p,lambda p=p,rel=rel:((rel,p.read_bytes()),))
        if self.game_root and self.game_root.is_dir():
            for p in sorted(set((self.game_root/'interface').glob('*.gfx')) | set((self.game_root/'interface'/'military_industrial_organization').rglob('*.gfx'))):
                process('game:'+p.relative_to(self.game_root).as_posix(),p,lambda p=p:((str(p),p.read_bytes()),),True)
        self.fingerprint=h.hexdigest()
        from scope091 import finalize
        finalize(self)
        # Reuse unchanged entries on subsequent launches. Best effort, atomic writes.
        if cache and (misses or set(records)!=set(cached) or full or not cache.exists()):
            tmp=None
            try:
                cache.parent.mkdir(parents=True,exist_ok=True)
                with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=cache.parent,delete=False) as f:
                    tmp=pathlib.Path(f.name);json.dump({'schema':self.CACHE_SCHEMA,'identity':identity,'entries':records},f,separators=(',',':'),ensure_ascii=False)
                os.replace(tmp,cache)
            except (OSError,ValueError,TypeError):pass
            finally:
                if tmp and tmp.exists():
                    try:tmp.unlink()
                    except OSError:pass
        self.scan_stats={'cache_hits':hits,'parsed_inputs':misses,'scan_ms':round((time.perf_counter()-started)*1000)}
        return self.summary()
    def _texture_candidates(self,key):
        if key in self.icon_file_cache:return self.icon_file_cache[key]
        ref=self.icon_paths.get(key);found=[]
        if ref:
            for root in (self.asset_root,self.game_root):
                if not root:continue
                p=(root/ref.replace('\\','/')).resolve()
                if p.is_relative_to(root) and p.is_file():found.append(p)
        self.icon_file_cache[key]=tuple(found);return self.icon_file_cache[key]
    def texture_file(self,key):
        paths=self._texture_candidates(key);return paths[0] if paths else None
    def icon_preview(self,key):
        if key in self.icon_cache:
            self.icon_cache.move_to_end(key)
            return self.icon_cache[key]
        ref=self.icon_paths.get(key); result={'status':'undefined' if key not in self.icons else 'texture unavailable','path':ref or ''}
        if ref:
            for p in self._texture_candidates(key):
                try:
                    if p.stat().st_size>16*1024*1024:raise ValueError('Texture too large')
                    if p.suffix.lower()=='.png':
                        data=p.read_bytes()
                        if not data.startswith(b'\x89PNG\r\n\x1a\n'):raise ValueError('Invalid PNG header')
                    else:
                        from PIL import Image
                        with Image.open(p) as im:
                            im=im.convert('RGBA');im.thumbnail((96,96));buf=io.BytesIO();im.save(buf,format='PNG');data=buf.getvalue()
                    if len(data)>512*1024:raise ValueError('Preview too large')
                    result={'status':'resolved','path':ref,'data':'data:image/png;base64,'+base64.b64encode(data).decode('ascii')};break
                except ImportError:result['status']='Pillow required for DDS/TGA';break
                except Exception:result['status']='Texture decode failed'
        # Bound decoded preview memory; evicted icons are resolved on demand.
        cost=len(result.get('data',''))
        self.icon_cache[key]=result;self.icon_cache_bytes+=cost
        while len(self.icon_cache)>2048 or self.icon_cache_bytes>32*1024*1024:
            _,old=self.icon_cache.popitem(last=False)
            self.icon_cache_bytes-=len(old.get('data',''))
        return result
    def decorate(self,info):
        info['display_name']=self.loc.get(info['name'],info['name']);info['scope_catalogue_revision']=self.fingerprint
        for h in info.get('headers',[]): h['label']=self.loc.get(h['text'],h['text']); h['localized']=h['text'] in self.loc; h['loc_sources']=self.loc_sources.get(h['text'],[])
        for t in info['traits']:
            key=t['name']; t['localized']=key in self.loc; t['display_name']=self.loc.get(key,key);t['description']=self.loc.get(key+'_desc',''); t['loc_sources']=self.loc_sources.get(key,[]); t['desc_sources']=self.loc_sources.get(key+'_desc',[]);t['preview']=self.icon_preview(t['icon'])
        return info
    def summary(self): return {'files':self.files,'organizations':len(self.org),'equipment':len(self.equipment),'groups':len(self.groups),'categories':len(self.categories),'icons':len(self.icons),'modifiers':len(self.mods),'localization':len(self.loc),'errors':self.errors,'fingerprint':self.fingerprint,**self.scan_stats}
    def expand(self,items):
        from scope091 import expand
        return expand(self,items)
    def resolve(self,text,stack=(),parsed=None):
        n=parsed if parsed is not None else parse(text)[0]; a=children(n); inherited=[]; warnings=[]
        for x in a:
            if x.key=='include':
                ref=str(x.value)
                if ref in stack or ref==n.key: warnings.append('Include cycle: '+ref)
                elif ref in self.org:
                    r,w=self.resolve(self.org[ref]['text'],stack+(n.key,)); inherited.extend(r); warnings+=w
                else:warnings.append('Missing include: '+ref)
        # Explicit child fields override inherited scalar/list fields; inherited traits are read-only preview.
        keys={x.key for x in a if x.key not in ('include','trait','tree_header_text')}
        return [x for x in inherited if x.key not in keys]+a,warnings
    def suggestions(self,scope,query=''):
        expanded=self.expand(scope); out=[]
        for key,samples in self.samples.items():
            if query.lower() not in key.lower():continue
            matched=[s for s in samples if key.startswith('organization_modifier:') or (expanded and self.expand(s['scope']) & expanded)]
            if not matched:continue
            vals=[x['value'] for x in matched]; out.append({'key':key,'count':len(vals),'median':statistics.median(vals),'min':min(vals),'max':max(vals),'examples':matched[:3]})
        return sorted(out,key=lambda a:(-a['count'],a['key']))

def inspect(text,cat):
    ns=parse(text)
    if len(ns)!=1 or not ns[0].key or not isinstance(ns[0].value,list): raise ValueError('Expected exactly one MIO block')
    org=ns[0]; direct=children(org); effective,warnings=cat.resolve(text,parsed=org); errors=[]; notices=list(warnings); traits=[]; by={}; pos={}; active=[]
    scope=words(effective,'equipment_type'); scope_exp=cat.expand(scope)
    for e in scope:
        if e not in cat.equipment and e not in cat.groups: notices.append('Unverified equipment: '+e)
    for c in words(effective,'research_categories'):
        if c not in cat.categories: notices.append('Unverified research category: '+c)
    icon=val(effective,'icon');
    if icon and icon not in cat.icons: notices.append('Unverified organization icon: '+icon)
    if not get(effective,'allowed'): errors.append('Missing allowed block')
    for n in effective:
        if n.key not in ('trait','initial_trait'):continue
        a=children(n); token=val(a,'token','__initial__' if n.key=='initial_trait' else ''); p=get(a,'position'); parents=[]; rule=[]
        for k in ('all_parents','any_parent'):
            pp=words(a,k)
            if pp: rule.append({'tokens':pp,'needed':len(pp) if k=='all_parents' else 1,'kind':k}); parents+=pp
        for pp in a:
            if pp.key=='parent':
                ids=words(children(pp),'traits'); need=number(val(children(pp),'num_parents_needed','1'),1); rule.append({'tokens':ids,'needed':need,'kind':'parent'}); parents+=ids
        if not token:errors.append('Trait missing token')
        if token in by:errors.append('Duplicate trait: '+token)
        t={'id':token,'name':val(a,'name',token),'icon':val(a,'icon'),'x':number(val(children(p),'x')) if p else 0,'y':number(val(children(p),'y')) if p else 0,'relative':val(a,'relative_position_id'),'parents':parents,'rules':rule,'exclusive':words(a,'mutually_exclusive'),'scope':words(a,'limit_to_equipment_type'),'bonuses':{},'initial':n.key=='initial_trait','editable':any(n is x for x in direct),'start':n.start,'end':n.end,'conditional':bool(get(a,'available') or get(a,'visible')),'special_background':val(a,'special_trait_background')=='yes'}
        t['raw']=text[n.start:n.end] if t['editable'] else ''
        if t['scope'] and not cat.expand(t['scope'])<=scope_exp: errors.append(token+': scope outside organization equipment')
        if t['icon'] and t['icon'] not in cat.icons: notices.append(token+': unverified icon '+t['icon'])
        for k in BONUS:
            bn=get(a,k)
            if bn:
                t['bonuses'][k]={x.key:x.value for x in children(bn) if x.key}
                for m,v in t['bonuses'][k].items():
                    if k+':'+m not in cat.mods: notices.append(token+': unverified modifier '+k+':'+m)
                    try: float(v)
                    except (ValueError,TypeError): notices.append(token+': nonnumeric modifier '+m)
        traits.append(t); by[token]=t
    def xy(t,seen):
        if t['id'] in seen: raise ValueError('Relative position cycle: '+t['id'])
        x,y=t['x'],t['y']; r=t['relative']
        if r:
            if r not in by: raise ValueError('Missing relative position: '+r)
            a,b=xy(by[r],seen|{t['id']}); x+=a;y+=b
        return x,y
    for t in traits:
        try: t['ax'],t['ay']=xy(t,set())
        except ValueError as e: errors.append(str(e));t['ax'],t['ay']=t['x'],t['y']
        if not t['initial']:
            p=(t['ax'],t['ay']);
            if p in pos: errors.append('Position collision: '+t['id']+' / '+pos[p])
            pos[p]=t['id']; active.append(t)
        for p in t['parents']+t['exclusive']:
            if p not in by:errors.append(t['id']+': missing dependency '+p)
        for p in t['exclusive']:
            if p in by and t['id'] not in by[p]['exclusive']: errors.append(t['id']+': asymmetric exclusion '+p)
        for r in t['rules']:
            if r['needed']<1 or r['needed']>len(r['tokens']) or r['needed']%1: errors.append(t['id']+': invalid parent count')
    def cycle(t,seen,done):
        if t in seen:return True
        if t in done or t not in by:return False
        if any(cycle(p,seen|{t},done) for p in by[t]['parents']):return True
        done.add(t);return False
    done=set()
    for t in traits:
        if cycle(t['id'],set(),done):errors.append('Prerequisite cycle involving '+t['id']);break
    if any(t['conditional'] for t in traits):notices.append('Runtime visibility/availability triggers not evaluated.')
    headers=[{'text':val(children(n),'text'),'x':number(val(children(n),'x')),'editable':any(n is d for d in direct),'start':n.start,'end':n.end} for n in effective if n.key=='tree_header_text']
    return {'settings_signature':hashlib.sha256('\n'.join(text[n.start:n.end] for n in direct if n.key not in ('trait','tree_header_text','equipment_type')).encode('utf-8')).hexdigest(),'headers':headers,'id':org.key,'name':val(effective,'name',org.key),'scope':scope,'categories':words(effective,'research_categories'),'icon':icon,'capacity':val(effective,'task_capacity'),'traits':traits,'errors':list(dict.fromkeys(errors)),'warnings':list(dict.fromkeys(notices)),'includes':words(direct,'include') or [str(x.value) for x in direct if x.key=='include']}

def balance(info,cat,selected):
    selected=set(selected); by={t['id']:t for t in info['traits']}; unknown=selected-by.keys(); issues=['Unknown selection: '+x for x in sorted(unknown)]; totals=collections.defaultdict(float); outliers=[]; active=selected|{t['id'] for t in info['traits'] if t['initial']}
    for t in info['traits']:
        for k,mods in t['bonuses'].items():
            for m,v in mods.items():
                try:v=float(v)
                except (ValueError,TypeError):continue
                suggestions=cat.suggestions(t['scope'] or info['scope'],m)
                match=next((x for x in suggestions if x['key']==k+':'+m),None)
                if match and (v<match['min'] or v>match['max']):outliers.append({'trait':t['id'],'key':k+':'+m,'value':v,'min':match['min'],'max':match['max']})
                if t['id'] in active:
                    for e in (['ORGANIZATION'] if k=='organization_modifier' else sorted(cat.expand(t['scope'] or info['scope']))):totals[(e,k,m)]+=v
        if t['id'] not in active:continue
        if any(len(set(r['tokens']) & active)<r['needed'] for r in t['rules']):issues.append(t['id']+': prerequisites not satisfied')
        if set(t['exclusive']) & active:issues.append(t['id']+': exclusive conflict')
    return {'selected':len(selected),'total_traits':len([t for t in info['traits'] if not t['initial']]),'issues':issues,'outliers':outliers,'totals':[{'scope':e,'block':k,'modifier':m,'sum':round(v,8)} for (e,k,m),v in sorted(totals.items())], 'note':'Raw additive preview only; not engine stacking or runtime trigger simulation.'}

def patch_trait(text,cat,token,raw=None,x=None,y=None):
    info=inspect(text,cat); t=next((a for a in info['traits'] if a['id']==token and a['editable']),None)
    if not t:raise ValueError('Trait is inherited or missing; edit its source organization instead')
    if raw is None:
        raw=t['raw']; n=parse(raw)[0]; p=get(children(n),'position')
        dx=t['ax']-t['x'];dy=t['ay']-t['y']; new='{ x = '+str(int(x-dx))+' y = '+str(int(y-dy))+' }'
        if p:raw=raw[:p.vs]+new+raw[p.ve:]
        else:raw=raw[:-1]+'\n\tposition = '+new+'\n}'
    if raw.strip():
        a=parse(raw)
        if len(a)!=1 or a[0].key not in ('trait','initial_trait'):raise ValueError('Expected one trait or initial_trait block')
    result=text[:t['start']]+raw+text[t['end']:]; inspect(result,cat);return result


def detach_include(text,cat):
    """Explicitly materialize one simple generic template, leaving original source untouched."""
    org=parse(text)[0]; direct=children(org); inc=[x for x in direct if x.key=='include']
    if len(inc)!=1 or not isinstance(inc[0].value,str):raise ValueError('Detach supports exactly one simple include')
    ref=inc[0].value
    if ref not in cat.org:raise ValueError('Unknown include: '+ref)
    base=cat.org[ref]['text']; inherited=children(parse(base)[0])
    if any(n.key=='include' for n in inherited):raise ValueError('Nested include requires manual review')
    if any(n.key in ('trait','tree_header_text','initial_trait') for n in direct):raise ValueError('Existing local traits or headers require manual merge')
    keys={n.key for n in direct if n.key!='include'}
    parts=[base[n.start:n.end] for n in inherited if n.key not in keys]
    result=text[:inc[0].start]+('\n\t'.join(parts))+text[inc[0].end:]
    a,b=inspect(text,cat),inspect(result,cat)
    fields=('id','name','scope','categories','icon','capacity')
    if any(a[k]!=b[k] for k in fields):raise ValueError('Detach changed effective organization fields')
    tf=('id','name','ax','ay','parents','rules','exclusive','scope','bonuses','icon','conditional')
    if [{k:t[k] for k in tf} for t in a['traits']] != [{k:t[k] for k in tf} for t in b['traits']]:raise ValueError('Detach changed trait semantics')
    return result
