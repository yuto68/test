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
const shortNames={toast:"乾杯",reserve:"予約乾杯",group:"条件乾杯",all:"みんなで乾杯",nominate:"指名乾杯",compare:"おすすめ",embarrass:"恥ずかしい話",impression:"第一印象",compliment:"3つの長所",photo:"写真紹介",love:"初恋",line:"最近の連絡",confession:"実は…",quiz:"隣人クイズ",birthday:"誕生日",yamanote:"山手線",ng:"NGワード",stare:"にらめっこ",point:"指差し",vote:"投票",king:"王様",left:"左手ルール",suffix:"ござる",seat:"席替え",buddy:"相棒",nickname:"呼び名",swap:"位置交換",back:"振り出し",chain:"運命共同体",coin:"コイントス",rps:"じゃんけん",double:"ゾロ目",neighbor:"戻りダイス",balance:"バランス",highfive:"ハイタッチ",far:"遠い人",bomb:"時限爆弾",debt:"ゴールの約束",insurance:"保険券",curse:"ポーズの呪い",route:"分岐",drink:"ドリンク紹介",water:"水分休憩",yearfail:"今年の学び",yeargoal:"来年の目標",yearbest:"今年の思い出",yearthanks:"感謝",yearnews:"自分ニュース",yearwish:"来年の楽しみ"};
const revised={bomb:"時限爆弾を獲得！ 爆発までの回数は秘密。自分の番で偶数が出たときだけ、好きな人へ渡せます。",reserve:"ここに予約を置く。次に別の人が止まったら、2人で乾杯または好きなお題を選ぶ。",chain:"ここに予約を置く。次に別の人が止まったら、その人の出目だけあなたも進む（ゴール手前まで）。",curse:"ここに呪いを置く。次に別の人が止まるまで、その持ち主は自分の番にポーズをする。",king:"みんなが同意するルールを1つ設定。次の自分の番まで有効。",buddy:"相棒を1人選ぶ。次の自分の番まで、2人でお題を楽しむ。",ng:"次の自分の番まで「えー」をNGワードに。言ったら好きなお題（パス可）。",suffix:"次の自分の番まで語尾を「ござる」に。",left:"次の自分の番まで、無理のない範囲で利き手と反対の手でグラスを持つ。",nickname:"次の自分の番まで、右隣の人を同意の上ニックネームで呼ぶ。",insurance:"保険券1枚獲得。次に対象のお題で使うと、そのお題だけスキップ。",debt:"今回のお題はお休み。ゴール時に全員へ感謝の一言。",route:"安全ルート（＋1）か冒険ルート（＋3、次の人を褒める）を選ぶ。",swap:"先頭の相手と着地したマスを交換。先頭の相手がいなければそのまま。",neighbor:"追加ダイスを1個振り、その出目だけ戻る。",back:"スタートに戻る。全員から一言ずつ励ましをもらおう。"};
const modern=s=>s?.version===3||s?.version===5;
const isAdvanced=s=>s?.game==="sugoroku"&&[2,3,5].includes(s.version);
const newCards=[
 ["hobby","トーク","最近ハマっていることを教えて（パス可）。"],["recommend","トーク","おすすめの店・映画・曲を1つ紹介。"],["dreamtrip","トーク","今行きたい旅行先は？"],["common","交流","隣の人と共通点を1つ探そう。"],["word","ゲーム","お題を決めて5秒以内に3つ答えよう。"],["gesture","ゲーム","希望者がジェスチャーでお題を表現。全員で当てよう。"],["memory","ゲーム","順番に好きな食べ物を1つずつ追加し、前の人までの答えを覚えよう。"],["cheers","飲む","好きな飲み物で乾杯。飲まなくてもOK。"],["favorite","トーク","子どもの頃に好きだった遊びは？"],["thanks","交流","今日の楽しかったことを1つ伝えよう。"],["future","トーク","今後やってみたいことを1つ話そう。"],["music","トーク","全員で好きな曲を1つずつ紹介。"]
];
for(const [id,category,text] of newCards){cardMap[id]={id,category,text};shortNames[id]=({hobby:"最近の趣味",recommend:"おすすめ",dreamtrip:"旅行先",common:"共通点",word:"5秒クイズ",gesture:"ジェスチャー",memory:"記憶ゲーム",cheers:"自由に乾杯",favorite:"昔の遊び",thanks:"楽しいこと",future:"やりたいこと",music:"好きな曲"})[id];}
const v5Text={...revised,back:"5マス戻る。みんなから応援の一言！",rps:"全員とじゃんけん。全勝なら最大5マス進む（ゴール手前まで）。",route:"安全：最大2マス進む。冒険：半々で最大5マス進むか3マス戻る。",curse:"次の自分の番の最初にポーズをしたら解除。",bomb:"爆弾ゲット！ 自分の番で偶数なら渡せる。手番確定でカウントが減り、爆発したらお題（パス可）。",chain:"次に別の人が止まったら、その出目だけ進む（ゴール手前まで）。",swap:"着地地点より前の先頭の相手と位置を交換。いなければそのまま。"};
const v5Group=id=>{const c=cardMap[id]?.category;return c==="飲む"?"drink":c==="ゲーム"?"game":["移動","運試し","分岐"].includes(c)?"move":["ルール","持ち越し"].includes(c)?"special":"talk";};
function makeBoardV5(o){
 const rnd=rand(o.seed),n=o.size-1,tail=5,layout=Array(n).fill(null),required=["bomb","insurance","reserve","chain","king","route"],weights={talk:.30,game:.25,drink:.20,move:.15,special:.10},counts={talk:0,game:0,drink:0,move:0,special:0};
 const privateIds=new Set(["embarrass","love","photo","line","confession","birthday","vote","group"]);
 const ids=[...cards,...newCards].map(c=>c[0]).filter(id=>!["debt"].includes(id)&&(o.theme!=="first"||!privateIds.has(id))&&(o.theme==="year"||o.theme==="random"||cardMap[id].category!=="振り返り"));
 const available=shuffle(Array.from({length:n-tail},(_,i)=>i),rnd);
 function put(i,id){layout[i]=id;if(!id.startsWith("custom-"))counts[v5Group(id)]++;}
 for(const id of required)put(available.shift(),id);
 o.custom.forEach((_,i)=>put(available.shift(),"custom-"+i));
 const total=n-o.custom.length;
 function pick(i,groups){const group=groups.slice().sort((a,b)=>(weights[b]*total-counts[b])-(weights[a]*total-counts[a]))[0];
  let pool=ids.filter(id=>v5Group(id)===group&&id!==layout[i-1]&&id!==layout[i+1]);
  if(o.theme==="year"&&group==="talk")pool=[...pool,...pool.filter(id=>cardMap[id].category==="振り返り"),...pool.filter(id=>cardMap[id].category==="振り返り")];
  const unused=pool.filter(id=>!layout.includes(id));if(unused.length)pool=unused;if(o.theme==="close"&&group==="talk")pool=[...pool,...pool.filter(id=>privateIds.has(id)),...pool.filter(id=>privateIds.has(id))];
  put(i,pool[Math.floor(rnd()*pool.length)]);
 }
 for(let i=n-tail;i<n;i++)pick(i,o.zone?["game","talk"]:["talk","game","drink"]);
 for(let i=0;i<n-tail;i++)if(!layout[i])pick(i,Object.keys(weights));
 return ["start",...layout,"goal"];
}
const missionTexts=["誰かに3回「それな」と言ってもらう","2人の好きな食べ物を聞く","誰かを笑顔にする","別の人に2回質問してもらう","3人を褒める","誰かにおすすめの曲を教えてもらう","全員の好きな季節を聞く","誰かと同じ趣味を見つける"];
function rand(seed){let x=seed>>>0;return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296;};}
function shuffle(x,r){const a=[...x];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function config(o={},version=3){if(![20,30,40,50,60].includes(o.size)||!(version===5?["standard","first","close","year","random"]:["standard","year","random"]).includes(o.theme)||!Number.isInteger(o.seed)||o.seed<0||o.seed>0xffffffff||!Array.isArray(o.custom)||o.custom.length>8||!o.custom.every(x=>typeof x==="string"&&x.trim()&&x.length<=80)||!["exact","catchup","missions","zone","teams"].every(k=>typeof o[k]==="boolean"))return null;return {size:o.size,theme:o.theme,seed:o.seed,custom:[...o.custom],exact:version===5?true:o.exact,catchup:o.catchup,missions:version===5?false:o.missions,zone:o.zone,teams:o.teams};}
function makeBoard(o,version=3){if(version===5)return makeBoardV5(o);const r=rand(o.seed),regular=cards.filter(c=>c[1]!=="振り返り").map(c=>c[0]),year=cards.filter(c=>c[1]==="振り返り").map(c=>c[0]);let pool=o.theme==="year"?[...regular,...year,...year,...year]:o.theme==="random"?[...regular,...year]:regular;let layout=[];while(layout.length<o.size-1)layout.push(...shuffle(pool,r));layout=layout.slice(0,o.size-1);const spots=shuffle(Array.from({length:o.size-1},(_,i)=>i),r);o.custom.forEach((_,i)=>layout[spots[i]]="custom-"+i);if(o.zone)for(let i=o.size-6;i<o.size-1;i++)if(!layout[i].startsWith("custom-"))layout[i]=["quiz","yamanote","suffix","point","compliment"][i-(o.size-6)];if(version===3){const required=["bomb","insurance","reserve","chain","king","route",...(o.theme==="year"?["yearbest"]:[])];const available=shuffle(layout.map((_,i)=>i).filter(i=>!layout[i].startsWith("custom-")&&(!o.zone||i<o.size-6)),r);for(const id of required){if(layout.includes(id))continue;let i=available.findIndex(j=>!required.includes(layout[j]));if(i<0&&id==="bomb")i=available.findIndex(j=>layout[j]!=="bomb");if(i<0)break;layout[available.splice(i,1)[0]]=id;}}return ["start",...layout,"goal"];}
function advancedCreate(names,o,version=5){o=config(o,version);const base=create("sugoroku",names,5);if(!base||!o||o.teams&&(names.length<4||names.length%2))return null;if(![2,3,5].includes(version))return null;return {...base,version,options:o,board:makeBoard(o,version),actions:[],effects:[],reservations:{},insurance:names.map(()=>false),bomb:names.map(()=>0),debt:names.map(()=>false),missions:version===5?[]:shuffle(missionTexts,rand(o.seed^0x73f5b2)).slice(0,names.length),claimed:names.map(()=>false),...([3,5].includes(version)?{bombInfo:null}:{} )};}
const cap=(v,size)=>Math.max(0,Math.min(size,v));
function cardFor(s,i){const id=s.board[i];if(id?.startsWith("custom-"))return {id,category:"白紙",text:s.options.custom[Number(id.slice(7))]};const c=cardMap[id];return c?(modern(s)?{...c,text:(s.version===5?v5Text[id]:revised[id])||c.text,short:s.version===5&&id==="back"?"5マス戻る":shortNames[id]}:c):{id,category:"移動",text:id==="goal"?"ゴール！":id==="start"?"スタート":"そのまま進む"};}
function nextPos(s,pos,delta){const n=pos+delta;return s.options.exact&&n>s.options.size?pos:cap(n,s.options.size);}
function bonusPos(s,pos,delta){return s.version===5?cap(pos+delta,s.options.size-1):nextPos(s,pos,delta);}
function canReroll(s){const t=s.turn,pos=s.positions[t];return !!(s.options?.catchup&&s.pending&&s.attempts.length===1&&(!modern(s)||!s.pending.mission&&!s.pending.insured&&!s.pending.passbomb&&!s.pending.choiceDone&&!s.pending.ruleDone&&!s.pending.targetDone)&&pos===Math.min(...s.positions)&&pos<Math.max(...s.positions));}
function pendingFor(s,d){const t=s.turn,old=s.positions[t],land=nextPos(s,old,d[0]),size=s.options.size,c=cardFor(s,land);if(old===land)return {ready:true,land,pos:old,id:"stay",label:"出目が大きすぎるため、その場に止まる",extra:d.slice(1)};let pos=land,label=c.text;
 if(c.id==="coin"){let delta=d[1]%2?3:-3;pos=bonusPos(s,land,delta);label+=" "+(delta>0?"表：＋3":"裏：−3");}
 if(c.id==="neighbor"){pos=cap(land-d[1],size);label+=" −"+d[1];}
 if(c.id==="double")label+=" 出目："+d[1]+"・"+d[2]+"。"+(d[1]===d[2]?"ゾロ目！":"今回は個人のお題。");
 if(c.id==="back")pos=s.version===5?Math.max(0,land-5):0;
 if(c.id==="swap"){const candidates=s.positions.map((_,i)=>i).filter(i=>i!==t&&(!s.options.teams||Math.floor(i/2)!==Math.floor(t/2)));const target=candidates.reduce((a,i)=>s.positions[i]>s.positions[a]?i:a,candidates[0]);if(target!==undefined&&s.positions[target]>(s.version===5?land:old)){pos=s.positions[target];return {ready:true,land,pos,id:c.id,label:label+" "+s.names[target],swap:target,extra:d.slice(1)};}}
 if(s.reservations[land]&&(!modern(s)||s.reservations[land].owner!==t))label+=" ｜ "+(s.reservations[land].kind==="chain"?"運命共同体が発動！":s.reservations[land].kind==="curse"?"ポーズの呪いが解除！":"予約乾杯が発動！");
 return {ready:true,land,pos,id:c.id,label,extra:d.slice(1),choice:c.id==="route"||c.id==="rps",...(modern(s)?{needsRule:c.id==="king",needsTarget:c.id==="buddy"}:{})};
}
function advancedAction(s,a){if(!isAdvanced(s)||!a||s.actions.length>=4096)return null;const t=s.turn,size=s.options.size,p=s.pending,add=n=>({...n,actions:[...s.actions,a]});
 if(a.type==="undo"){if(p||!s.log.length||s.actions.at(-1)?.type!=="commit")return null;return advancedReplay(s.names,s.options,s.actions.slice(0,-1),s.version);}
 if(s.finished)return null;
 if(a.type==="roll"||a.type==="reroll"){if(a.type==="roll"&&p||a.type==="reroll"&&!canReroll(s)||!Array.isArray(a.dice)||a.dice.length!==3||!a.dice.every(x=>Number.isInteger(x)&&x>=1&&x<=6))return null;return add({...s,attempts:[...s.attempts,[...a.dice]],pending:pendingFor(s,a.dice),undo:null});}
 if(a.type==="choice"){if(!p?.choice||!["safe","bold","win","skip"].includes(a.value)||p.id==="route"&&!["safe","bold"].includes(a.value)||p.id==="rps"&&!["win","skip"].includes(a.value))return null;const delta=s.version===5?{safe:2,bold:p.extra[0]%2?5:-3,win:5,skip:0}[a.value]:{safe:1,bold:3,win:10,skip:0}[a.value];return add({...s,pending:{...p,choice:false,...(modern(s)?{choiceDone:true}:{}),pos:bonusPos(s,p.pos,delta),label:p.label+" ／ "+(s.version===5?(a.value==="skip"?"移動なし":(a.value==="safe"?"安全":a.value==="bold"?"冒険":"全勝")+"：実際に "+(bonusPos(s,p.pos,delta)-p.pos)+" マス移動"):(a.value==="bold"?"冒険ルート：次の人を褒める":a.value==="win"?"全勝！＋10":a.value==="safe"?"安全ルート：＋1":"移動なし"))}});}
 if(a.type==="mission"){if(!p||p.choice||p.needsRule||p.needsTarget||!s.options.missions||s.claimed[t]||p.mission)return null;return add({...s,pending:{...p,mission:true,pos:nextPos(s,p.pos,3),label:p.label+" ／ ミッション達成！＋3"}});}
 if(a.type==="insurance"){if(!p||!s.insurance[t]||p.insured||!["飲む","トーク","ゲーム","交流","振り返り","白紙"].includes(cardFor(s,p.land).category))return null;return add({...s,pending:{...p,insured:true,choice:false,label:"保険券でお題スキップ"}});}
 if(a.type==="rule"&&modern(s)){if(!p?.needsRule||typeof a.value!=="string"||a.value.length>80)return null;const rule=a.value.trim();return add({...s,pending:{...p,needsRule:false,ruleDone:true,rule,label:p.label+(rule?" ／ 追加ルール："+rule:" ／ 追加なし")}});}
 if(a.type==="target"&&modern(s)){if(!p?.needsTarget||!Number.isInteger(a.value)||a.value<0||a.value>=s.names.length||a.value===t)return null;return add({...s,pending:{...p,needsTarget:false,targetDone:true,target:a.value,label:p.label+" ／ 相棒："+s.names[a.value]}});}
 if(a.type==="passbomb"){if(modern(s)){if(!canPassBomb(s)||!Number.isInteger(a.value)||a.value<0||a.value>=s.names.length||a.value===t)return null;return add({...s,pending:{...p,passbomb:true,bombTarget:a.value,label:p.label+" ／ 💣 "+s.names[a.value]+" に渡す"}});}if(!p||!s.bomb[t]||p.passbomb)return null;return add({...s,pending:{...p,passbomb:true,label:p.label+" ／ 爆弾を次の人に渡す"}});}
 if(a.type!=="commit"||!p||p.choice||p.needsRule||p.needsTarget)return null;
 let positions=[...s.positions],effects=s.effects.filter(e=>e.until>s.log.length+1),reservations={...s.reservations},insurance=[...s.insurance],bomb=[...s.bomb],debt=[...s.debt],claimed=[...s.claimed],label=p.label,bombInfo=s.bombInfo,explosion=null;const paired=i=>s.options.teams?(i%2?i-1:i+1):i;const set=(i,v)=>{positions[i]=v;positions[paired(i)]=v;};
 set(t,p.pos);if(p.swap!==undefined&&paired(t)!==p.swap)set(p.swap,p.land);
 const old=s.version===5&&p.id==="stay"?null:reservations[p.land];if(old&&old.owner!==t){if(old.kind==="chain"&&paired(old.owner)!==t)set(old.owner,Math.min(size-1,bonusPos(s,positions[old.owner],s.attempts.at(-1)[0])));delete reservations[p.land];}
 if(!p.insured){if((s.version===5?["reserve","chain"]:["reserve","chain","curse"]).includes(p.id)&&(!old||old.owner===t))reservations[p.land]={kind:p.id,owner:t};if(["ng","king","left","suffix","buddy","nickname"].includes(p.id)){if(!modern(s))effects.push({id:p.id,owner:t,until:s.log.length+s.names.length+1});else if(p.id!=="king"||p.rule)effects.push({id:p.id,owner:t,until:s.log.length+s.names.length,...(p.id==="king"?{text:p.rule}:p.id==="buddy"?{target:p.target}:{} )});}if(s.version===5&&p.id==="curse")effects.push({id:"curse",owner:t,until:s.log.length+s.names.length+1});if(p.id==="insurance")insurance[t]=true;if(p.id==="debt")debt[t]=true;}
 if(p.insured)insurance[t]=false;if(p.mission)claimed[t]=true;
 if(modern(s)){
  if(bombInfo?.owner===t){const owner=p.passbomb?p.bombTarget:t,remaining=bombInfo.remaining-1;if(remaining<=0){explosion=owner;bombInfo=null;label+=" ／ 💥 "+s.names[owner]+" の爆弾が爆発！ お題：全員を褒める（パス可）";}else bombInfo={owner,remaining};}
  if(p.id==="bomb"){if(!s.bombInfo){const r=rand((s.options.seed^Math.imul(s.log.length+1,0x9e3779b1)^Math.imul(t+1,0x85ebca6b))>>>0);bombInfo={owner:t,remaining:2+Math.floor(r()*4)};label+=" ／ 💣 "+s.names[t]+" が爆弾を持った";}else label+=" ／ 既に爆弾があるため追加なし";}
 }else{if(bomb[t]>0){if(p.passbomb){bomb[(t+1)%s.names.length]=3;bomb[t]=0;}else if(--bomb[t]===0)label+=" ／ 爆弾のお題：全員を褒める！";}if(p.id==="bomb")bomb[t]=3;}
 const finished=positions[t]===size;if(finished&&debt[t])label+=" ／ ゴール時のお題：みんなに感謝！";if(finished&&modern(s)&&bombInfo){bombInfo=null;label+=" ／ ゲーム終了で爆弾解除";}
 const next=(t+1)%s.names.length;return add({...s,positions,effects,reservations,insurance,bomb,debt,claimed,finished,turn:next,round:s.round+(next===0?1:0),attempts:[],pending:null,log:[...s.log,{turn:t,dice:s.attempts,label,...(modern(s)&&explosion!==null?{explosion}:{} )}],undo:null,...(modern(s)?{bombInfo}:{} )});
}
function advancedReplay(names,o,actions,version=5){let s=advancedCreate(names,o,version);if(!s||!Array.isArray(actions)||actions.length>4096)return null;for(const a of actions){if(!a||a.type==="undo")return null;s=advancedAction(s,a);if(!s)return null;}return s;}
// Parent/child rule set. Results belong to one parent session, never cumulative points.
const isChin=s=>s?.game==="chinchiro"&&s.version===4;
function chinHand(d,spill=false){
 if(spill)return {label:"ションベン",rank:-3,mult:1,loss:1,kind:"spill"};
 const a=[...d].sort((x,y)=>x-y);
 if(a[0]===1&&a[2]===1)return {label:"ピンゾロ",rank:10,mult:5,loss:1,kind:"pin"};
 if(a[0]===a[2])return {label:a[0]+"ゾロ",rank:9,mult:3,loss:1,kind:"triple"};
 if(a.join("")==="456")return {label:"シゴロ",rank:8,mult:2,loss:1,kind:"shigoro"};
 if(a.join("")==="123")return {label:"ヒフミ",rank:-2,mult:1,loss:2,kind:"hifumi"};
 if(a[0]===a[1]||a[1]===a[2]){const n=a[0]===a[1]?a[2]:a[0];return {label:n+"の目",rank:n,mult:1,loss:1,kind:"normal"};}
 return {label:"目なし",rank:-1,mult:1,loss:1,kind:"none"};
}
function chinCompare(parent,child,childWinNoPenalty=false){const parentWins=parent.rank>=child.rank,w=parentWins?parent:child,l=parentWins?child:parent;return {parentWins,multiplier:!parentWins&&childWinNoPenalty?0:Math.max(w.mult,l.loss),tie:parent.rank===child.rank};}
function chinCreate(names,o={}){
 if(!create("chinchiro",names,3)||![1,3,5,10].includes(o.cycles)||typeof o.spill!=="boolean"||(o.childWinNoPenalty!==undefined&&typeof o.childWinNoPenalty!=="boolean"))return null;
 return {game:"chinchiro",version:4,names:[...names],options:{cycles:o.cycles,spill:o.spill,...(o.childWinNoPenalty?{childWinNoPenalty:true}:{})},parent:0,turn:0,cycle:1,phase:"play",hands:names.map(()=>null),results:[],attempts:[],pending:null,finished:false,log:[],actions:[]};
}
function chinReplay(names,o,actions){let s=chinCreate(names,o);if(!s||!Array.isArray(actions)||actions.length>4096)return null;for(const a of actions){if(a?.type==="undo")return null;s=chinAction(s,a);if(!s)return null;}return s;}
function chinAction(s,a){
 if(!isChin(s)||!a||s.actions.length>=4096)return null;
 if(a.type==="undo"){return ["commit","advance"].includes(s.actions.at(-1)?.type)?chinReplay(s.names,s.options,s.actions.slice(0,-1)):null;}
 if(s.finished)return null;
 const add=(n)=>({...n,actions:[...s.actions,a]});
 if(a.type==="roll"){if(s.phase!=="play"||s.pending?.ready||!Array.isArray(a.dice)||a.dice.length!==3||!a.dice.every(n=>Number.isInteger(n)&&n>=1&&n<=6)||typeof a.spill!=="boolean"||a.spill&&!s.options.spill)return null;
  const attempts=[...s.attempts,[...a.dice]],h=chinHand(a.dice,a.spill);return add({...s,attempts,pending:{...h,ready:h.kind!=="none"||attempts.length===3}});}
 if(a.type==="commit"&&s.phase==="play"&&s.pending?.ready){
  const hands=[...s.hands],t=s.turn;hands[t]={...s.pending,dice:s.attempts.at(-1)};
  const results=t===s.parent?s.results:[...s.results,{child:t,...chinCompare(hands[s.parent],hands[t],s.options.childWinNoPenalty)}];
  const next=(t+1)%s.names.length,done=next===s.parent;
  return add({...s,hands,results,turn:next,phase:done?"summary":"play",attempts:[],pending:null,log:[...s.log,{turn:t,dice:s.attempts,label:s.pending.label,parent:s.parent,cycle:s.cycle,spill:s.pending.kind==="spill"}]});
 }
 if(a.type==="advance"&&s.phase==="summary"){const parent=(s.parent+1)%s.names.length,cycle=s.cycle+(parent===0?1:0);if(cycle>s.options.cycles)return add({...s,finished:true,phase:"finished"});return add({...s,parent,turn:parent,cycle,phase:"play",hands:s.names.map(()=>null),results:[],attempts:[],pending:null});}
 return null;
}
function randomRoll(s,type="roll",rng=Math.random){const dice=Array.from({length:s.game==="chinchiro"||isAdvanced(s)?3:1},()=>1+Math.floor(rng()*6));return {type,dice,...(isChin(s)?{spill:s.options.spill&&rng()<1/500}:{})};}

function playAction(s,a){if(isChin(s))return chinAction(s,a);if(isAdvanced(s))return advancedAction(s,a);if(a?.type==="roll")return roll(s,a.dice);if(a?.type==="commit")return commit(s);if(a?.type==="undo")return undo(s);return null;}
function checked(s,g){if(isChin(s)){try{return g==="chinchiro"&&JSON.stringify(s)===JSON.stringify(chinReplay(s.names,s.options,s.actions));}catch{return false;}}if(isAdvanced(s)){try{const r=advancedReplay(s.names,s.options,s.actions,s.version);return g==="sugoroku"&&!!r&&JSON.stringify(s)===JSON.stringify(r);}catch{return false;}}return valid(s,g);}
function canPassBomb(s){return !!(modern(s)&&s.pending&&s.bombInfo?.owner===s.turn&&!s.pending.passbomb&&s.attempts.at(-1)?.[0]%2===0&&!s.finished);}
function localSnapshot(v){if(!v||typeof v!=="object")return null;const {localSession,...state}=v;return {state,id:typeof localSession==="string"&&/^[a-f0-9]{24}$/.test(localSession)?localSession:null};}
function validLocal(v,g){const r=localSnapshot(v);return !!r&&(!Object.hasOwn(v,"localSession")||!!r.id)&&checked(r.state,g);}
const api={validLocal,localSnapshot,isChin,chinCreate,chinHand,chinCompare,chinAction,randomRoll,isAdvanced,canPassBomb,key,create,roll,commit,undo,valid:checked,hand,goal,tasks,advancedCreate,advancedAction,advancedReplay,playAction,cardFor,canReroll};if(typeof module==="object"&&module.exports)module.exports=api;else root.PartyDice=api;
if(!root.document?.getElementById("dice-app"))return;
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),game=query.get("game")==="sugoroku"?"sugoroku":"chinchiro",ch=game==="chinchiro",title=ch?"チンチロ":"飲み会すごろく";document.title=title+" | YUTO GAMES";$("title").textContent=title;document.body.classList.add?.(game);$("round-label").hidden=!ch;$("chinchiro-settings").hidden=!ch;$("sugoroku-settings").hidden=ch;$("rules").textContent=ch?"親が先に3個を振り、子が順番に親と勝負。得点の累積はありません。全員の対戦後に結果を確認して親を交代します。":"2〜8人で、サイコロを振ってゴールを目指すゲームです。お題は同意の範囲で。飲み物は自由、ノンアルコール・パスも可。";
$("quick-guide").textContent=ch?"丼にサイコロ3個を投げ、親と子の役を比べる。2〜8人。":"ダイスを振る → お題・効果を確認 → 結果確定。最初にゴールした人が勝ち！";
const guide=$("guide-content");
function guidance(title,items,collapse=false){const section=document.createElement(collapse?"details":"section");section.className="guide-section";const h=document.createElement(collapse?"summary":"h3");h.textContent=title;section.append(h);const dl=document.createElement("dl");for(const [k,v] of items){const dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=k;dd.textContent=v;dl.append(dt,dd);}section.append(dl);guide.append(section);}
if(ch){guidance("進め方",[["親が振る","最大3投。目なしだけ振り直し、役が出たら確定。"],["子が順番に振る","親と比較。同じ強さなら親の勝ち。ゾロ目の2〜6は同じ強さ。"],["全員の結果を確認","誰が誰に何倍で勝ったか表示。次の親へ進むと対戦結果をリセット。"],["倍率","勝ち役の倍率と負け役の倍率の大きい方を適用（掛け合わせない）。倍率はゲーム内表示のみ。「子が勝ったらなし」をONにすると子の勝ちは倍率なし（親へのペナルティなし）。親の勝ち・同格時は通常通り。"]]);guidance("役一覧（強い順）",[["ピンゾロ（111）","勝ち5倍"],["ゾロ目（222〜666）","勝ち3倍・同格"],["シゴロ（456）","勝ち2倍"],["通常の目（6〜1）","同じ2個以外の1個が目。1倍"],["目なし","3投して役なし。1倍"],["ヒフミ（123）","負け2倍"],["ションベン","設定ON時のみ約0.2%／投。丼の外に出て最弱、負け1倍"]]);}
else{
 guidance("基本の進め方",[["1. サイコロを振る","出た目の分だけ進む。着地マスと移動先は結果欄に表示。"],["2. お題・選択","着地マスの効果を確認。会話系は任意、移動や持ち越し効果は自動処理。マスをタップすると詳細を読めます。"],["3. 結果を確定","次のプレイヤーへ。追加移動先のマス効果は再発動しません。1台プレイは直前の確定を取り消せます。"],["4. ゴール","最初にゴールした人（チーム戦では組）が勝利。通常の出目でちょうど到達する必要があります。出目が大きすぎる場合はその場に留まり、特殊移動はゴール手前までです。旧版の途中データは旧ルールのまま再開します。"]]);
 guidance("時限爆弾のルール",[["💣 獲得","爆弾マスに止まると1つだけ出現。すでに存在する場合は増えません。"],["偶数なら譲渡","持ち主の手番で最終出目が2・4・6なら、好きな相手を選んで渡せます。奇数では渡せません。"],["爆発まで秘密","持ち主の手番を確定するたび1回分消費。途中で渡してもタイマーは変わりません。爆発した瞬間の持ち主にお題が出ます。"],["💥 爆発","全員を褒めるお題（パス可）。爆弾は消え、ゲーム終了時には残っていても解除されます。"]]);
 guidance("追加ルール",[["最下位の振り直し","単独または同率最下位（全員同率を除く）が、1回だけ出目を振り直せます。お題を選択する前に実行してください。"],["チーム戦","4・6・8人で2人1組。位置を共有し、組の相手と交互に進めます。"],["ゴール前チャレンジ","ゴール前の5マスに交流・ゲームのお題を配置。"],["白紙マス","最大8件のオリジナルお題をボードに組み込みます。"]]);
 for(const category of [...new Set([...cards,...newCards].map(c=>c[1]))])guidance(category+"マス",[...cards,...newCards].filter(c=>c[1]===category&&c[0]!=="debt").map(([id,_,text])=>[id==="back"?"5マス戻る":shortNames[id]||id,v5Text[id]||text]),true);
}
$("guide-jump").onclick=()=>{$("guide").open=!$("guide").open;if($("guide").open)$("guide").scrollIntoView?.({behavior:"smooth",block:"start"});};

