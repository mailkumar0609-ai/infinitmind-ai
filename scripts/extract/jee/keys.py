import re,subprocess,glob,json
K={}
for f in ['keys/main_2024_s1_final.pdf','keys/main_2025_s1_final.pdf','keys/main_2025_s2_final.pdf','keys/main_2026_s2_final.pdf']:
    t=subprocess.run(['pdftotext','-layout',f,'-'],capture_output=True,text=True).stdout
    n=0;odd=[]
    for line in t.splitlines():
        for q,a in re.findall(r'(?<!\d)(\d{7,12})\s+((?:[A-Za-z]{4,}|-?[\d.]+)(?:\s*(?:,|or|OR|to|/|and)\s*-?[\d.]+)*)',line):
            if q in K: 
                if K[q][0]!=a: odd.append(('dupdiff',q,K[q][0],a))
                continue
            K[q]=(a.strip(),f); n+=1
            if not re.fullmatch(r'-?\d+(\.\d+)?',a): odd.append((q,a))
    print(f,n,'odd',odd[:25])
    notes=[l.strip() for l in t.splitlines() if re.search('drop|note|\*',l,re.I)]
    print('   notes',notes[:6])
json.dump(K,open('keys.json','w'))
for f in sorted(glob.glob('main/B_Tech*.pdf')):
    t=subprocess.run(['pdftotext',f,'-'],capture_output=True,text=True).stdout
    t2=re.sub(r'\s+',' ',t)
    q=re.findall(r'Question Number ?: ?(\d+) Question Id ?: ?(\d+) Question Type ?: ?(\w+)',t2)
    ids={x[1] for x in q}
    print(f[5:-4],'q',len(q),'uniq',len(ids),{k:sum(x[2]==k for x in q) for k in {x[2] for x in q}},'in key',sum(i in K for i in ids))
