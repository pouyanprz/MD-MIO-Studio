"""Read-only asset resolver for the MIO tree preview.

Reference: MD interface/military_industrial_organization/industrial_organization_detail.gui
and industrial_organization_policies_and_traits_icons.gfx. No artwork is bundled.
The game generates connections and state-dependent UI in its executable;
this module reads only explicit layout and sprite definitions.
"""
import base64, io, pathlib, zipfile
from core import parse, walk, children, get, val

GUI='interface/military_industrial_organization/industrial_organization_detail.gui'
GFX='interface/military_industrial_organization/industrial_organization_policies_and_traits_icons.gfx'
FOCUS='interface/nationalfocusview.gfx'
# Verified reference values, used only with a clearly labelled fallback.
REFERENCE={'treeW':945,'treeH':665,'entryW':87,'entryH':117,'scrollX':45,'scrollY':25,
           'traitsX':0,'traitsY':10,'headerY':11,'headerH':24,'frameX':-29,'frameY':-40,
           'iconX':-21,'iconY':-32,'frame':3}
DEFINITIONS={
    'background':(GFX,'GFX_MIO_details_background','gfx/interface/military_industrial_organization/mio_details_background.dds',(1,)),
    'frame':(GFX,'GFX_industrial_org_trait_button','gfx/interface/military_industrial_organization/mio_department_trait.dds',(3,)),
    'exclusiveLine':(FOCUS,'GFX_focus_exclusive_line1','gfx/interface/focusview/focus_exlusive_link_line1.dds',(1,)),
    'exclusiveArrow':(FOCUS,'GFX_focus_link_exclusive','gfx/interface/focusview/focus_link_exclusive.dds',(1,2,3)),
}
MAX_DEFINITION=4*1024*1024
MAX_TEXTURE=24*1024*1024

def within(root,relative):
    if not root:return None
    root=pathlib.Path(root).resolve()
    p=(root/relative.replace('\\','/')).resolve()
    return p if p.is_relative_to(root) and p.is_file() else None

def read_definition(cat,relative):
    # Same precedence as the catalogue: loose MD files override archives,
    # and the game installation is a fallback. Never extract archives.
    p=within(cat.asset_root,relative)
    if p:
        if p.stat().st_size>MAX_DEFINITION:raise ValueError('Interface definition too large')
        return p.read_text(encoding='utf-8-sig',errors='strict'),'MD workspace'
    if cat.asset_root:
        for archive in sorted(pathlib.Path(cat.asset_root).glob('*.zip'),reverse=True):
            try:
                with zipfile.ZipFile(archive) as z:
                    member=z.getinfo(relative)
                    if member.file_size>MAX_DEFINITION:raise ValueError('Interface definition too large')
                    return z.read(member).decode('utf-8-sig'),'MD archive'
            except (KeyError,zipfile.BadZipFile,OSError):continue
    p=within(cat.game_root,relative)
    if p:
        if p.stat().st_size>MAX_DEFINITION:raise ValueError('Interface definition too large')
        return p.read_text(encoding='utf-8-sig',errors='strict'),'HOI4 installation'
    return None,None

def named(nodes,name):
    matches=[n for n in nodes if val(children(n),'name')==name]
    if len(matches)!=1:raise ValueError('Missing or ambiguous GUI element: '+name)
    return matches[0]

def integer(nodes,key,lo,hi):
    v=int(val(nodes,key))
    if not lo<=v<=hi:raise ValueError('Unsupported layout value: '+key)
    return v

def pair(n,key,x,y,lo,hi):
    field=get(children(n),key)
    if not field:raise ValueError('Missing GUI field: '+key)
    return integer(children(field),x,lo,hi),integer(children(field),y,lo,hi)

def layout_from_gui(text):
    nodes=list(walk(parse(text)))
    tree=named(nodes,'industrial_organisation_tree_window')
    entry=named(nodes,'industrial_organisation_trait_entry')
    header=named(children(tree),'tree_header')
    scroll=named(children(tree),'scrollbar_window')
    traits=named(children(scroll),'traits_window')
    icon_container=named(children(entry),'industrial_organisation_trait_icon')
    frame=named(children(icon_container),'icon_frame')
    icon=named(children(icon_container),'trait_icon')
    background=named(children(tree),'Background')
    if val(children(background),'spriteType')!='GFX_MIO_details_background' or val(children(frame),'quadTextureSprite')!='GFX_industrial_org_trait_button':
        raise ValueError('Unsupported MIO tree or trait sprite definition')
    tw,th=pair(tree,'size','width','height',100,4096)
    ew,eh=pair(entry,'size','width','height',20,512)
    sx,sy=pair(scroll,'position','x','y',-512,512)
    tx,ty=pair(traits,'position','x','y',-512,512)
    _,hy=pair(header,'position','x','y',-512,512)
    _,hh=pair(header,'size','width','height',1,4096)
    fx,fy=pair(frame,'position','x','y',-512,512)
    ix,iy=pair(icon,'position','x','y',-512,512)
    return dict(treeW=tw,treeH=th,entryW=ew,entryH=eh,scrollX=sx,scrollY=sy,traitsX=tx,traitsY=ty,
                headerY=hy,headerH=hh,frameX=fx,frameY=fy,iconX=ix,iconY=iy,frame=integer(children(frame),'frame',1,16))

