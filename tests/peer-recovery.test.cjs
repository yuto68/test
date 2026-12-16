const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {EventEmitter}=require('node:events');
const read=f=>fs.readFileSync(require('node:path').join(__dirname,'..',f),'utf8');
class Channel extends EventEmitter {
  constructor(){super();this.open=false;this.sent=[];this.peerConnection=new EventEmitter();this.peerConnection.addEventListener=this.peerConnection.on.bind(this.peerConnection);}
  send(m){this.sent.push(m);}
  close(){this.open=false;this.emit('close');}
  opened(){this.open=true;this.emit('open');}
}
function environment(file,mode){
  let now=100000;let next=1;const timers=new Map(),peers=[],storage=new Map(),intervals=[];
  class Peer extends EventEmitter{
    constructor(...args){super();this.args=args;this.open=false;this.destroyed=false;this.dials=[];peers.push(this);}
    connect(id,opts){const c=new Channel();c.id=id;c.opts=opts;this.dials.push(c);return c;}
    destroy(){this.destroyed=true;this.open=false;for(const c of this.dials)c.close();}
    reconnect(){this.disconnected=false;}
    opened(){this.open=true;this.emit('open');}
  }
  const nodes=new Map();function $(id){if(!nodes.has(id))nodes.set(id,{hidden:true,innerHTML:'',appendChild(){}});return nodes.get(id);}
  const document={addEventListener(){},createElement(){return {}},visibilityState:'visible'};
  const c={Peer,URLSearchParams,document,$,location:{search:'',protocol:'https:',origin:'https://example.com',pathname:'/test/'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},FR:{id:'ABCDEF'},UX:{uid:()=>String(next++)},RTCPeerConnection:function(){},Date:class extends Date{static now(){return now}},setTimeout:(fn,ms)=>{let id=next++;timers.set(id,{fn,due:now+ms});return id;},clearTimeout:id=>timers.delete(id),setInterval:fn=>intervals.push(fn),Promise,console,cfg:{kind:'classic',rule:'std',side:'A',match:1,skin:'native'},G:null,gameStarts:0,showHome(){c.G=null;},syncHome(){},newGame(o){c.G=o;c.gameStarts++;},other:s=>s==='A'?'B':'A'};
  c.window=c;vm.createContext(c);
  const html=read(file);const loader=html.slice(html.indexOf(file==='salary.html'?'/* Shared loader:':'/* PeerJS loader'),html.indexOf(mode==='multi'?(file==='salary.html'?'function createNet(o)':'/* NETKIT'):'/* FRIENDS'));
  const section=mode==='multi'?html.slice(html.indexOf('function createNet(o)'),html.indexOf('/* lobby panel')):html.slice(html.indexOf('const NET={peer:null,conn:null'),html.indexOf('$("hostBtn").onclick'));
  vm.runInContext(loader+section+(mode==='multi'?'\nthis.make=createNet;':'\nthis.net=NET;'),c);
  const step=ms=>{now+=ms;for(const[id,t]of [...timers])if(t.due<=now&&timers.delete(id))t.fn();for(const fn of intervals)fn();};
  const flush=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};
  return {c,peers,step,flush};
}
for(const file of ['bappai.html','jirai.html']){
  test(file+' slow dial, repeat hello, reconnect, leave',async()=>{
    const {c,peers,step,flush}=environment(file,'multi');let received=0;const n=c.make({key:'test',prefix:'p-',onChange(){},onState(){received++},onFx(){},onKicked(){},started:()=>false});
    n.join('ABCD','guest');await flush();assert.equal(peers.length,1);const p=peers[0];p.opened();const ch=p.dials[0];
    step(15000);assert.equal(p.dials.length,1,'do not tear down slow ICE early');
    ch.opened();assert.equal(ch.sent.at(-1).t,'hi');step(3000);assert.equal(ch.sent.at(-1).t,'hi');
    assert.equal(n.send({x:1}),false);ch.emit('data',{t:'st'});assert.equal(n.status,'ok');assert.equal(received,1);assert.equal(n.send({x:1}),true);
    ch.peerConnection.iceConnectionState='failed';ch.peerConnection.emit('iceconnectionstatechange');step(3000);assert.equal(p.dials.length,2);
    const c2=p.dials[1];c2.opened();c2.emit('data',{t:'st'});ch.emit('data',{t:'st'});assert.equal(received,2,'stale data ignored');
    n.leave(true);step(30000);await flush();assert.equal(n.role,null);assert.equal(p.dials.length,2);
  });
  test(file+' same member reconnects, stale actions and new midgame joins rejected',async()=>{
    const {c,peers,flush}=environment(file,'multi');let started=false,actions=0,joins=0;
    const n=c.make({key:'test',prefix:'p-',onChange(){},onAction(){actions++},joined(){joins++},payload:id=>({S:{privateFor:id}}),started:()=>started,max:3});
    n.host('host');await flush();const p=peers[0];p.opened();assert.equal(n.status,'ok');
    const a=new Channel();p.emit('connection',a);a.opened();a.emit('data',{t:'hi',id:'guest',n:'g'});a.emit('data',{t:'hi',id:'guest',n:'g'});assert.equal(joins,1);assert.equal(n.members.length,2);assert.equal(a.sent.at(-1).S.privateFor,'guest');started=true;
    const b=new Channel();p.emit('connection',b);b.opened();b.emit('data',{t:'hi',id:'guest',n:'g'});assert.equal(n.members.length,2);assert.equal(n.members[1].on,true);
    a.emit('data',{t:'act'});a.emit('data',{t:'hi',id:'guest',n:'g'});b.emit('data',{t:'act'});assert.equal(actions,1);
    const stranger=new Channel();p.emit('connection',stranger);stranger.opened();stranger.emit('data',{t:'hi',id:'other',n:'o'});assert.equal(stranger.sent.at(-1).t,'no');assert.equal(n.members.length,2);
  });
}
test('maxi guest tolerates slow ICE, retries hello, ignores duplicate first start and accepts rematch',async()=>{
  const {c,peers,step,flush}=environment('index.html','maxi');await c.joinRoom('1234');await flush();const p=peers[0];p.opened();const ch=p.dials[0];step(15000);assert.equal(p.dials.length,1);ch.opened();step(3000);assert.equal(ch.sent.filter(m=>m.t==='fid').length,2);
  const m={t:'start',initial:true,g:{kind:'classic',rule:'std',hostSide:'A',matchK:1}};ch.emit('data',m);ch.emit('data',m);assert.equal(c.gameStarts,1);assert.equal(ch.sent.at(-1).t,'ack');ch.emit('data',{...m,initial:false});assert.equal(c.gameStarts,1);c.G.winner='A';ch.emit('data',{...m,initial:false,g:{...m.g,mid:'second'}});assert.equal(c.gameStarts,2);
  ch.close();assert.equal(c.net.code,null);assert.equal(c.G,null);
});
test('maxi host releases failed negotiation, starts exactly once, re-sends initial without resetting game',async()=>{
  const {c,peers,step,flush}=environment('index.html','maxi');await c.hostRoom();await flush();const p=peers[0];p.opened();
  const a=new Channel();p.emit('connection',a);step(26000);assert.equal(c.net.conn,null);
  const b=new Channel();p.emit('connection',b);b.opened();b.emit('data',{t:'fid',f:'GUEST1',ready:1});assert.equal(c.gameStarts,1);
  b.emit('data',{t:'fid',f:'GUEST1',ready:1});assert.equal(c.gameStarts,1);assert.equal(b.sent.filter(m=>m.t==='start').length,2);b.emit('data',{t:'ack'});assert.equal(c.net.awaitAck,false);
  a.emit('close');assert.equal(c.net.conn,b);b.peerConnection.iceConnectionState='failed';b.peerConnection.emit('iceconnectionstatechange');assert.equal(c.net.conn,null);assert.equal(c.G,null);
});
test('maxi guest automatically retries missing room and cancellation stops pending callbacks',async()=>{
  const {c,peers,step,flush}=environment('index.html','maxi');await c.joinRoom('1234');await flush();const p=peers[0];p.opened();p.emit('error',{type:'peer-unavailable'});step(3000);assert.equal(p.dials.length,2);c.netClose();step(30000);await flush();assert.equal(c.net.code,null);assert.equal(p.dials.length,2);
});
test('maxi paired clients reject stale match messages, synchronize locks/cards, and accept a lock during final draft animation',async()=>{
  const a=environment('index.html','maxi').c,b=environment('index.html','maxi').c;
  const make=(you)=>({opp:'online',netMatch:'match-2',you,turn:0,stage:'pick',left:{A:['maxi','dojo'],B:['nati','mimi']},locks:{},cards:{},sent:false,myCard:null,winner:null});
  const packet=[];
  for(const c of [a,b]){c.G=make(c===a?'A':'B');c.render=()=>{};c.resolve=(x,y)=>{c.G.resolved=[x,y]};}
  vm.runInContext('sendHook=m=>enqueue(m)',a);vm.runInContext('sendHook=m=>enqueue(m)',b);
  a.enqueue=m=>packet.push([b,m]);b.enqueue=m=>packet.push([a,m]);
  const drain=()=>{while(packet.length){const [peer,m]=packet.shift();peer.onNet(m)}};
  a.onNet({t:'lock',mid:'old',turn:0});assert.equal(a.G.locks.B,undefined);
  a.onNet({t:'card',mid:'match-2',turn:0,id:'nati'});assert.equal(a.G.cards.B,undefined);
  a.G.locks.A=true;a.G.myCard='maxi';a.send({t:'lock',turn:0});drain();assert.equal(b.G.locks.A,true);
  b.G.locks.B=true;b.G.myCard='nati';b.send({t:'lock',turn:0});b.maybeSendCard();drain();
  assert.deepEqual(JSON.parse(JSON.stringify(a.G.resolved)),['maxi','nati']);assert.deepEqual(JSON.parse(JSON.stringify(b.G.resolved)),['maxi','nati']);assert.equal(a.G.turn,1);assert.equal(b.G.turn,1);
  a.onNet({t:'card',mid:'match-2',turn:0,id:'nati'});assert.equal(a.G.turn,1);
  a.G=make('A');a.G.stage='draft';a.G.draft={k:10};a.onNet({t:'lock',mid:'match-2',turn:0});assert.equal(a.G.locks.B,true);
});
for(const file of ['bappai.html','jirai.html'])test(file+' guest manual reconnect during active game restores same room and participant without resetting host',async()=>{const {c,peers,flush}=environment(file,'multi');let state=0;const n=c.make({key:'test',prefix:'p-',onChange(){},onState(){state++},started:()=>true});n.join('ABCD','guest');await flush();const p=peers[0];p.opened();const ch=p.dials[0];ch.opened();ch.emit('data',{t:'st'});assert.equal(state,1);const id=n.me;assert.equal(n.reconnect(),true);await flush();const ch2=p.dials[1];ch2.opened();assert.equal(ch2.sent.at(-1).id,id);assert.equal(n.room,'ABCD');ch2.emit('data',{t:'st'});assert.equal(state,2);assert.equal(n.status,'ok');});

