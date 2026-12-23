const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),{EventEmitter}=require('node:events'),{webcrypto}=require('node:crypto'),R=require('../shared/board-rules'),T=require('../shared/holdem-table');
function harness(kind,game="four"){
 const peers=new Map(),links=[],timers=new Map();let counter=0,timerId=0,drop=false;
 class Conn extends EventEmitter{constructor(id){super();this.peer=id;this.open=false;}send(m){if(drop&&m.t==='move'){drop=false;return;}const o=this.other;queueMicrotask(()=>{if(o.open)o.emit('data',structuredClone(m));});}close(){if(!this.open)return;this.open=false;this.other.open=false;this.emit('close');this.other.emit('close');}}
 class Peer extends EventEmitter{constructor(id){super();this.id=typeof id==='string'?id:'guest'+(++counter);this.destroyed=false;peers.set(this.id,this);queueMicrotask(()=>{if(!this.destroyed){this.open=true;this.emit('open');}});}connect(id){const p=peers.get(id),a=new Conn(id),b=new Conn(this.id);a.other=b;b.other=a;links.push(a);queueMicrotask(()=>{if(!p||p.destroyed){this.emit('error',{type:'peer-unavailable'});return;}p.emit('connection',b);a.open=b.open=true;b.emit('open');a.emit('open');});return a;}destroy(){this.destroyed=true;peers.delete(this.id);this.open=false;}reconnect(){if(!this.destroyed){this.open=true;queueMicrotask(()=>this.emit('open'));}}}
 const delay=(f,n)=>{timers.set(++timerId,{f,n});return timerId},clear=id=>timers.delete(id),tick=()=>new Promise(r=>setImmediate(r));
 const run=n=>{for(const [id,t] of [...timers])if(t.n===n&&timers.delete(id))t.f();};
 const setup=(id,session=new Map())=>{const data=new Map([['fr-id',JSON.stringify(id)],['fr-name',JSON.stringify(id)]]),storage=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)}),window={Peer,crypto:webcrypto,BoardRules:R,HoldemTable:T,localStorage:storage(data),sessionStorage:storage(session)};const poker=kind==='poker';if(poker)window.BoardOnline={profile:()=>({f:id,n:id})};const src=fs.readFileSync(require.resolve('../shared/'+(poker?'holdem-room':'board-online')),'utf8');vm.runInNewContext(src,{window,sessionStorage:window.sessionStorage,setTimeout:delay,clearTimeout:clear,Math,Date,Uint8Array,Uint32Array});let dataOut,room,status;const o={game,status:s=>status=s,room:r=>room=r,update:(...a)=>dataOut=poker?a[0]:{state:a[0],side:a[1],ready:a[2],id:a[4],log:a[5]}};const net=(poker?window.HoldemRoom:window.BoardOnline).connect(o);return {net,session,get data(){return dataOut},get room(){return room||dataOut?.room},get status(){return status}};};
 return {setup,peers,links,timers,tick,run,drop:()=>drop=true};
}
test('board signaling reconnect preserves host match identity and previously accepted moves',async()=>{const h=harness('board'),a=h.setup('ABC123'),b=h.setup('DEF123');await a.net.host('second');await h.tick();await b.net.join(a.room);await h.tick();assert.ok(b.net.move(3));await h.tick();let id=a.data.id;const p=[...h.peers.values()].find(p=>p.id.includes('-four-'));p.open=false;p.emit('disconnected');await h.tick();assert.equal(a.data.id,id);assert.equal(a.data.log.length,1);assert.equal(a.data.ready,true);assert.ok(a.net.move(2));await h.tick();assert.equal(b.data.log.length,2);a.net.close();b.net.close();});
test('board ACK timeout stops moves, auto-rejoins same match and avoids duplicate application',async()=>{const h=harness('board'),a=h.setup('ABC123'),b=h.setup('DEF123');await a.net.host('second');await h.tick();await b.net.join(a.room);await h.tick();h.drop();assert.ok(b.net.move(3));assert.equal(b.data.ready,false);h.run(10000);assert.equal(b.data.ready,false);h.run(1200);await h.tick();assert.equal(b.data.ready,true);assert.equal(a.data.log.length,0);assert.ok(b.net.move(3));await h.tick();assert.equal(a.data.log.length,1);assert.ok(a.net.move(2));await h.tick();h.run(10000);assert.equal(b.data.ready,true);a.net.close();b.net.close();});
test('board reload with same session token recovers existing game without reset',async()=>{const h=harness('board'),a=h.setup('ABC123'),b=h.setup('DEF123');await a.net.host('second');await h.tick();await b.net.join(a.room);await h.tick();assert.ok(b.net.move(3));await h.tick();b.net.close();h.links.at(-1).close();const b2=h.setup('DEF123',b.session);await b2.net.join(a.room);await h.tick();assert.equal(b2.data.ready,true);assert.equal(b2.data.id,a.data.id);assert.equal(b2.data.log.length,1);a.net.close();b2.net.close();});
test('poker pending action times out, disables action, then reconnects preserving seat and snapshot',async()=>{const h=harness('poker'),a=h.setup('ABC123'),b=h.setup('DEF123');await a.net.host(2,'easy');await h.tick();await b.net.join(a.room);await h.tick();assert.ok(a.net.begin(false));await h.tick();if(a.data.view.turn===0){assert.ok(a.net.move({type:'call'}));await h.tick();}assert.equal(b.data.view.turn,1);const seq=b.data.view.seq;h.drop();assert.ok(b.net.move({type:'call'}));assert.equal(b.data.ready,false);h.run(10000);assert.equal(b.data.ready,false);h.run(1000);await h.tick();assert.equal(b.data.ready,true);assert.equal(b.data.view.seq,seq);assert.ok(b.net.move({type:'call'}));await h.tick();assert.equal(b.data.view.seq,seq+1);h.run(10000);assert.equal(b.data.ready,true);a.net.close();b.net.close();});
test('both guests recreate a destroyed signaling peer automatically and retain room',async()=>{for(const kind of ['board','poker']){const h=harness(kind),a=h.setup('ABC123'),b=h.setup('DEF123');kind==='board'?await a.net.host('second'):await a.net.host(2,'easy');await h.tick();await b.net.join(a.room);await h.tick();if(kind==='poker'){a.net.begin(false);await h.tick();}const old=[...h.peers.values()].find(p=>p.id.startsWith('guest'));old.destroy();h.links.at(-1).close();h.run(kind==='board'?1200:1000);await h.tick();assert.ok(b.data.ready,kind);assert.ok([...h.peers.values()].some(p=>p.id.startsWith('guest')&&p!==old));a.net.close();b.net.close();}});

