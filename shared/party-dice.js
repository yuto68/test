(function(root){"use strict";
const goal=24,faces="⚀⚁⚂⚃⚄⚅",games=["chinchiro","sugoroku"],key=g=>"yuto-party-dice-"+g+"-v1";
const tasks={3:"好きな飲み物で乾杯",5:"最近笑ったことを話す",7:"2マス進む",9:"隣の人に質問",12:"水分休憩",14:"1マス戻る",16:"全員で好きな食べ物を発表",19:"好きな飲み物で乾杯",21:"今日のハイライトを話す"};
function hand(d){const a=[...d].sort((x,y)=>x-y);if(a.every(x=>x===1))return {label:"ピンゾロ",points:20};if(a[0]===a[2])return {label:a[0]+"ゾロ",points:12+a[0]};if(a.join("")==="456")return {label:"シゴロ",points:10};if(a.join("")==="123")return {label:"ヒフミ",points:-5};if(a[0]===a[1]||a[1]===a[2]){const n=a[0]===a[1]?a[2]:a[0];return {label:n+"の目",points:n};}return {label:"目なし",points:0};}
function create(game,names,rounds=5){if(!games.includes(game)||!Array.isArray(names)||names.length<2||names.length>8||!names.every(n=>typeof n==="string"&&n.trim()&&n.length<=24)||![3,5,10].includes(rounds))return null;return {game,names:[...names],rounds,turn:0,round:1,scores:names.map(()=>0),positions:names.map(()=>0),attempts:[],pending:null,finished:false,log:[],undo:null};}
function roll(s,d){if(!s||s.finished||s.pending?.ready||!Array.isArray(d)||d.length!==(s.game==="chinchiro"?3:1)||!d.every(n=>Number.isInteger(n)&&n>=1&&n<=6))return null;const attempts=[...s.attempts,[...d]];let p;if(s.game==="chinchiro"){const h=hand(d);p={...h,ready:h.label!=="目なし"||attempts.length===3};}else{const land=Math.min(goal,s.positions[s.turn]+d[0]),pos=Math.min(goal,Math.max(0,land+(land===7?2:land===14?-1:0)));p={label:land===goal?"ゴール！":tasks[land]||"そのまま進む",pos,ready:true};}return {...s,attempts,pending:p,undo:null};}
function commit(s){if(!s?.pending?.ready||s.finished)return null;const {pending:p,turn:t}=s,scores=[...s.scores],positions=[...s.positions];if(s.game==="chinchiro")scores[t]+=p.points;else positions[t]=p.pos;const next=(t+1)%s.names.length,round=s.round+(next===0?1:0),finished=s.game==="chinchiro"?round>s.rounds:positions[t]===goal;const entry={turn:t,dice:s.attempts.map(d=>[...d])};return {...s,scores,positions,turn:next,round,finished,attempts:[],pending:null,log:[...s.log,entry],undo:{...s,undo:null}};}
function undo(s){return s&&!s.pending&&s.undo?{...s.undo,undo:null}:null;}
function valid(s,g){try{if(s?.game!==g||!Array.isArray(s.log)||s.log.length>256)return false;let r=create(g,s.names,s.rounds);if(!r)return false;for(const e of s.log){if(e.turn!==r.turn||!Array.isArray(e.dice)||e.dice.length>3)return false;for(const d of e.dice){r=roll(r,d);if(!r)return false;}r=commit(r);if(!r)return false;}if(!Array.isArray(s.attempts)||s.attempts.length>3)return false;for(const d of s.attempts){r=roll(r,d);if(!r)return false;}return JSON.stringify(s)===JSON.stringify(r);}catch{return false;}}
// The extended board is deterministic from its configuration and all moves are replayable.
const cards=[
["toast","飲む","右隣の人と好きな飲み物で乾杯。"],
["reserve","飲む","予約マス：次に止まった人と同じ飲み物で乾杯（各自選択可）。"],
["group","飲む","該当する人で乾杯：恋人がいる人・末っ子・iPhoneの人から1つ選ぶ。"],
["all","飲む","自分以外の全員で乾杯。"],
["nominate","飲む","1人指名して乾杯を提案しよう。"],
["compare","飲む","お酒に強そうな人を1人選び、おすすめの飲み物を聞いて乾杯。"],
["embarrass","トーク","最近いちばん恥ずかしかったことを話す（パス可）。"],
["impression","トーク","第一印象と今の印象が違う人について、良い変化を話す。"],
["compliment","トーク","右隣のいいところを3つ言う。"],
["photo","トーク","見せてもよい最近の写真を1枚紹介。"],
["love","トーク","初恋の話（話したい範囲で）。"],
["line","トーク","最近連絡した相手とのエピソードを、差し支えない範囲で話す。"],
["confession","トーク","「実は〇〇」を1つ告白（パス可）。"],
["quiz","ゲーム","右隣の人が自分に関するクイズを出す。外したら乾杯またはお題。"],
["birthday","ゲーム","本人が希望すれば誕生日当てクイズ。"],
["yamanote","ゲーム","山手線ゲーム。負けた人は乾杯またはお題。"],
["ng","ルール","次の自分の番まで「えー」をNGワードにしよう。"],
["stare","ゲーム","同意した人と30秒にらめっこ。"],
["point","ゲーム","せーので指差し：一番頼りになりそうな人は？"],
["vote","ゲーム","全員で投票：一番モテそうな人は？ 本人がよければ乾杯。"],
["king","ルール","次の1周、全員が同意する楽しいルールを1つ追加できる。"],
["left","ルール","次の1周、無理のない範囲で利き手と反対の手でグラスを持つ。"],
["suffix","ルール","次の自分の番まで語尾を「ござる」に。"],
["seat","交流","同意した人と席を交換（オンラインなら呼び名を交換）。"],
["buddy","ルール","次の1周、右隣を相棒に。相棒と一緒にお題を楽しむ。"],
["nickname","ルール","次の1周、右隣の人をニックネームで呼ぶ（同意が必要）。"],
["swap","移動","一番前の人と位置を交換！"],
["back","移動","スタートに戻る。全員から一言ずつ励ましをもらおう。"],
["chain","移動","運命共同体：次にこのマスに止まった人と一緒に進む。"],
["coin","運試し","コイントス！ 表なら3マス進む、裏なら3マス戻る。"],
["rps","運試し","全員とじゃんけん。全勝なら10マス進む。"],
["double","運試し","サイコロ2個。ゾロ目なら全員で乾杯、それ以外なら自分のお題。"],
["neighbor","運試し","隣の人の代わりにサイコロを振り、出た目だけ戻る。"],
["balance","交流","飲み物を置き、無理のない範囲で10秒バランスチャレンジ。"],
["highfive","交流","希望する人とハイタッチ（オンラインなら拍手）。"],
["far","交流","一番遠い席の人と話そう。"],
["bomb","持ち越し","3回の自分の手番以内に、次の人へ爆弾のお題を渡そう。"],
["debt","持ち越し","今のお題はパス。ゴール時に全員へ感謝の一言。"],
["insurance","持ち越し","保険券ゲット。次の乾杯・トークのお題を1回スキップできる。"],
["curse","持ち越し","次にここに止まった人が現れるまで、毎ターン最初にポーズ。"],
["route","分岐","安全ルート（＋1）か冒険ルート（＋3・お題付き）を選ぶ。"],
["drink","交流","今飲んでいる飲み物のおすすめポイントを紹介。"],
["water","休憩","水分休憩。飲み物は自由に選ぼう。"],
["yearfail","振り返り","今年の学びになった失敗を話す。"],
["yeargoal","振り返り","来年の目標を1つ話す。"],
["yearbest","振り返り","今年一番よかった出来事を話す。"],
["yearthanks","振り返り","今年お世話になった人に感謝の一言。"],
["yearnews","振り返り","今年の自分ニュースを発表する。"],
["yearwish","振り返り","来年みんなでやりたいことを提案。"]
];
const cardMap=Object.fromEntries(cards.map(([id,category,text])=>[id,{id,category,text}]));
const missionTexts=["誰かに3回「それな」と言ってもらう","2人の好きな食べ物を聞く","誰かを笑顔にする","別の人に2回質問してもらう","3人を褒める","誰かにおすすめの曲を教えてもらう","全員の好きな季節を聞く","誰かと同じ趣味を見つける"];
function rand(seed){let x=seed>>>0;return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};}
function shuffle(x,r){const a=[...x];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function config(o={}){if(![20,30,40,50,60].includes(o.size)||!["standard","year","random"].includes(o.theme)||!Number.isInteger(o.seed)||o.seed<0||o.seed>0xffffffff||!Array.isArray(o.custom)||o.custom.length>8||!o.custom.every(x=>typeof x==="string"&&x.trim()&&x.length<=80)||!["exact","catchup","missions","zone","teams"].every(k=>typeof o[k]==="boolean"))return null;return {size:o.size,theme:o.theme,seed:o.seed,custom:[...o.custom],exact:o.exact,catchup:o.catchup,missions:o.missions,zone:o.zone,teams:o.teams};}
function makeBoard(o){const r=rand(o.seed),regular=cards.filter(c=>c[1]!=="振り返り").map(c=>c[0]),year=cards.filter(c=>c[1]==="振り返り").map(c=>c[0]);let pool=o.theme==="year"?[...regular,...year,...year,...year]:o.theme==="random"?[...regular,...year]:regular;let layout=[];while(layout.length<o.size-1)layout.push(...shuffle(pool,r));layout=layout.slice(0,o.size-1);const spots=shuffle(Array.from({length:o.size-1},(_,i)=>i),r);o.custom.forEach((_,i)=>layout[spots[i]]="custom-"+i);if(o.zone)for(let i=o.size-6;i<o.size-1;i++)if(!layout[i].startsWith("custom-"))layout[i]=["quiz","yamanote","suffix","point","compliment"][i-(o.size-6)];return ["start",...layout,"goal"];}
function advancedCreate(names,o){o=config(o);const base=create("sugoroku",names,5);if(!base||!o||o.teams&&(names.length<4||names.length%2))return null;return {...base,version:2,options:o,board:makeBoard(o),actions:[],effects:[],reservations:{},insurance:names.map(()=>false),bomb:names.map(()=>0),debt:names.map(()=>false),missions:shuffle(missionTexts,rand(o.seed^0x73f5b2)).slice(0,names.length),claimed:names.map(()=>false)};}
const cap=(v,size)=>Math.max(0,Math.min(size,v));
function cardFor(s,i){const id=s.board[i];if(id?.startsWith("custom-"))return {id,category:"白紙",text:s.options.custom[Number(id.slice(7))]};return cardMap[id]||{id,category:"移動",text:id==="goal"?"ゴール！":id==="start"?"スタート":"そのまま進む"};}
function nextPos(s,pos,delta){const n=pos+delta;return s.options.exact&&n>s.options.size?pos:cap(n,s.options.size);}
function canReroll(s){const t=s.turn,pos=s.positions[t];return !!(s.options?.catchup&&s.pending&&s.attempts.length===1&&pos===Math.min(...s.positions)&&pos<Math.max(...s.positions));}
function pendingFor(s,d){const t=s.turn,old=s.positions[t],land=nextPos(s,old,d[0]),size=s.options.size,c=cardFor(s,land);if(old===land)return {ready:true,land,pos:old,id:"stay",label:"出目が大きすぎるため、その場に止まる",extra:d.slice(1)};let pos=land,label=c.text;
 if(c.id==="coin"){let delta=d[1]%2?3:-3;pos=nextPos(s,land,delta);label+=" "+(delta>0?"表：＋3":"裏：−3");}
 if(c.id==="neighbor"){pos=cap(land-d[1],size);label+=" −"+d[1];}
 if(c.id==="double")label+=" 出目："+d[1]+"・"+d[2]+"。"+(d[1]===d[2]?"ゾロ目！":"今回は個人のお題。");
 if(c.id==="back")pos=0;
 if(c.id==="swap"){const candidates=s.positions.map((_,i)=>i).filter(i=>i!==t&&(!s.options.teams||Math.floor(i/2)!==Math.floor(t/2)));const target=candidates.reduce((a,i)=>s.positions[i]>s.positions[a]?i:a,candidates[0]);if(target!==undefined&&s.positions[target]>old){pos=s.positions[target];return {ready:true,land,pos,id:c.id,label:label+" "+s.names[target],swap:target,extra:d.slice(1)};}}
 if(s.reservations[land])label+=" ｜ "+(s.reservations[land].kind==="chain"?"運命共同体が発動！":s.reservations[land].kind==="curse"?"ポーズの呪いが解除！":"予約乾杯が発動！");
 return {ready:true,land,pos,id:c.id,label,extra:d.slice(1),choice:c.id==="route"||c.id==="rps"};
}
function advancedAction(s,a){if(!s||s.version!==2||!a||s.actions.length>=4096)return null;const t=s.turn,size=s.options.size,p=s.pending,add=n=>({...n,actions:[...s.actions,a]});
 if(a.type==="undo"){if(p||!s.log.length||s.actions.at(-1)?.type!=="commit")return null;return advancedReplay(s.names,s.options,s.actions.slice(0,-1));}
 if(s.finished)return null;
 if(a.type==="roll"||a.type==="reroll"){if(a.type==="roll"&&p||a.type==="reroll"&&!canReroll(s)||!Array.isArray(a.dice)||a.dice.length!==3||!a.dice.every(x=>Number.isInteger(x)&&x>=1&&x<=6))return null;return add({...s,attempts:[...s.attempts,[...a.dice]],pending:pendingFor(s,a.dice),undo:null});}
 if(a.type==="choice"){if(!p?.choice||!["safe","bold","win","skip"].includes(a.value)||p.id==="route"&&!["safe","bold"].includes(a.value)||p.id==="rps"&&!["win","skip"].includes(a.value))return null;const delta={safe:1,bold:3,win:10,skip:0}[a.value];return add({...s,pending:{...p,choice:false,pos:nextPos(s,p.pos,delta),label:p.label+" ／ "+(a.value==="bold"?"冒険ルート：次の人を褒める":a.value==="win"?"全勝！＋10":a.value==="safe"?"安全ルート：＋1":"移動なし")}});}
 if(a.type==="mission"){if(!p||p.choice||!s.options.missions||s.claimed[t]||p.mission)return null;return add({...s,pending:{...p,mission:true,pos:nextPos(s,p.pos,3),label:p.label+" ／ ミッション達成！＋3"}});}
 if(a.type==="insurance"){if(!p||!s.insurance[t]||p.insured||!["飲む","トーク","ゲーム","交流","振り返り","白紙"].includes(cardFor(s,p.land).category))return null;return add({...s,pending:{...p,insured:true,choice:false,label:"保険券でお題スキップ"}});}
 if(a.type==="passbomb"){if(!p||!s.bomb[t]||p.passbomb)return null;return add({...s,pending:{...p,passbomb:true,label:p.label+" ／ 爆弾を次の人に渡す"}});}
 if(a.type!=="commit"||!p||p.choice)return null;
 let positions=[...s.positions],effects=s.effects.filter(e=>e.until>s.log.length+1),reservations={...s.reservations},insurance=[...s.insurance],bomb=[...s.bomb],debt=[...s.debt],claimed=[...s.claimed],label=p.label;const paired=i=>s.options.teams?(i%2?i-1:i+1):i;const set=(i,v)=>{positions[i]=v;positions[paired(i)]=v;};
 set(t,p.pos);if(p.swap!==undefined&&paired(t)!==p.swap)set(p.swap,p.land);
 const old=reservations[p.land];if(old&&old.owner!==t){if(old.kind==="chain"&&paired(old.owner)!==t)set(old.owner,Math.min(size-1,nextPos(s,positions[old.owner],s.attempts.at(-1)[0])));delete reservations[p.land];}
 if(!p.insured){if(["reserve","chain","curse"].includes(p.id)&&(!old||old.owner===t))reservations[p.land]={kind:p.id,owner:t};if(["ng","king","left","suffix","buddy","nickname"].includes(p.id))effects.push({id:p.id,owner:t,until:s.log.length+s.names.length+1});if(p.id==="insurance")insurance[t]=true;if(p.id==="debt")debt[t]=true;}
 if(p.insured)insurance[t]=false;if(p.mission)claimed[t]=true;
 if(bomb[t]>0){if(p.passbomb){bomb[(t+1)%s.names.length]=3;bomb[t]=0;}else if(--bomb[t]===0)label+=" ／ 爆弾のお題：全員を褒める！";}if(p.id==="bomb")bomb[t]=3;
 const finished=positions[t]===size;if(finished&&debt[t])label+=" ／ ゴール時のお題：みんなに感謝！";
 const next=(t+1)%s.names.length;return add({...s,positions,effects,reservations,insurance,bomb,debt,claimed,finished,turn:next,round:s.round+(next===0?1:0),attempts:[],pending:null,log:[...s.log,{turn:t,dice:s.attempts,label}],undo:null});
}
function advancedReplay(names,o,actions){let s=advancedCreate(names,o);if(!s||!Array.isArray(actions)||actions.length>4096)return null;for(const a of actions){if(!a||a.type==="undo")return null;s=advancedAction(s,a);if(!s)return null;}return s;}
function playAction(s,a){if(s?.version===2)return advancedAction(s,a);if(a?.type==="roll")return roll(s,a.dice);if(a?.type==="commit")return commit(s);if(a?.type==="undo")return undo(s);return null;}
function checked(s,g){if(s?.version===2){try{const r=advancedReplay(s.names,s.options,s.actions);return g==="sugoroku"&&!!r&&JSON.stringify(s)===JSON.stringify(r);}catch{return false;}}return valid(s,g);}
const api={key,create,roll,commit,undo,valid:checked,hand,goal,tasks,advancedCreate,advancedAction,advancedReplay,playAction,cardFor,canReroll};if(typeof module==="object"&&module.exports)module.exports=api;else root.PartyDice=api;
if(!root.document?.getElementById("dice-app"))return;
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),game=query.get("game")==="sugoroku"?"sugoroku":"chinchiro",ch=game==="chinchiro",title=ch?"チンチロ":"飲み会すごろく";document.title=title+" | YUTO GAMES";$("title").textContent=title;$("round-label").hidden=!ch;$("sugoroku-settings").hidden=ch;$("rules").textContent=ch?"3個のサイコロを振り、点数を競います。ピンゾロ20点、ゾロ目は12＋目、シゴロ10点、通常の目1〜6点、ヒフミ−5点。目なしは最大3回まで振り直し。合計点で勝負。":"止まったマスのお題を楽しみながらゴールを目指します。お題は任意。飲み物は自由、ノンアルコール・パスも可。マス数・ルールは開始前に変更できます。";
let s=null,localSaved=null,net=null,netInfo=null,online=false,missionOpen=false,selectedCell=null,selectedMissionTurn=-1;try{const v=JSON.parse(localStorage.getItem(key(game)));if(checked(v,game))s=v;}catch{}
function save(){if(online)return;try{if(s)localStorage.setItem(key(game),JSON.stringify(s));else localStorage.removeItem(key(game));$("save-warning").hidden=true;}catch{$("save-warning").hidden=false;}}
function node(tag,str,cls){const el=document.createElement(tag);if(cls)el.className=cls;if(str!==undefined)el.textContent=str;return el;}
function settings(){return {size:Number($("length").value),theme:$("theme").value,seed:root.crypto?.getRandomValues(new Uint32Array(1))[0]??Math.floor(Math.random()*2**32),custom:$("custom").value.split(/\r?\n/).map(x=>x.trim().slice(0,80)).filter(Boolean).slice(0,8),exact:$("exact").checked,catchup:$("catchup").checked,missions:$("missions").checked,zone:$("zone").checked,teams:$("teams").checked};}
for(let i=2;i<=8;i++)$("count").append(node("option",String(i)));$("count").value="4";
function names(){const old=[...$("names").querySelectorAll("input")].map(x=>x.value);$("names").replaceChildren();for(let i=0;i<Number($("count").value);i++){const l=node("label","P"+(i+1)),input=node("input");input.maxLength=24;input.value=old[i]||"プレイヤー"+(i+1);input.autocomplete="off";l.append(input);$("names").append(l);}}names();$("count").onchange=names;
function myTurn(){return !online||netInfo?.ready&&netInfo.self===s?.turn;}
function visible(id,show,enabled=true){$(id).hidden=!show;$(id).disabled=!enabled;}
function render(){const playing=!!s;$("setup").hidden=playing||online;$("play").hidden=!playing;document.body.classList.toggle("playing",playing);$("online-panel").hidden=playing&&!online;$("online-name").disabled=online;$("room-code").disabled=online;visible("host",!online);visible("join",!online);visible("retry",online);visible("leave",online);$("online-lobby").hidden=!online||!netInfo;$("room-label").textContent=netInfo?.room||"";$("members").textContent=netInfo?.lobby.members.map(m=>m.name+(m.connected?"":"（切断中）")).join(" / ")||"";visible("begin",online&&netInfo?.role==="host"&&!netInfo?.state,netInfo?.ready&&netInfo.lobby.members.length>=2);visible("share",online&&!!netInfo?.room);if(!s)return;
 const p=s.pending,d=s.attempts.at(-1),adv=s.version===2,size=adv?s.options.size:goal,own=myTurn(),t=s.turn,active=online?netInfo?.self:t;
 $("progress").textContent=ch?"ラウンド "+Math.min(s.round,s.rounds)+" / "+s.rounds:"ゴールまで "+(size-s.positions[t])+" マス"+(adv&&s.options.teams?" · チーム戦":"");const win=ch?s.names.filter((_,i)=>s.scores[i]===Math.max(...s.scores)):s.names.filter((_,i)=>s.positions[i]===size);$("turn").textContent=s.finished?win.join("・")+" の勝ち！":s.names[t]+" の番"+(online&&own?"（あなた）":"");$("dice").replaceChildren(...(d?(ch?d:d.slice(0,1)):Array(ch?3:1).fill(0)).map(x=>node("span",x?faces[x-1]:"?", "die")));
 $("result").textContent=s.finished?(s.log.at(-1)?.label||"ゲーム終了"):p?ch?p.label+"  "+(p.ready?(p.points>0?"+":"")+p.points+" 点":"あと "+(3-s.attempts.length)+" 回"):p.label+" · "+p.pos+" マス目":!own?"相手の操作を待っています":s.log.at(-1)?.label?"前の結果："+s.log.at(-1).label:"サイコロを振ってください";
 visible("roll",!s.finished&&!p?.ready,own);$("roll").textContent=p?"もう一度振る":"サイコロを振る";visible("next",!!p?.ready&&!s.finished,own&&!p?.choice);visible("undo",!online,!p&&(adv?s.actions.at(-1)?.type==="commit":!!s.undo));visible("reset",!online);
 visible("reroll",adv&&canReroll(s),own);visible("choice-a",adv&&!!p?.choice,own);visible("choice-b",adv&&!!p?.choice,own);if(p?.choice){$("choice-a").textContent=p.id==="route"?"安全ルート ＋1":"全勝 ＋10";$("choice-b").textContent=p.id==="route"?"冒険ルート ＋3":"全勝できなかった";}
 visible("claim",adv&&s.options.missions&&!!p&&!p.choice&&!p.mission&&!s.claimed[t],own);visible("insurance",adv&&!!p&&s.insurance[t]&&!p.insured&&["飲む","トーク","ゲーム","交流","振り返り","白紙"].includes(cardFor(s,p.land).category),own);visible("passbomb",adv&&!!p&&s.bomb[t]>0&&!p.passbomb,own);
 if(selectedMissionTurn!==active||!own){missionOpen=false;selectedMissionTurn=active;}$("mission-box").hidden=!adv||!s.options.missions||s.finished||active===undefined||active<0||!!s.claimed[active];$("mission-text").hidden=!missionOpen;$("mission-text").textContent=adv&&active>=0?s.missions[active]||"":"";
 $("effects").hidden=!adv;if(adv){const list=[];for(const e of s.effects)list.push(s.names[e.owner]+" · "+cardMap[e.id].text);for(const [i,r] of Object.entries(s.reservations))list.push(i+"マス · "+(r.kind==="chain"?"運命共同体":r.kind==="curse"?"ポーズの呪い":"予約乾杯")+"（"+s.names[r.owner]+"）");s.bomb.forEach((n,i)=>{if(n)list.push(s.names[i]+" · 爆弾 残り"+n+"手番");});s.insurance.forEach((v,i)=>{if(v)list.push(s.names[i]+" · 保険券");});s.debt.forEach((v,i)=>{if(v)list.push(s.names[i]+" · ゴール時に感謝");});$("effects").hidden=list.length===0;$("effects").replaceChildren(...list.map(x=>node("p",x)));}
 $("players").replaceChildren(...s.names.map((n,i)=>{const row=node("div",undefined,"player"+(!s.finished&&i===t?" active":""));row.append(node("span","P"+(i+1)+" "+n+(adv&&s.options.teams?"・組"+(Math.floor(i/2)+1):"")),node("strong",ch?s.scores[i]+" 点":s.positions[i]+" / "+size));return row;}));
 $("track").hidden=ch;if(!ch){$("track").replaceChildren(...Array.from({length:size+1},(_,i)=>{const c=adv?cardFor(s,i):{category:tasks[i]?"お題":"",text:tasks[i]||"そのまま進む"},e=node("button",i===0?"START":i===size?"GOAL":String(i),"space"+(c.category&&i>0&&i<size?" event":"")+(s.positions[t]===i?" current":""));e.type="button";e.title=c.text;e.setAttribute("aria-label",i+"マス："+c.text);if(adv&&i>0&&i<size)e.append(node("small",c.category,"category"));const here=s.positions.map((x,j)=>x===i?"P"+(j+1):null).filter(Boolean);if(here.length)e.append(node("small",here.join(" ")));e.onclick=()=>{$("cell-info").textContent=i+"マス："+c.text;};return e;}));}
 $("log").replaceChildren(...s.log.slice(-8).reverse().map(e=>node("li",s.names[e.turn]+" · "+(ch?e.dice.map(d=>d.join("・")).join(" → "):e.dice.map(d=>d[0]).join(" → "))+(e.label?" ／ "+e.label:""))));}
function update(n){if(n){if(s?.turn!==n.turn||!s)missionOpen=false;s=n;save();render();}}
function act(a){if(!s||!myTurn()&&a.type!=="undo")return;if(online){net?.move(a);return;}if(a.type==="roll"||a.type==="reroll")a={type:a.type,dice:Array.from({length:ch||s.version===2?3:1},()=>1+Math.floor(Math.random()*6))};const n=playAction(s,a);update(n);if(n&&(a.type==="roll"||a.type==="reroll")&&!root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)$("dice").animate?.([{transform:"scale(.88) rotate(-4deg)"},{transform:"scale(1.05)"},{transform:"none"}],{duration:250});}
$("start").onclick=()=>{const n=[...$("names").querySelectorAll("input")].map((x,i)=>x.value.trim()||"プレイヤー"+(i+1)),o=settings(),v=ch?create(game,n,Number($("rounds").value)):advancedCreate(n,o);if(!v){alert("チーム戦は4・6・8人で開始してください。");return;}update(v);};
$("roll").onclick=()=>act({type:"roll"});$("reroll").onclick=()=>act({type:"reroll"});$("next").onclick=()=>act({type:"commit"});$("undo").onclick=()=>act({type:"undo"});$("choice-a").onclick=()=>act({type:"choice",value:s.pending.id==="route"?"safe":"win"});$("choice-b").onclick=()=>act({type:"choice",value:s.pending.id==="route"?"bold":"skip"});$("claim").onclick=()=>act({type:"mission"});$("insurance").onclick=()=>act({type:"insurance"});$("passbomb").onclick=()=>act({type:"passbomb"});
$("mission-show").onclick=()=>{missionOpen=!missionOpen;render();};
$("reset").onclick=()=>{if(s.finished||confirm("今の進行を消して新しく始めますか？")){s=null;missionOpen=false;save();render();}};
function status(m){$("net-status").textContent=m;}
function leave(){net?.close();net=null;online=false;netInfo=null;s=localSaved;localSaved=null;missionOpen=false;status("");render();}
async function connect(host){if(online)return;if(!root.PartyDiceRoom){status("通信機能を読み込めません。再読み込みしてください。");return;}if(!$("online-name").value.trim()){$("online-name").value="プレイヤー";}localSaved=s;s=null;online=true;netInfo=null;render();status("接続準備中…");const current=net=root.PartyDiceRoom.connect({game,name:()=>$("online-name").value.trim().slice(0,24),status,update:i=>{if(net!==current)return;netInfo=i;s=i.state;render();}});try{if(host){const o=settings();if(!ch&&o.teams&&(Number($("count").value)<4||Number($("count").value)%2))throw Error("チーム戦は4・6・8人の部屋で開始してください");await current.host(Number($("count").value),{rounds:Number($("rounds").value),options:o});}else await current.join($("room-code").value.trim().toUpperCase());}catch(e){if(net===current){leave();status(e.message||"接続できません");}}}
$("host").onclick=()=>connect(true);$("join").onclick=()=>connect(false);$("begin").onclick=()=>{if(!net?.begin())status("2人以上で、チーム戦は4・6・8人で開始してください。");};$("retry").onclick=()=>net?.reconnect();$("leave").onclick=()=>{if(!s||s.finished||confirm("オンライン対戦から退出しますか？"))leave();};$("share").onclick=async()=>{const u=new URL(location.href);u.searchParams.set("room",netInfo.room);try{await navigator.clipboard.writeText(u.href);status("招待リンクをコピーしました");}catch{ status("招待URL："+u.href);}};
if(/^[A-Z0-9]{6}$/.test(query.get("room")||"")){$("room-code").value=query.get("room");status("招待コードが入力されています。名前を入力して参加してください。");}
render();if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
})(typeof window!=="undefined"?window:globalThis);
