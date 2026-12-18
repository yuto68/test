(function(root){"use strict";
const d=root.document,$=id=>d.getElementById(id),q=s=>d.querySelector(s);
const game=location.pathname.split("/").pop(),titles={"maxi.html":"マキシ殺し","bappai.html":"罰杯ナンバー","jirai.html":"地雷カウント","salary.html":"サラリーファイト","2048.html":"2048","holdem.html":"ポーカー","board.html":({reversi:"リバーシ",shogi:"5五将棋",four:"コネクトフォー",holdem:"ポーカー"})[new URLSearchParams(location.search).get("game")]||"リバーシ","party-dice.html":new URLSearchParams(location.search).get("game")==="sugoroku"?"飲み会すごろく":"チンチロ"};
const node=(tag,text)=>{const e=d.createElement(tag);if(text)e.textContent=text;return e};
function link(text,href,newTab=false){const a=node("a",text);a.href=href;if(newTab){a.target="_blank";a.rel="noopener noreferrer";}return a;}
let menu,header,friendSlot;
function openDetails(el){if(!el)return;el.open=true;el.scrollIntoView?.({block:"start",behavior:"auto"});}
function attachFriendNav(nav){if(!friendSlot||!nav)return;friendSlot.replaceChildren(nav);nav.classList.add("yuto-menu-friends");const buttons=nav.querySelectorAll("button");if(buttons[0])buttons[0].textContent="フレンド";const a=nav.querySelector("a");if(a)a.textContent="共通設定";}
function mount(){if(!titles[game]||$("yuto-header"))return;const old=q("main > header, .wrap > .head, .apphead, main header");if(!old)return;
 header=node("header");header.id="yuto-header";header.className="yuto-header";header.dataset.game=game.replace(".html","");const back=link("← 戻る","./");back.setAttribute("aria-label","ゲーム一覧に戻る");const title=node("h1",titles[game]);const more=node("details");more.className="yuto-more";const summary=node("summary","…");summary.setAttribute("aria-label","メニュー");menu=node("div");menu.className="yuto-menu";friendSlot=node("div");menu.append(friendSlot);more.append(summary,menu);header.append(back,title,more);old.before(header);old.classList.add("yuto-old-header");
 const action=(text,fn)=>{const b=node("button",text);b.type="button";b.onclick=()=>{more.open=false;fn();};menu.append(b);return b;};
 action("設定",()=>{if(game==="salary.html"){q('[data-tab="set"]')?.click();return;}if($("gpSettings")){$("gpSettings").click();return;}const e=$("board-settings")||$("setup")||$("mode-panel");if(e?.tagName==="DETAILS")openDetails(e);else location.href="./#settings";});
 const audio=node("details");audio.className="yuto-audio";audio.append(node("summary","音・振動"));for(const id of ["soundQuick","snd","sound","vibration","theme"]){const e=$(id);if(e?.tagName==="BUTTON")audio.append(e);}const boardAudio=q(".board-audio");if(boardAudio)audio.append(boardAudio);if(game==="salary.html"){const b=node("button","音・振動の設定");b.type="button";b.onclick=()=>{more.open=false;q('[data-tab="set"]')?.click();};audio.append(b);}if(audio.children.length>1)menu.append(audio);else action("音・振動",()=>location.href="./#settings");
 action("遊び方",()=>{if(game==="salary.html"){q('[data-tab="help"]')?.click();return;}if(root.GamePolish?.homeSelect?.("guide",false,true))return;const guide=$("guide")||$("rules")?.closest("details")||$("poker-ranks");if(guide){openDetails(guide);return;}alert("同じ数字をスワイプで合体させて、2048を目指します。");});
 const legacy=q(".frbtn");if(legacy)action("フレンド対戦・従来の招待",()=>legacy.click());if(game==="salary.html")action("フレンド対戦",()=>q('[data-tab="friends"]')?.click());
 const feedback=root.SiteConfig?.FEEDBACK_URL;if(feedback)menu.append(link("ご意見・不具合を送る",feedback,true));
 const oldNav=$("fc-nav");if(oldNav)attachFriendNav(oldNav);
 d.addEventListener("click",e=>{if(more.open&&!more.contains(e.target))more.open=false;});d.addEventListener("keydown",e=>{if(e.key==="Escape")more.open=false;});
 d.documentElement.classList.add("yuto-has-header");
}
root.YutoHeader={attachFriendNav};
if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})(window);
