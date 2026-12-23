(function(root){"use strict";
const d=root.document,$=id=>d.getElementById(id),q=s=>d.querySelector(s);
const game=location.pathname.split("/").pop(),titles={"maxi.html":"マキシ殺し","bappai.html":"罰杯ナンバー","jirai.html":"地雷カウント","salary.html":"サラリーファイト","2048.html":"2048","holdem.html":"ポーカー","board.html":({reversi:"リバーシ",shogi:"5五将棋",four:"コネクトフォー",holdem:"ポーカー"})[new URLSearchParams(location.search).get("game")]||"リバーシ","party-dice.html":new URLSearchParams(location.search).get("game")==="sugoroku"?"飲み会すごろく":"チンチロ"};
const node=(tag,text)=>{const e=d.createElement(tag);if(text)e.textContent=text;return e};
function link(text,href,newTab=false){const a=node("a",text);a.href=href;if(newTab){a.target="_blank";a.rel="noopener noreferrer";}return a;}
let menu,header,friendSlot,menuButton;
const returnKey="yuto-portal-return-v1",returnFilters=["games","favorites","recent","continue","party","board","card","growth","solo"];
function prepareBack(back){
 // Only use this tab's last launcher selection, never change a shared game's URL.
 const params=new URLSearchParams(location.search),id=game==="board.html"?(params.get("game")||"reversi"):game==="party-dice.html"?(params.get("game")==="sugoroku"?"sugoroku":"chinchiro"):game==="2048.html"?"merge":game.replace(".html","");
 try{const state=JSON.parse(root.sessionStorage?.getItem(returnKey)||"null");
 if(!state||state.id!==id||!returnFilters.includes(state.filter)||!Number.isFinite(state.top)||state.top<0||!Number.isFinite(state.strip)||state.strip<0)return;
 back.href="./#"+state.filter;
 back.addEventListener("click",e=>{if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0)return;try{root.sessionStorage.setItem(returnKey,JSON.stringify({...state,pending:true}));}catch{}});
 }catch{}
}
function openDetails(el){if(!el)return;el.open=true;el.scrollIntoView?.({block:"start",behavior:"auto"});}
function visible(el){return !!el&&!el.closest("[hidden]");}
function showHelp(title,content,extra){const panel=node("dialog");panel.className="yuto-guide-dialog";panel.setAttribute("aria-label",title);const h=node("h2",title),body=node("div");if(extra)body.append(node("p",extra));if(content){const copy=content.cloneNode(true);copy.removeAttribute("id");copy.removeAttribute("hidden");if(copy.tagName==="DETAILS")copy.open=true;copy.querySelectorAll("[id]").forEach(e=>e.removeAttribute("id"));copy.querySelectorAll("button,input,select,textarea,script").forEach(e=>e.remove());body.append(copy);}const close=node("button","閉じる");close.type="button";close.onclick=()=>panel.close();panel.append(h,body,close);d.body.append(panel);if(typeof panel.showModal==="function"){panel.addEventListener("close",()=>{panel.remove();menuButton?.focus?.();},{once:true});panel.showModal();}else{alert(body.textContent);panel.remove();menuButton?.focus?.();}}
function showRules(){const pane=q('[data-gp-pane="guide"]');if(pane){const home=pane.closest("section");if(visible(home)&&root.GamePolish?.homeSelect?.("guide",false,true))return;showHelp("遊び方",pane);return;}const guide=$("guide")||$("rules")?.closest("details");if(guide&&visible(guide)){openDetails(guide);return;}if(game==="holdem.html"){showHelp("テキサスホールデムの遊び方",$("poker-ranks"),"手札2枚と共有カード5枚のうち最も強い5枚で勝負します。自分の番はチェック／コール／ベット・レイズ／フォールドから選択。チップの賭け額を確認し、全員の行動が終わると共有カードが順番に公開されます。");return;}if(game==="2048.html"){showHelp("2048の遊び方",null,"上下左右にスワイプして数字を動かし、同じ数字のタイルを合体させて2048を目指しましょう。");return;}if(guide)showHelp("遊び方",guide);}
function attachFriendNav(nav){if(!friendSlot||!nav)return;friendSlot.replaceChildren(nav);nav.classList.add("yuto-menu-friends");const buttons=nav.querySelectorAll("button");if(buttons[0])buttons[0].textContent="フレンド";const a=nav.querySelector("a");if(a)a.textContent="共通設定";}
function mount(){if(!titles[game]||$("yuto-header"))return;const old=q("main > header, .wrap > .head, .apphead, main header");if(!old)return;
 header=node("header");header.id="yuto-header";header.className="yuto-header";header.dataset.game=game.replace(".html","");const back=link("← 戻る","./");back.setAttribute("aria-label","ゲーム一覧に戻る");prepareBack(back);const title=node("h1",titles[game]);const more=node("details");more.className="yuto-more";const summary=node("summary","…");menuButton=summary;summary.setAttribute("aria-label","メニュー");menu=node("div");menu.className="yuto-menu";friendSlot=node("div");menu.append(friendSlot);const dismiss=node("div");dismiss.className="yuto-menu-dismiss";dismiss.setAttribute("aria-hidden","true");dismiss.onclick=e=>{e.stopPropagation();more.open=false;summary.focus?.({preventScroll:true});};more.append(summary,dismiss,menu);header.append(back,title,more);old.before(header);old.classList.add("yuto-old-header");
 const action=(text,fn)=>{const b=node("button",text);b.type="button";b.onclick=()=>{more.open=false;summary.focus?.();fn();};menu.append(b);return b;};
 let audio;
 action("設定",()=>{if(game==="salary.html"){q('[data-tab="set"]')?.click();return;}if(game==="2048.html"){more.open=true;audio.open=true;return;}const home=$("setup")||$("home");
 if(game==="party-dice.html"){if(visible(home)){openDetails($("dice-extra"));return;}showHelp("対戦設定",null,"進行中のゲームではルールを変更できません。変更する場合は「新しいゲーム」から設定してください。音・振動はメニューから調整できます。");return;}
 if(["bappai.html","jirai.html","maxi.html"].includes(game)){if(visible(home)){root.GamePolish?.homeSelect?.(game==="maxi.html"?"play":"rules",false,true);if(game==="maxi.html")openDetails($("maxi-advanced"));return;}if($("gpSettings"))$("gpSettings").click();else showHelp("対戦設定",null,"対戦中のルール変更はできません。");return;}
 const e=$("board-settings")||$("setup")||$("mode-panel");if(visible(e)&&e.tagName==="DETAILS")openDetails(e);else showHelp("対戦設定",null,"進行中は対戦設定を変更できません。");});
 audio=node("details");audio.className="yuto-audio";audio.append(node("summary","音・振動"));for(const id of ["soundQuick","snd","sound","vibration","theme"]){const e=$(id);if(e?.tagName==="BUTTON")audio.append(e);}const boardAudio=q(".board-audio");if(boardAudio)audio.append(boardAudio);
 if($("gpSettings")){const b=node("button","詳細な音・演出設定");b.type="button";b.onclick=()=>{more.open=false;$("gpSettings").click();};audio.append(b);}
 if(game==="salary.html"){const b=node("button","音・振動の設定");b.type="button";b.onclick=()=>{more.open=false;q('[data-tab="set"]')?.click();};audio.append(b);}if(audio.children.length>1)menu.append(audio);
 action("遊び方",()=>{if(game==="salary.html"){q('[data-tab="help"]')?.click();return;}showRules();});
 const legacy=q(".frbtn");if(legacy)action("フレンド対戦・従来の招待",()=>legacy.click());if(game==="salary.html")action("フレンド対戦",()=>q('[data-tab="friends"]')?.click());
 if(game!=="2048.html")menu.append(link("オンライン接続診断","net-check.html",true));
 const feedback=root.SiteConfig?.FEEDBACK_URL;if(feedback)menu.append(link("ご意見・不具合を送る",feedback,true));
 const oldNav=$("fc-nav");if(oldNav)attachFriendNav(oldNav);
 d.addEventListener("click",e=>{if(more.open&&!more.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();more.open=false;summary.focus?.({preventScroll:true});}},true);d.addEventListener("keydown",e=>{if(e.key==="Escape"&&more.open){more.open=false;summary.focus?.();}});
 d.documentElement.classList.add("yuto-has-header");
}
// Offer a rematch only on explicit game-end transitions, never on page reload.
function offerReplay(title,detail,replay,anchor){
 if(typeof replay!=="function"||d.querySelector("dialog[open]"))return false;
 const panel=node("dialog");if(typeof panel.showModal!=="function")return false;
 panel.className="yuto-guide-dialog yuto-replay-dialog";panel.setAttribute("aria-label","対戦終了");
 const again=node("button","もう一度遊ぶ"),review=node("button","結果を見る");again.type=review.type="button";
 panel.append(node("h2",title),node("p",detail),again,review);
 let restart=false;again.onclick=()=>{restart=true;panel.close();replay();};review.onclick=()=>panel.close();
 panel.addEventListener("close",()=>{panel.remove();if(!restart)anchor?.focus?.();},{once:true});d.body.append(panel);try{panel.showModal();return true;}catch{panel.remove();return false;}
}
root.YutoHeader={attachFriendNav,offerReplay};
if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
})(window);
