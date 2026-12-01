import pathlib,sys,tempfile,unittest,zipfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from game_preview085 import GUI,GFX,FOCUS,REFERENCE,layout_from_gui,game_preview_assets,sprite_definition
from PIL import Image

# Minimal fixture containing the exact source identifiers and values.
LAYOUT='''guiTypes = {
 containerWindowType = { name = "industrial_organisation_tree_window" size = { width=945 height=665 }
  background = { name="Background" spriteType="GFX_MIO_details_background" }
  containerWindowType = { name="tree_header" position={x=0 y=11} size={width=945 height=24} }
  containerWindowType = { name="scrollbar_window" position={x=45 y=25}
   containerWindowType = { name="traits_window" position={x=0 y=10} }
  }
 }
 containerWindowType = { name="industrial_organisation_trait_entry" size={width=87 height=117}
  containerWindowType = { name="industrial_organisation_trait_icon"
   buttonType={name="icon_frame" frame=3 position={x=-29 y=-40} quadTextureSprite="GFX_industrial_org_trait_button"}
   iconType={name="trait_icon" position={x=-21 y=-32}}
  }
 }
}'''
SPRITES='''spriteTypes={
 spriteType={name="GFX_industrial_org_trait_button" texturefile="gfx/interface/military_industrial_organization/mio_department_trait.dds" noOfFrames=3}
 spriteType={name="GFX_MIO_details_background" texturefile="gfx/interface/military_industrial_organization/mio_details_background.dds"}
}'''
EXCLUSIVE='''spriteTypes={
 corneredTileSpriteType={name="GFX_focus_exclusive_line1" textureFile="gfx/interface/focusview/focus_exlusive_link_line1.dds" noOfFrames=4}
 spriteType={name="GFX_focus_link_exclusive" textureFile="gfx/interface/focusview/focus_link_exclusive.dds" noOfFrames=3}
}'''
class GamePreview085(unittest.TestCase):
 def test_layout_and_fallback(self):
  self.assertEqual(layout_from_gui(LAYOUT),REFERENCE)
  data=game_preview_assets(Catalogue())
  self.assertEqual(data['layout'],REFERENCE)
  self.assertIn('fallback',data['layoutSource'])
  self.assertTrue(all(a['status']=='unavailable' for a in data['assets'].values()))
 def test_real_sprite_strip_and_mod_precedence(self):
  import base64,io
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d)/'md';game=pathlib.Path(d)/'game';root.mkdir();game.mkdir()
   with zipfile.ZipFile(root/'interface.zip','w') as z:z.writestr(GUI,LAYOUT);z.writestr(GFX,SPRITES);z.writestr(FOCUS,EXCLUSIVE)
   p=pathlib.Path('gfx/interface/military_industrial_organization')
   (root/p).mkdir(parents=True);(game/p).mkdir(parents=True)
   strip=Image.new('RGBA',(174,80))
   for i,c in enumerate(('red','green','blue')):strip.paste(c,(i*58,0,(i+1)*58,80))
   strip.save(game/p/'mio_department_trait.dds')
   Image.new('RGBA',(945,665),'red').save(game/p/'mio_details_background.dds')
   Image.new('RGBA',(945,665),'green').save(root/p/'mio_details_background.dds')
   focus=game/'gfx/interface/focusview';focus.mkdir(parents=True)
   Image.new('RGBA',(40,12),'yellow').save(focus/'focus_exlusive_link_line1.dds')
   Image.new('RGBA',(48,16),'white').save(focus/'focus_link_exclusive.dds')
   cat=Catalogue();cat.scan(root,game)
   data=game_preview_assets(cat);self.assertEqual(data['layoutSource'],'MD archive')
   frame=data['assets']['frame'];self.assertEqual(frame['status'],'resolved');self.assertEqual(frame['origin'],'HOI4 installation')
   pic=frame['frames']['3'];self.assertEqual((pic['width'],pic['height']),(58,80))
   with Image.open(io.BytesIO(base64.b64decode(pic['data'].split(',')[1]))) as im:self.assertEqual(im.getpixel((0,0)),(0,0,255,255))
   self.assertEqual(data['assets']['background']['origin'],'MD workspace')
   self.assertEqual(data['assets']['exclusiveLine']['status'],'resolved')
   self.assertEqual(data['assets']['exclusiveLine']['frames']['1']['width'],10)
   self.assertEqual(set(data['assets']['exclusiveArrow']['frames']),{'1','2','3'})
 def test_traversal_and_unsupported_layout(self):
  with self.assertRaises(ValueError):sprite_definition(SPRITES.replace('gfx/interface/','gfx/../'),'GFX_industrial_org_trait_button')
  with self.assertRaises(ValueError):layout_from_gui(LAYOUT.replace('width=87','width=0'))
  self.assertEqual(sprite_definition(EXCLUSIVE,'GFX_focus_exclusive_line1'),('gfx/interface/focusview/focus_exlusive_link_line1.dds',4))
if __name__=='__main__':unittest.main()
