import json,re,collections
K=json.load(open('pred.json'))
R=[ # ordered: first strong match wins per rule weight
('mat12-ch09',5,r'differential equation|solution curve|dy\s*/?\s*dx|\bdy\b.*\bdx\b.*(?:solution|y\(0\)|y\(1\))|integrating factor'),
('mat12-ch08',5,r'area of (?:the )?(?:region|bounded)|area (?:\(in|enclosed|bounded)|region (?:bounded|enclosed|given|\{|R)|area.{0,40}(?:curve|parabola|bounded|enclosed|region)'),
('mat11-ch10',4,r'ellipse|hyperbola|parabola|latus rectum|eccentricit|\bfoci\b|\bfocus\b|\bcircle|chord|directrix'),
('mat12-ch11',5,r'shortest distance|skew|direction (?:ratio|cosine)|image of the point|foot of (?:the )?perpendicular|\bplane\b|line L[,.]?.{0,40}[xy]\s*[-+=].{0,30}z|lines?.{0,60}[xy]\s*[-+].{0,30}z|\bPQR?\b.{0,60}z\s*[-+]'),
('mat12-ch10',4,r'vectors?\b|projection of|unit vector|\bi\s*\+.{0,8}j|position vector'),
('mat12-ch04',4,r'determinant|system of (?:linear )?equations|infinitely many solutions|no solution|\badj\b|unique solution|det\s*\('),
('mat12-ch03',4,r'matri(?:x|ces)|A\s*[\'T]\b.*symmetric|symmetric'),
('mat11-ch14',3,r'\bdice?\b.*(?:thrown|rolled|tossed)|sample space'),
('mat12-ch13',4,r'probabilit|random variable|\bbag\b.*ball|\bdice?\b|\bcoin|drawn at random|bayes|expected value'),
('mat11-ch13',5,r'\bvariance|standard deviation|mean deviation|\bmedian\b|\bobservations\b|frequency distribution'),
('mat11-ch06',4,r'number of ways|\bword(?:s|\b)|\bletters?\b|digit|arranged|committee|selected|permutation|number of.{0,30}(?:numbers|triangles|integers)|\bseated?\b|boys|persons'),
('mat11-ch07',5,r'binomial|expansion of|coefficient of|term independent|constant term|remainder when|"?C[,\s]?r|rational terms|middle term|integral terms'),
('mat11-ch08',4,r'\bA\.?\s?P\.?\b|\bG\.?\s?P\.?\b|arithmetic (?:progression|mean)|geometric (?:progression|mean)|sum of (?:the )?(?:first|series|infinite|all the)|\bseries\b|first.{0,12}terms|progression|\bterms\b'),
('mat11-ch04',4,r'complex|quadratic|roots? of|\barg\b|\bz\s?\||\|\s?z|real roots|\bIm\s?\(|\bRe\s?\(|equation x|imaginary|number of (?:real )?(?:solutions|roots)'),
('mat12-ch02',5,r'sin\s?["\'“”~*!¢°\-]{1,3}\s?1|(?:sin|cos|tan|cot|sec|cosec)\s?[~\-"“’\'!]+\s*[1!l(]|inverse trig|principal value'),
('mat11-ch03',3,r'\bsin|\bcos|\btan|\bcot|trigonometr'),
('mat12-ch01',5,r'equivalence|reflexive|transitive|one[\s-]?one|\bonto\b|\brelations? (?:R\b|on|defined|from)|bijective|injective|surjective|number of (?:functions|relations|elements in R)|fog|composite'),
('mat11-ch02',4,r'\bdomain\b|\brange of\b|domain of'),
('mat11-ch01',3,r'\bsubsets?\b|n\s?\(A|power set'),
('mat12-ch05',5,r'continuous|differentiable|non-differentiable|discontinu|derivative at'),
('mat11-ch12',4,r'\blim\b|\blimit\b|\bl[i1]m\b|x\s?(?:-|—)?>\s?0|x—0|x->|lim'),
('mat12-ch06',4,r'local (?:maxim|minim)|maxima|minima|increasing|decreasing|tangent to the curve|critical point|maximum value|minimum value|rate of|absolute m|greatest value|extrem'),
('mat12-ch07',4,r'\bintegral\b|\bdx\b|\bdt\b|\bdx|J\s?\(|∫|constant of integration|\[f?\(?[xt]\)?.*dx'),
('mat11-ch09',3,r'triangle|straight line|orthocent|circumcent|centroid|parallelogram|rhombus|\bline\b|incentre|vertices|locus|reflection|slope'),
]
C=[(c,w,re.compile(p,re.I|re.S)) for c,w,p in R]
n=collections.Counter()
for r in K:
    if r['subject']!='mathematics': continue
    s=collections.Counter()
    for c,w,p in C:
        m=p.findall(r['text'])
        if m: s[c]+=w+min(len(m)-1,3)*.7
    o=s.most_common(3); r['pred']=[(c,round(x,1)) for c,x in o]
    r['sure']=bool(o) and (len(o)==1 or o[0][1]-o[1][1]>=2)
    n[r['sure']]+=1
for r in K:
    if r['subject']!='mathematics': r['sure']=r['pred'][0][1]>=(.5)
json.dump(K,open('pred2.json','w')); print(n, sum(not r['sure'] for r in K))
