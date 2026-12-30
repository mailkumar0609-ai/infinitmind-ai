import fitz,json,re,sys,os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
from spec import flat,SP;from lines import *
A=json.load(open('anchors.json'));Z=200/72
TOP=json.load(open('bubbles.json'))['TOP']
CTX=re.compile(r'(?i)^(?!.*(each paragraph|of a paragraph|other paragraph)).{0,8}(paragraph(?!s).{0,3} ?(for|["“”\'‘’A-DXI1-9]|$)|question stem for)|^.{0,2}answer (the following|q\.).{0,30}(match|by app)|comprehension type')
STOP=re.compile(r'(?i)^JEE \(ADVANCED\) 2019 PAPER|^\W{0,4}answers?\b(?=\W*($|[A-D]{1,4}(\b|or)|[(\[\d]|marks|for the|q\d|key))|^.{0,3}ans(wer)?s? for|for the above question|space for rough|^.{0,6}section ?[-–—]? ?[\dIVl|]|^.{0,5}part ?[-–—]? ?[1-3IVl]{1,3}\b ?[-:–]? ?(\W|phy|che|mat|$)|END OF (THE Q|PART)|this section contains (six|three|four|two|eight)|^.{0,4}this section contains|^.{0,3}\((one or|single|multiple|integer|only|matrix|paragraph)|^\W*range \(')
HEAD=re.compile(r'(?i)jee ?\(advanced\) ?20|^\W*(physics|chemistry|mathematics)\W*$|^\W*paper.?.?[12]|code.?1|^\W*\d+ ?/ ?\d+\W*$')
def work(n):
    d=fitz.open(f'adv/{n}.pdf');Y=int(n[:4]);Q=A[n];F=flat(n);NP=npages(n);IM={};LN={}
    def im(i):
        if i not in IM:
            x=d[i].get_pixmap(matrix=fitz.Matrix(Z,Z),annots=False);a=np.array(Image.frombytes('RGB',(x.width,x.height),x.samples))
            if Y==2026:
                b=a.astype(int);red=(b[...,0]>b[...,1]+70)&(b[...,0]>b[...,2]+70);a[nd.binary_dilation(red,iterations=3)]=255
            IM[i]=a
        return IM[i]
    def ln(i):
        if i not in LN:
            L=lines(n,i)[0]
            if Y<=2010:
                t=json.load(open(f'advpg/{n}_{i}.json'))['txt']
                # official answer words live in the text layer of the scanned years
                for w in t:
                    if re.match(r'(?i)answer',w[4]): L.append(dict(x=w[0],y=TOP.get(f'{n}_{i}_{int(w[1])}',w[1]-20)-3 if Y<2010 else w[1]-6,b=w[1]+w[3]+(48 if Y<2010 else 4),t='ANSWER',ws=[],ans=1))
                L=[l for l in L if l.get('ans') or not re.match(r'(?i)^\W*answer',l['t'])]
            LN[i]=sorted(L,key=lambda l:l['y'])
        return LN[i]
    def limits(i):
        h=im(i).shape[0];top=0;bot=h-20
        for l in ln(i):
            if l['b']<200*1.0 and HEAD.search(l['t']): top=max(top,l['b']+(14 if re.search(r'(?i)^\W*(phy|che|mat)',l['t']) else 6))
            if l['y']>h*.88 and (HEAD.search(l['t']) or re.search(r'^\W*\*? ?1\W*$',l['t'])): bot=min(bot,l['y']-6)
        if Y>=2017 or Y in(2015,2016):
            bot=int(bot);g=im(i)[int(h*.86):bot].mean(2)<140
            r=np.where(g.sum(1)>g.shape[1]*.35)[0]
            r=r[int(h*.86)+r>h*.9]
            if len(r):
                j=len(r)-1
                while j and r[j-1]==r[j]-1: j-=1
                bot=int(h*.86)+r[j]-3
        if Y>=2018: # header rule
            g=im(i)[:130].mean(2)<140;r=np.where(g.sum(1)>g.shape[1]*.6)[0]
            if len(r): top=max(top,r[-1]+4)
        return top,bot
    def region(i,y,nxt,ctx=False):
        """segments from (i,y) until a stop line, or the next anchor"""
        segs=[];first=True;stopped=False
        while True:
            top,bot=limits(i);y0=y if first else top;y1=bot
            if nxt and nxt[0]==i: y1=min(y1,nxt[2]-5)
            for l in ln(i):
                if l.get('ans') and not first and l['y']<y0<l['b']: y1=y0;stopped=True;break
                if l['y']<y0+(12 if first else 0) or l['y']>=y1: continue
                if (STOP.search(l['t']) and not (ctx and CTX.search(l['t']))) or (not ctx and CTX.search(l['t'])): y1=l['y']-4;stopped=True;break
            if y1-y0>12: segs.append((i,y0,y1))
            if stopped or (nxt and nxt[0]<=i) or i+1>=NP or len(segs)>3: break
            i+=1;first=False
        return segs
    def rise(i,y):
        # tall fractions / tilted scans: start at the blank band just above the first line
        a=im(i);w=a.shape[1];lo=int(max(limits(i)[0],y-85))
        for l in ln(i):
            if (l['y']+l['b'])/2<y-4 and (l.get('ans') or STOP.search(l['t']) or CTX.search(l['t']) or re.search(r'(?i)out of\s+which|one is correct|is correct\.$',l['t'])): lo=max(lo,int(min(l['b'],y-6))+2)
        g=(a[lo:int(y),int(w*.05):int(w*.95)].mean(2)<140).sum(1)
        if len(g)<8: return max(lo,y-6)
        run=0
        for r in range(len(g)-1,-1,-1):
            run=run+1 if g[r]<3 else 0
            if run>=6: return lo+r+3
        return max(lo,y-6)
    def own(q):
        # math fonts make the line box too tall: use the question number's own box
        for l in ln(q[0]):
            if abs(l['y']-q[2])<1 and l['ws'] and Y>=2014: return l['ws'][0][1]
        return q[2]
    Q=[(q[0],q[1],own(q),*q[3:]) for q in Q]
    Q=[(q[0],q[1],rise(q[0],q[2])+6,*q[3:]) for q in Q]
    ctxs=[]
    for i in range(NP):
        for l in ln(i):
            if CTX.search(l['t']) and not re.search(r'(?i)contains|describing|relate to|comprehension|each paragraph|of a paragraph|has only|paragraph 2 mult',l['t']): ctxs.append((i,l['y']-6))
    out=[];cur=None;curgrp=None;grp=[];g=0
    for r in range(3):
        for c,*t in SP[n]: grp+=[g]*c;g+=1
    pend=(0,0)
    for k,q in enumerate(Q):
        nxt=Q[k+1] if k+1<len(Q) else None
        t=F[k]
        # shared passage between the previous question and this one
        c=[x for x in ctxs if pend<x<(q[0],q[2])]
        if grp[k]!=curgrp: cur=None;curgrp=grp[k]
        if c: cur=region(c[0][0],c[0][1],q,True) if Y<2018 or not (Y in(2018,2023,2024)) else region(c[-1][0],c[-1][1],q,True)
        elif Y<=2008 and t[0]=='S' and k and SP[n][0]:
            # headings of some scanned passages are pictures the OCR missed: any ink left between the answer and this question
            pa=[(i,l['b']) for i in range(pend[0],q[0]+1) for l in ln(i) if l.get('ans') and pend<(i,l['y'])<(q[0],q[2])]
            if pa and t[1]==4:
                s=[]
                w=[(i,l['y']) for i in range(pa[-1][0],q[0]+1) for l in ln(i) if (pa[-1][0],pa[-1][1])<(i,l['y'])<(q[0],q[2]-12) and not l.get('ans') and len(re.findall(r'[A-Za-z]{3,}',l['t']))>=4]
                pa=[(w[0][0],w[0][1]-14)] if w else [(99,0)]
                for i in range(pa[-1][0],q[0]+1):
                    a=pa[-1][1]+4 if i==pa[-1][0] else limits(i)[0];b=q[2]-5 if i==q[0] else limits(i)[1]
                    if b-a>40 and (im(i)[int(a):int(b)].mean(2)<140).sum()>900: s.append((i,a,b))
                if s: cur=s
        pend=(q[0],q[2])
        segs=region(q[0],q[2]-6,nxt)
        if (n,k)==('2008_1',55): segs=segs[:1] # its answer bubbles are at the top of the next page
        out.append(dict(p=n,k=k,s=q[4],q=q[3],t=t,segs=segs,ctx=cur or []))
    os.makedirs(f'advcut/{n}',exist_ok=True)
    for o in out:
        if o['t'][0]=='X': continue
        parts=[]
        for i,a,b in o['ctx']+o['segs']:
            x=im(i)[int(a):int(b)];m=x.mean(2)<165
            if m[:, :].sum()<60: continue
            # ignore dust: keep rows/cols of real components
            r=np.where(m.sum(1)>0)[0]
            if r[-1]-r[0]<14: continue
            parts.append(x[max(0,r[0]-3):r[-1]+5])
        if not parts: o['bad']='empty';continue
        W=max(p.shape[1] for p in parts);C=[]
        for p in parts:
            f=np.full((p.shape[0]+14,W,3),255,np.uint8);f[:p.shape[0],:p.shape[1]]=p;C.append(f)
        a=np.vstack(C);lab,num=nd.label(nd.binary_dilation(a.mean(2)<165,iterations=2));keep=np.zeros(num+1,bool)
        sz=np.bincount(lab.ravel());keep[1:]=sz[1:]>60;xs=np.where(keep[lab].any(0))[0]
        a=a[:,max(0,xs[0]-8):xs[-1]+10] if len(xs) else a
        if (n,k0:=o['k']+1) in(('2011_1',26),('2011_1',62)) or (Y==2020 and o['q']%6==0):
            import subprocess,csv,io
            zp=f'/tmp/z{n}.png';Image.fromarray(a).save(zp)
            ys=[int(r['top']) for r in csv.DictReader(io.StringIO(subprocess.run(['tesseract',zp,'-','--psm','4','tsv'],capture_output=True,text=True).stdout),delimiter='\t',quoting=3) if re.search('NSWER' if Y==2011 else '^SECTION',r['text'] or '')]
            if ys: a=a[:ys[0]-(8 if Y==2011 else 22)]
        if (n,o['k'])==('2008_1',55): a=a[:340] # answer bubbles printed under a page break
        o['w'],o['h']=a.shape[1],a.shape[0]
        fn=f"advcut/{n}/{o['k']+1}.png"
        if not (os.path.exists(fn) and np.array_equal(np.array(Image.open(fn)),a)): Image.fromarray(a).save(fn)
    json.dump(out,open(f'advcut/{n}.json','w'),default=float);return n,len(out),[o['k']+1 for o in out if o.get('bad')],[o['k']+1 for o in out if o.get('h',99)<45],[(o['k']+1,o['h']) for o in out if o.get('h',0)>1900]
if __name__=='__main__':
    os.makedirs('advcut',exist_ok=True);N=sys.argv[1:] or [n for n in A if not n.startswith('2023')]
    with ProcessPoolExecutor(2) as e:
        for r in e.map(work,N): print(*r,flush=True)
