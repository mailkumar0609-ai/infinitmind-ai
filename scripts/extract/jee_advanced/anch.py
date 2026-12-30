import re,json,sys
from collections import Counter
from lines import *
P=[f'{y}_{k}' for y in range(2007,2019) for k in (1,2)]+[f'{y}_{k}_English' for y in range(2019,2027) for k in (1,2)]
def cand(n):
    C=[]
    for i in range(npages(n)):
        L,w,h=lines(n,i)
        for l in L:
            t=l['t']
            m=re.match(r'^[^\w]{0,2}(?:Q ?[.,]? ?|0\.)(\d{1,2})\b',t) if int(n[:4])>=2015 else re.match(r'^[^\w]{0,2}(?:Q\.? ?)?(\d{1,2}) ?[.,)](?!\d)',t)
            if m: C.append((i,l['x'],l['y'],int(m.group(1)),t[:60]))
    return C
def seq(n):
    C=cand(n);xs=Counter(round(c[1]/12) for c in C if c[3]>0).most_common(4)
    y=int(n[:4]);per=y>=2018
    # longest chain with steps +1 (or +small gap), restart at 1 allowed twice when per subject
    best=[(1,None)]*len(C);
    for j,c in enumerate(C):
        b=(1-0.5*(c[3]-1),None)
        for i in range(j):
            d=c[3]-C[i][3]
            if (1<=d<=4): s=best[i][0]+1-0.6*(d-1)
            elif per and c[3]<=3 and C[i][3]>=12: s=best[i][0]+1-0.6*(c[3]-1)
            else: continue
            s-=min(abs(c[1]-C[i][1]),200)/400
            if s>b[0]: b=(s,i)
        best[j]=b
    if not C: return []
    j=max(range(len(C)),key=lambda k:best[k][0]);R=[]
    while j is not None: R.append(C[j]);j=best[j][1]
    return R[::-1]
from PIL import Image
import numpy as np
def blobs(n,i,x0):
    a=np.array(Image.open(f'advpg/{n}_{i}.png').convert('L'))<150
    s=a[:,max(0,int(x0)-14):int(x0)+34].any(1);B=[];st=None
    for y in range(len(s)):
        if s[y] and st is None: st=y
        if not s[y] and st is not None:
            if 9<=y-st<=34: B.append((st,y))
            st=None
    return B
def full(n):
    """seq + margin blobs for numbers OCR missed. returns list (page,x,y,num,subjidx) and unresolved"""
    R=seq(n);y=int(n[:4]);out=[];bad=[];N=npages(n);sub=0
    from statistics import median
    X=median(r[1] for r in R)
    ends=[]
    prev=(0,0,0,0)
    for r in R:
        if r[3]<=prev[3] and r[3]<=3: sub+=1;prev=(prev[0],prev[1],prev[2],0)
        k=r[3]-prev[3]-1
        if k>0:
            c=[]
            for pg in range(prev[0],r[0]+1):
                xs=[q[1] for q in R if q[0]==pg] or [q[1] for q in R if abs(q[0]-pg)<=2] or [X]
                for b in blobs(n,pg,median(xs)):
                    if pg==prev[0] and b[0]<=prev[2]+20 and prev[3]>0: continue
                    if pg==r[0] and b[0]>=r[2]-20: continue
                    w=[l for l in lines(n,pg)[0] if abs((l['y']+l['b'])/2-(b[0]+b[1])/2)<16]
                    if any(re.match(r'(?i)answer',q[4]) and abs(q[1]+q[3]/2-(b[0]+b[1])/2)<22 for q in json.load(open(f'advpg/{n}_{pg}.json'))['txt']): continue
                    if any(re.search(r'(?i)^answer|section|part ?i|^on |^jee',l['t']) for l in w): continue
                    c.append((pg,median(xs),b[0]))
            if len(c)==k:
                for j,q in enumerate(c): out.append((q[0],q[1],q[2],prev[3]+1+j,sub))
            else: bad.append((prev[3]+1,r[3]-1,prev[0],r[0],c))
        out.append((r[0],r[1],r[2],r[3],sub));prev=r
    return out,bad
if __name__=='__main__':
    for n in P:
        o,b=full(n);print(n,len(o),'BAD',b) if b else print(n,len(o),'ok',max(q[4] for q in o))