def sprite_definition(text,key):
    matches=[n for n in walk(parse(text)) if n.key.lower() in ('spritetype','corneredtilespritetype') and val(children(n),'name')==key]
    if len(matches)!=1:raise ValueError('Missing or ambiguous sprite: '+key)
    fields={n.key.lower():n.value for n in children(matches[0]) if isinstance(n.value,str)}
    path=fields.get('texturefile','').strip('"').replace('\\','/')
    # Definitions are local, but only relative gfx paths are permitted.
    if not path.startswith('gfx/') or '..' in pathlib.PurePosixPath(path).parts or ':' in path:
        raise ValueError('Unsupported sprite texture path')
    count=int(fields.get('noofframes','1'))
    if not 1<=count<=32:raise ValueError('Unsupported sprite frame count')
    return path,count

def png_frame(im):
    buf=io.BytesIO();im.save(buf,format='PNG');data=buf.getvalue()
    if len(data)>8*1024*1024:raise ValueError('Preview texture exceeds PNG limit')
    return {'width':im.width,'height':im.height,'data':'data:image/png;base64,'+base64.b64encode(data).decode('ascii')}

def resolve_sprite(cat,definition,key,expected_path,frames,cache):
    result={'sprite':key,'path':expected_path,'status':'unavailable','frames':{}}
    try:
        # Use the actual indexed definition when it overrides the reference file.
        source=cat.icons.get(key)
        if source:
            p=pathlib.Path(source)
            if p.is_absolute():
                for root in (cat.asset_root,cat.game_root):
                    if root and p.is_relative_to(root):
                        source=p.relative_to(root).as_posix();break
                else:source=None
            if source and str(source).startswith('interface/') and str(source).lower().endswith('.gfx'):
                definition=str(source)
        if definition not in cache:cache[definition]=read_definition(cat,definition)
        text,origin=cache[definition]
        if text is None:raise ValueError('Sprite definition unavailable: '+definition)
        path,count=sprite_definition(text,key);result['path']=path
        if key in cat.icon_paths and cat.icon_paths[key].replace('\\','/')!=path:
            raise ValueError('Sprite definition differs from indexed source; Rescan')
        if any(f>count or f<1 for f in frames):raise ValueError('Requested sprite frame unavailable')
        texture=None
        for root,origin in ((cat.asset_root,'MD workspace'),(cat.game_root,'HOI4 installation')):
            texture=within(root,path)
            if texture:break
        if not texture:raise ValueError('Texture missing')
        if texture.stat().st_size>MAX_TEXTURE:raise ValueError('Texture too large')
        from PIL import Image
        with Image.open(texture) as im:
            if im.width<1 or im.height<1 or im.width>4096 or im.height>4096 or im.width*im.height>8*1024*1024 or im.width%count:
                raise ValueError('Unsupported horizontal sprite strip dimensions')
            im=im.convert('RGBA');width=im.width//count
            result['frames']={str(f):png_frame(im.crop(((f-1)*width,0,f*width,im.height))) for f in frames}
        result.update(status='resolved',origin=origin)
    except ImportError:result['reason']='Pillow required to decode game textures'
    except (OSError,ValueError,TypeError,KeyError,RuntimeError,zipfile.BadZipFile,UnicodeError,OverflowError) as e:
        # Do not leak absolute workstation paths from IO errors.
        result['reason']=str(e) if isinstance(e,ValueError) else 'Texture or definition could not be decoded'
    return result

def game_preview_assets(cat):
    layout=dict(REFERENCE);source='MD reference fallback';warnings=[]
    try:
        text,origin=read_definition(cat,GUI)
        if text is None:raise ValueError('GUI definition not found')
        layout=layout_from_gui(text);source=origin
    except (OSError,ValueError,TypeError,KeyError,UnicodeError,zipfile.BadZipFile):
        warnings.append('Actual GUI definition unavailable or unsupported; using verified MD reference dimensions.')
    cache={};assets={}
    for name,(definition,key,path,frames) in DEFINITIONS.items():
        assets[name]=resolve_sprite(cat,definition,key,path,(layout['frame'],) if name=='frame' else frames,cache)
    return {'layout':layout,'layoutSource':source,'layoutPath':GUI,'assets':assets,'warnings':warnings,
            'note':'Static tree approximation: actual source sprites when resolved; grid pitch inferred from entry size, runtime connections, game fonts, conditions and state not evaluated.'}
