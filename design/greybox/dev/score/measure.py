import sys,numpy as np,soundfile as sf,pyloudnorm as pl
from scipy.signal import stft,butter,sosfilt
def go(f,hop=1.0):
    x,r=sf.read(f); x=x if x.ndim>1 else np.stack([x,x],1)
    M=pl.Meter(r,block_size=0.4) if len(x)>r*.5 else None
    # short-term K-weighted curve
    y=np.column_stack([x[:,c] for c in (0,1)]); 
    for fl in M._filters.values(): y=np.column_stack([fl.apply_filter(y[:,c]) for c in (0,1)])
    w=int(r*min(3,hop*2)); cur=[-0.691+10*np.log10((y[i:i+w]**2).mean(0).sum()+1e-12) for i in range(0,max(1,len(y)-w),int(r*hop))]
    F,T,Z=stft(x.mean(1),r,nperseg=4096,noverlap=3072); P=abs(Z)**2; tot=P.sum()+1e-20
    b=[(20,60),(60,120),(120,250),(250,500),(500,1000),(1000,2000),(2000,4000),(4000,8000),(8000,16000)]
    bands=' '.join(f'{a}-{c}:{10*np.log10(P[(F>=a)&(F<c)].sum()/tot+1e-9):.0f}' for a,c in b)
    G=np.maximum(0,np.diff(np.log10(P+1e-9*P.max()),axis=1)).mean(0); n=G-G.mean(); ac=np.correlate(n,n,'full')[len(n)-1:]; hopt=1024/r
    k=[i for i in range(int(.12/hopt),int(2.2/hopt)) if ac[i]>ac[i-1] and ac[i]>ac[i+1]]; k=sorted(k,key=lambda i:-ac[i])[:5]
    side=x[:,0]-x[:,1]; mid=x[:,0]+x[:,1]
    print('==',f.split('/')[-1],f'{len(x)/r:.1f}s  I={M.integrated_loudness(x):.1f} LUFS peak={20*np.log10(abs(x).max()+1e-9):.1f} side/mid={10*np.log10((side**2).mean()/(mid**2).mean()+1e-9):.1f}dB'); print('  curve',*[f'{v:.0f}' for v in cur]); print('  bands',bands); print('  repeat periods s',*[f'{i*hopt:.2f}({ac[i]/ac[0]:.2f})' for i in k])
if __name__=='__main__':
    for f in sys.argv[1:]: go(f)