async function maxiPair(){
  const host=environment('index.html','maxi'),guest=environment('index.html','maxi');
  for(const e of [host,guest]){
    e.c.crypto={randomUUID:require('node:crypto').randomUUID};
    e.c.render=()=>{};e.c.resolve=(a,b)=>{e.c.G.resolutions.push([a,b]);};
    e.c.newGame=o=>{e.c.gameStarts++;e.c.G={...o,turn:0,stage:'pick',left:{A:['maxi','dojo'],B:['nati','mimi']},locks:{},cards:{},sent:false,myCard:null,winner:null,resolutions:[]};};
  }
  await host.c.hostRoom();await guest.c.joinRoom(host.c.net.code);await host.flush();await guest.flush();
  const hp=host.peers[0],gp=guest.peers[0];hp.opened();gp.opened();
  function attach(gc=gp.dials.at(-1)){
    const hc=new Channel();hp.emit('connection',hc);hc.opened();gc.opened();
    function drain(filter=()=>true){
      let limit=200;
      while((hc.sent.length||gc.sent.length)&&limit--){
        for(const m of hc.sent.splice(0))if(filter(m,'host'))gc.emit('data',m);
        for(const m of gc.sent.splice(0))if(filter(m,'guest'))hc.emit('data',m);
      }
      assert.ok(limit>0,'no infinite message exchange');
    }
    return {hc,gc,drain};
  }
  const first=attach();first.drain();
  assert.equal(host.c.net.resume,true);assert.equal(guest.c.net.resume,true);
  assert.equal(host.c.net.awaitAck,false);assert.equal(host.c.gameStarts,1);assert.equal(guest.c.gameStarts,1);
  return {host,guest,hp,gp,first,attach};
}
test('maxi resume replays unacknowledged locks/cards without repeating a resolution',async()=>{
  const {host:h,guest:g,first:f,attach}=await maxiPair(),a=h.c,b=g.c;
  const initial=a.G.netMatch;
  a.G.locks.A=true;a.G.myCard='maxi';a.send({t:'lock',turn:0});f.drain();
  b.G.locks.B=true;b.G.myCard='nati';b.send({t:'lock',turn:0});b.maybeSendCard();
  // Host receives guest lock/card and resolves, but host card and ACK are dropped.
  f.drain((m,side)=>side==='guest');assert.equal(a.G.turn,1);assert.equal(b.G.turn,0);
  f.hc.close();f.gc.close();assert.equal(a.maxiPaused(),true);assert.equal(b.maxiPaused(),true);
  assert.equal(a.G.netMatch,initial);assert.equal(b.G.netMatch,initial);
  h.step(1000);g.step(1000);await h.flush();await g.flush();
  const second=attach();second.drain();
  assert.equal(a.maxiPaused(),false);assert.equal(b.maxiPaused(),false);
  assert.equal(a.G.turn,1);assert.equal(b.G.turn,1);
  assert.deepEqual(a.G.resolutions,[['maxi','nati']]);assert.deepEqual(b.G.resolutions,[['maxi','nati']]);
  assert.equal(a.net.out.length,0);assert.equal(b.net.out.length,0);
  // Duplicate and stale channel packets cannot resolve a second time.
  second.gc.emit('data',{t:'rp',n:1,m:{t:'card',turn:0,mid:initial,id:'maxi'}});
  f.gc.emit('data',{t:'rp',n:99,m:{t:'bye'}});assert.equal(b.G.turn,1);
  a.G.winner='A';b.G.winner='A';a.startOnline({kind:'classic',rule:'std',you:'A',matchK:1,matchA:0});
  second.drain((m,side)=>side==='guest');assert.equal(a.gameStarts,2);assert.equal(b.gameStarts,1);
  second.hc.close();second.gc.close();h.step(1000);g.step(1000);const third=attach();third.drain();
  assert.equal(b.gameStarts,2);assert.equal(a.G.netMatch,b.G.netMatch);assert.equal(a.gameStarts,2);
});
test('maxi resume rejects stranger and wrong host session; expires without awarding a win',async()=>{
  const {host:h,guest:g,hp,first:f,attach}=await maxiPair(),a=h.c,b=g.c;
  f.hc.close();f.gc.close();const stranger=new Channel();hp.emit('connection',stranger);stranger.opened();
  stranger.emit('data',{t:'fid',ready:1,f:'OTHER1',resume:'stranger-token-12345'});
  assert.equal(a.net.conn,null);assert.equal(a.gameStarts,1);assert.equal(a.maxiPaused(),true);
  h.step(1000);g.step(1000);const next=attach();
  next.gc.emit('data',{t:'resume',key:b.net.key,session:'different-session-12345',a:0,f:'OTHER1'});
  assert.equal(b.maxiPaused(),true);
  next.drain();assert.equal(a.maxiPaused(),false);assert.equal(b.maxiPaused(),false);
  next.hc.close();next.gc.close();h.step(181000);g.step(181000);assert.equal(a.net.code,null);assert.equal(b.net.code,null);assert.equal(a.G,null);assert.equal(b.G,null);
});
test('maxi resume waits for lost initial ACK and retransmits exactly one initial match',async()=>{
  const {host:h,guest:g,first:f}=await maxiPair(),a=h.c,b=g.c;
  // Simulate an initial ACK lost immediately after the guest sees the start.
  a.net.awaitAck=true;h.step(3000);f.drain();assert.equal(a.net.awaitAck,false);assert.equal(a.gameStarts,1);assert.equal(b.gameStarts,1);
});