for(const game of ["four","reversi","shogi"])test(game+" complete online match with actual host/guest protocol, reconnect, and matching final state",async()=>{
 const h=harness("board",game),a=h.setup("ABC123"),b=h.setup("DEF123");const r=R.rules[game];
 try{await a.net.host("second");await h.tick();await b.net.join(a.room);await h.tick();assert.ok(a.data.ready&&b.data.ready);
 let seed=87,steps=0;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
 while(a.data.state.winner===null&&steps<1500){
  const s=a.data.state,who=s.turn===a.data.side?a:b,other=who===a?b:a,opts=r.moves(s),m=opts[Math.floor(rng()*opts.length)];
  assert.equal(other.net.move(m),false);assert.ok(who.net.move(m),game+" ply "+steps);await h.tick();steps++;
  assert.equal(JSON.stringify(a.data.state),JSON.stringify(b.data.state));assert.equal(a.data.log.length,steps);
  if(steps===4){h.links.at(-1).close();await h.tick();assert.equal(b.data.ready,false);b.net.reconnect();await h.tick();assert.ok(a.data.ready&&b.data.ready);assert.equal(a.data.log.length,steps);assert.equal(JSON.stringify(a.data.state),JSON.stringify(b.data.state));}
 }
 assert.notEqual(a.data.state.winner,null);assert.equal(b.data.state.winner,a.data.state.winner);assert.equal(a.net.move(0),false);
 }finally{a.net.close();b.net.close();}
});
for(const level of ["easy","normal","hard","local"])test("holdem online "+level+" complete session, guest synchronization and reconnect",async()=>{
 const h=harness("poker"),a=h.setup("ABC123"),b=h.setup("DEF123"),c=h.setup("GHI123");const useCpu=level!=="local";
 try{await a.net.host(4,useCpu?level:"normal");await h.tick();await b.net.join(a.room);await h.tick();await c.net.join(a.room);await h.tick();assert.ok(a.net.begin(useCpu));await h.tick();
 let steps=0;while(!a.data.view.matchOver&&steps++<1200){
  const v=a.data.view;
  if(v.phase==="result"){assert.ok(a.net.next());}
  else if(v.players[v.turn].cpu){h.run(350);}
  else {const who=[a,b,c][v.turn];assert.ok(who.net.move({type:"call"}));}
  await h.tick();assert.equal(a.data.view.seq,b.data.view.seq);assert.equal(a.data.view.seq,c.data.view.seq);
  for(const f of [a,b,c])assert.ok(T.validView(f.data.view,f.data.self));
  if(steps===5){h.links[0].close();await h.tick();b.net.reconnect();await h.tick();assert.ok(b.data.ready);assert.equal(a.data.view.seq,b.data.view.seq);}
 }
 assert.ok(a.data.view.matchOver);assert.ok(b.data.view.matchOver&&c.data.view.matchOver);assert.equal(T.sum(a.data.view.stacks),a.data.view.players.length*100);
 }finally{for(const f of [a,b,c])f.net.close();}
});

for(const kind of ["board","poker"])test(kind+" rejects same-profile invitations without retrying or disrupting a legitimate game",async()=>{
 const h=harness(kind),a=h.setup("ABC123"),same=h.setup("ABC123"),b=h.setup("DEF123"),c=h.setup("GHI123");
 try{
  kind==="board"?await a.net.host("first"):await a.net.host(2,"normal");await h.tick();await same.net.join(a.room);await h.tick();assert.match(same.status,/同じフレンドコード/);
  const n=h.links.length;h.run(1000);h.run(1200);h.run(500);await h.tick();assert.equal(h.links.length,n);
  await b.net.join(a.room);await h.tick();assert.ok(b.data.ready);
  await c.net.join(a.room);await h.tick();assert.match(c.status,/別の参加者|満席/);assert.ok(b.data.ready);
  same.net.reconnect();await h.tick();assert.match(same.status,/同じフレンドコード/);
 }finally{for(const x of [a,b,c,same])x.net.close();}
});
