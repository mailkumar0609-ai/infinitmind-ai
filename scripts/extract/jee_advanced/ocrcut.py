import json,glob,subprocess,os,re
from concurrent.futures import ThreadPoolExecutor
def f(p):
    o=p[:-4]+'.txt'
    if os.path.exists(o) and os.path.getmtime(o)>os.path.getmtime(p): return
    t=subprocess.run(['tesseract',p,'-','--psm','4','-l','eng'],capture_output=True,text=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).stdout
    open(o,'w').write(t)
P=sorted(glob.glob('advcut/*/*.png'));list(ThreadPoolExecutor(2).map(f,P));print('done',len(P))