function reloadFixture(){
  const e=environment('index.html','maxi'), c=e.c, bag=new Map();
  const store={getItem:k=>bag.get(k)??null,setItem:(k,v)=>bag.set(k,v),removeItem:k=>bag.delete(k)};
  function configure(x,type='reload'){
    x.sessionStorage=store;x.performance={getEntriesByType:()=>[{type}]};x.POOL=['dojo','kyuu','maxi','utsu','zeni','rio','char','nati','mimi','pamo'];
    x.stats={secret:false};x.showFx=()=>{};x.render=()=>{};x.checkTitles=()=>[];
  }
  configure(c);
  Object.assign(c.net,{host:false,code:'1234',started:true,resume:true,key:'guest-key-123456789',session:'host-session-12345678',initialGame:{mid:'mid',kind:'classic'},tx:2,rx:1,acked:1,out:[{t:'rp',n:2,m:{t:'lock',mid:'mid',turn:0}}]});
  c.G={uid:'save-id',netMatch:'mid',opp:'online',you:'A',kind:'classic',rule:'std',skin:'native',stage:'pick',turn:0,hist:[],w:0,l:0,matchK:1,matchA:0,deck:{A:c.POOL.slice(0,5),B:c.POOL.slice(5)},left:{A:c.POOL.slice(0,5),B:c.POOL.slice(5)},locks:{A:true},cards:{},myCard:'maxi',sent:false};
  return {e,store,bag,configure};
}
test('maxi clean page reload retains selected hidden card, sequence queue and room, then reopens peer',async()=>{
  const {e,bag,configure}=reloadFixture();e.c.maxiCheckpoint();assert.ok(bag.has('maxi-reload-v1'));
  const next=environment('index.html','maxi');configure(next.c);
  assert.equal(next.c.maxiRestore(),true);assert.equal(next.c.G.myCard,'maxi');assert.equal(next.c.G.locks.A,true);assert.equal(next.c.net.tx,2);assert.equal(next.c.net.out[0].n,2);assert.equal(next.c.net.auth,false);assert.equal(next.c.maxiPaused(),true);assert.equal(bag.size,0);
  await next.flush();assert.equal(next.peers.length,1);next.peers[0].opened();const ch=next.peers[0].dials[0];ch.opened();assert.equal(ch.sent.at(-1).resume,'guest-key-123456789');
});
test('maxi checkpoint rejects expired, malformed and new-tab navigation; explicit exit clears checkpoint',()=>{
  const {e,bag,configure}=reloadFixture();const c=e.c;c.maxiCheckpoint();const saved=bag.get('maxi-reload-v1');
  for(const mutate of [s=>s.at-=181000,s=>s.n.out[0].n=99,s=>s.g.left.A=['invalid']]){
    const s=JSON.parse(saved);mutate(s);bag.set('maxi-reload-v1',JSON.stringify(s));const x=environment('index.html','maxi').c;configure(x);assert.equal(x.maxiRestore(),false);assert.equal(bag.size,0);
  }
  bag.set('maxi-reload-v1',saved);const x=environment('index.html','maxi').c;configure(x,'navigate');assert.equal(x.maxiRestore(),false);
  c.maxiCheckpoint();c.netClose();assert.equal(bag.size,0);
});
test('maxi finishes final draft animation on reload without replaying a move',()=>{
  const {e,configure}=reloadFixture();const c=e.c;c.G.kind='draft';c.G.stage='draft';c.G.draft={k:10,pool:[]};c.G.left={A:[],B:[]};c.G.locks={};c.G.myCard=null;c.G.busy=true;c.maxiCheckpoint();
  const x=environment('index.html','maxi').c;configure(x);assert.equal(x.maxiRestore(),true);assert.equal(x.G.busy,false);assert.equal(x.G.stage,'pick');assert.equal(x.G.left.A.length,5);assert.equal(x.G.turn,0);
});