let s=null,localSession=null,localSaved=null,net=null,netInfo=null,online=false,missionOpen=false,selectedCell=null,selectedMissionTurn=-1;function sessionId(){const bytes=new Uint8Array(12);if(root.crypto?.getRandomValues)root.crypto.getRandomValues(bytes);else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);return [...bytes].map(x=>x.toString(16).padStart(2,"0")).join("");}
try{const v=JSON.parse(localStorage.getItem(key(game))),r=localSnapshot(v);if(validLocal(v,game)&&(!ch||isChin(r.state))){s=r.state;localSession=r.id||sessionId();}}catch{}
let commonPrefs=null;try{commonPrefs=JSON.parse(localStorage.getItem("game-polish-common")||"null");}catch{}
if(commonPrefs?.motion===false)document.body.classList.add?.("gp-reduce");
const commonSE=Number.isFinite(commonPrefs?.seVol)?Math.min(1,Math.max(0,commonPrefs.seVol)):1;
let muted=false;try{muted=localStorage.getItem("yuto-dice-sound")==="off";}catch{}function soundLabel(){$("sound").textContent="効果音 "+(muted?"OFF":"ON");$("sound").setAttribute("aria-pressed",String(!muted));}soundLabel();
let audio=null;function unlock(){if(muted)return;try{const AC=root.AudioContext||root.webkitAudioContext;if(AC){audio??=new AC();if(audio.state==="suspended")audio.resume().catch(()=>{});}}catch{}}
let cueAudio=null;function stopCue(){try{cueAudio?.pause();}catch{}cueAudio=null;}
root.document?.addEventListener?.("visibilitychange",()=>{if(root.document.hidden)stopCue();});root.addEventListener?.("pagehide",stopCue);
function cueFile(name,gain=.75){if(muted||commonSE===0||document.hidden)return false;if(root.YutoAudio?.play("audio/party/"+name+".mp3",gain))return true;if(!root.Audio)return false;try{stopCue();const a=cueAudio=new root.Audio("audio/party/"+name+".mp3");a.volume=Math.min(1,gain*commonSE);a.play().catch(()=>{});return true;}catch{return false;}}
function clack(delay=0,strength=.08){if(delay===0&&cueFile(strength<.03?"step":"land"))return;if(muted||commonSE===0)return;try{unlock();if(!audio||audio.state!=="running")return;strength*=commonSE;const t=audio.currentTime+delay,osc=audio.createOscillator(),g=audio.createGain();osc.type="triangle";osc.frequency.setValueAtTime(360+Math.random()*140,t);osc.frequency.exponentialRampToValueAtTime(95,t+.045);g.gain.setValueAtTime(strength,t);g.gain.exponentialRampToValueAtTime(.001,t+.065);osc.connect(g).connect(audio.destination);osc.start(t);osc.stop(t+.07);if(audio.createBuffer&&audio.createBufferSource){const b=audio.createBuffer(1,Math.floor(audio.sampleRate*.035),audio.sampleRate),samples=b.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(1-i/samples.length);const src=audio.createBufferSource(),f=audio.createBiquadFilter(),ng=audio.createGain();src.buffer=b;f.type="bandpass";f.frequency.value=950;f.Q.value=.8;ng.gain.setValueAtTime(strength*.65,t);ng.gain.exponentialRampToValueAtTime(.001,t+.035);src.connect(f).connect(ng).connect(audio.destination);src.start(t);}}catch{}}
function rollSound(){if(cueFile("roll"))return;[.02,.14,.29,.46,.63,.79].forEach((x,i)=>clack(x,.06-(i*.006)));}
function boom(){if(cueFile("boom"))return;if(muted||commonSE===0)return;try{unlock();if(!audio||audio.state!=="running")return;const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type="triangle";o.frequency.setValueAtTime(160,t);o.frequency.exponentialRampToValueAtTime(36,t+.36);g.gain.setValueAtTime(.13*commonSE,t);g.gain.exponentialRampToValueAtTime(.001,t+.4);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.41);}catch{}}
$("sound").onclick=()=>{muted=!muted;try{localStorage.setItem("yuto-dice-sound",muted?"off":"on");}catch{}soundLabel();if(!muted)unlock();else stopCue();};
let vibrateOn=true;try{vibrateOn=commonPrefs?commonPrefs.vib!==false:localStorage.getItem("yuto-dice-vibration")!=="off";}catch{}
function vibrationLabel(){$("vibration").textContent="振動 "+(vibrateOn?"ON":"OFF");$("vibration").setAttribute("aria-pressed",String(vibrateOn));}
function pulse(pattern){if(vibrateOn)try{navigator.vibrate?.(pattern);}catch{}}
vibrationLabel();$("vibration").onclick=()=>{vibrateOn=!vibrateOn;try{localStorage.setItem("yuto-dice-vibration",vibrateOn?"on":"off");if(commonPrefs){commonPrefs.vib=vibrateOn;localStorage.setItem("game-polish-common",JSON.stringify(commonPrefs));}}catch{}vibrationLabel();if(vibrateOn)pulse(25);};
function save(){if(online)return;try{if(s){if(!localSession)localSession=sessionId();localStorage.setItem(key(game),JSON.stringify({...s,localSession}));}else localStorage.removeItem(key(game));$("save-warning").hidden=true;}catch{$("save-warning").hidden=false;}}
function node(tag,str,cls){const el=document.createElement(tag);if(cls)el.className=cls;if(str!==undefined)el.textContent=str;return el;}
// Dice animation is presentation only: the authoritative result is saved before any visual delay.
const PIP_POS={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],6:[1,3,4,6,7,9]};
let motion=null,motionTimer=null,renderedDice="",lastTrackFocus=null;
const listKeys=new Map();let trackKey="",trackCells=[];
function listRender(id,data,build){const k=JSON.stringify(data);if(listKeys.get(id)===k)return;$(id).replaceChildren(...build());listKeys.set(id,k);}
function renderTrack(v,p,adv,size){const track=$("track"),t=v.turn,k=JSON.stringify([adv?v.version:0,size,adv?v.board:null,adv?v.options.custom:null]);if(k!==trackKey){trackKey=k;lastTrackFocus=null;$("cell-info").textContent="";trackCells=Array.from({length:size+1},(_,i)=>{const c=adv?cardFor(v,i):{category:tasks[i]?"お題":"",text:tasks[i]||"そのまま進む"},base="space"+(c.category&&i>0&&i<size?" event":""),e=node("button",i===0?"START":i===size?"GOAL":String(i),base);e.type="button";e.title=c.text;if(adv&&i>0&&i<size)e.append(node("small",c.short||shortNames[c.id]||c.category,"short"));if(c.id)e.dataset.kind=c.id;const pawns=node("div");pawns.hidden=true;e.append(pawns);e.onclick=()=>{$("cell-info").textContent=i+"マス："+c.text;};return {e,base,pawns,c,pawnKey:null,cls:null,label:null};});track.replaceChildren(...trackCells.map(x=>x.e));}
 const occupants=Array.from({length:size+1},()=>[]);v.positions.forEach((i,j)=>occupants[i]?.push(j));for(let i=0;i<trackCells.length;i++){const {e,base,pawns,c}=trackCells[i],cell=trackCells[i],here=occupants[i],preview=p?.pos===i&&!here.includes(t),cls=base+(v.positions[t]===i?" current":"")+(p?.land===i?" landing":"")+(p?.pos===i?" final":"");if(cell.cls!==cls){cell.cls=cls;e.className=cls;}const pk=here.join(",")+"|"+(preview?t:"");if(cell.pawnKey!==pk){cell.pawnKey=pk;pawns.hidden=!here.length&&!preview;pawns.className=pawns.hidden?"":"board-pawns";const children=here.map(j=>node("span",String(j+1),"board-pawn pawn-"+j));if(preview)children.push(node("span",String(t+1),"board-pawn preview pawn-"+t));pawns.replaceChildren(...children);}const label=i+"マス："+c.text+(here.length?" · "+here.map(j=>v.names[j]).join("・")+" がいます":"")+(preview?" · "+v.names[t]+" の移動先":"");if(cell.label!==label){cell.label=label;e.setAttribute("aria-label",label);}}
 const focus=p?.pos??v.positions[t],focusKey=v.log.length+":"+t+":"+focus;if(lastTrackFocus!==focusKey){lastTrackFocus=focusKey;const cell=track.children[focus];if(cell&&typeof track.scrollTo==="function"){const top=cell.offsetTop-track.offsetTop;if(top<track.scrollTop||top+cell.offsetHeight>track.scrollTop+track.clientHeight)track.scrollTo({top:Math.max(0,top-track.clientHeight/2),behavior:noMotion()?"auto":"smooth"});}}
}
const noMotion=()=>commonPrefs?.motion===false||!!root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
function rollKey(v){return v?.attempts?.length?JSON.stringify([v.turn,v.log.length,v.attempts.length,v.attempts.at(-1)]):"";}
function face(n,side){const el=node("span",undefined,"die-face die-"+side);el.dataset.value=String(n);for(const i of PIP_POS[n]){const p=node("i",undefined,"pip pip-"+i);p.setAttribute("aria-hidden","true");el.append(p);}return el;}
function cube(n,idx,idle=false){const el=node("div",undefined,"die-stage"+(idle?" die-idle":"")),c=node("div",undefined,"die-cube"),v=n||[2,3,5][idx%3],op=7-v,others=[1,2,3,4,5,6].filter(x=>x!==v&&x!==op),r=others[0],top=others.find(x=>x!==r&&x!==7-r);c.append(face(v,"front"),face(op,"back"),face(r,"right"),face(7-r,"left"),face(top,"top"),face(7-top,"bottom"));el.append(node("span",undefined,"die-shadow"),c);el.dataset.value=String(n||0);el.setAttribute("aria-hidden","true");return el;}
function diceVisual(d){const vals=d?(ch?d:d.slice(0,1)):Array(ch?3:1).fill(0),k=JSON.stringify([rollKey(s),vals]);if(renderedDice!==k){renderedDice=k;$("dice").replaceChildren(...vals.map((v,i)=>cube(v,i,!d)));}const stage=$("dice-table").querySelector?.(".dice-stage")||$("dice-stage");stage?.classList.toggle("rolling",motion?.phase==="roll");stage?.classList.toggle("settled",!!d&&!motion);$("dice").setAttribute("aria-label",motion?.phase==="roll"?"サイコロを振っています":d?"出目 "+vals.join("、"):"サイコロを振る前");}
function journeyFor(v){if(!v?.pending||ch)return [];const p=v.pending,from=v.positions[v.turn],land=p.land??p.pos,steps=[from];for(let i=from;i!==land&&steps.length<8;){i+=Math.sign(land-i);steps.push(i);}if(steps.at(-1)!==land)steps.push(land);if(p.pos!==land)steps.push(p.pos);return steps;}
function paintJourney(v,index){const steps=journeyFor(v),el=$("move-strip");el.hidden=ch||!steps.length;if(el.hidden){el.replaceChildren();return;}const at=index??steps.length-1,children=[];steps.forEach((n,i)=>{const cell=node("div",String(n),"journey-cell");cell.dataset.step=i===at?"active":i<at?"passed":i===steps.length-1?"goal":"future";if(i===at)cell.append(node("span",String(v.turn+1),"mini-pawn"));if(i&&Math.abs(steps[i]-steps[i-1])>1)children.push(node("span","↪","journey-arrow"));children.push(cell);});el.replaceChildren(...children);el.setAttribute("aria-label","移動経路 "+steps.join(" → "));}
function cancelMotion(){if(motionTimer!=null)clearTimeout(motionTimer);motionTimer=null;motion=null;const style=$("dice-stage").style;for(const k of ["--throw-x","--throw-y","--kick-x","--kick-y"])style?.removeProperty?.(k);}
function completeMotion(m){if(motion!==m)return;cancelMotion();render();if(ch&&["pin","triple","shigoro"].includes(s?.pending?.kind)){if(!cueFile("special"))clack(0,.045);}else if(ch&&["spill","hifumi"].includes(s?.pending?.kind)){if(!cueFile("lose"))clack(0,.045);}else clack(0,.045);pulse(s?.pending?.kind==="spill"?[40,60,90]:[35]);}
function advanceJourney(m){if(motion!==m)return;const steps=journeyFor(s);if(m.index>=steps.length-1){completeMotion(m);return;}m.index++;paintJourney(s,m.index);clack(0,.023);motionTimer=setTimeout(()=>advanceJourney(m),90);}
function startMotion(previous,n){if(!previous||!n||previous.turn!==n.turn||previous.log.length!==n.log.length||n.attempts.length!==previous.attempts.length+1||!n.pending||noMotion())return false;const m={key:rollKey(n),phase:"roll",index:0};const v=throwVector||{x:-24,y:28};throwVector=null;cancelMotion();const st=$("dice-stage").style;st?.setProperty("--throw-x",v.x+"px");st?.setProperty("--throw-y",v.y+"px");st?.setProperty("--kick-x",clampDrag(-v.x*1.15+12,70)+"px");st?.setProperty("--kick-y",clampDrag(-Math.abs(v.y)*.85-28,72)+"px");motion=m;rollSound();pulse([20,90,15,100,15]);motionTimer=setTimeout(()=>{if(motion!==m)return;if(!ch&&journeyFor(s).length>1){m.phase="move";render();motionTimer=setTimeout(()=>advanceJourney(m),90);}else completeMotion(m);},980);return true;}
function present(previous,n){if(motion&&motion.key!==rollKey(n))cancelMotion();if(!motion){const animated=startMotion(previous,n);if(!animated&&noMotion()&&previous&&n&&previous.turn===n.turn&&previous.log.length===n.log.length&&n.attempts.length===previous.attempts.length+1){clack(0,.06);pulse(35);}}render();}
function chinSettings(){return {cycles:Number($("rounds").value),spill:$("spill-setting").checked,childWinNoPenalty:$("child-win-no-penalty").checked};}
function settings(){return {size:Number($("length").value),theme:$("theme").value,seed:root.crypto?.getRandomValues(new Uint32Array(1))[0]??Math.floor(Math.random()*2**32),custom:$("custom").value.split(/\r?\n/).map(x=>x.trim().slice(0,80)).filter(Boolean).slice(0,8),exact:true,catchup:$("catchup").checked,missions:false,zone:$("zone").checked,teams:$("teams").checked};}
for(let i=2;i<=8;i++)$("count").append(node("option",String(i)));$("count").value="4";
function names(){$("start").textContent=$("count").value+"人でゲーム開始";const old=[...$("names").querySelectorAll("input")].map(x=>x.value);$("names").replaceChildren();for(let i=0;i<Number($("count").value);i++){const l=node("label","P"+(i+1)),input=node("input");input.maxLength=24;input.value=old[i]||"プレイヤー"+(i+1);input.autocomplete="off";l.append(input);$("names").append(l);}}names();$("count").onchange=names;
function myTurn(){return !online||netInfo?.ready&&netInfo.self===s?.turn;}
function visible(id,show,enabled=true){$(id).hidden=!show;$(id).disabled=!enabled;}
function renderChin(){
 const t=s.turn,parent=s.parent,p=motion?null:s.pending,d=s.attempts.at(-1),summary=s.phase!=="play",own=myTurn()&&!motion;
 $("progress").textContent="第"+s.cycle+"周 / "+s.options.cycles+"周 · 親 "+(parent+1)+" / "+s.names.length+(s.options.childWinNoPenalty?" · 子勝ちなし":"");
 $("turn").textContent=s.finished?"全員の親番が終了":summary?"親番の結果":s.names[t]+" の番（"+(t===parent?"親":"子")+"）"+(online&&own?" · あなた":"");
 $("roll-count").textContent=summary?"今回の親："+s.names[parent]:d?"第 "+s.attempts.length+" 投 / 最大3投":"第1投 / 最大3投";
 diceVisual(d);$("dice-stage").classList.toggle("spill",s.pending?.kind==="spill");$("dice-stage").hidden=summary;
 $("throw-hint").hidden=summary||!!motion||!!p?.ready;
 const versus=t!==parent&&p?.ready?chinCompare(s.hands[parent],p,s.options.childWinNoPenalty):null;
 $("result-card").dataset.tone=motion||!p?"neutral":p.kind==="spill"||p.kind==="hifumi"?"loss":versus&&!versus.parentWins||["pin","triple","shigoro"].includes(p.kind)?"win":"neutral";
 $("result-card").dataset.effect=motion?"":p?.kind||"";
 $("outcome-kicker").textContent=motion?"投球中":summary?"親："+s.names[parent]:p?(p.ready?"役が決まりました":"目なし · 振り直し"):"親："+s.names[parent];
 $("result").textContent=motion?"サイコロを振っています…":summary?(s.finished?"全親番終了 · お疲れさま！":"全員の勝負が終了。結果を確認してください。"):p?p.label+(p.ready?"":" · あと"+(3-s.attempts.length)+"投"):own?"丼をタップして投げよう":"相手の操作を待っています";
 $("move-path").textContent=versus?(versus.parentWins?s.names[parent]:s.names[t])+" の勝ち · "+(versus.multiplier===0?"なし（親へのペナルティなし）":versus.multiplier+"倍")+(versus.tie?"（同格のため親勝ち）":""):!summary&&t!==parent?"親の役："+s.hands[parent]?.label:"";
 visible("roll",!summary&&(!p?.ready||!!motion),own);$("roll").textContent=motion?"振っています…":p?"もう一度振る":"サイコロを投げる";$("tray-trigger").disabled=summary||!own||!!p?.ready;
 visible("next",!s.finished&&(summary||!!p?.ready),own);$("next").textContent=summary?(s.cycle===s.options.cycles&&parent===s.names.length-1?"終了する":"次の親へ · 結果リセット"):"役を確定・次の人へ";
 visible("undo",!online&&!s.finished,!motion&&["commit","advance"].includes(s.actions.at(-1)?.type));visible("reset",!online,!motion);
 for(const id of ["reroll","choice-a","choice-b","claim","insurance","bomb-controls","rule-controls","target-controls","bomb-alert","turn-rules","move-strip","mission-box","effects","track","board-heading","awards"])$(id).hidden=true;
 listRender("players",[s.names,s.hands.map(h=>h?.label),parent,t,summary],()=>s.names.map((name,i)=>{const r=node("div",undefined,"player"+(!summary&&i===t?" active":"")+(i===parent?" dealer":"")),n=node("span",name+(i===parent?" · 親":" · 子"),"player-name"),h=s.hands[i];r.append(n,node("strong",h?h.label:!summary&&i===t?"投球中":"未投球"));return r;}));
 const result=$("chin-results");result.hidden=!s.results.length&&!summary;listRender("chin-results",[summary,parent,s.names,s.results,s.hands.map(h=>h?.label)],()=>{const rows=s.results.map(r=>{const w=r.parentWins?parent:r.child,l=r.parentWins?r.child:parent,row=node("div",undefined,"match-line");row.append(node("span",r.multiplier===0?s.names[w]+" の勝ち":s.names[w]+" → "+s.names[l]),node("strong",r.multiplier===0?"なし":r.multiplier+"倍"),node("small",s.hands[parent].label+" vs "+s.hands[r.child].label+(r.tie?" · 親勝ち":"")));return row;});
 return [node("h3",summary?"親番の対戦結果":"今回の対戦結果"),...rows];});
 const recent=s.log.filter(e=>e.parent===parent&&e.cycle===s.cycle).slice(-8).reverse();listRender("log",[s.names,recent],()=>recent.map(e=>node("li",s.names[e.turn]+" · "+e.label+" ／ "+e.dice.map(d=>d.join("・")).join(" → "))));
}
function renderAwards(v){const box=$("awards");box.hidden=v.game!=="sugoroku"||!v.finished;if(box.hidden){listKeys.delete("awards");return;}listRender("awards",[v.names,v.positions],()=>{const sorted=v.names.map((name,i)=>({name,pos:v.positions[i],i})).sort((a,b)=>b.pos-a.pos||a.i-b.i);const entries=sorted.map((r,i)=>{const rank=sorted.findIndex(x=>x.pos===r.pos)+1;return node("div",(rank===1?"🏆 ":"")+rank+"位 · "+r.name+" · "+r.pos+"マス","award-line");});return [node("h3","ゴール！ 最終順位"),...entries];});}

