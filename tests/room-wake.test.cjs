const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{EventEmitter}=require('node:events'),{webcrypto}=require('node:crypto');
const isBoard=g=>['four','reversi','shogi'].includes(g);
const R=require('../shared/board-rules'),D=require('../shared/party-dice'),T=require('../shared/holdem-table');
const flush=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
function network({stallFirstHost=false}={}){
 const peers=new Map(),links=[],jobs=new Map();let serial=0,now=0,timer=0,stalled=false;
 class Link extends EventEmitter{
  constructor(){super();this.open=false;this.closed=false;}
  send(m){if(!this.open||this.fail)throw Error('send failed');const copy=JSON.parse(JSON.stringify(m));queueMicrotask(()=>{if(this.other.open)this.other.emit('data',copy);});}
  close(){if(this.closed)return;this.closed=true;const open=this.open;this.open=false;if(open)this.emit('close');this.other?.close();}
 }
 class Peer extends EventEmitter{
  constructor(id){super();this.id=typeof id==='string'?id:'guest-'+(++serial);this.open=false;this.destroyed=false;this.disconnected=false;this.links=[];peers.set(this.id,this);if(stallFirstHost&&typeof id==="string"&&!stalled){stalled=true;return;}queueMicrotask(()=>{if(!this.destroyed){this.open=true;this.emit('open');}});}
  connect(id){const x=new Link(),y=new Link(),dest=peers.get(id);x.other=y;y.other=x;this.links.push(x);links.push({x,y});queueMicrotask(()=>{if(x.closed)return;if(!dest||!dest.open){this.emit('error',{type:'peer-unavailable'});return;}dest.links.push(y);dest.emit('connection',y);x.open=y.open=true;y.emit('open');x.emit('open');});return x;}
  destroy(){this.destroyed=true;this.open=false;if(peers.get(this.id)===this)peers.delete(this.id);for(const c of this.links)c.close();}
  reconnect(){if(this.destroyed)throw Error('destroyed');this.disconnected=false;this.open=true;this.emit('open');}
 }
 return {Peer,peers,links,setTimeout(fn,ms){const id=++timer;jobs.set(id,{fn,at:now+ms});return id;},clearTimeout(id){jobs.delete(id);},async advance(ms){const end=now+ms;for(let i=0;i<1000;i++){const j=[...jobs].filter(([id,j])=>j.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!j){now=end;return;}jobs.delete(j[0]);now=j[1].at;j[1].fn();await flush();}throw Error('timer loop');}};
}
function setup(n,game,id){
 const events=new EventTarget(),document=new EventTarget();document.visibilityState='visible';
 const data=new Map([['fr-id',JSON.stringify(id)],['fr-name',JSON.stringify(id)]]),session=new Map();
 const store={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 const window={Peer:n.Peer,crypto:webcrypto,document,BoardRules:R,HoldemTable:T,PartyDice:D,BoardOnline:{profile:()=>({f:id,n:id})},FriendCenter:{profile:()=>({f:id})},localStorage:store,addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)};
 const file=isBoard(game)?'board-online':game==='holdem'?'holdem-room':'party-dice-room';
 vm.runInNewContext(fs.readFileSync(require.resolve('../shared/'+file),'utf8'),{window,document,sessionStorage:{getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v)},setTimeout:n.setTimeout,clearTimeout:n.clearTimeout,Math});
 let last,roomCode,status;
 const update=(...v)=>{last=isBoard(game)?{state:v[0],self:v[1],ready:v[2],match:v[4]}:v[0];};
 const options={game,name:()=>id,status:s=>status=s,room:c=>roomCode=c,update};
 const net=(isBoard(game)?window.BoardOnline:game==='holdem'?window.HoldemRoom:window.PartyDiceRoom).connect(options);
 return {net,get last(){return last},get room(){return roomCode||last?.room},get status(){return status},wake(type='online'){events.dispatchEvent(new Event(type));},visible(){document.dispatchEvent(new Event('visibilitychange'));},document};
}
for(const game of ['four','reversi','shogi','holdem','chinchiro','sugoroku'])test(game+' wakes after retry exhaustion and restores same match after host peer destruction',async()=>{
 const n=network(),h=setup(n,game,'ABC123'),g=setup(n,game,'DEF123');
 try{
  if(isBoard(game))await h.net.host('first');else if(game==='holdem')await h.net.host(2,'normal');else await h.net.host(2,{chinchiro:{cycles:1,spill:false},options:{size:40,seed:3,theme:'standard',custom:[],exact:true,catchup:true,missions:false,zone:false,teams:false}});
  await flush();await g.net.join(h.room);await flush();if(!isBoard(game))assert.equal(h.net.begin(false),true);await flush();
  assert.equal(g.last.ready,true);const match=g.last.match,oldRoom=h.room;
  if(isBoard(game))assert.equal(h.net.move(R.rules[game].moves(h.last.state)[0]),true);else if(game!=='holdem')assert.equal(h.net.move({type:'roll'}),true);
  await flush();const snapshot=JSON.stringify(g.last.state||g.last.view);
  const oldLink=n.links.length;g.wake();g.visible();await flush();assert.equal(n.links.length,oldLink,'healthy wake must not disconnect');
  const hostPeer=[...n.peers.values()].find(p=>p.id.endsWith(oldRoom));hostPeer.destroy();await flush();assert.equal(g.last.ready,false);
  await n.advance(60000);assert.match(g.status,/再接続できません/);
  h.wake();await flush();assert.equal(h.room,oldRoom);
  g.document.visibilityState='hidden';g.wake();await flush();assert.equal(g.last.ready,false);
  g.document.visibilityState='visible';g.visible();await flush();assert.equal(g.last.ready,true);assert.equal(g.last.match,match);assert.equal(JSON.stringify(g.last.state||g.last.view),snapshot);
  g.net.close();const attempts=n.links.length;g.wake();g.visible();await flush();assert.equal(n.links.length,attempts,'closed room never restarts');
 }finally{g.net.close();h.net.close();}
});

for(const game of ['four','reversi','shogi','holdem','chinchiro','sugoroku'])test(game+' manually restarts a host that never opened without changing the room',async()=>{
 const n=network({stallFirstHost:true}),h=setup(n,game,'ABC123'),g=setup(n,game,'DEF123');
 try{
  if(isBoard(game))await h.net.host('first');else if(game==='holdem')await h.net.host(2,'normal');else await h.net.host(2,{chinchiro:{cycles:1,spill:false},options:{size:40,seed:3,theme:'standard',custom:[],exact:true,catchup:true,missions:false,zone:false,teams:false}});
  await flush();const stale=[...n.peers.values()][0],roomId=stale.id;
  assert.equal(stale.open,false);await n.advance(12500);h.net.reconnect();await flush();
  const fresh=n.peers.get(roomId);assert.notEqual(fresh,stale);assert.equal(stale.destroyed,true);assert.equal(fresh.open,true);
  await g.net.join(h.room);await flush();assert.equal(g.last.ready,true);
 }finally{g.net.close();h.net.close();}
});