for(const file of ['bappai.html','jirai.html','salary.html'])test(file+' rejects forged room identity, malformed packets and action flood while genuine reconnect succeeds',async()=>{
  const {c,peers,flush}=environment(file,'multi');let actions=0;
  const n=c.make({key:'auth-test',prefix:'p-',protocol:5,onChange(){},onAction(){actions++},payload:()=>({S:null}),started:()=>false,max:3});
  n.host('host');await flush();const p=peers[0];p.opened();
  const add=()=>{const ch=new Channel();p.emit('connection',ch);ch.opened();return ch;};
  const hi={t:'hi',v:5,id:'guest',n:'G',auth:'a-valid-token-12345678'};
  const g=add();g.emit('data',hi);assert.equal(n.members.length,2);
  const fake=add();fake.emit('data',{...hi,auth:'other-token-123456789'});assert.equal(fake.sent.at(-1).t,'no');assert.equal(fake.open,false);
  g.emit('data',{...hi,id:'another'});assert.equal(n.members.length,2);
  g.emit('data',{t:'act',value:Infinity});g.emit('data',JSON.parse('{"t":"act","__proto__":{"x":1}}'));g.emit('data',{t:'act',v:'x'.repeat(513)});assert.equal(actions,0);
  for(let i=0;i<40;i++)g.emit('data',{t:'act',a:'pick'});assert.equal(actions,30);
  const again=add();again.emit('data',hi);assert.equal(g.open,false);again.emit('data',{t:'act',a:'pick'});assert.equal(actions,31);assert.equal(n.members.length,2);
});
test('maxi malformed start and action values cannot enter the state machine',async()=>{
 const {c,peers,flush}=environment('index.html','maxi');await c.joinRoom('1234');await flush();peers[0].opened();const ch=peers[0].dials[0];ch.opened();
 const m={t:'start',initial:true,g:{kind:'classic',rule:'std',hostSide:'A',matchK:1,mid:'match'}};
 for(const g of [{...m.g,matchK:Infinity},{...m.g,hostSide:{}},{...m.g,rule:'invalid'}])ch.emit('data',{...m,g});
 assert.equal(c.gameStarts,0);ch.emit('data',m);assert.equal(c.gameStarts,1);assert.equal(c.maxiPacket({t:'rp',n:1,m:{t:'card',turn:0,id:{}}}),false);
});
