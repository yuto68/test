import numpy as np, subprocess, hashlib
from scipy.signal import butter,sosfilt
R=32000
def tone(f,d,decay=9,end=None):
 t=np.arange(int(R*d))/R
 phase=2*np.pi*(f*t+(0 if end is None else (end-f)*t*t/(2*d)))
 return np.sin(phase)*np.minimum(1,t/.003)*np.exp(-t*decay)
def noise(d,lo,hi,decay,rng):
 t=np.arange(int(R*d))/R
 x=sosfilt(butter(2,[lo,hi],btype='bandpass',fs=R,output='sos'),rng.normal(size=len(t)))
 return x*np.minimum(1,t/.002)*np.exp(-t*decay)
def make(name,d,parts):
 rng=np.random.default_rng(int.from_bytes(hashlib.sha256(name.encode()).digest()[:4],'big'))
 x=np.zeros(int(R*d))
 def add(a,t,g):
  i=int(R*t);n=min(len(a),len(x)-i);x[i:i+n]+=a[:n]*g
 for part in parts:
  typ,t,g,*args=part
  add(tone(*args) if typ=='t' else noise(*args,rng),t,g)
 x*=.8/max(np.max(abs(x)),.001);x[-100:]*=np.linspace(1,0,100)
 subprocess.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(R),'-ac','1','-i','pipe:0','-c:a','libmp3lame','-b:a','64k','audio/party/'+name+'.mp3'],input=(x*32767).astype(np.int16).tobytes(),check=True)
def t(a,g,f,d,dec=9,end=None):return ('t',a,g,f,d,dec,end)
def n(a,g,d,lo,hi,dec=15):return ('n',a,g,d,lo,hi,dec)
fx={
'tap':(.13,[t(0,.6,740,.12,40,420),n(0,.35,.08,700,4000,40)]),
'tick':(.18,[t(0,1,1300,.16,28,900),t(0,.18,2400,.12,38)]),
'flip':(.25,[n(0,1,.16,650,6500,15),n(.10,.5,.1,2500,8500,25),t(.11,.25,400,.12,24,190)]),
'hit':(.28,[n(0,.7,.16,100,1700,15),t(0,.75,165,.24,13,52)]),
'boom':(.95,[n(0,1,.8,55,950,5),t(0,.75,105,.75,5,26),n(.02,.35,.35,1500,5000,9)]),
'drum':(.58,[n(0,.65,.17,100,2800,10),n(.13,.55,.18,100,2400,12),n(.26,.75,.2,100,2800,12),t(.36,.6,105,.2,18)]),
'safe':(.50,[t(0,.5,523,.36,6),t(.10,.55,659,.36,7),t(.19,.55,784,.3,6)]),
'special':(1.1,[t(0,.45,523,.6,4),t(.12,.4,659,.55,5),t(.24,.4,784,.65,4),t(.39,.5,1047,.68,4),t(.39,.14,2094,.6,7)]),
'lose':(.64,[t(0,.6,392,.3,7,330),t(.21,.6,277,.42,6,195),t(.25,.22,138,.33,8)]),
'chip':(.27,[n(0,.45,.08,2000,9000,32),t(0,.55,1750,.12,38,1250),t(.07,.5,2350,.15,26,1500),n(.07,.25,.10,1300,5000,24)]),
'roll':(.9,[q for i,a in enumerate([0,.09,.19,.31,.46,.62,.77]) for q in [n(a,.75/(1+i*.15),.1,650,5300,22),t(a,.45,830-i*57,.09,25,220)]]),
'land':(.23,[n(0,.65,.15,300,3800,19),t(0,.8,390,.19,18,125),t(.035,.3,970,.11,30,620)]),
'step':(.12,[t(0,.7,680,.10,30,480),n(0,.2,.08,1000,4500,40)]),
'merge':(.34,[t(0,.6,440,.22,10,660),t(.05,.45,880,.25,9,1320),t(.1,.18,1320,.2,10)]),
'slide':(.20,[n(0,.7,.14,350,2600,12),t(0,.3,230,.16,12,330)]),
'shogi':(.26,[n(0,.8,.12,350,2600,22),t(0,.8,490,.21,18,120)]),
'four':(.35,[n(0,.4,.12,500,3500,12),t(0,.5,750,.12,20,250),n(.13,.75,.13,250,1800,22),t(.13,.55,280,.2,20,110)])
}
for name,(duration,parts) in fx.items():make(name,duration,parts)
