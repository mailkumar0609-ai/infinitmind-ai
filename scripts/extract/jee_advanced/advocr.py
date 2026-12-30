import fitz,json,glob,os,subprocess,sys,csv,io
from concurrent.futures import ProcessPoolExecutor
Z=200/72
def page(a):
    f,i=a;n=os.path.basename(f)[:-4];png=f'advpg/{n}_{i}.png';out=f'advpg/{n}_{i}.json'
    if os.path.exists(out): return
    d=fitz.open(f);p=d[i];p.get_pixmap(matrix=fitz.Matrix(Z,Z),colorspace=fitz.csGRAY).save(png)
    W=[]
    need=n[:4] in('2007','2008','2009','2010','2011','2012','2013','2015','2016','2019')
    t='' if not need else subprocess.run(['tesseract',png,'-','--psm','4','-l','eng','tsv'],capture_output=True,text=True,env={**os.environ,'OMP_THREAD_LIMIT':'1'}).stdout
    for r in csv.DictReader(io.StringIO(t),delimiter='\t',quoting=csv.QUOTE_NONE):
        if r['text'] and r['text'].strip() and r['level']=='5':
            W.append([int(r['left']),int(r['top']),int(r['width']),int(r['height']),r['text'],f"{r['block_num']}.{r['par_num']}.{r['line_num']}"])
    T=[[w[0]*Z,w[1]*Z,(w[2]-w[0])*Z,(w[3]-w[1])*Z,w[4],f'{w[5]}.{w[6]}'] for w in p.get_text('words')]
    json.dump(dict(ocr=W,txt=T,w=p.rect.width*Z,h=p.rect.height*Z),open(out,'w'))
if __name__=='__main__':
    os.makedirs('advpg',exist_ok=True)
    fs=sorted(glob.glob('adv/*.pdf'))+['akeys/d22.pdf','akeys/g24_1.pdf','akeys/g24_2.pdf']
    J=[(f,i) for f in fs for i in range(len(fitz.open(f)))]
    with ProcessPoolExecutor(os.cpu_count()) as e: list(e.map(page,J,chunksize=4))
    print(len(J),'done')
