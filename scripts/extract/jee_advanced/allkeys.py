import json,re,fitz
from spec import flat
from norm import norm
A=json.load(open('anchors.json'));R={n:{} for n in A}
B=json.load(open('bubbles.json'))['R']
def lab(v,t):
    al=[x for x in v.split('|')]
    if t=='N': return dict(k='|'.join(al))
    if t=='M': return dict(m='|'.join(','.join(x) for x in al))
    return dict(a=','.join(sorted(set(''.join(al)))))
MB={'2008_1':{4:'B',13:'A',18:'B',20:'D',21:'B',23:'B|C|D',26:'B',27:'A',29:'C',57:'C',62:'A',65:'C',66:'B',67:'D'},'2008_2':{53:'D',56:'B',61:'B',62:'A'},'2009_1':{9:'BC|C',11:'A|AB'}}
for n in B:
    v={int(k):x for k,x in B[n].items()};v.update(MB.get(n,{}))
    for k,x in v.items(): R[n][k]=lab(x,flat(n)[k-1][0])
T=json.load(open('keys_txt.json'))
for n in T:
    F=flat(n)
    for k,v in T[n].items():
        k=int(k)
        if F[k-1][0]=='X': continue
        x=norm(v[0],F[k-1][0])
        if x: R[n][k]=x
M={'2011_1':{26:'aC',62:'aD',32:'mB,C|B,D|B,C,D',57:'mB,C|B,C,D',64:'k3|9'},'2015_1':{1:'k6',4:'k7',5:'k2',41:'k8',42:'k4',49:'mC,D',50:'mB,C',51:'mB,D',52:'mA,B',53:'mA,D',54:'mA,C',57:'mA,B,C',58:'mA,C,D'},
'2015_2':{1:'k7',4:'k3',5:'k2',6:'k2',21:'k4',22:'k4',24:'k6',25:'k6',26:'k3',31:'mA',32:'mB,C',33:'mC,D',34:'mB',35:'mB,C,D',36:'mC',41:'k4',42:'k9',43:'k8',44:'k4',45:'k2',46:'k9',47:'k7',48:'aBONUS',59:'mA,B,C',60:'mC,D'},
'2016_2':{17:'aC',18:'aD'},'2017_1':{29:'aBONUS',39:'aBONUS'},'2017_2':{14:'mC|C,D',17:'aBONUS',29:'mA,B,C|A,B,C,D',44:'aBONUS',45:'aBONUS'},'2013_2':{8:'mA,B',38:'aD'},'2013_1':{6:'aB'},
'2025_2_English':{9:'k0.7..0.8',10:'k6',11:'k0.27..0.33',12:'k-2',13:'k-2',20:'aBONUS'}}
for n in M:
    for k,v in M[n].items(): R[n][k]={v[0]:v[1:]}
def put(n,off,vals):
    F=flat(n)
    for i,v in enumerate(vals):
        t=F[off+i][0];x=norm(v,t)
        if not x: print('BAD',n,off+i+1,t,v);continue
        R[n][off+i+1]=x
W='''2.35 to 2.37;0.49 to 0.51;0.79 to 0.81;0.49 to 0.51;4;18900;569;0.82 to 0.86;CD;BC;ABD;ABC;BCD;AC;B;A;B;C
2.2 to 2.4;2.30 to 2.35;7.9 to 8.1;5.95 to 6.05;0.48 to 0.56;2.80 to 2.92;3.98 to 4.02;0.93 to 0.97;B;ABCD;B;AB;ABC;ABD;MARKS TO ALL;C;C;A
89 to 91;0.74 to 0.80;10.00 to 10.04;0.31 to 0.33;2.37 to 2.41;1.49 to 1.51;1.30 to 1.32;135.80 to 136.20;AD or D;AD;BCD;AD;BCD;ABC;A;D;A;D'''.split('\n')
V='''1;8;5;1;5;3;7;6;AB;ABC;A;CD;BCD;C;A;A;C;B
3;2;5;4;4;3;6;3;B;ABC;CD;ACD;AB;MARKS TO ALL;B;A;MARKS TO ALL;C
6;5;7;2 or 4 or 6;6;2;0;2;BC;BCD;BC or ABC;ABC;ABC or AC;BC;B;C;C;C'''.split('\n')
for s in range(3): put('2022_1_English',18*s,W[s].split(';'));put('2022_2_English',18*s,V[s].split(';'))
tx=lambda f:[re.sub(r'\s+',' ',x.replace('\xa0',' ')) for x in [' \n'.join(p.get_text() for p in fitz.open(f))]][0]
# 2019: three columns
for pn in (1,2):
    t=tx(f'akeys/z19_{pn}.pdf').split('Mathematics',1)[1];n=f'2019_{pn}_English';F=flat(n);pos=0
    cell=r'(\([\d.]+ to [\d.]+\)\*|[A-D](?:, ?[A-D])*|\d+(?:\.\d+)?)'
    for q in range(1,19):
        m=re.search(rf'\s{q} {cell} {cell} {cell}(?= |$)',t[max(0,pos-1):]);assert m,(n,q,t[pos:pos+80]);pos+=m.end()-1 if pos else m.end()
        for s in range(3): R[n][18*s+q]=norm(m.group(s+1).strip('*()').replace(',',' ') if F[18*s+q-1][0]!='N' else m.group(s+1),F[18*s+q-1][0])
