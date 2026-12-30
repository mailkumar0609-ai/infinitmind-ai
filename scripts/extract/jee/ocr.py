import json,glob,os,subprocess
from concurrent.futures import ThreadPoolExecutor
os.environ['OMP_THREAD_LIMIT']='1'
fs=sorted(glob.glob('out/img/*.png'))
def f(p):
    return os.path.basename(p)[:-4], subprocess.run(['tesseract',p,'-','-l','eng','--psm','6'],capture_output=True,text=True).stdout
with ThreadPoolExecutor(3) as ex: r=dict(ex.map(f,fs))
json.dump(r,open('ocr.json','w'))
