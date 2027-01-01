# Lists every pitched sample: which note it really is (measured), how far out of tune, where it starts, how loud and how long it is.
import sys,re,os,json,glob,numpy as np,soundfile as sf
from concurrent.futures import ProcessPoolExecutor as PX
S=os.path.abspath(sys.argv[1]); N={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
G=[('piano','salamander/Samples__*v*.flac'),('organQ','vcsl/*Man3Quiet*'),('pedalQ','vcsl/*PedalQuiet*'),('organL','vcsl/*Man3Open*'),('pedalL','vcsl/*Rode_Pedal*'),('flute8','vcsl/*8foot*'),
('cello','vsco/*Cello_Section__susvib*'),('viola','vsco/*Viola_Section__susvib*'),('violin','vsco/*Violin_Section__susVib*'),('violinT','vsco/*Violin_Section__Trem*'),('violaT','vsco/*Viola_Section__trem*'),('bass','vsco/*Contrabass__SusVib*'),
('celloS','vsco/*Cello_Section__spic*'),('violaS','vsco/*Viola_Section__spic*'),('violinS','vsco/*Violin_Section__Spic*'),('bassS','vsco/*Contrabass__Spic*'),('horn','vsco/*F_Horn__sus*'),('tbn','vsco/*Tenor_Trombone__sus*'),('tuba','vsco/*Tuba__sus*')]
def one(a):
    g,f=a; b=os.path.basename(f).split('__')[-1]; m=re.search(r'(?:^|_)([A-G]#?)(-?\d)(?=v|_|\.)',b); 
    if not m: return dict(g=g,f=f,bad=b)
    x,r=sf.read(f); x=x if x.ndim>1 else np.stack([x,x],1); mono=x.mean(1); e=np.abs(mono); pk=e.max(); on=int(np.argmax(e>pk*(.05 if g!='piano' else .02))); env=np.sqrt(np.convolve(mono**2,np.ones(r//20)/(r//20),'same')); w=int(r*.9); i0=on+int(r*(.25 if len(mono)>r else .03)); s=mono[i0:i0+w]; s=s*np.hanning(len(s)); n=2**19; X=abs(np.fft.rfft(s,n)); fr=r/n
    best=None; nominal=12*(int(m[2])+1)+N[m[1]]
    for o in (-12,0,12,24):
        mm=nominal+o; f0=440*2**((mm-69)/12)
        if f0<25 or f0>6000: continue
        sc=0; cents=[]
        for h in range(1,9):
            c=f0*h; lo,hi=int(c*2**(-60/1200)/fr),int(c*2**(60/1200)/fr)+1
            if hi>=len(X): break
            k=lo+int(np.argmax(X[lo:hi])); v=X[k]; sc+=np.log10(v/(X.max())+1e-4)+ (1.2 if h==1 else 0)*0; cents.append((v,1200*np.log2(k*fr/c)))
        # penalise when odd multiples of half the pitch are strong (then the true pitch is lower)
        half=sum(X[int(f0*(h+.5)*.985/fr):int(f0*(h+.5)*1.015/fr)+1].max() for h in range(0,4)); full=sum(c[0] for c in cents[:4]); low=X[int(f0*.97/fr):int(f0*1.03/fr)+1].max()
        q=full/(half+1e-9)*0+np.log10(full+1e-9)-np.log10(half+1e-9)*.5+.35*np.log10(low/X.max()+1e-3)
        if best is None or q>best[0]: best=(q,o,sum(v*c for v,c in cents[:5])/sum(v for v,c in cents[:5]))
    v=re.search(r'v(\d+)',b[m.end()-1:]); rr=re.search(r'(?:rr|RR|_)(\d)(?:_\w+)?\.wav',b); 
    live=np.where(env>env.max()*.1)[0]; held=mono[on+int(.5*r):on+int(3*r)]; sus=20*np.log10(np.sqrt((held**2).mean())+1e-9) if len(held)>r else None
    k=(np.arange(len(X))*fr>28)&(np.arange(len(X))*fr<2500); mi=np.round(69+12*np.log2(np.arange(len(X))[k]*fr/440)).astype(int); c=np.bincount(mi%12,X[k]**2,12); c/=c.sum(); own=float(c[nominal%12]+.9*c[(nominal+7)%12]+.9*c[(nominal+4)%12])
    return dict(own=round(own,2),sus=None if sus is None else round(float(sus),1),g=g,f=f,nom=nominal,oct=best[1],cents=round(best[2],1),v=int(v[1]) if v else 1,on=on,r=r,len=len(mono)/r,dur=round((live[-1]-on)/r,2),rms=round(20*np.log10(env.max()+1e-9),1),att=round((np.argmax(env>env.max()*.7)-on)/r,3))
if __name__=='__main__':
    jobs=[(g,f) for g,p in G for f in sorted(glob.glob(f'{S}/{p}'))]
    with PX() as ex: R=list(ex.map(one,jobs,chunksize=8))
    bad=[x['bad'] for x in R if 'bad' in x]; R=[x for x in R if 'bad' not in x]; print('unnamed',bad)
    from collections import Counter,defaultdict
    D=defaultdict(list); [D[x['g']].append(x) for x in R]
    for g,L in D.items():
        o=Counter(x['oct'] for x in L); k=o.most_common(1)[0][0]; 
        print(g,len(L),'oct votes',dict(o),'cents',np.percentile([x['cents'] for x in L],[0,25,50,75,100]).round(),'dur',np.percentile([x['dur'] for x in L],[0,50,100]),'rms',np.percentile([x['rms'] for x in L],[0,50,100]),'att',np.median([x['att'] for x in L]),'vel',sorted({x['v'] for x in L}), 'range',min(x['nom'] for x in L)+k,max(x['nom'] for x in L)+k)
        for x in L: x['m']=x['nom']+k
    json.dump(R,open(f'{S}/index.json','w'))
