# Downloads only the named samples, each library in its own folder. Data only, nothing is run.
import json,re,sys,os,urllib.parse,urllib.request,concurrent.futures as cf
S=sys.argv[1]
def tree(f): return [x['path'] for x in json.load(open(f'{S}/{f}'))['tree'] if x['type']=='blob']
jobs=[]
def add(repo,dst,paths):
    for p in paths: jobs.append((f'https://raw.githubusercontent.com/{repo}/master/'+urllib.parse.quote(p),f'{S}/{dst}/'+p.replace('/','__').replace(' ','_').replace("'",'ft')))
sal=tree('sal-tree.json'); notes='A0 C1 D#1 F#1 A1 C2 D#2 F#2 A2 C3 D#3 F#3 A3 C4 D#4 F#4 A4 C5 D#5 F#5 A5 C6 D#6 F#6 A6 C7'.split()
add('sfzinstruments/SalamanderGrandPiano','salamander',[p for p in sal if (m:=re.match(r'Samples/([A-G]#?\d)v(\d+)\.flac',p)) and m[1] in notes and int(m[2]) in (1,3,5,7,9,11,13,15)]+[p for p in sal if 'pedal' in p])
v=tree('vcsl-tree.json'); A='Aerophones/Edge-blown Aerophones/'
add('sgossner/VCSL','vcsl',[p for p in v if p.endswith('.wav') and (p.startswith(A+'Pipe Organ/') or p.startswith(A+'Renaissance Organ/8') or any(k in p for k in ('Slit Drum/','Woodblock/','Frame Drum/','Bass Drum 1/')) or re.search(r'Bass Drum 2/bassdrum_(hit|roll_(pp|mp|mf|ff)\.)',p) or 'bdrum_muted' in p)])
o=tree('vsco-tree.json')
add('sgossner/VSCO-2-CE','vsco',[p for p in o if p.endswith('.wav') and any(p.startswith(k) for k in ('Strings/Cello Section/susvib','Strings/Cello Section/spic','Strings/Viola Section/susvib','Strings/Viola Section/spic','Strings/Violin Section/susVib','Strings/Violin Section/Spic','Strings/Violin Section/Trem','Strings/Viola Section/trem','Strings/Solo Contrabass/SusVib','Strings/Solo Contrabass/Spic','Brass/F Horn/sus','Brass/Tenor Trombone/sus','Brass/Tuba/sus','Percussion/Timpani'))])
def get(j):
    u,f=j
    if os.path.exists(f): return 0
    os.makedirs(os.path.dirname(f),exist_ok=True)
    for k in range(4):
        try:
            d=urllib.request.urlopen(u,timeout=90).read(); open(f+'.part','wb').write(d); os.rename(f+'.part',f); return len(d)
        except Exception as e: err=e
    print('FAIL',u,err); return 0
with cf.ThreadPoolExecutor(16) as ex: n=sum(ex.map(get,jobs))
print(len(jobs),'files',round(n/1e6),'MB')
