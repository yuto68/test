/* Shared presentation, audio and device-local history for the three party/card games. */
(function(root){
"use strict";
const clamp=(v,d)=>Number.isFinite(Number(v))?Math.min(1,Math.max(0,Number(v))):d;
const read=(key,d)=>{try{return JSON.parse(root.localStorage.getItem(key))??d;}catch{return d;}};
const write=(key,v)=>{try{root.localStorage.setItem(key,JSON.stringify(v));}catch{}};
const uid=()=>root.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
const THEMES={
 bappai:{home:[48,55,57,55,48,55,60,55],play:[45,52,57,52,45,52,60,52],danger:[45,46,45,48,45,46,45,43],end:[48,52,55,60,55,52,48,55],speed:380},
 jirai:{home:[43,50,55,50,43,50,53,50],play:[43,43,50,46,43,48,50,46],danger:[40,40,41,40,43,40,46,40],end:[43,46,50,55,50,46,43,50],speed:330},
 maxi:{home:[48,55,60,64,57,60,64,67],play:[45,52,57,60,48,55,60,64],danger:[45,48,52,57,43,46,50,55],end:[48,55,60,67,64,60,55,60],speed:320}
};
const MUSIC={bappai:"bappai",jirai:"jirai",maxi:"maxi"};
const CUES={tap:"tap",tick:"tick",flip:"flip",safe:"safe",hit:"hit",boom:"boom",kill:"special",fx:"special",lose:"lose",draw:"safe",drum:"drum",win:"../se/league-clear",end:"../se/league-clear",title:"../se/league-start"};
const GAMES={bappai:{name:"罰杯ナンバー",url:"bappai.html"},jirai:{name:"地雷カウント",url:"jirai.html"},maxi:{name:"マキシ殺し",url:"maxi.html"},salary:{name:"サラリーファイト",url:"salary.html"}};
const COMMON="game-polish-common";
const safeText=(v,n)=>String(v??"").slice(0,n);
function recent(game){const h=read("game-polish-"+game+"-history",[]);return Array.isArray(h)?h.filter(r=>r&&typeof r.id==="string"):[];}
function common(){const v=read(COMMON,null);return v&&typeof v==="object"?v:null;}
function profile(){const n=read("fr-name",""),f=read("fr-id",""),list=read("fr-list",[]);return {name:typeof n==="string"?n:"",code:typeof f==="string"?f:"",friends:Array.isArray(list)?list.length:0};}
function saveProfile(n){write("fr-name",safeText(n,10).trim());}
function clearCommon(){try{root.localStorage.removeItem(COMMON);}catch{}}
function saveCommon(v){write(COMMON,{music:v.music===true,musicVol:clamp(v.musicVol,.35),seVol:clamp(v.seVol,.8),motion:v.motion!==false,vib:v.vib!==false});}
function statsFor(game){
 const h=recent(game),t=read("game-polish-"+game+"-totals",{})||{},m={played:Math.max(0,Number(t.played)||0),wins:Math.max(0,Number(t.wins)||0),online:Math.max(0,Number(t.online)||0),cpu:Math.max(0,Number(t.cpu)||0),local:Math.max(0,Number(t.local)||0),special:Math.max(0,Number(t.special)||0)};
 const games=h.filter(r=>r.mode==="online"||r.mode==="cpu"),cards=new Map();let streak=0;
 for(const r of games){if(!r.win)break;streak++;}
 for(const r of h){if(!Array.isArray(r.cards))continue;for(const c of r.cards){if(!c||typeof c.name!=="string")continue;const k=c.name,entry=cards.get(k)||{name:k,used:0,won:0};entry.used++;if(c.win)entry.won++;cards.set(k,entry);}}
 return {...m,streak,recentCount:h.length,rate:m.online+m.cpu?m.wins/(m.online+m.cpu):null,cards:[...cards.values()].sort((a,b)=>b.used-a.used||a.name.localeCompare(b.name))};
}
const MODES={local:"1台対戦",online:"オンライン",cpu:"CPU"};
function create(o){
 const key="game-polish-"+o.game;const stored=common()||read(key,{})||{};
 const prefs={music:stored.music!==false,musicVol:clamp(stored.musicVol??.35,.35),seVol:clamp(stored.seVol??.8,.8),motion:stored.motion!==false,vib:stored.vib!==false};
 let ctx=null,seBus=null,bgmBus=null,unlocked=false,beat=0,timer=null,scene="home",dlg=null,opener=null;
 const doc=root.document;
 const report=state=>{doc.documentElement?.setAttribute?.("data-yuto-bgm-state",state);root.YutoBGMStatus?.(state);};
 let track=null,trackPath="",playToken=0,pendingMusic=false,blocked=false,failedPath="",synthPath="";
 const effects=new Map(),idle=[],synthSE=new Set(),synthBGM=new Set();let noiseBuffer=null;
 // Attenuation only: peak/RMS measured from the shipped MP3s; keep user sliders as the master controls.
 const musicGain={bappai:.65,jirai:.65,maxi:.55},cueGain={tap:.9,tick:.72,flip:.66,safe:.63,hit:.58,boom:.82,special:.82,lose:.8,drum:.67};
 const audioPath=name=>"audio/party/"+name+".mp3";
 const trackGain=()=>trackPath.startsWith("bgm/")?.65:musicGain[o.game]||1;
 function discard(a){try{a.pause();a.removeAttribute?.("src");a.load?.();}catch{}}
 function release(a,reuse=true){const v=effects.get(a);if(!v)return;effects.delete(a);a.removeEventListener?.("ended",v.done);a.removeEventListener?.("error",v.fail);a.pause();if(reuse&&idle.length<4)idle.push({a,path:v.path});else discard(a);}
 function stopNodes(set){for(const dispose of [...set])dispose(true);}
 function stopEffects(){for(const a of [...effects.keys()])release(a);stopNodes(synthSE);}
 function cue(name,fallback=()=>{}){if(!unlocked||!sounds()||doc.hidden||prefs.seVol<=0)return;const n=CUES[name];if(n&&root.YutoAudio?.play(audioPath(n),cueGain[n]||.7))return;if(!n||!root.Audio){fallback();return;}try{
  if(effects.size>=6)release(effects.keys().next().value);
  const path=audioPath(n),i=idle.findIndex(v=>v.path===path),slot=i<0?null:idle.splice(i,1)[0];
  const a=slot?slot.a:new root.Audio(path);a.preload="none";if(slot)try{a.currentTime=0;}catch{}
  const gain=cueGain[n]||.7,v={path,gain};a.volume=prefs.seVol*gain;
  v.done=()=>{if(effects.get(a)===v)release(a);};v.fail=()=>{if(effects.get(a)===v){release(a,false);if(sounds()&&!doc.hidden&&prefs.seVol>0)fallback();}};
  effects.set(a,v);a.addEventListener("ended",v.done,{once:true});a.addEventListener("error",v.fail,{once:true});Promise.resolve(a.play()).catch(v.fail);
 }catch{fallback();}}
 const sounds=()=>o.getSound()!==false;
 function save(){write(key,prefs);if(common())saveCommon(prefs);}
 function syncMotion(){doc.documentElement.classList.toggle("gp-reduce",!prefs.motion);}
 function getAudio(){
  if(!ctx){const C=root.AudioContext||root.webkitAudioContext;if(!C)return null;ctx=new C();seBus=ctx.createGain();bgmBus=ctx.createGain();seBus.connect(ctx.destination);bgmBus.connect(ctx.destination);}
  return ctx;
 }
 function volume(){if(track)track.volume=prefs.music?prefs.musicVol*trackGain():0;for(const [a,v] of effects)a.volume=sounds()?prefs.seVol*v.gain:0;if(!sounds()||prefs.seVol<=0)stopEffects();if(!ctx)return;seBus.gain.setTargetAtTime(sounds()?prefs.seVol:0,ctx.currentTime,.02);bgmBus.gain.setTargetAtTime(prefs.music?prefs.musicVol:0,ctx.currentTime,.08);}
 function unlock(force=false){unlocked=true;blocked=false;try{const c=getAudio();if(c?.state==="suspended"||c?.state==="interrupted")c.resume().catch(()=>{});}catch{}try{volume();music(force);}catch{}}
 function trackNode(source,nodes,set,limit){while(set.size>=limit)set.values().next().value(true);const done=stop=>{if(!set.delete(done))return;if(stop)try{source.stop();}catch{};for(const n of [source,...nodes])try{n.disconnect?.();}catch{}};set.add(done);source.onended=()=>done(false);}
 function note(bus,f,at,d,type,g,f2){if(!ctx||!bus||g<=0)return;const osc=ctx.createOscillator(),v=ctx.createGain();osc.type=type;osc.frequency.setValueAtTime(f,at);if(f2)osc.frequency.exponentialRampToValueAtTime(f2,at+d);
  v.gain.setValueAtTime(.0001,at);v.gain.linearRampToValueAtTime(Math.max(.001,g),at+.012);v.gain.exponentialRampToValueAtTime(.0001,at+d);osc.connect(v);v.connect(bus);trackNode(osc,[v],bus===bgmBus?synthBGM:synthSE,bus===bgmBus?12:24);osc.start(at);osc.stop(at+d+.025);}
 function tone(f,t0,d,type,g,f2){if(!unlocked||!sounds()||doc.hidden||prefs.seVol<=0)return;try{if(!ctx||ctx.state!=="running")return;volume();note(seBus,f,ctx.currentTime+t0,d,type,g,f2);}catch{}}
 function noise(){if(!unlocked||!sounds()||doc.hidden||prefs.seVol<=0||!ctx||ctx.state!=="running")return;try{const t=ctx.currentTime;if(!noiseBuffer){const n=Math.floor(ctx.sampleRate*.32),b=ctx.createBuffer(1,n,ctx.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);noiseBuffer=b;}const src=ctx.createBufferSource(),g=ctx.createGain(),filter=ctx.createBiquadFilter();src.buffer=noiseBuffer;filter.type="lowpass";filter.frequency.value=700;g.gain.setValueAtTime(.16,t);g.gain.exponentialRampToValueAtTime(.001,t+.32);src.connect(filter);filter.connect(g);g.connect(seBus);trackNode(src,[g,filter],synthSE,24);src.start();}catch{}}
 function stopSynth(){if(timer!==null){root.clearTimeout(timer);timer=null;}synthPath="";stopNodes(synthBGM);}
 function stopMusic(){playToken++;pendingMusic=false;stopSynth();track?.pause();report(!prefs.music||prefs.musicVol<=0?"off":"paused");}
 function music(force=false){
  if(!prefs.music||prefs.musicVol<=0||doc.hidden){stopMusic();report(!prefs.music||prefs.musicVol<=0?"off":"paused");return;}
  const next=(o.game==="bappai"?"audio/curated/":"audio/party/")+MUSIC[o.game]+".mp3";
  if(!root.Audio||failedPath===next){if(timer!==null&&synthPath===scene)return;stopMusic();synthMusic();return;}
  if(track&&trackPath===next&&(!track.paused||(pendingMusic&&!force)))return;
  if(blocked&&trackPath===next&&!force)return;
  stopMusic();const stamp=playToken;
  try{if(!track||next!==trackPath){if(track)discard(track);track=new root.Audio(next);trackPath=next;track.loop=true;track.preload="auto";}
   const a=track;volume();pendingMusic=true;report("loading");
   const fail=e=>{if(stamp!==playToken)return;pendingMusic=false;playToken++;a.pause();if(e?.name==="NotAllowedError"||e?.name==="AbortError"){blocked=e?.name==="NotAllowedError";report(blocked?"blocked":"paused");return;}failedPath=next;discard(a);track=null;trackPath="";synthMusic();};
   // Replace the listener instead of adding one every time the same track resumes.
   a.onerror=fail;Promise.resolve(a.play()).then(()=>{if(stamp===playToken){pendingMusic=false;blocked=false;report("playing");}},fail);
  }catch{if(stamp===playToken){pendingMusic=false;failedPath=next;synthMusic();}}
 }
 function synthMusic(){stopSynth();if(!unlocked||!prefs.music||prefs.musicVol<=0||doc.hidden||!ctx)return;synthPath=scene;report(ctx.state==="running"?"fallback":"paused");const theme=THEMES[o.game],pattern=theme[scene]||theme.play,ms=scene==="danger"?Math.round(theme.speed*.7):theme.speed;
  const tick=()=>{if(!prefs.music||prefs.musicVol<=0||doc.hidden||!ctx){stopMusic();return;}try{if(ctx.state==="running"){const n=pattern[beat%pattern.length],t=ctx.currentTime+.025;note(bgmBus,440*Math.pow(2,(n-69)/12),t,ms/1000*.86,"triangle",.12);if(beat%4===0)note(bgmBus,440*Math.pow(2,(n-81)/12),t,ms/1000*1.5,"sine",.13);beat++;}}catch{}timer=root.setTimeout(tick,ms);};tick();
 }
 function setScene(s){if(!THEMES[o.game][s])s="play";if(scene===s)return;scene=s;beat=0;music();doc.documentElement.dataset.gpScene=s;}
 function buzz(p){if(!(o.getVib?o.getVib():prefs.vib)||doc.hidden)return;try{root.navigator.vibrate?.(p);}catch{}}
 function sync(){volume();syncMotion();if(!prefs.music||prefs.musicVol<=0)stopMusic();else music();}
 function history(){return recent(o.game);}
 function totals(){const a=read(key+"-totals",{});return {played:Number(a.played)||0,online:Number(a.online)||0,local:Number(a.local)||0,cpu:Number(a.cpu)||0,wins:Number(a.wins)||0,special:Number(a.special)||0};}
 const goals=[["初陣","1試合を最後まで遊ぶ","played",1],["常連","5試合を完了","played",5],["百戦への道","20試合を完了","played",20],["オンラインデビュー","オンラインで1試合完了","online",1],["みんなで対戦","1台で3試合完了","local",3],["勝負師","自分のオンライン・CPU戦で3勝","wins",3],["名場面",{bappai:"全員セーフのラウンドがある試合を3回完了",jirai:"ドボン0回の参加者がいる試合を3回完了",maxi:"特殊勝利または逃げ切りで決着した試合を3回完了"}[o.game],"special",3]];
 function record(r){
  if(!r||typeof r.id!=="string")return false;
  const h=history();const seen=read(key+"-seen",[]);if(h.some(x=>x.id===r.id)||(Array.isArray(seen)&&seen.includes(r.id)))return false;
  const t=totals(),before=goals.filter(x=>t[x[2]]>=x[3]).length;
  const item={id:r.id,at:Date.now(),mode:MODES[r.mode]?r.mode:"local",result:String(r.result||"完了").slice(0,90),detail:String(r.detail||"").slice(0,100),win:!!r.win,special:!!r.special,
    replay:Array.isArray(r.replay)?r.replay.slice(0,200).map(x=>safeText(x,240)):[],
    cards:Array.isArray(r.cards)?r.cards.slice(0,10).filter(x=>x&&typeof x.name==="string").map(x=>({name:safeText(x.name,40),win:x.win===true})):[]};
  t.played++;t[item.mode]++;if(item.win)t.wins++;if(item.special)t.special++;
  write(key+"-history",[item,...h].slice(0,60));write(key+"-seen",[r.id,...(Array.isArray(seen)?seen:[])].slice(0,500));write(key+"-totals",t);refreshSummary();
  if(goals.filter(x=>t[x[2]]>=x[3]).length>before){const n=doc.createElement("div");n.className="gp-toast";n.setAttribute("role","status");n.textContent="実績を獲得しました！";doc.body.append(n);root.setTimeout(()=>n.remove(),3000);}
  return true;
 }
 function refreshSummary(){const e=doc.getElementById("gpSummaryCount");if(e){const t=totals();e.textContent=t.played+"試合完了 · 実績 "+goals.filter(x=>t[x[2]]>=x[3]).length+"/"+goals.length;}}
 function node(tag,txt,cls){const n=doc.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;}
 function button(txt,fn){const b=node("button",txt,"btn");b.type="button";b.onclick=fn;return b;}
 function renderDialog(tab){
  const content=dlg.querySelector(".gp-content");content.replaceChildren();
  const nav=dlg.querySelector(".gp-tabs");for(const b of nav.children)b.setAttribute("aria-pressed",String(b.dataset.tab===tab));
  if(tab==="settings"){
   function check(label,checked,change){const l=node("label",null,"gp-control"),i=node("input");i.type="checkbox";i.checked=checked;i.onchange=()=>change(i.checked);l.append(i,node("span",label));content.append(l);}
   function range(label,val,change){const l=node("label",null,"gp-range"),row=node("span"),out=node("b",Math.round(val*100)+"%");row.append(node("span",label),out);const i=node("input");i.type="range";i.min=0;i.max=100;i.value=Math.round(val*100);i.oninput=()=>{out.textContent=i.value+"%";change(+i.value/100);};l.append(row,i);content.append(l);}
   check("BGM",prefs.music,v=>{prefs.music=v;save();saveCommon(prefs);unlock();sync();});
   range("BGM音量",prefs.musicVol,v=>{prefs.musicVol=v;save();sync();});
   check("効果音",sounds(),v=>{o.setSound(v);sync();});
   range("効果音音量",prefs.seVol,v=>{prefs.seVol=v;save();sync();});
   check("振動（対応端末のみ）",o.getVib?o.getVib():prefs.vib,v=>{prefs.vib=v;o.setVib?.(v);save();});
   check("画面アニメーション",prefs.motion,v=>{prefs.motion=v;save();syncMotion();});
   content.append(button("効果音を試す",()=>{unlock();cue("safe",()=>{tone(523,0,.13,"triangle",.12);tone(784,.15,.21,"triangle",.12);});}));
   const credits=node("a","音源クレジット・ライセンス");credits.href="audio/PARTY_ATTRIBUTION.md";credits.target="_blank";credits.rel="noopener noreferrer";content.append(credits);
   content.append(node("p","BGMは初期ON。ブラウザが自動再生を制限したときだけ再生待ちになり、通常操作で再開します。","muted"));
  }else{
   const t=totals();const stats=node("div",null,"gp-metrics");for(const [label,value] of [["完了試合",t.played],["オンライン",t.online],["自分の勝利",t.wins]]){const n=node("div");n.append(node("b",String(value)),node("span",label));stats.append(n);}content.append(stats);
   const a=statsFor(o.game);content.append(node("p", "自分の勝率 "+(a.rate===null?"—":Math.round(a.rate*100)+"%")+" · 直近の連勝 "+a.streak+" · CPU "+a.cpu+"試合 · 1台 "+a.local+"試合"));
   if(a.cards.length){content.append(node("h3","カード別成績（直近の保存試合）"));const list=node("div",null,"gp-history");for(const c of a.cards){const n=node("div");n.append(node("b",c.name),node("span",c.used+"回使用 · ターン勝利 "+Math.round(100*c.won/c.used)+"%"));list.append(n);}content.append(list);}
   content.append(node("h3","実績"));const grid=node("div",null,"gp-goals");for(const [name,desc,k,max] of goals){const n=node("div",null,"gp-goal");n.dataset.done=String(t[k]>=max);n.append(node("b",(t[k]>=max?"✓ ":"")+name),node("small",desc),node("span",Math.min(t[k],max)+" / "+max));const p=node("progress");p.max=max;p.value=Math.min(t[k],max);n.append(p);grid.append(n);}content.append(grid);
   content.append(node("h3","最近の対戦履歴（この端末）"));const list=node("div",null,"gp-history");for(const r of history().slice(0,20)){const n=node("div");n.append(node("b",r.result),node("small",MODES[r.mode]+" · "+new Date(r.at).toLocaleString("ja-JP")),node("span",r.detail));if(Array.isArray(r.replay)&&r.replay.length){const d=node("details"),summary=node("summary","対戦を振り返る（"+r.replay.length+"手）"),ol=node("ol");d.append(summary,ol);d.addEventListener("toggle",()=>{if(d.open&&!ol.children.length)for(const line of r.replay)ol.append(node("li",line));});n.append(d);}list.append(n);}if(!list.children.length)list.append(node("p","まだ記録がありません。対戦を最後まで遊ぶと記録されます。","muted"));content.append(list);
  }
 }
 function open(tab="settings"){
  if(!dlg){dlg=node("dialog",null,"gp-dialog");dlg.setAttribute("aria-labelledby","gpDialogTitle");const header=node("div",null,"gp-dialog-head"),title=node("h2","ゲーム設定・成績");title.id="gpDialogTitle";header.append(title,button("閉じる",()=>dlg.close()));const nav=node("div",null,"gp-tabs");for(const [key,label] of [["settings","音声・演出"],["history","成績・実績"]]){const b=button(label,()=>renderDialog(key));b.dataset.tab=key;nav.append(b);}dlg.append(header,nav,node("div",null,"gp-content"));doc.body.append(dlg);dlg.addEventListener("close",()=>opener?.focus());}
  opener=doc.activeElement;renderDialog(tab);if(!dlg.open)dlg.showModal();
 }
 function mount(){
  if(common()&&o.setVib)o.setVib(prefs.vib);
  doc.documentElement.dataset.gpGame=o.game;syncMotion();
  // Each standalone entry point can install the same offline shell.
  if(o.game!=="maxi"&&root.location?.protocol==="https:"&&!/claude/.test(root.location.hostname)){try{root.navigator.serviceWorker?.register("sw.js").catch(()=>{});}catch{}}
  const anchor=doc.getElementById(o.anchor);if(anchor){const b=button("設定",()=>open());b.id="gpSettings";b.className="btn small gp-settings";b.setAttribute("aria-label","音声・演出・成績の設定");anchor.after(b);}
  const home=doc.getElementById(o.home);if(home){const sum=node("section",null,"panel gp-summary");sum.append(node("div","プレイ記録","gp-kicker"));const row=node("div",null,"gp-summary-row"),count=node("b","");count.id="gpSummaryCount";row.append(count,button("成績・実績を見る",()=>open("history")));sum.append(row);const a=node("a","← ゲーム一覧","gp-portal-link");a.href="index.html";a.setAttribute("aria-label","ゲーム一覧に戻る");sum.append(a);home.append(sum);refreshSummary();if(typeof home.querySelectorAll==="function")mountHomeTabs(home,sum);}
  const gesture=e=>{const force=e?.isTrusted!==false&&["pointerup","touchend","click","keydown"].includes(e?.type);if(!unlocked||blocked||ctx?.state==="suspended"||ctx?.state==="interrupted")unlock(force);else music(force);};for(const event of ["pointerdown","pointerup","touchend","click","keydown"])doc.addEventListener(event,gesture,{passive:true});root.addEventListener("online",()=>{failedPath="";if(!doc.hidden)music();});
  doc.addEventListener("visibilitychange",()=>{if(doc.hidden){stopEffects();stopMusic();ctx?.suspend().catch(()=>{});}else{const c=common();if(c)Object.assign(prefs,c);blocked=false;ctx?.resume().catch(()=>{});music();}});root.addEventListener("pagehide",()=>{stopEffects();stopMusic();ctx?.suspend().catch(()=>{});});root.addEventListener("pageshow",()=>{if(!doc.hidden){const c=common();if(c)Object.assign(prefs,c);blocked=false;ctx?.resume().catch(()=>{});music();}});
  music();
 }
 return {mount,tone,noise,cue,buzz,setScene,record,uid,sync,prefs,open,totals,history,save};
}
// Keep the same game controls in the DOM; only switch their containing panels.
let homeSelect=()=>false;
function mountHomeTabs(home,sum){
 const doc=root.document;
 const report=state=>{doc.documentElement?.setAttribute?.("data-yuto-bgm-state",state);root.YutoBGMStatus?.(state);};
 const panes=Array.from(home.querySelectorAll(":scope > [data-gp-pane]"));if(!panes.length)return;
 const nav=doc.createElement("nav");nav.className="gp-home-nav";nav.setAttribute("role","tablist");nav.setAttribute("aria-label","ゲームメニュー");
 const tabs=panes.map(p=>{const key=p.dataset.gpPane,b=doc.createElement("button");b.type="button";b.textContent=p.dataset.label;b.id="gp-tab-"+key;b.setAttribute("role","tab");b.setAttribute("aria-controls","gp-pane-"+key);p.id="gp-pane-"+key;p.setAttribute("role","tabpanel");p.setAttribute("aria-labelledby",b.id);nav.append(b);return b;});
 home.prepend(nav);
 const history=panes.find(p=>p.dataset.gpPane==="history");if(history&&sum)history.prepend(sum);
 const portal=sum?.querySelector(".gp-portal-link");if(portal){const footer=doc.createElement("div");footer.className="gp-home-footer";footer.append(portal);home.prepend(footer);}
 homeSelect=(key,focus=false,scroll=false)=>{const i=panes.findIndex(p=>p.dataset.gpPane===key);if(i<0)return false;panes.forEach((p,j)=>{const active=j===i;p.hidden=!active;tabs[j].setAttribute("aria-selected",String(active));tabs[j].tabIndex=active?0:-1;});if(focus)tabs[i].focus();if(scroll)root.scrollTo(0,0);return true;};
 tabs.forEach((b,i)=>{b.addEventListener("click",()=>homeSelect(panes[i].dataset.gpPane,false,true));b.addEventListener("keydown",e=>{let j=i;if(e.key==="ArrowRight")j=(i+1)%tabs.length;else if(e.key==="ArrowLeft")j=(i+tabs.length-1)%tabs.length;else if(e.key==="Home")j=0;else if(e.key==="End")j=tabs.length-1;else return;e.preventDefault();homeSelect(panes[j].dataset.gpPane,true,true);});});
 homeSelect("play");
}
root.GamePolish={create,uid,GAMES,statsFor,recent,common,saveCommon,clearCommon,profile,saveProfile,homeSelect:(...args)=>homeSelect(...args),mountHomeTabs};
})(typeof window!=="undefined"?window:globalThis);
