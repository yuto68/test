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
  const html=read(file);const loader=html.slice(html.indexOf('/* PeerJS loader'),html.indexOf(mode==='multi'?'/* NETKIT':'/* FRIENDS'));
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
