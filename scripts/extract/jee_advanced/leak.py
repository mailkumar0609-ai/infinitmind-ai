import json,re,os
from spec import flat
A=json.load(open('anchors.json'));K=json.load(open('allkeys.json'));L=[];O=[];C=[]
for n in A:
    if n[:4]=='2023': continue
    D=json.load(open(f'advcut/{n}.json'));F=flat(n)
    for k in range(1,len(F)+1):
        if F[k-1][0]=='X': continue
        t=open(f'advcut/{n}/{k}.txt').read()
        if re.search(r'(?i)\bans[a-z]{0,4}\s*[:;.]|answers? for the above|\bNSWER|marks to all|ans for|^\W*ANSWER|awarded',t,re.M): L.append((n,k,[x for x in t.split('\n') if re.search('(?i)ans|awarded|marks to',x)][:2]))
        if F[k-1][0] in 'SM':
            m=set(re.findall(r'[(\[{]\s?([ABCD])\s?[)\]}]|(?<!\w)([ABCD])\)',t));m={a or b for a,b in m}
            if len(m)<3: O.append((n,k,''.join(sorted(m))))
        if re.search(r'(?i)section contains|full marks|space for rough|end of (part|the q)|which only one',t): C.append((n,k))
print('LEAK',len(L),L);print('OPT',len(O),O);print('BOILER',len(C),C)