function render(){const playing=!!s;$("setup").hidden=playing||online;$("play").hidden=!playing;document.body.classList.toggle("playing",playing);$("quick-guide").hidden=playing;$("online-panel").hidden=playing&&!online;$("online-name").disabled=online;$("room-code").disabled=online;visible("host",!online);visible("join",!online);visible("retry",online);visible("leave",online);$("online-lobby").hidden=!online||!netInfo;$("room-label").textContent=netInfo?.room||"";const members=netInfo?.lobby.members||[],friendIds=new Set(root.FriendCenter&&members.length?root.FriendCenter.list().map(f=>f.f):[]),offers=members.map((m,idx)=>!!root.FriendCenter&&idx!==netInfo.self&&!!m.id&&!friendIds.has(m.id)),membersKey=JSON.stringify([members.map(m=>[m.id,m.name,m.connected]),offers]);if(listKeys.get("members")!==membersKey){listKeys.set("members",membersKey);$("members").replaceChildren();$("members").textContent=members.map(m=>m.name+(m.connected?"":"（切断中）")).join(" / ");members.forEach((m,idx)=>{if(!offers[idx])return;const b=node("button",m.name+" をフレンド追加");b.type="button";b.onclick=()=>{const r=root.FriendCenter.add(m.id,m.name);status(r.message);if(r.ok){root.dispatchEvent?.(new Event("yuto-friends-changed"));render();}};$("members").append(b);});}visible("begin",online&&netInfo?.role==="host"&&!netInfo?.state,netInfo?.ready&&netInfo.lobby.members.length>=2);visible("share",online&&!!netInfo?.room);$("lobby-rule").hidden=!ch||!online||!netInfo?.lobby;$("lobby-rule").textContent=ch&&netInfo?.lobby?"子が親に勝った場合："+(netInfo.lobby.childWinNoPenalty?"なし（親へのペナルティなし）":"通常倍率"):"";if(!s){trackKey="";lastTrackFocus=null;for(const id of listKeys.keys())if(id!=="members")listKeys.delete(id);return;}$("rematch").hidden=online||!s.finished;
 $("legacy-note").hidden=ch||s.version===5;$("chin-results").hidden=true;$("dice-stage").hidden=false;$("throw-hint").hidden=!!motion||!!s.pending||s.finished;renderAwards(s);
 if(isChin(s)){renderChin();return;}
 const p=motion?null:s.pending,d=s.attempts.at(-1),adv=isAdvanced(s),size=adv?s.options.size:goal,own=myTurn()&&!motion,t=s.turn,active=online?netInfo?.self:t;
 $("progress").textContent=ch?"ラウンド "+Math.min(s.round,s.rounds)+" / "+s.rounds:"ゴールまで "+(size-s.positions[t])+" マス"+(adv&&s.options.teams?" · チーム戦":"");const win=ch?s.names.filter((_,i)=>s.scores[i]===Math.max(...s.scores)):s.names.filter((_,i)=>s.positions[i]===size);$("turn").textContent=s.finished?win.join("・")+" の勝ち！":s.names[t]+" の番"+(online&&own?"（あなた）":"");diceVisual(d);$("roll-count").textContent=ch?(d?"第 "+s.attempts.length+" 投 / 最大3投":"第1投 / 最大3投 · 皿をタップ"):(d?"ダイス · "+(s.attempts.length>1?"振り直し":"今回の出目"):"ダイス · 皿をタップして振る");
 $("result-card").dataset.effect=!motion&&p&&adv?p.id:"";$("result-card").dataset.tone=!motion&&s.finished?"win":!motion&&ch&&p?.ready&&p.points>0?"win":!motion&&ch&&p?.ready&&p.points<0?"loss":"neutral";$("outcome-kicker").textContent=motion?(motion.phase==="roll"?"投球中":"移動中"):p?ch?p.ready?"役が決まりました":"目なし · 振り直し可能":adv?(p.id==="stay"?"ゴール条件":cardFor(s,p.land).short||shortNames[p.id]||cardFor(s,p.land).category):"移動結果":s.finished?"ゲーム終了":"";$("result").textContent=motion?(motion.phase==="roll"?"サイコロを振っています…":"コマが進んでいます…"):s.finished?(s.log.at(-1)?.label||"ゲーム終了"):p?ch?p.label+"  "+(p.ready?(p.points>0?"+":"")+p.points+" 点":"あと "+(3-s.attempts.length)+" 回"):p.label+" · "+p.pos+" マス目":!own?(online&&netInfo?.self===t?"通信の応答を待っています":"相手の操作を待っています"):s.log.at(-1)?.label?"前の結果："+s.log.at(-1).label:"サイコロを振ってください";
 if(!ch&&adv&&p&&!motion&&$("result-detail")){const full=$("result").textContent;$("result").textContent=p.id==="stay"?"ゴール条件":cardFor(s,p.land).short||shortNames[p.id]||"お題";$("result-detail").textContent=full;}else if($("result-detail"))$("result-detail").textContent="";
 visible("roll",!!motion||!s.finished&&!p?.ready,own);$("tray-trigger").disabled=!!motion||!own||s.finished||!!p?.ready;$("roll").textContent=motion?(motion.phase==="roll"?"振っています…":"移動中…"):p?"もう一度振る":"サイコロを振る";visible("next",!!p?.ready&&!s.finished,own&&!p?.choice&&!p?.needsRule&&!p?.needsTarget);visible("undo",!online&&!s.finished,!motion&&!p&&(adv?s.actions.at(-1)?.type==="commit":!!s.undo));visible("reset",!online,!motion);$("quick-guide").hidden=true;
 visible("reroll",!motion&&adv&&canReroll(s),own);visible("choice-a",adv&&!!p?.choice,own);visible("choice-b",adv&&!!p?.choice,own);if(p?.choice){$("choice-a").textContent=p.id==="route"?(s.version===5?"安全ルート ＋2":"安全ルート ＋1"):(s.version===5?"全勝 ＋5":"全勝 ＋10");$("choice-b").textContent=p.id==="route"?(s.version===5?"冒険 ＋5 / −3":"冒険ルート ＋3"):"全勝できなかった";}
 visible("claim",adv&&s.options.missions&&!!p&&!p.choice&&!p.needsRule&&!p.needsTarget&&!p.mission&&!s.claimed[t],own);visible("insurance",adv&&!!p&&s.insurance[t]&&!p.insured&&["飲む","トーク","ゲーム","交流","振り返り","白紙"].includes(cardFor(s,p.land).category),own);const v3=modern(s),holder=v3?s.bombInfo?.owner:null,exploded=s.log.at(-1)?.explosion,showExplosion=exploded!==undefined&&!p;
 $("bomb-alert").hidden=!v3||holder==null&&!showExplosion; if(v3){$("bomb-alert").hidden=holder==null&&!showExplosion;$("bomb-alert").classList.toggle("explosion",showExplosion);$("bomb-alert").textContent=showExplosion?"💥 "+s.names[exploded]+" の爆弾が爆発！":holder!=null?"💣 "+s.names[holder]+" が爆弾を所持 · "+(holder===t&&p?(p.passbomb?"譲渡予約済み":canPassBomb(s)?"偶数！ 譲渡可能":"奇数：今回は渡せません"):"爆発まで秘密"):"";}
 const pass=!motion&&(v3?canPassBomb(s):adv&&!!p&&s.bomb[t]>0&&!p.passbomb);
 function targets(id){const select=$(id),old=select.value,k=JSON.stringify([s.names,t]);if(listKeys.get(id)===k)return;listKeys.set(id,k);select.replaceChildren(...s.names.map((n,i)=>{if(i===t)return null;const o=node("option",n);o.value=String(i);return o;}).filter(Boolean));if(old!==""&&Number(old)!==t&&Number(old)>=0&&Number(old)<s.names.length)select.value=old;}
 $("bomb-controls").hidden=!pass;visible("passbomb",pass,own);$("bomb-target").hidden=!v3;$("bomb-target").disabled=!own;if(pass&&v3)targets("bomb-target");
 $("rule-controls").hidden=!v3||!p?.needsRule;$("rule-text").disabled=!own;visible("rule-confirm",!!p?.needsRule,own);visible("rule-skip",!!p?.needsRule,own);
 $("target-controls").hidden=!v3||!p?.needsTarget;if(p?.needsTarget)targets("buddy-target");$("buddy-target").disabled=!own;visible("buddy-confirm",!!p?.needsTarget,own);
 $("move-path").textContent=adv&&p?"現在 "+s.positions[t]+" → 着地 "+p.land+" → 移動先 "+p.pos+(p.pos===size?"（ゴール）":""):"";if(motion?.phase==="roll")paintJourney(null,0);else if(motion?.phase==="move")paintJourney(s,motion.index);else paintJourney(s);
 const turnRules=[];if(adv){for(const e of s.effects)if(e.owner===t||["king","left"].includes(e.id)||e.target===t)turnRules.push(e.id==="king"&&e.text?"王様ルール："+e.text:e.id==="buddy"&&e.target!==undefined?"相棒："+s.names[e.owner]+" ＆ "+s.names[e.target]:shortNames[e.id]+"："+((s.version===5?v5Text[e.id]:revised[e.id])||cardMap[e.id].text));for(const r of Object.values(s.reservations))if(r.owner===t&&r.kind==="curse")turnRules.push("呪い：この手番の最初にポーズ");} $("turn-rules").hidden=!turnRules.length;listRender("turn-rules",turnRules,()=>turnRules.map(x=>node("p",x)));
 if(selectedMissionTurn!==active||!own){missionOpen=false;selectedMissionTurn=active;}$("mission-box").hidden=!adv||!s.options.missions||s.finished||active===undefined||active<0||!!s.claimed[active];$("mission-text").hidden=!missionOpen;$("mission-text").textContent=adv&&active>=0?s.missions[active]||"":"";
 $("effects").hidden=!adv;if(adv){const list=[];for(const e of s.effects)list.push(s.names[e.owner]+" · "+(e.text|| (e.target!==undefined?"相棒："+s.names[e.target]:shortNames[e.id]||e.id))+" · あと"+Math.max(0,e.until-s.log.length)+"手番");for(const [i,r] of Object.entries(s.reservations))list.push(i+"マス · "+(r.kind==="chain"?"運命共同体":r.kind==="curse"?"ポーズの呪い":"予約乾杯")+"（"+s.names[r.owner]+"）");if(modern(s)&&s.bombInfo)list.push("💣 "+s.names[s.bombInfo.owner]+"（残り回数は秘密）");else s.bomb.forEach((n,i)=>{if(n)list.push(s.names[i]+" · 爆弾 残り"+n+"手番（旧ルール）");});s.insurance.forEach((v,i)=>{if(v)list.push(s.names[i]+" · 保険券");});s.debt.forEach((v,i)=>{if(v)list.push(s.names[i]+" · ゴール時に感謝");});$("effects").hidden=list.length===0;listRender("effects",list,()=>list.map(x=>node("p",x)));}
 listRender("players",[s.names,s.positions,s.scores,t,s.finished,s.bombInfo?.owner,s.version,size,adv&&s.options.teams],()=>s.names.map((n,i)=>{const row=node("div",undefined,"player"+(!s.finished&&i===t?" active":"")+(s.bombInfo?.owner===i?" bomb-owner":""));const name=node("span",undefined,"player-name"),dot=node("span",String(i+1),"player-dot pawn-"+i);name.append(dot,node("span",(s.bombInfo?.owner===i?"💣 ":"")+n+(adv&&s.options.teams?"・組"+(Math.floor(i/2)+1):"")));row.append(name,node("strong",ch?s.scores[i]+" 点":(s.version===5?(1+s.positions.filter((x,j)=>x>s.positions[i]&&(!s.options.teams||j%2===0)).length)+"位 · 残り "+(size-s.positions[i])+"マス · ":"")+s.positions[i]+" / "+size));if(!ch){const bar=node("progress",undefined,"player-progress");bar.max=size;bar.value=s.positions[i];bar.setAttribute("aria-label",n+"の進行度");row.append(bar);}return row;}));
 $("track").hidden=ch;$("board-heading").hidden=ch;if(!ch)renderTrack(s,p,adv,size);
 const recent=s.log.slice(-8).reverse();listRender("log",[s.names,recent],()=>recent.map(e=>node("li",s.names[e.turn]+" · "+(ch?e.dice.map(d=>d.join("・")).join(" → "):e.dice.map(d=>d[0]).join(" → "))+(e.label?" ／ "+e.label:""))));}
