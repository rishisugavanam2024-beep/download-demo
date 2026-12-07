"""Build publisher-side displays for the bundled synthetic catalogue."""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
from docx import Document
from pptx import Presentation
from openpyxl import load_workbook
import zipfile, subprocess, os
root=Path(__file__).parent
out=root/'runner-previews'
out.mkdir(exist_ok=True)
for f in (root/'samples').iterdir():
    ext=f.suffix[1:]
    def dest(extension):return out/(f.name+'.'+extension)
    if ext in ('tif','tiff'):Image.open(f).save(dest('png'))
    elif ext=='pdf':subprocess.run(['pdftoppm','-singlefile','-scale-to','1100','-png',str(f),str(out/f.name)],check=True)
    elif ext in ('avi','mkv','mp4'):subprocess.run([os.environ['FFMPEG'],'-loglevel','error','-y','-i',str(f),'-c:v','libvpx-vp9','-an',str(dest('webm'))],check=True)
    elif ext in ('obj','stl','dxf'):
        # Orthographic preview of the supplied single-face and line fixtures.
        lines=f.read_text().splitlines()
        if ext=='dxf':
            fields=dict(zip(lines[::2],lines[1::2]))
            vertices=[(float(fields['10']),float(fields['20'])),(float(fields['11']),float(fields['21']))]
        else:
            prefix='v ' if ext=='obj' else 'vertex '
            vertices=[tuple(map(float,line.strip().split()[1:3])) for line in lines if line.strip().startswith(prefix)]
        img=Image.new('RGB',(480,360),'#173938'); draw=ImageDraw.Draw(img)
        points=[(60+int(x*110),300-int(y*110)) for x,y in vertices]
        if len(points)>2:draw.polygon(points,fill='#285e57',outline='#a8efd7')
        else:draw.line(points,fill='#a8efd7',width=3)
        draw.text((24,18),f.stem.replace('-',' ').upper()+'  /  XY',fill='white');img.save(dest('png'))
    elif ext=='docx':dest('txt').write_text('\n'.join(p.text for p in Document(f).paragraphs))
    elif ext=='pptx':dest('txt').write_text('\n'.join(s.text for slide in Presentation(f).slides for s in slide.shapes if s.has_text_frame))
    elif ext=='xlsx':dest('txt').write_text('\n'.join('\t'.join(map(str,row)) for row in load_workbook(f,read_only=True).active.values))
    elif ext=='zip':dest('txt').write_text('\n'.join(zipfile.ZipFile(f).namelist()))
    elif ext=='npy':dest('txt').write_text(str(np.load(f,allow_pickle=False)))
    elif ext=='npz':
        with np.load(f,allow_pickle=False) as a:dest('txt').write_text('\n'.join(k+'\n'+str(a[k]) for k in a.files))
