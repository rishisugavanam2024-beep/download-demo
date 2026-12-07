"""Generate synthetic fixtures. Only needed when rebuilding the bundled samples."""
from pathlib import Path
import json, math, struct, wave, subprocess, os, zipfile, sqlite3
from PIL import Image, ImageDraw
import numpy as np
from reportlab.pdfgen.canvas import Canvas
from docx import Document
from pptx import Presentation
from openpyxl import Workbook

root = Path(__file__).parent / 'samples'
ffmpeg = os.environ['FFMPEG']
for idx, name in enumerate(['North Ridge', 'Tidal Basin']):
    stem = name.lower().replace(' ', '-')
    def path(ext): return root / (stem + '.' + ext)
    series = [round(12 + 5 * math.sin(i / 3 + idx), 2) for i in range(24)]
    note = f'{name} survey\nSynthetic hourly readings\nMean reading: {np.mean(series):.2f}\n'
    image = Image.new('RGB', (480, 220), ['#163743', '#392e54'][idx])
    d = ImageDraw.Draw(image)
    d.text((20, 20), name.upper(), fill='white')
    d.line([(20+i*19, 190-v*7) for i,v in enumerate(series)], fill='#8ef2cd', width=4)
    for ext in ['jpg','jpeg','png','gif','bmp','tif','tiff','webp']: image.save(path(ext))
    path('txt').write_text(note)
    path('log').write_text('\n'.join(f'{h:02}:00 INFO reading={v}' for h,v in enumerate(series)))
    path('csv').write_text('hour,reading\n'+''.join(f'{i},{v}\n' for i,v in enumerate(series)))
    path('json').write_text(json.dumps(dict(site=name, readings=series),indent=2))
    path('xml').write_text('<survey site="'+name+'">'+''.join(f'<reading>{v}</reading>' for v in series)+'</survey>')
    path('html').write_text(f'<!doctype html><title>{name}</title><h1>{name}</h1><pre>{note}</pre>')
    path('svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 220"><rect width="480" height="220" fill="#163743"/><text x="20" y="110" fill="white" font-size="32">{name}</text></svg>')
    pdf = Canvas(str(path('pdf'))); pdf.drawString(60,760,name); pdf.drawString(60,728,note.splitlines()[-1]); pdf.save()
    doc = Document(); doc.add_heading(name); doc.add_paragraph(note); doc.save(path('docx'))
    book = Workbook(); sheet = book.active; sheet.append(['hour','reading'])
    for i,v in enumerate(series): sheet.append([i,v])
    book.save(path('xlsx'))
    deck = Presentation(); slide = deck.slides.add_slide(deck.slide_layouts[0]); slide.shapes.title.text=name; slide.placeholders[1].text=note; deck.save(path('pptx'))
    np.save(path('npy'), np.asarray(series)); np.savez(path('npz'), readings=np.asarray(series))
    with zipfile.ZipFile(path('zip'),'w',zipfile.ZIP_DEFLATED) as archive: archive.write(path('csv'),stem+'.csv')
    size = 1+idx
    path('obj').write_text(f'o {stem}\nv 0 0 0\nv {size} 0 0\nv 0 {size} 0\nf 1 2 3\n')
    path('stl').write_text(f'solid {stem}\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex {size} 0 0\nvertex 0 {size} 0\nendloop\nendfacet\nendsolid {stem}\n')
    path('dxf').write_text(f'0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n30\n0\n11\n{size}\n21\n{size}\n31\n0\n0\nENDSEC\n0\nEOF\n')
    with wave.open(str(path('wav')), 'wb') as w:
        w.setparams((1,2,16000,0,'NONE','not compressed')); w.writeframes(b''.join(struct.pack('<h',int(3600*math.sin(i*2*math.pi*(330+idx*110)/16000))) for i in range(32000)))
    def encode(args, ext): subprocess.run([ffmpeg,'-hide_banner','-loglevel','error','-y',*args,str(path(ext))],check=True)
    for ext in ['mp3','flac']: encode(['-i',str(path('wav'))],ext)
    for ext in ['mp4','mkv','avi']: encode(['-loop','1','-i',str(path('png')),'-t','2','-r','10','-c:v','mpeg4' if ext=='avi' else 'libx264','-pix_fmt','yuv420p'],ext)