function flash(previous,n){if(n?.finished&&!previous?.finished){cueFile("special");pulse([40,60,40,60,100]);if(!online){const ended=n;root.YutoHeader?.offerReplay?.(ch?"全員の親番が終了":"ゴール！",ch?"対戦結果を確認できます。":"最終順位が確定しました。",()=>{if(s===ended&&!online)rematch();},$("rematch"));}} if(n?.log.length>(previous?.log.length??0)&&n.log.at(-1)?.explosion!==undefined){const el=$("bomb-alert");el.classList.remove?.("boom-effect");el.classList.add?.("boom-effect");if(!noMotion())el.animate?.([{transform:"scale(.94)"},{transform:"scale(1.04)"},{transform:"scale(1)"}],{duration:400});boom();}}
function update(n,newMatch=false){if(n){const previous=s;if(!online&&(!s||newMatch))localSession=sessionId();if(s?.turn!==n.turn||!s){missionOpen=false;$("rule-text").value="";}s=n;save();if(!online&&s.finished)root.PlayerRecords?.recordLocalDice?.(s,localSession,api);present(previous,n);flash(previous,n);}}
function act(a){unlock();if(motion||!s||s.finished&&a.type==="undo"||!myTurn()&&a.type!=="undo")return;if(online){net?.move(a);return;}if(a.type==="roll"||a.type==="reroll")a=randomRoll(s,a.type);const n=playAction(s,a);update(n);}
$("start").onclick=()=>{const n=[...$("names").querySelectorAll("input")].map((x,i)=>x.value.trim()||"プレイヤー"+(i+1)),o=settings(),v=ch?chinCreate(n,chinSettings()):advancedCreate(n,o);if(!v){alert("チーム戦は4・6・8人で開始してください。");return;}update(v);};
$("roll").onclick=()=>act({type:"roll"});const tray=$("tray-trigger");let gesture=null,throwVector=null;
const clampDrag=(v,max)=>Math.max(-max,Math.min(max,v));
function dragVars(x=0,y=0){const style=$("dice-stage").style;style?.setProperty("--drag-x",x+"px");style?.setProperty("--drag-y",y+"px");}
function cancelGesture(){gesture=null;throwVector=null;dragVars();$("dice-stage").classList.remove?.("charging");}
function trackDrag(e){if(!gesture||gesture.id!==e.pointerId)return;if(Number.isFinite(e.clientX))gesture.dx=clampDrag(e.clientX-gesture.x,64);if(Number.isFinite(e.clientY))gesture.dy=clampDrag(e.clientY-gesture.y,56);if(!noMotion())dragVars(gesture.dx,gesture.dy);}
tray.onpointerdown=e=>{if(tray.disabled||e.button>0||gesture)return;gesture={id:e.pointerId,x:Number(e.clientX)||0,y:Number(e.clientY)||0,dx:0,dy:0,state:s};dragVars();tray.setPointerCapture?.(e.pointerId);$("dice-stage").classList.add?.("charging");};
tray.onpointermove=trackDrag;
tray.onpointerup=e=>{if(gesture?.id!==e.pointerId)return;trackDrag(e);const g=gesture;cancelGesture();if(tray.disabled||s!==g.state)return;throwVector={x:g.dx,y:g.dy};act({type:"roll"});if(!motion&&!online)throwVector=null;};
tray.onpointercancel=tray.onlostpointercapture=()=>{cancelGesture();throwVector=null;};
tray.onclick=e=>{if((!e||e.detail===0)&&!tray.disabled)act({type:"roll"});};$("reroll").onclick=()=>act({type:"reroll"});$("next").onclick=()=>act({type:isChin(s)&&s.phase==="summary"?"advance":"commit"});$("undo").onclick=()=>{if(confirm("直前の手番を取り消しますか？"))act({type:"undo"});};$("choice-a").onclick=()=>act({type:"choice",value:s.pending.id==="route"?"safe":"win"});$("choice-b").onclick=()=>act({type:"choice",value:s.pending.id==="route"?"bold":"skip"});$("claim").onclick=()=>{if(confirm("全員に確認：秘密ミッションを達成しましたか？（＋3マス）"))act({type:"mission"});};$("insurance").onclick=()=>act({type:"insurance"});$("passbomb").onclick=()=>act(modern(s)?{type:"passbomb",value:Number($("bomb-target").value)}:{type:"passbomb"});$("rule-confirm").onclick=()=>act({type:"rule",value:$("rule-text").value.trim().slice(0,80)});$("rule-skip").onclick=()=>act({type:"rule",value:""});$("buddy-confirm").onclick=()=>act({type:"target",value:Number($("buddy-target").value)});
$("mission-show").onclick=()=>{missionOpen=!missionOpen;render();};
function rematch(){if(!s?.finished||online)return;const old=s;if(root.PlayerRecords&&!root.PlayerRecords.recordLocalDice(old,localSession,api)){alert("戦績を保存できません。空き容量を確認してください。");return;}const v=isChin(old)?chinCreate(old.names,old.options):isAdvanced(old)?advancedCreate(old.names,{...old.options,seed:root.crypto?.getRandomValues(new Uint32Array(1))[0]??Math.floor(Math.random()*2**32),missions:false}):create(old.game,old.names,old.rounds);if(v){cancelGesture();cancelMotion();missionOpen=false;update(v,true);}}
$("rematch").onclick=rematch;$("reset").onclick=()=>{if(!s||online)return;if(s.finished||confirm("今の進行を消して新しく始めますか？")){if(s.finished&&root.PlayerRecords&&!root.PlayerRecords.recordLocalDice(s,localSession,api)){alert("戦績を保存できません。空き容量を確認してください。");return;}cancelGesture();cancelMotion();s=null;missionOpen=false;save();render();}};
function status(m){$("net-status").textContent=m;}
function leave(){cancelGesture();root.GameInviteRoom="";root.dispatchEvent?.(new CustomEvent("yuto-invite-room",{detail:""}));cancelMotion();net?.close();net=null;online=false;netInfo=null;s=localSaved;localSaved=null;missionOpen=false;status("");render();}
async function connect(host){unlock();if(online)return;if(!root.PartyDiceRoom){status("通信機能を読み込めません。再読み込みしてください。");return;}if(!$("online-name").value.trim()){$("online-name").value="プレイヤー";}cancelGesture();localSaved=s;s=null;online=true;netInfo=null;render();status("接続準備中…");const current=net=root.PartyDiceRoom.connect({game,name:()=>$("online-name").value.trim().slice(0,24),status,update:i=>{if(net!==current)return;const previous=s;netInfo=i;s=i.state;if(s?.finished)root.PlayerRecords?.recordDice(i,api);root.GameInviteRoom=i.role==="host"&&!s&&i.ready?i.room:"";root.dispatchEvent?.(new CustomEvent("yuto-invite-room",{detail:root.GameInviteRoom}));present(previous,s);flash(previous,s);}});try{if(host){const o=settings();if(!ch&&o.teams&&(Number($("count").value)<4||Number($("count").value)%2))throw Error("チーム戦は4・6・8人の部屋で開始してください");await current.host(Number($("count").value),{rounds:Number($("rounds").value),options:o,chinchiro:chinSettings()});}else await current.join($("room-code").value.trim().toUpperCase());}catch(e){if(net===current){leave();status(e.message||"接続できません");}}}
$("host").onclick=()=>connect(true);$("join").onclick=()=>connect(false);$("begin").onclick=()=>{if(!net?.begin())status("2人以上で、チーム戦は4・6・8人で開始してください。");};$("retry").onclick=()=>net?.reconnect();$("leave").onclick=()=>{if(!s||s.finished||confirm("オンライン対戦から退出しますか？"))leave();};$("share").onclick=async()=>{const u=new URL(location.href);u.searchParams.set("room",netInfo.room);try{await navigator.clipboard.writeText(u.href);status("招待リンクをコピーしました");}catch{ status("招待URL："+u.href);}};
try{const n=JSON.parse(localStorage.getItem("fr-name")||"null");if(typeof n==="string"&&n.trim())$("online-name").value=n.slice(0,10);}catch{}
root.addEventListener?.("yuto-friends-changed",()=>{if(!online)try{const n=JSON.parse(localStorage.getItem("fr-name")||"null");if(typeof n==="string"&&n.trim())$("online-name").value=n.slice(0,10);}catch{}});
if(/^[A-Z0-9]{6}$/.test(query.get("room")||"")){$("room-code").value=query.get("room");status("招待コードが入力されています。名前を入力して参加してください。");}
if(s?.finished&&!online){save();root.PlayerRecords?.recordLocalDice?.(s,localSession,api);}render();if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

function showNetworkReport(){const r=net?.connectionReport?.()||{diagnosis:"signaling",role:"none",serverOpen:false},el=$("online-diagnose-result");if(el){el.hidden=false;el.textContent=(root.YutoRTC?.explain?.(r)||"通信状況")+"\n"+JSON.stringify(r,null,2);}return JSON.stringify(r,null,2);}
if($("online-diagnose"))$("online-diagnose").onclick=showNetworkReport;
if($("online-diagnose-copy"))$("online-diagnose-copy").onclick=()=>{const value=showNetworkReport();root.navigator?.clipboard?.writeText(value).catch(()=>{});};
})(typeof window!=="undefined"?window:globalThis);
