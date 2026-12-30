import json,re,collections,sys
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict
P='/home/claude/infinitmind-ai/data/processed/'
O=json.load(open('ocr.json')); R=[json.loads(l) for l in open('out/raw.jsonl')]
E=re.compile(r"\b(the|is|of|and|are|then|if|let|for|in|to|which|from|with|value|be|at|given|following|statement|by|on|an|that|as|has)\b",re.I)
keep=[]
for r in R:
    v=r['variants'][0]; t=O.get(f"{r['id']}_v{v}",''); n=len(E.findall(t))
    if len(r['variants'])==1 and v==1 and n<5 or n<2 and len(r['variants'])==1 or (r['id']=='2025_JEE-Main_0123-S2_q14'): continue
    r['en']=v; r['text']=t; r['hi']=1 if (v==0 and 1 in r['variants']) else None; keep.append(r)
# subject from question number (Maths, Physics, Chemistry blocks), checked against the headings
bad=0
for r in keep:
    per=30 if r['year']==2024 else 25; b=(r['q_no']-1)//per
    r['blk']=b
byp=collections.defaultdict(lambda:collections.Counter())
for r in keep: byp[(r['paper'],r['blk'])][r['subject']]+=1
for k in sorted(byp): 
    if len(byp[k])>1 or k[1]==0 and 'mathematics' not in byp[k]: print(k,dict(byp[k]))
sec={}
for f in ['question_sections_pc.jsonl']:
    for l in open(P+f): x=json.loads(l); sec[x['id']]=x['chapter_id']
for l in open(P+'pc_tags.jsonl'):
    x=json.loads(l)
    if x.get('chapter_id'): sec[x['id']]=x['chapter_id']
T=[]
for f in ['physics_2007_2025.jsonl','chemistry_2007_2025.jsonl','physics_chemistry_examgoal.jsonl']:
    for l in open(P+f):
        x=json.loads(l)
        if x['id'] in sec: T.append((x['subject'],x['stem_en']+' '+' '.join((x.get('options_en') or {}).values()),sec[x['id']]))
for l in open(P+'exemplar_questions_pc.jsonl'):
    x=json.loads(l); c=x.get('chapter_id') or (x.get('ncert_ref') or '')[:10]
    if re.match(r'(phy|che)1[12]-',c): T.append(('physics' if c[0]=='p' else 'chemistry',(x.get('stem_en') or x.get('stem') or x.get('question') or ''),c[:10]))
# NCERT section text also helps
for l in open(P+'ncert_chunks_pc.jsonl'):
    x=json.loads(l); c=x.get('chapter_id')
    if c: T.append(('physics' if c[0]=='p' else 'chemistry',(x.get('content') or x.get('text') or '')[:1500],c))
print(len(T),collections.Counter(t[0] for t in T))
M={}
for s in ['physics','chemistry']:
    X=[t[1] for t in T if t[0]==s]; y=np.array([t[2] for t in T if t[0]==s])
    vec=TfidfVectorizer(ngram_range=(1,2),sublinear_tf=True,min_df=2,token_pattern=r'[A-Za-z][A-Za-z\-]{2,}',stop_words='english'); XX=vec.fit_transform(X)
    m=LogisticRegression(C=30,max_iter=2000,class_weight='balanced').fit(XX,y)
    cv=cross_val_predict(LogisticRegression(C=30,max_iter=500,class_weight='balanced'),XX,y,cv=3); print(s,'cv acc',(cv==y).mean())
    M[s]=(vec,m)
for r in keep: r['subject']=['mathematics','physics','chemistry'][r['blk']]
json.dump(keep,open('keep.json','w'))
import pickle; pickle.dump(M,open('m.pkl','wb'))
print(len(keep))
