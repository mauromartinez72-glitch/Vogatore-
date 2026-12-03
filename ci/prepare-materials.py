"""Generate textures from licensed photography and retain the original rock meshes."""
from pathlib import Path
import shutil
import sys
from PIL import Image, ImageEnhance, ImageOps

app = Path(sys.argv[1])
sources = Path(sys.argv[2])
media = app/"media"
target = media/"survey"
target.mkdir(parents=True, exist_ok=True)

def save(image, filename):
    image.thumbnail((2048, 2048))
    image.save(target/filename, "WEBP", quality=94, method=5)

def quad(filename, size, corners, reference_width=880):
    with Image.open(sources/filename) as shot:
        scale = shot.width/reference_width
        points = [axis*scale for pair in corners for axis in pair]
        return shot.convert("RGB").transform(size, Image.Transform.QUAD, points, Image.Resampling.BICUBIC)

for name,size,corners in [
    ('butlers-west',(1700,720),((142,232),(144,297),(422,336),(424,208))),
    ('butlers-centre',(1275,820),((441,205),(441,337),(663,356),(664,190))),
    ('butlers-east',(850,820),((668,205),(664,365),(801,386),(801,198))),
]:
    save(quad("butlers.jpg",size,corners), name+".webp")
save(quad("island.jpg",(1700,465),((583,360),(582,467),(876,503),(876,366))),"seine-quay.webp")
save(quad("marche.jpg",(1500,680),((0,43),(0,155),(270,144),(269,56)),300),"marche-facade.webp")
for prefix,source in [("foreshore","rocky_terrain_02"),("forest","forest_floor")]:
    for label,channel in [("diff","diff"),("normal","nor_gl"),("rough","arm")]:
        with Image.open(sources/source/"textures"/f"{source}_{channel}_2k.jpg") as photo:
            save(photo.convert("RGB"),f"{prefix}-{label}.webp")

for name,path in [
    ("paris-limestone","paris-3d/facade-1.webp"),
    ("paris-parapet","paris-3d/facade-2.webp"),
    ("paris-shutters","paris-3d/facade-3.webp"),
    ("london-stone","riverfront/limehouse-brick.webp"),
    ("london-stucco","riverfront/limehouse-stucco.webp"),
    ("london-brick","river-itinerary/warehouse-arches.webp"),
    ("office","river-itinerary/south-bank.webp"),
    ("london-warehouse","river-itinerary/rotherhithe-windows.webp"),
]:
    with Image.open(media/path) as image:
        save(image.convert("RGB"),name+".webp")
with Image.open(media/"paris-3d/bridge-granite-color.webp") as image:
    save(ImageEnhance.Brightness(ImageOps.grayscale(image)).enhance(.58).convert("RGB"),"slate.webp")

shutil.copytree(sources/"rock_moss_set_01",target/"rock_moss_set_01",dirs_exist_ok=True)
shutil.copy2(sources/"overcast_soil_puresky.hdr",target/"sky.hdr")
