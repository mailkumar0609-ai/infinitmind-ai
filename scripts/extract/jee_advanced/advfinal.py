import json,re,os,collections,pickle,shutil,numpy as np
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict
from spec import flat
A=json.load(open('anchors.json'));K=json.load(open('allkeys.json'))
ORD={'2007':'PCM','2008':'MPC','2009':'CMP','2010':'CMP','2011':'CPM','2022':'MPC','2024':'MPC','2025':'MPC','2026':'MPC'}
SUB=dict(P='physics',C='chemistry',M='mathematics')
# incomplete in IIT's own file (its passage or data is missing), damaged print, or "zero marks to all"
SKIP={'2007_1':[*range(14,20)],'2007_2':[*range(14,20),36,37,*range(39,42),*range(58,61)],'2010_1':[21],'2012_2':[23,60]}
R=[]
for n in A:
    if n[:4]=='2023': continue
    per=len(A[n])//3
    for k,t in enumerate(flat(n),1):
        if t[0]=='X' or k in SKIP.get(n,[]): continue
        x=K[n][str(k)];R.append(dict(n=n,k=k,q=A[n][k-1][3],s=SUB[ORD.get(n[:4],'PCM')[(k-1)//per]],t=t,x=x,text=open(f'advcut/{n}/{k}.txt').read()))
# chapters: trained on the 1,643 tagged JEE Main questions + the tagged NEET/NCERT bank used for JEE Main
main={(x['p'],x['n']):x for x in json.load(open('jee_main_questions.json'))}
T=[(main[(r['paper'],r['q_no'])]['s'],r['text'],main[(r['paper'],r['q_no'])]['c']) for r in json.load(open('keep.json')) if (r['paper'],r['q_no']) in main]
M=pickle.load(open('m.pkl','rb'))
rules=[l for l in open('mrules.py').read().split('\nR=[')[1].split('\n]\n')[0].split('\n') if l.startswith("(")]
RL=[(c,w,re.compile(p,re.I|re.S)) for c,w,p in eval('['+'\n'.join(rules)+']')]
for s in SUB.values():
    X=[t[1] for t in T if t[0]==s];y=np.array([t[2] for t in T if t[0]==s])
    v=TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True,min_df=2,token_pattern=r'[A-Za-z][A-Za-z\-]{2,}',stop_words='english');XX=v.fit_transform(X)
    m=LogisticRegression(C=30,max_iter=2000,class_weight='balanced').fit(XX,y)
    P=cross_val_predict(LogisticRegression(C=30,max_iter=800,class_weight='balanced'),XX,y,cv=3,method='predict_proba');cl=np.unique(y)
    print(s,'cv',(cl[P.argmax(1)]==y).mean(),'conf>.45',(P.max(1)>.45).mean(),(cl[P.argmax(1)]==y)[P.max(1)>.45].mean())
    Q=[r for r in R if r['s']==s];pp=m.predict_proba(v.transform([r['text'] for r in Q]))
    for r,p in zip(Q,pp):
        a=m.classes_[p.argmax()];c=None
        if s=='mathematics':
            sc=collections.Counter()
            for ch,w,rx in RL:
                f=rx.findall(r['text'])
                if f: sc[ch]+=w+min(len(f)-1,3)*.7
            o=sc.most_common(2)
            if o and (o[0][0]==a and p.max()>.2 or len(o)>1 and o[0][1]-o[1][1]>=3.5): c=o[0][0]
        else:
            vb,mb=M[s];pb=mb.predict_proba(vb.transform([r['text']]))[0];b=mb.classes_[pb.argmax()]
            if a==b and (p.max()>.25 or pb.max()>.35) or pb.max()>.75: c=b
        r['c']=c and str(c)
out=[];J=[]
dst='/home/claude/infinitmind-ai/public/jee'
def do(j):
    im=Image.open(j[0]).convert('L');im=im.resize((round(im.width*.76),max(1,round(im.height*.76))),Image.LANCZOS).point(lambda v:255 if v>232 else round(v/17)*17)
    os.makedirs(os.path.dirname(j[1]),exist_ok=True);im.save(j[1],'WEBP',lossless=True,quality=50,method=3)
for r in R:
    n=r['n'];y=int(n[:4]);p=f"{y}_{'IIT-JEE' if y<2013 else 'JEE-Advanced'}_P{n[5]}"
    x=r['x'];t,c,w,pt=r['t'];b=x.get('a')=='BONUS'
    out.append(dict(p=p,n=r['k'],q=r['q'],s=r['s'],c=r['c'],y=t,a=x.get('a'),m=x.get('m'),k=x.get('k'),mc=c,mw=w,mp=pt));J.append((f"advcut/{n}/{r['k']}.png",f"{dst}/{p}/q{r['k']}.webp"))
    if not b: assert {'S':'a','M':'m','N':'k'}[t] in x,(n,r['k'],x)
for d in {os.path.dirname(j[1]) for j in J}: shutil.rmtree(d,ignore_errors=True)
# chapters read by hand win over the classifier (null = no chapter of the books fits)
read=json.load(open('/home/claude/infinitmind-ai/data/processed/jee_advanced_chapters.json'))
for x in out: x['c']=read.get(f"{x['p']}_q{x['n']}",x['c'])
json.dump(out,open('/home/claude/infinitmind-ai/data/processed/jee_advanced_questions.json','w'),separators=(',',':'))
with ProcessPoolExecutor(2) as e: list(e.map(do,J,chunksize=20))
print(len(out),round(sum(os.path.getsize(j[1]) for j in J)/1e6,1),'MB',collections.Counter(x['s'] for x in out),collections.Counter(x['y'] for x in out),'no chapter',sum(x['c'] is None for x in out),'bonus',sum(x['a']=='BONUS' for x in out))
print(collections.Counter(x['p'] for x in out))
rx=re.compile(r'^-?[0-9]+(\.[0-9]+)?(\.\.-?[0-9]+(\.[0-9]+)?)?(\|-?[0-9]+(\.[0-9]+)?(\.\.-?[0-9]+(\.[0-9]+)?)?)*$')
print([x['k'] for x in out if x['k'] and not rx.match(x['k'])],[x['m'] for x in out if x['m'] and not re.match(r'^[A-D](,[A-D]){0,3}(\|[A-D](,[A-D]){0,3})*$',x['m'])])
print('multi-alt',[x['m'] for x in out if x['m'] and '|' in x['m']],[x['k'] for x in out if x['k'] and '|' in x['k']],[x['a'] for x in out if x['a'] and ',' in x['a']])
import random;random.seed(4)
for x in random.sample([x for x in out if x['c']],24):
    r=[r for r in R if r['n'].startswith(f"{x['p'][:4]}_{x['p'][-1]}") and r['k']==x['n']][0];print(x['c'],'|',re.sub(r'\s+',' ',r['text'])[-150:])
