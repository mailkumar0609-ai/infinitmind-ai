import json,glob,re,os
def lines(n,i):
    d=json.load(open(f'advpg/{n}_{i}.json'));W=d['txt'] if len(d['txt'])>25 and n[:4] not in('2007','2008','2009','2010') else d['ocr']
    # group words to lines by vertical overlap
    W=sorted(W,key=lambda w:w[1]+w[3]/2);L=[]
    for w in W:
        c=w[1]+w[3]/2
        if L and abs(c-L[-1]['c'])<max(8,min(w[3],L[-1]['h'])*.45): l=L[-1];l['w'].append(w)
        else: L.append(dict(c=c,h=w[3],w=[w]))
    out=[]
    for l in L:
        ws=sorted(l['w'],key=lambda w:w[0]);out.append(dict(x=ws[0][0],y=min(w[1] for w in ws),b=max(w[1]+w[3] for w in ws),t=' '.join(w[4] for w in ws),ws=ws))
    return out,d['w'],d['h']
def pages(n): return len(glob.glob(f'advpg/{n}_[0-9]*.json')) if '_' in n and not n.startswith('d22') else len(glob.glob(f'advpg/{n}_*.json'))
def npages(n):
    i=0
    while os.path.exists(f'advpg/{n}_{i}.json'): i+=1
    return i
