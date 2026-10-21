"""Crop dashed page border, then OCR. usage: python3 crop_ocr.py YEAR FIRSTPAGE LASTPAGE"""
import sys, subprocess, os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
y, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
d = f'/home/claude/pyq/scan/{y}'
def job(p):
    src = f'{d}/pg-{p:02d}.png'
    if not os.path.exists(src): return
    im = Image.open(src); w, h = im.size
    im.crop((int(w*.055), int(h*.04), int(w*.945), int(h*.93))).save(f'{d}/c-{p:02d}.png')
    subprocess.run(['tesseract', f'{d}/c-{p:02d}.png', f'{d}/pg-{p:02d}', '--psm', '4', '-l', 'eng'], capture_output=True)
with ThreadPoolExecutor(2) as ex: list(ex.map(job, range(a, b+1)))
print('ok', y)
