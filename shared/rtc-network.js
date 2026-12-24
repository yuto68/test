/* Shared WebRTC options and privacy-preserving diagnostics.
   No game data, saved identity, IP address or credential is included in reports. */
(function(root){"use strict";
const STUN=["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478","stun:stun1.l.google.com:19302"];
const TYPES=["host","srflx","prflx","relay"],empty=()=>({host:0,srflx:0,prflx:0,relay:0});
const fresh=()=>STUN.map(urls=>({urls}));let relays=[],until=0,inflight=null,status="not-configured";
function validRelay(s){
 if(!s||typeof s.username!=="string"||!s.username||s.username.length>1024||typeof s.credential!=="string"||!s.credential||s.credential.length>4096)return null;
 const urls=(Array.isArray(s.urls)?s.urls:[s.urls]).filter(x=>typeof x==="string"&&x.length<=512&&/^turns?:[^\s/?#]+(?:\?transport=(?:udp|tcp))?$/i.test(x)).slice(0,8);
 return urls.length?{urls,username:s.username,credential:s.credential}:null;
}
function config(){return {iceServers:[...fresh(),...(Date.now()<until?relays.map(s=>({...s,urls:s.urls.slice()})):[])]};}
function prepare(){
 const endpoint=root.SiteConfig?.RTC_ICE_ENDPOINT;if(!endpoint){status="not-configured";return Promise.resolve();}
 if(Date.now()<until)return Promise.resolve();if(inflight)return inflight;
 let url;try{url=new URL(endpoint,root.location?.href);if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash)throw Error();}catch{status="invalid-endpoint";return Promise.resolve();}
 status="loading";inflight=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
  try{
   const res=await root.fetch(url.href,{signal:controller.signal,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
   if(!res.ok)throw Error();const data=await res.json();const ttl=data.ttlSeconds;
   if(!Array.isArray(data.iceServers)||!Number.isFinite(ttl)||ttl<60)throw Error();
   const next=data.iceServers.slice(0,8).map(validRelay).filter(Boolean);if(!next.length)throw Error();
   relays=next;until=Date.now()+Math.min(ttl-30,3600)*1000;status="ready";
  }catch{relays=[];until=Date.now()+15000;status="unavailable";}finally{clearTimeout(timer);inflight=null;}
 })();return inflight;
}
function sdpCounts(description){
 const counts=empty(),s=typeof description?.sdp==="string"?description.sdp:"";
 // Only count candidate types. Do not emit addresses, SDP, foundations or ports.
 for(const line of s.split(/\r?\n/)){if(!line.startsWith("a=candidate:"))continue;const type=line.match(/\s+typ\s+(host|srflx|prflx|relay)(?:\s|$)/)?.[1];if(type)counts[type]++;}
 return counts;
}
function sum(c){return TYPES.reduce((n,t)=>n+c[t],0);}
function merge(a,b){return Object.fromEntries(TYPES.map(t=>[t,Math.max(a[t]||0,b[t]||0)]));}
function observe(connection){
 let pc=null,events=empty(),errors=new Set(),statsLocal=empty(),statsRemote=empty(),pair=null,statsAvailable=false;
 function bind(){const next=connection?.peerConnection;if(next===pc||!next)return;pc=next;events=empty();errors=new Set();statsLocal=empty();statsRemote=empty();pair=null;statsAvailable=false;
 if(pc?.addEventListener){const bound=pc;
  pc.addEventListener("icecandidate",e=>{if(pc!==bound)return;const type=e.candidate?.type||e.candidate?.candidate?.match(/\s+typ\s+(host|srflx|prflx|relay)(?:\s|$)/)?.[1];if(TYPES.includes(type))events[type]++;});
  pc.addEventListener("icecandidateerror",e=>{if(pc!==bound)return;if(Number.isInteger(e.errorCode)&&e.errorCode>=300&&e.errorCode<=799)errors.add(e.errorCode);});
 }}
 bind();
 function snapshot(){
  bind();const local=merge(merge(events,sdpCounts(pc?.localDescription)),statsLocal),remote=merge(sdpCounts(pc?.remoteDescription),statsRemote);
  return {channelOpen:!!connection?.open,peerConnection:!!pc,ice:pc?.iceConnectionState||"none",gathering:pc?.iceGatheringState||"none",connection:pc?.connectionState||"none",localCandidates:local,remoteCandidates:remote,localCount:sum(local),remoteCount:sum(remote),statsAvailable,selectedPair:pair,iceErrorCodes:[...errors].sort((a,b)=>a-b),relayConfig:status};
 }
 async function refresh(){
  bind();const bound=pc;if(bound?.getStats)try{
   const report=await bound.getStats();if(bound!==pc)return snapshot();const l=empty(),r=empty();let selected=null,succeeded=null;
   report.forEach(x=>{if(x.type==="local-candidate"&&TYPES.includes(x.candidateType))l[x.candidateType]++;if(x.type==="remote-candidate"&&TYPES.includes(x.candidateType))r[x.candidateType]++;if(x.type==="transport"&&x.selectedCandidatePairId)selected=report.get(x.selectedCandidatePairId);if(x.type==="candidate-pair"&&x.state==="succeeded"&&x.nominated)succeeded=x;});
   statsLocal=l;statsRemote=r;statsAvailable=true;const p=selected||succeeded;
   pair=null;if(p){const a=report.get(p.localCandidateId),b=report.get(p.remoteCandidateId);pair={local:TYPES.includes(a?.candidateType)?a.candidateType:"unknown",remote:TYPES.includes(b?.candidateType)?b.candidateType:"unknown",protocol:["udp","tcp"].includes(a?.protocol)?a.protocol:"unknown",rttMs:Number.isFinite(p.currentRoundTripTime)?Math.round(1000*p.currentRoundTripTime):null};}
  }catch{}
  return snapshot();
 }
 return {snapshot,refresh};
}
function classify({serverOpen=false,channelOpen=false,peerConnection=false,gathering="none",ice="none",connection="none",exchange,channelOpenMs=0,localCount=0,remoteCount=0,localCandidates={},remoteCandidates={},elapsedMs=0,role="guest",error=""}={}){
 if(channelOpen)return exchange===false&&channelOpenMs>=12000?"no-exchange":"connected";
 if(error==="peer-unavailable")return "room-unavailable";
 if(!serverOpen)return elapsedMs>12000?"signaling-failed":"signaling";
 if(!peerConnection)return role==="host"?"waiting-for-guest":elapsedMs>12000?"no-offer":"negotiating";
 if((gathering==="complete"||ice==="failed"||connection==="failed")&&!localCount)return "no-local-candidates";
 if(ice==="failed"||connection==="failed"||elapsedMs>=25000&&gathering==="complete"){
  if(!remoteCount)return "no-remote-candidates";
  if(!localCandidates.relay&&!remoteCandidates.relay)return "direct-path-failed";
  return "relay-or-path-failed";
 }
 return "negotiating";
}
// Shared, actionable explanations. A 701 by itself does not prove the Wi-Fi is blocked.
function explain(r={}){
 const code=r.diagnosis||classify(r),base={
  connected:"端末間の通信は開いています。", "no-exchange":"通信は開きましたが相手の応答を確認できません。両端末で画面を開いたまま再接続してください。",
  "room-unavailable":"部屋が見つかりません。コードとホストの画面を確認して再接続してください。",
  "signaling-failed":"通信サーバーに接続できません。インターネット接続とブラウザを確認してください。",
  signaling:"通信サーバーに接続中…", "waiting-for-guest":"通信サーバー接続済み。相手の参加を待っています。",
  "no-offer":"相手との接続準備が進んでいません。両端末の画面を開いたまま再接続してください。",
  "no-local-candidates":"自端末の接続候補を取得できません。ブラウザや回線を変更して再接続してください。",
  "no-remote-candidates":"相手の接続候補が届いていません。相手側も通信状況を確認してください。",
  "direct-path-failed":"双方の接続候補はありますが直接通信できません。別回線（Wi-Fi／モバイル通信）か同じWi-Fiで再接続してください。",
  "relay-or-path-failed":"通信経路が確立できません。回線を変えて再接続してください。",
  negotiating:"端末間の接続経路を探しています…"
 }[code]||"接続状況を確認中…";
 const warning=(r.iceErrorCodes||[]).includes(701)?" 一部の経路確認サーバーに到達できませんでした（701）。他の候補を使用できる場合があります。":"";
 const last=r.previousAttempt?.diagnosis,prior=code!=="connected"&&["direct-path-failed","no-local-candidates","no-remote-candidates"].includes(last)&&last!==code?" 前回："+({"direct-path-failed":"直接通信に失敗","no-local-candidates":"自端末の候補なし","no-remote-candidates":"相手の候補なし"}[last])+"。":"";
 return base+warning+prior;
}
function failureHint(r={}){
 const label=classify(r);
 return ["no-local-candidates","no-remote-candidates","direct-path-failed","relay-or-path-failed","no-exchange"].includes(label)?explain({...r,diagnosis:label}):"";
}
// Track the latest ICE attempt, preserving the most recent failure through automatic retries.
function track(){
 let current=null,monitor=null,started=0,last=null;
 function watch(c){current=c;monitor=observe(c);started=Date.now();}
 function report(base={}){const stats=monitor?.snapshot()||{},r={...stats,...base,elapsedMs:started?Date.now()-started:0};if(!current)r.peerConnection=false;return {...r,diagnosis:classify(r),previousAttempt:last};}
 function failed(base={}){const r=report(base);last={diagnosis:r.diagnosis,localCount:r.localCount??0,remoteCount:r.remoteCount??0,iceErrorCodes:r.iceErrorCodes||[],connection:r.connection||"none"};current=monitor=null;return r;}
 function clear(){current=monitor=null;started=0;last=null;}
 return {watch,report,failed,clear,get current(){return current;}};
}
// A one-device test only gathers local STUN candidates. It does not prove that a real opponent is reachable.
async function preflight({timeoutMs=8500}={}){
 if(typeof root.RTCPeerConnection!=="function")return {diagnosis:"unsupported",localCount:0,localCandidates:empty(),iceErrorCodes:[]};
 let pc,timer,finish,monitor,closed=false;
 try{
  pc=new root.RTCPeerConnection({iceServers:fresh()});monitor=observe({peerConnection:pc});
  const done=new Promise(resolve=>finish=resolve);
  const check=()=>{if(!closed&&pc.iceGatheringState==="complete")finish("complete");};
  pc.addEventListener("icegatheringstatechange",check);
  timer=setTimeout(()=>finish("timeout"),Math.max(1000,Math.min(15000,timeoutMs)));
  // Bound the entire offer/gathering/inspection procedure; no microphone or camera.
  (async()=>{try{pc.createDataChannel("yuto-diagnostic");const offer=await pc.createOffer();if(closed)return;await pc.setLocalDescription(offer);check();}catch{if(!closed)finish("error");}})();
  const result=await done;const r=monitor.snapshot();
  const diagnosis=result==="error"?"probe-failed":result==="timeout"?"probe-timeout":!r.localCount?"no-local-candidates":r.localCandidates.srflx||r.localCandidates.prflx?"external-candidates":"host-only";
  return {diagnosis,gathering:r.gathering,localCount:r.localCount,localCandidates:r.localCandidates,iceErrorCodes:r.iceErrorCodes};
 }catch{return {diagnosis:"probe-failed",localCount:0,localCandidates:empty(),iceErrorCodes:[]};}
 finally{closed=true;clearTimeout(timer);try{pc?.close();}catch{}}
}
const api={config,prepare,observe,sdpCounts,classify,explain,failureHint,track,preflight,get relayStatus(){return status}};
if(typeof module==="object"&&module.exports)module.exports=api;else root.YutoRTC=api;
})(typeof window!=="undefined"?window:globalThis);