for y,o,pre in (('2020','pcm','d20_'),('2021','pcm','z21_')):
    for s,c in enumerate(o):
        t=tx(f'akeys/{pre}{c}.pdf');parts=re.split(r'(?i)Paper ?[12]\. ',t)[1:]
        for pn,b in enumerate(parts,1):
            n=f'{y}_{pn}_English';per=len(A[n])//3
            b=re.sub(r'(?i)section \d ?(question no\. answer key)?|question no\. answer key|JEE \(Advanced\) 2021\..*$|(Physics|Chemistry|Maths) *$|final answer key\.','|',b)
            b=re.sub(r'\|',' ',b);vals=[];pos=0
            for q in range(1,per+1):
                m=re.search(rf'(?:^|\s){q}\s+(.+?)(?=\s+{q+1}\s+(?:[\[(A-Dm\d-])|\s*$)',b[pos:]);assert m,(n,c,q,b[pos:pos+60]);pos+=m.end();vals.append(m.group(1))
            put(n,per*s,[re.sub(r'(\d) - (-?\d)',r'\1 to \2',v) for v in vals])
# 2018 and 2024: answers printed under each question, in order
for pn in (1,2):
    n=f'2018_{pn}';t=tx(f'akeys/z18_{pn}.pdf');v=re.findall(r'Answer for Q\. ?(\d+): (.+?)(?= Q\. ?\d|SECTION| PARAGRAPH| JEE \(| Answer for| END OF|$)',t);print(n,len(v),end=' ')
    vals=[]
    for q,x in v:
        r=re.findall(r'range for correct answers \[(-?[\d.]+), (-?[\d.]+)\]',x)
        vals.append(' or '.join(f'{a} to {b}' for a,b in r) if r else ' '.join(re.findall(r'\([A-D]\)|OR',x)))
    if [int(q) for q,_ in v]!=list(range(1,19))*3: print('ORDER',[q for q,_ in v])
    put(n,0,vals)
    n=f'2024_{pn}_English';d=fitz.open(f'akeys/g24_{pn}.pdf');v=[]
    for p in d:
        L=[(b[1],b[4]) for b in p.get_text('blocks')]
        for y,b in sorted(L):
            for x in re.findall(r'Answer ?: *([(\[\d-][^\n]*|MARKS[^\n]*)|Dropped\. ?(MARKS TO ALL)',b.replace('\n',' ') if 'ropped' in b else b): v.append(''.join(x))
    print(n,len(v),len(A[n]));json.dump(v,open(f'v24_{pn}.json','w'))
    if len(v)==len(A[n]): put(n,0,v)
json.dump(R,open('allkeys.json','w'))
for n in A:
    if n.startswith('2023'): continue
    F=flat(n);bad=[]
    for k,f in enumerate(F,1):
        x=R[n].get(k)
        if f[0]=='X': continue
        ok=x and (x.get('a')=='BONUS' or (f[0]=='N' and 'k' in x) or (f[0]=='M' and 'm' in x) or (f[0]=='S' and 'a' in x and len(x['a'])==1))
        if not ok: bad.append((k,f[0],x))
    print(n,len(R[n]),'CHECK' if bad else 'ok',bad)
