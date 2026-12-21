import ctypes as C, numpy as np, subprocess, math, os, random, concurrent.futures
L=C.CDLL('libfluidsynth.so.3')
def fn(n,r,a):
 f=getattr(L,n);f.restype=r;f.argtypes=a;return f
P=C.c_void_p; I=C.c_int; D=C.c_double; S=C.c_char_p
new=fn('new_fluid_settings',P,[]); setn=fn('fluid_settings_setnum',I,[P,S,D]); sets=fn('fluid_settings_setint',I,[P,S,I]); synth=fn('new_fluid_synth',P,[P]); load=fn('fluid_synth_sfload',I,[P,S,I]); prog=fn('fluid_synth_program_change',I,[P,I,I]); on=fn('fluid_synth_noteon',I,[P,I,I,I]); off=fn('fluid_synth_noteoff',I,[P,I,I]); cc=fn('fluid_synth_cc',I,[P,I,I,I]); render=fn('fluid_synth_write_s16',I,[P,I,P,I,I,P,I,I]); dele=fn('delete_fluid_synth',None,[P]); dels=fn('delete_fluid_settings',None,[P])
# Each composition has its own tempo, key, harmonic plan, motif, orchestration and rhythmic language.
# Chord types: major, minor, major seventh, dominant seventh, minor seventh, suspended.
M=[0,4,7]; m=[0,3,7]; maj=[0,4,7,11]; dom=[0,4,7,10]; mi=[0,3,7,10]; sus=[0,5,7]
tracks={
 'portal':(112,60,[(0,maj),(7,dom),(9,mi),(5,maj),(2,mi),(7,dom),(0,maj),(5,maj)],[4,11,33,88],[0,4,7,9,7,4,2,4],'groove'),
 'bappai':(126,65,[(0,M),(5,M),(7,dom),(0,M),(9,m),(2,m),(7,dom),(0,M)],[12,24,35,61],[7,12,9,7,4,5,2,4],'swing'),
 'jirai':(100,57,[(0,m),(1,M),(0,m),(8,M),(5,m),(1,M),(7,sus),(0,m)],[80,47,38,95],[0,1,3,7,6,3,1,0],'tension'),
 'maxi':(132,62,[(0,m),(8,M),(3,M),(10,M),(5,m),(8,M),(7,dom),(0,m)],[81,30,34,48],[0,7,10,12,14,12,10,7],'drive'),
 'chinchiro':(108,62,[(0,m),(5,m),(0,m),(7,sus),(10,M),(5,m),(7,dom),(0,m)],[107,108,33,115],[0,3,7,10,12,10,7,3],'japan'),
 'sugoroku':(120,67,[(0,M),(5,M),(9,m),(7,dom),(0,M),(2,m),(5,M),(7,dom)],[8,25,32,73],[0,2,4,7,9,7,4,2],'hop'),
 '2048':(82,60,[(0,maj),(9,mi),(5,maj),(7,sus),(4,mi),(9,mi),(2,mi),(7,dom)],[10,4,33,89],[0,7,14,11,9,7,4,2],'ambient'),
 'reversi':(94,65,[(0,maj),(4,mi),(9,mi),(2,mi),(5,maj),(7,dom),(0,maj),(7,sus)],[0,46,43,71],[4,7,11,9,7,4,2,0],'chamber'),
 'shogi':(78,60,[(0,m),(8,M),(5,m),(0,m),(10,M),(5,m),(7,sus),(0,m)],[107,72,42,46],[0,2,3,7,8,7,3,2],'japan'),
 'four':(138,60,[(0,M),(5,M),(0,M),(7,M),(9,m),(5,M),(7,dom),(0,M)],[82,14,39,63],[0,4,7,12,11,7,4,2],'drive'),
 'holdem':(104,62,[(0,mi),(5,dom),(10,maj),(3,maj),(2,mi),(7,dom),(0,mi),(7,dom)],[0,11,32,65],[3,7,10,12,14,10,7,5],'swing'),
 'salary':(116,67,[(0,maj),(7,dom),(9,mi),(4,mi),(5,maj),(0,maj),(2,mi),(7,dom)],[4,26,33,62],[0,4,7,11,9,7,4,2],'groove'),
}
rate=32000
def make(item):
 name,(bpm,key,progress,programs,motif,style)=item
 rng=random.Random(name); beat=60/bpm; bars=16; duration=bars*4*beat
 ev=[]
 def note(ch,p,t,d,v):
  if not 0<=p<=127:return
  start=round(t*beat*rate); end=min(round((t+d)*beat*rate),round(duration*rate)-1)
  if start<end:ev.extend([(start,1,ch,p,v),(end,0,ch,p,0)])
 for bar in range(bars):
  root,quality=progress[bar%len(progress)]; tonic=key+root; t=bar*4
  while tonic>key+7:tonic-=12
  # Harmonic voicing in contrasting registers; varying inversion.
  chord=[tonic+x for x in quality]
  if style in ('ambient','chamber','japan'):
   for k in range(4):
    x=chord[(k+bar)%len(chord)]
    note(1,x,t+k,1.45 if style=='ambient' else .85,48+rng.randrange(11))
   for x in chord: note(3,x-12,t+.03,3.65,35 if style=='ambient' else 29)
  elif style=='swing':
   for k in (0.65,2.65):
    for x in chord: note(1,x,t+k,.54,52+rng.randrange(10))
   for k in range(4):note(2,tonic-24+(0,7,12,7)[k],t+k,.76,76)
  else:
   for k in (0,1.5,2.5):
    for x in chord:note(1,x,t+k,.65,48+rng.randrange(12))
   for k in (0,1.5,2,3.5): note(2,tonic-24+(7 if k==1.5 else 0),t+k,.42,73)
  if style in ('ambient','chamber','japan'):note(2,tonic-24,t,2.8,58);note(2,tonic-17,t+3,.65,49)
  # Distinct motif developed in phrases, the second phrase shifts octave and rhythmic accents.
  for k in range(4 if style in ('ambient','chamber','japan') else 6):
   offset=([0,1.25,2.25,3.25] if style in ('ambient','chamber','japan') else [0,.67,1.5,2,2.67,3.5] if style=='swing' else [0,.5,1.25,2,2.75,3.5])[k]
   n=motif[(k+bar*2+(3 if bar>=8 else 0))%len(motif)]
   pitch=tonic+n+12
   while pitch>88:pitch-=12
   if bar%4==3 and k>=3:pitch=tonic+12+quality[k%len(quality)]
   if style=='tension':pitch-=12
   note(0,pitch,t+offset,.72 if style in ('ambient','chamber','japan') else .36,64+rng.randrange(14))
  if style in ('drive','groove','hop','swing','tension'):
   for k in ([0,2] if style!='drive' else [0,1,2,3]):note(9,36,t+k,.13,67 if style=='swing' else 82)
   for k in (1,3):note(9,38 if style!='swing' else 37,t+k,.12,53 if style=='swing' else 73)
   for k in range(8):note(9,42,t+k*.5+(.08 if style=='swing' and k%2 else 0),.09,34+(k%2)*10)
  elif style=='japan':
   for k in (0,2.5):note(9,41,t+k,.27,55)
   note(9,76,t+3.5,.13,40)
  # sparse fills at phrase boundaries, not the same drum loop everywhere
  if bar%4==3 and style not in ('ambient','chamber','japan'):
   for k in (3,3.25,3.5,3.75):note(9,45+(k>3.4)*5,t+k,.1,48)
 settings=new();setn(settings,b'synth.sample-rate',rate);setn(settings,b'synth.gain',.85);sets(settings,b'synth.cpu-cores',1)
 sy=synth(settings)
 if load(sy,b'/usr/share/sounds/sf2/TimGM6mb.sf2',1)<0:raise RuntimeError('soundfont')
 for ch,p in enumerate(programs):prog(sy,ch,p);cc(sy,ch,7,[95,76,88,58][ch]);cc(sy,ch,10,[63,44,64,83][ch]);cc(sy,ch,91,26)
 cc(sy,9,7,78)
 total=round(duration*rate); pcm=np.zeros((total,2),dtype=np.int16); cursor=0
 for sample,typ,ch,p,v in sorted(ev)+[(total,0,0,0,0)]:
  if sample>cursor:
   ptr=pcm[cursor:].ctypes.data;render(sy,sample-cursor,ptr,0,2,ptr,1,2);cursor=sample
  if typ:on(sy,ch,p,v)
  else:off(sy,ch,p)
 dele(sy);dels(settings)
 x=pcm.astype(np.float32)/32768
 # Short boundary fades avoid clicks; preserve an uninterrupted musical phrase.
 n=int(rate*.035);x[:n]*=np.linspace(0,1,n)[:,None];x[-n:]*=np.linspace(1,0,n)[:,None]
 rms=np.sqrt(np.mean(x*x));x*=min(.88/max(np.max(np.abs(x)),1e-6),.14/max(rms,1e-6))
 pcm=np.int16(np.clip(x,-1,1)*32767)
 out='audio/original/'+name+'.mp3'
 subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','56k',out],input=pcm.tobytes(),check=True)
 print(name,round(duration,1),os.path.getsize(out),flush=True)
if __name__=='__main__':
 with concurrent.futures.ProcessPoolExecutor(max_workers=4) as ex:list(ex.map(make,tracks.items()))
