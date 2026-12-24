(function(root){"use strict";
const $=id=>document.getElementById(id),RTC=root.YutoRTC,CODE=/^[A-F0-9]{20}$/,PREFIX="yuto68-netcheck-v1-",nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(10)),n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
let peer=null,conn=null,monitor=null,role="",code="",generation=0,started=0,channelStarted=0,openedAt=0,serverOpen=false,error="",tx=null,rx=false,ack=false,latency=null,timer=null,probeTimer=null,report={},retryTimer=null,attempts=0,previousAttempt=null,loaded;
function load(){
 if(root.Peer)return Promise.resolve();if(loaded)return loaded;
 loaded=new Promise((resolve,reject)=>{const urls=["https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js","https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"];function next(i){if(root.Peer)return resolve();if(i===urls.length)return reject(Error("library"));const s=document.createElement("script");let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(t);s.onload=s.onerror=null;if(root.Peer)resolve();else{s.remove();next(i+1);}};const t=setTimeout(finish,6500);s.src=urls[i];s.onload=s.onerror=finish;document.head.append(s);}next(0);});loaded.catch(()=>{loaded=null;});return loaded;
}
function clean(){generation++;clearInterval(timer);clearInterval(probeTimer);clearTimeout(retryTimer);timer=probeTimer=retryTimer=null;const c=conn,p=peer;conn=peer=monitor=null;try{c?.close();p?.destroy();}catch{}serverOpen=false;channelStarted=openedAt=0;tx=null;rx=ack=false;latency=null;error="";}
function send(m){try{if(conn?.open){conn.send(m);return true;}}catch{}return false;}
function ping(){if(!conn?.open||ack)return;if(!tx)tx={id:nonce(),time:performance.now()};send({type:"ping",id:tx.id});}
function scheduleRetry(g,delay){
 if(g!==generation||role!=="guest"||retryTimer||conn?.open||attempts>=8)return;
 retryTimer=setTimeout(()=>{retryTimer=null;if(g===generation&&!conn?.open)start(role,code,true);},delay);
}
function attach(c,g){
 if(g!==generation||conn&&conn!==c&&conn.open){try{c.close();}catch{}return;}clearTimeout(retryTimer);retryTimer=null;const previous=conn;conn=c;if(previous&&previous!==c)try{previous.close();}catch{}monitor=RTC.observe(c);channelStarted=Date.now();openedAt=0;tx=null;rx=ack=false;latency=null;error="";clearInterval(probeTimer);
 const valid=()=>generation===g&&conn===c,opened=()=>{if(!valid())return;clearTimeout(retryTimer);retryTimer=null;openedAt=Date.now();ping();probeTimer=setInterval(ping,700);};
 c.on("open",opened);c.on("data",m=>{
  if(!valid()||!m||typeof m!=="object"||!CODE.test(m.id)||!["ping","pong"].includes(m.type))return;
  if(m.type==="ping"){rx=true;send({type:"pong",id:m.id});}
  else if(tx?.id===m.id&&!ack){ack=true;latency=Math.round(performance.now()-tx.time);}
  if(rx&&ack)clearInterval(probeTimer);render();
 });c.on("close",()=>{if(valid()){clearInterval(probeTimer);error="channel-closed";render();}});c.on("error",()=>{if(valid()){error="channel-error";render();}});if(c.open)opened();render();
}
function render(){
 const stats=monitor?.snapshot()||{},elapsedMs=started?Date.now()-(channelStarted||started):0;
 report={role:role||"none",serverOpen,...stats,channelOpen:!!conn?.open,elapsedMs,channelOpenMs:openedAt?Date.now()-openedAt:0,error,attempt:role?attempts+1:0,previousAttempt,exchange:!!(rx&&ack&&conn?.open),rttMs:latency};
 report.diagnosis=RTC.classify(report);if(role==="guest"&&elapsedMs>=28000&&!report.channelOpen&&(["signaling-failed","no-offer","no-remote-candidates"].includes(report.diagnosis)||report.diagnosis==="direct-path-failed"&&attempts===0))scheduleRetry(generation,3000);$("state").textContent=!role?"開始していません。":error==="library"?"通信ライブラリを読み込めませんでした。":report.exchange?"成功：双方で送信・受信を確認しました。":RTC.explain(report);
 $("attempt-count").textContent=role?String(attempts+1)+"回目":"—";$("signaling").textContent=role?(serverOpen?"接続済み":"未接続"):"—";$("channel").textContent=role?(report.channelOpen?"接続済み":"未接続"):"—";$("exchange").textContent=role?(report.exchange?"成功":(rx||ack?"片方向を確認":"未確認")):"—";$("latency").textContent=latency==null?"—":latency+" ms";$("route").textContent=stats.selectedPair?([stats.selectedPair.local,stats.selectedPair.remote].includes("relay")?"TURN中継":"直接通信")+" / "+stats.selectedPair.protocol:"—";$("local").textContent=stats.peerConnection?String(stats.localCount):"—";$("remote").textContent=stats.peerConnection?String(stats.remoteCount):"—";
 $("report").textContent=JSON.stringify(report,null,2);$("retry").disabled=!role;$("stop").disabled=!role;document.documentElement.dataset.netResult=report.exchange?"passed":report.diagnosis;
}
async function start(nextRole,nextCode,retry=false){
 previousAttempt=retry?{diagnosis:report.diagnosis,localCount:report.localCount??null,remoteCount:report.remoteCount??null,iceErrorCodes:report.iceErrorCodes||[],error:report.error}:null;clean();role=nextRole;code=nextCode;started=Date.now();attempts=retry?attempts+1:0;const g=generation;
 $("invite").hidden=role!=="host";if(role==="host"){const u=new URL(location.href);u.search="";u.hash="join="+code;$("room-code").textContent=code;$("invite-url").value=u.href;}
 $("join-code").value=role==="guest"?code:"";render();timer=setInterval(async()=>{const mon=monitor;if(mon)await mon.refresh();if(g===generation)render();},650);
 try{await Promise.all([load(),RTC.prepare()]);}catch{if(g===generation){error="library";render();}return;}if(g!==generation)return;
 let p;try{p=role==="host"?new root.Peer(PREFIX+code,{debug:0,config:RTC.config()}):new root.Peer({debug:0,config:RTC.config()});}catch{error="peer-constructor";render();return;}peer=p;
 p.on("open",()=>{if(g!==generation)return;serverOpen=true;error="";render();if(role==="guest"){try{attach(p.connect(PREFIX+code,{reliable:true}),g);}catch{error="connect-error";render();}}});
 p.on("connection",c=>{if(g!==generation||role!=="host")try{c.close();}catch{}else attach(c,g);});
 p.on("disconnected",()=>{if(g===generation){serverOpen=false;render();}});
 p.on("error",e=>{if(g!==generation)return;error=["peer-unavailable","unavailable-id","network","server-error","socket-error","socket-closed","webrtc","browser-incompatible"].includes(e?.type)?e.type:"peer-error";render();if(error==="peer-unavailable")scheduleRetry(g,3500);});
}
function copy(value,id){const input=$(id);if(input){input.focus();input.select();}try{navigator.clipboard.writeText(value).then(()=>$("copy-status").textContent="コピーしました。",()=>{$("copy-status").textContent="コピーできない場合は表示された内容を選択してください。";});}catch{$("copy-status").textContent="表示された内容を選択してコピーしてください。";}}
$("host").onclick=()=>{const supplied=new URLSearchParams(location.search).get("qaHost");start("host",location.hostname==="127.0.0.1"&&CODE.test(supplied||"")?supplied:nonce());};$("join").onclick=()=>{const c=$("join-code").value.trim().toUpperCase();if(!CODE.test(c)){$("copy-status").textContent="20文字の診断コードを入力してください。";return;}start("guest",c);};$("retry").onclick=()=>start(role,code);$("stop").onclick=()=>{clean();role=code="";started=0;attempts=0;previousAttempt=null;$("invite").hidden=true;render();};$("copy-link").onclick=()=>copy($("invite-url").value,"invite-url");$("copy-report").onclick=()=>copy(JSON.stringify(report,null,2));root.addEventListener("pagehide",clean);
root.addEventListener("online",()=>{if(role==="guest"&&!conn?.open)start(role,code);});
$("preflight").onclick=async()=>{
 const btn=$("preflight"),box=$("preflight-result");btn.disabled=true;box.textContent="この端末の通信候補を確認中…";
 try{const r=await RTC.preflight(),labels={"external-candidates":"外部向けの候補を取得できました。ただし、相手との直接通信は別途確認が必要です。","host-only":"端末内の候補のみ取得できました。同じWi-Fiなら接続できる場合があります。","no-local-candidates":"接続候補を取得できませんでした。ブラウザや回線を変更して再診断してください。","probe-timeout":"候補取得が時間内に完了しませんでした。別回線もお試しください。","unsupported":"このブラウザではWebRTCを利用できません。","probe-failed":"通信の準備ができませんでした。ブラウザを確認してください。"};
 box.textContent=(labels[r.diagnosis]||"診断終了。")+" 候補："+r.localCount+"件（外部向け："+((r.localCandidates?.srflx||0)+(r.localCandidates?.prflx||0))+"件）。"+((r.iceErrorCodes||[]).includes(701)?" 一部のサーバーに到達できませんでした（701）。":"");
 $("preflight-report").textContent=JSON.stringify(r,null,2);$("preflight-details").hidden=false;
 }catch{box.textContent="診断を開始できませんでした。";}finally{btn.disabled=false;}
};
const hash=new URLSearchParams(location.hash.slice(1)).get("join");if(CODE.test(hash||"")){$("join-code").value=hash;$("copy-status").textContent="招待されています。「診断ルームに入る」を押してください。";}
render();
})(window);
