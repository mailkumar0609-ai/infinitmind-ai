import re
def norm(raw,t):
    """official answer text -> dict(a=,m=,k=) ; None if unreadable"""
    s=raw.upper().replace('BOTH','').replace('//',' ').replace('−','-')
    if re.search('MARKS? TO ALL',s): return dict(a='BONUS')
    s=s.replace('ONLY','')
    if t=='N':
        s=re.sub(r'\bOR\b|,|&','|',s.replace('EITHER',''));s=re.sub(r'\(ZERO\)','',s)
        P=[]
        for p in s.split('|'):
            p=p.strip(' []().-_*') if not re.search(r'-\d',p) else p.strip(' []()._*')
            m=re.fullmatch(r'\(?\[?\s*(-?\d+(?:\.\d+)?)\s*(?:TO|-|,)\s*(-?\d+(?:\.\d+)?)\s*\]?\)?',p)
            if m: a,b=m.groups();P.append(f'{a}..{b}' if float(a)!=float(b) else a)
            elif re.fullmatch(r'-?\d+(\.\d+)?',p): P.append(p)
            elif p: return None
        P=list(dict.fromkeys(P));return dict(k='|'.join(P)) if P else None
    alts=[x for x in re.split(r'\bOR\b',re.sub(r'([ABCD])OR([ABCD])',r'\1 OR \2',s))]
    A=[]
    for x in alts:
        x=re.sub(r'\bAND\b|\)AND\(','',x.replace('AND',' '))
        if re.search(r'[E-Z]',x): return None
        L=re.findall('[ABCD]',x)
        if L: A.append(','.join(sorted(set(L))))
    if not A: return None
    A=list(dict.fromkeys(A))
    if t=='M': return dict(m='|'.join(A))
    return dict(a=','.join(sorted({c for x in A for c in x.split(',')})))
