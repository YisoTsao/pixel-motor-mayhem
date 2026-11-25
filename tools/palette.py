"""Four hand-picked values per Art Direction colour family, dark to light."""
from pathlib import Path
from PIL import Image
import json
families = {
 'race-red':['813838','AC3335','D94B3D','E14E3E'],
 'teal':['264C51','317675','419E9B','8ABDB4'],
 'mustard':['785B39','B58A45','E8B84D','F5D58C'],
 'cream':['A69477','D0C4AE','F5E6C8','FFF2D7'],
 'ink':['233042','263447','314556','4D6570'],
 'asphalt':['3B424F','525A65','697681','8B969A'],
 'caramel':['795641','9A603E','BF7449','DBA475'],
 'grass':['496C54','5D8357','789B60','A6B86F'],
 'sky':['3B6078','729AAB','A8D7DD','D3EBE6'],
 'rubber':['222B32','30353E','424A50','646A6A'],
 'metal':['606F77','879397','A8B1B0','DFE3D4'],
 'plum':['483F57','584766','735A87','A48BAD'],
 'shadow':['2D3B50','374957','465366','6A7D85'],
 'warning':['9A5840','C77941','F39A50','FFD58B'],
}
out=Path('art/materials');out.mkdir(parents=True,exist_ok=True)
swatch=Image.new('RGB',(len(families),4))
for x,tones in enumerate(families.values()):
 for y,rgb in enumerate(tones):
  swatch.putpixel((x,y),tuple(bytes.fromhex(rgb)))
swatch.resize((448,128),Image.Resampling.NEAREST).save(out/'palette.png')
(out/'palette.json').write_text(json.dumps({name:['#'+c for c in colors] for name,colors in families.items()},indent=2)+'\n')
