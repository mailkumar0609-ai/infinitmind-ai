# 2007-2009: read the filled answer bubbles and the exact top of each bubble row
import json,re,numpy as np
from PIL import Image
from scipy import ndimage as nd
from lines import *
from spec import flat
A=json.load(open('anchors.json'));R={};TOP={}
for n in [x for x in A if x<'2010']:
    Q=A[n];F=flat(n)
    for i in range(npages(n)):
        g=np.array(Image.open(f'advpg/{n}_{i}.png').convert('L'))
        for w in json.load(open(f'advpg/{n}_{i}.json'))['txt']:
            if not re.match('(?i)answer',w[4]): continue
            k=max([j for j,q in enumerate(Q) if (q[0],q[2])<(i,w[1]+12)],default=None)
            if k is None: print('??',n,i,w);continue
            nx=Q[k+1][2] if k+1<len(Q) and Q[k+1][0]==i else g.shape[0]
            y0=int(max(0,w[1]-45));y1=int(min(nx-4,w[1]+330));s=g[y0:y1]<128
            s[:, :int(w[0]+w[2]+4)]=0
            fill=nd.binary_fill_holes(s);lab,c=nd.label(fill);C=[]
            for j,o in enumerate(nd.find_objects(lab)):
                h=o[0].stop-o[0].start;ww=o[1].stop-o[1].start
                if 26<=h<=80 and 26<=ww<=80 and .8<h/ww<1.25 and (lab[o]==j+1).mean()>.7:
                    C.append((o[0].start+y0,o[1].start,h,ww,float(s[o].mean())))
            if not C: print('no bubbles',n,k+1,i,w[1]);continue
            C.sort();rows=[]
            for b in C:
                if rows and abs(b[0]-rows[-1][0][0])<18: rows[-1].append(b)
                else: rows.append([b])
            rows=[sorted(r,key=lambda b:b[1]) for r in rows if len(r)>=3]
            if not rows: TOP[f'{n}_{i}_{int(w[1])}']=min(w[1],min(c[0] for c in C))-2;continue
            TOP[f'{n}_{i}_{int(w[1])}']=min(w[1],rows[0][0][0])
            if F[k][0]=='X': continue
            v=[]
            for r in rows:
                L='ABCD' if len(r)==4 else '0123456789' if len(r)==10 else None
                v.append(''.join(L[j] for j,b in enumerate(r) if b[4]>.62) if L else f'?{len(r)}')
            R.setdefault(n,{})[k+1]='|'.join(v)
    miss=[k+1 for k in range(len(Q)) if F[k][0]!='X' and k+1 not in R[n]]
    odd=[(k,v,F[k-1][0]) for k,v in R[n].items() if '?' in v or not v or '|' in v or (F[k-1][0]!='M' and len(v)!=1) or (F[k-1][0]=='N')!=v[0].isdigit()]
    print(n,'missing',miss,'odd',odd);print('  ',' '.join(f'{k}{v}' for k,v in sorted(R[n].items())))
TOP['2008_1_7_505']=326
json.dump(dict(R=R,TOP=TOP),open('bubbles.json','w'),default=float)
