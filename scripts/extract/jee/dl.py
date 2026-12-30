import re,html,subprocess,json,os
from concurrent.futures import ThreadPoolExecutor
s=open('qp25.html',errors='replace').read()
jobs=[]
seen=set()
for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+\.pdf)["\'][^>]*>(.*?)</a>',s,re.S|re.I):
    u=html.unescape(m.group(1)); lab=re.sub(r'<[^>]+>|\s+',' ',m.group(2)).strip()
    if u in seen: continue
    if '/2026/04/' in u and 'B Tech' in lab: name=lab
    elif '/2026/11/' in u:
        row=re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',s[max(0,m.start()-500):m.start()]))
        f=re.findall(r'(B (?:Tech|Arch|Planning)[^0-9]*\d+\w+ \w+ 2025 Shift \d)',row)
        if not f: print('skip',u,row[-80:]); continue
        name=f[-1]
    else: continue
    seen.add(u); jobs.append((u,'main/'+re.sub(r'\W+','_',name)+'.pdf',name))
for n in sorted(set(re.findall(r'past_qps/([^"]+\.pdf)',open('adv.html').read()))):
    if n.startswith('AAT') or 'Hindi' in n: continue
    jobs.append(('https://jeeadv.ac.in/past_qps/'+n,'adv/'+n,'JEE Advanced '+n))
jobs+= [('https://nta.ac.in/Download/Notice/Notice_20260420132025.pdf','keys/main_2026_s2_final.pdf','key'),('https://nta.ac.in/Download/Notice/Notice_20250210115032.pdf','keys/main_2025_s1_final.pdf','key'),
('https://nta.ac.in/Download/Notice/Notice_20240424132602.pdf','keys/main_2024_s2_final_b.pdf','key'),('https://nta.ac.in/Download/Notice/Notice_20240422121837.pdf','keys/main_2024_s2_final_a.pdf','key'),('https://nta.ac.in/Download/Notice/Notice_20240212120843.pdf','keys/main_2024_s1_final.pdf','key'),
('https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2025/11/202511021649722475.pdf','keys/bulletin_2026.pdf','bulletin')]
def get(j):
    u,p,n=j
    c=subprocess.run(['curl','-sL','-m','280','--retry','2','-o',p,'-w','%{http_code}',u],capture_output=True,text=True).stdout
    ok=os.path.exists(p) and open(p,'rb').read(5)==b'%PDF-'
    return dict(url=u,file=p,name=n,http=c,pdf=ok,bytes=os.path.getsize(p) if os.path.exists(p) else 0)
r=list(ThreadPoolExecutor(6).map(get,jobs)); json.dump(r,open('manifest.json','w'),indent=1)
for x in r: print(x['http'],x['pdf'],x['bytes']//1024,'KB',x['file'])
