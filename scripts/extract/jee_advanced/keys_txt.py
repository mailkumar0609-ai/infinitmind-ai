# answers printed as text in / with the papers
import json,re,fitz
from lines import *;from spec import flat
A=json.load(open('anchors.json'));K={}
def put(n,k,v): K.setdefault(n,{}).setdefault(k,[]).append(v)
U=lambda s:re.sub(r'\s+',' ',s).strip()
# 2010 (text layer), 2014, 2025, 2026: answer line after each question
for n in ['2010_1','2010_2','2011_1','2011_2','2012_1','2012_2','2013_1','2013_2','2014_1','2014_2','2025_1_English','2025_2_English','2026_1_English','2026_2_English']:
    Q=A[n]
    for i in range(npages(n)):
        L=lines(n,i)[0]
        if n[:4]=='2010':
            W=json.load(open(f'advpg/{n}_{i}.json'))['txt'];L=[]
            for w in W:
                if w[4].upper().startswith('ANSWER'):
                    L.append(dict(y=w[1],t=' '.join(x[4] for x in sorted(W,key=lambda x:x[0]) if abs(x[1]-w[1])<14 and x[0]>=w[0])))
        for l in L:
            m=re.search(r'(?i)\bans[wv]?[a-z]*\b\s*(?:Q ?\d+)?\s*[:;.\-]?\s*(.*)$',l['t'])
            if not m or not re.match(r'(?i)^\W{0,4}ans',l['t']) or re.search('(?i)to each question|for all|following',l['t']): continue
            c=[j for j,q in enumerate(Q) if (q[0],q[2]-8)<(i,l['y'])]
            if c: put(n,c[-1]+1,U(m.group(1)))
# 2015-2017 'Ans for Q.7: 3'
for n in ['2015_1','2015_2','2016_1','2016_2','2017_1','2017_2']:
    for i in range(npages(n)):
        for l in lines(n,i)[0]:
            p=re.split(r'(?i)\bans\w* for q\W{0,3}',l['t'])[1:]
            for x in p:
                m=re.match(r'(\d+)\W{0,3}[:;.]?\s*(.*)',x)
                if m: put(n,int(m.group(1)),U(m.group(2)))
                else: print('??',n,i,x)
json.dump(K,open('keys_txt.json','w'),ensure_ascii=False)
if __name__=='__main__':
    for n in K:
        F=flat(n);miss=[k+1 for k in range(len(F)) if F[k][0]!='X' and k+1 not in K[n]]
        print(n,len(K[n]),'missing',miss);print('   ',' ; '.join(f"{k}{F[k-1][0]} {'//'.join(v)}" for k,v in sorted(K[n].items())))
