from anch import *
from anch import blobs
import json
MAN={'2008_2':[(0,180,255,1)],'2009_1':None,'2011_1':[(0,113,553,1),(0,113,831,2),(0,113,1264,3),(1,113,207,4),(1,113,452,5),(1,113,1059,6)],
'2013_1':[(0,173,830,1),(0,173,1575,2),(1,173,199,3),(1,173,948,4),(2,173,202,5),(3,175,208,6),(3,175,1016,7),(4,175,235,8),(5,175,241,9)],
'2013_2':[(0,181,975,1),(1,181,177,2),(2,181,158,3),(2,181,1590,4),(3,181,180,5),(4,181,222,6),(5,181,228,7),(6,195,219,8)],
'2016_1':[(1,149,145,2),(5,156,140,7)],'2016_2':[(9,158,115,14),(15,168,123,22)],'2019_2_English':[(22,166,1253,1)],'2022_1_English':[(9,214,564,1)]}
A={}
for n in P:
    if n.startswith('2009'):
        x=108 if n=='2009_2' else 113;Q=[]
        for pg in range(npages(n)):
            t=[q for q in json.load(open(f'advpg/{n}_{pg}.json'))['txt'] if re.match('(?i)answer|jee|paper',q[4])]
            Q+=[(pg,x,b[0]) for b in blobs(n,pg,x) if not any(abs(q[1]+q[3]/2-(b[0]+b[1])/2)<24 for q in t)]
        Q+=[(1,x,1211),(5,x,460)] if n=='2009_2' else [(0,x,1071),(6,x,95)]
        A[n]=[(q[0],q[1],q[2],i+1,0) for i,q in enumerate(sorted(Q))];continue
    o,b=full(n)
    for m in MAN.get(n) or []:
        s=min(o,key=lambda q:abs((q[0]*3000+q[2])-(m[0]*3000+m[2])))[4]
        if n=='2019_2_English': s=2
        if n=='2022_1_English': s=1
        o.append((*m,s))
    A[n]=sorted(o,key=lambda q:(q[0],q[2]))
json.dump(A,open('anchors.json','w'))
for n in P:
    k=[(q[4],q[3]) for q in A[n]];from collections import Counter
    ok=all(k[i+1]==(k[i][0],k[i][1]+1) or (k[i+1][1]==1 and k[i+1][0]==k[i][0]+1) for i in range(len(k)-1)) and k[0]==(0,1)
    if not ok: print(n,'ORDER?',k)
print(sum(map(len,A.values())),{n:len(A[n]) for n in P})
