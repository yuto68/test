/* Read-only examples: no gameplay, saves, network, rewards or audio. */
(function(root){
"use strict";
const guides={
 bappai:{steps:["仕掛け役がハズレの札を選ぶ。","ほかの参加者が1枚ずつ選ぶ。","答え合わせで得点・ハズレを確認する。"],q:"持ち点12点の人が、セーフの8点札を選びました。持ち点は？",options:["8点","20点","0点"],answer:1,why:"セーフなら札の数字を持ち点に加えます。ハズレなら持ち点は0になります。"},
 jirai:{steps:["各自が秘密の地雷を配置する。","自分の番に1〜3マス進む。","地雷・最後の数字を避けて失点を抑える。"],q:"基本ルールで、今は4。相手の地雷が6にだけあります。どちらならセーフ？",options:["6に止まる","7に止まる"],answer:1,why:"基本ルールでは通過するだけならセーフ。連鎖地雷を有効にすると、通過でも発動します。"},
 maxi:{steps:["デッキを選ぶ（ドラフトでは1枚ずつ取り合う）。","1ターンに1枚を出し、同時公開する。","3勝、または特殊勝利を目指す。"],q:"マキシとネイティが同じターンに出たら？",options:["マキシの勝ち","引き分け","ネイティ側が即勝利"],answer:2,why:"マキシ殺しはそれまでの勝敗に関係なくネイティ側の一本勝ちです。"},
 salary:{steps:["社員を採用してチームを編成する。","練習試合でためる・攻撃・防御を学ぶ。","育成と対戦を繰り返して会社を成長させる。"],q:"ためが0で、基本の「こうげき」を使いたい。最初に何をする？",options:["ためる","こうげき"],answer:0,why:"基本の攻撃にはためが必要です。相手の行動や特殊技も考えて選びましょう。"}
};
function feedback(game,index){const g=guides[game];if(!g||!Number.isInteger(index)||!g.options[index])return null;return {correct:index===g.answer,text:(index===g.answer?"正解！ ":"もう一度考えてみよう。 ")+g.why};}
function mount(el,game){
 const g=guides[game];if(!el||!g)return;
 const d=el.ownerDocument;const details=d.createElement("details");details.className="guide-card";
 const summary=d.createElement("summary");summary.textContent="はじめての方へ（3ステップ＋練習問題）";details.append(summary);
 const ol=d.createElement("ol");for(const step of g.steps){const li=d.createElement("li");li.textContent=step;ol.append(li);}details.append(ol);
 const q=d.createElement("p");q.className="guide-question";q.textContent=g.q;details.append(q);
 const row=d.createElement("div");row.className="guide-options";row.setAttribute("role","group");row.setAttribute("aria-label","練習問題の回答");
 const status=d.createElement("p");status.className="guide-feedback";status.setAttribute("role","status");status.setAttribute("aria-live","polite");status.textContent="答えを選ぶと解説が表示されます。";
 g.options.forEach((label,i)=>{const b=d.createElement("button");b.type="button";b.className="btn";b.textContent=label;b.setAttribute("aria-pressed","false");b.addEventListener("click",()=>{const f=feedback(game,i);for(const other of row.children)other.setAttribute("aria-pressed",String(other===b));status.textContent=f.text;status.dataset.correct=String(f.correct);});row.append(b);});
 details.append(row,status);
 if(game==="bappai"||game==="jirai"){const note=d.createElement("p");note.className="guide-note";note.textContent="杯数はゲーム内の失点としても遊べます。飲酒は不要です。";details.append(note);}
 el.replaceChildren(details);
}
function roomReady(status,members,playerIds){return status==="ok"&&Array.isArray(members)&&members.length>=2&&Array.isArray(playerIds)&&members.length===playerIds.length&&members.every(m=>m&&m.on!==false&&playerIds.includes(m.id));}
root.GameGuide={mount,feedback,roomReady};
if(root.document){const d=root.document;const launch=()=>{if(d.getElementById("fc-shared-loader"))return;const link=d.createElement("link");link.rel="stylesheet";link.href="shared/friend-center.css?v=1";d.head.append(link);const script=d.createElement("script");script.id="fc-shared-loader";script.src="shared/friend-center.js?v=5";d.head.append(script);};d.addEventListener("DOMContentLoaded",launch,{once:true});}
if(root.document)root.document.addEventListener("DOMContentLoaded",()=>{for(const el of root.document.querySelectorAll("[data-game-guide]"))mount(el,el.dataset.gameGuide);});
})(typeof window!=="undefined"?window:globalThis);
