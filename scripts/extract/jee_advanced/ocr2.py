# OCR image-only pages inside text PDFs; and find margin numbers that OCR missed
import json,glob,os,subprocess,csv,io
from concurrent.futures import ThreadPoolExecutor
def f(p):
    d=json.load(open(p))
    if len(d['txt'])>25 or d['ocr']: return 0
    t=subprocess.run(['tesseract',p[:-4]+'png','-','--psm','4','-l','eng','tsv'],capture_output=True,text=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).stdout
    for r in csv.DictReader(io.StringIO(t),delimiter='\t',quoting=csv.QUOTE_NONE):
        if r['text'] and r['text'].strip() and r['level']=='5': d['ocr'].append([int(r['left']),int(r['top']),int(r['width']),int(r['height']),r['text'],''])
    json.dump(d,open(p,'w'));return 1
print(sum(ThreadPoolExecutor(2).map(f,glob.glob('advpg/*.json'))))
