/* GitHub Actions matrix jobs use independent machines, real browser ICE and real PeerJS signaling.
   No mocks, game state, credentials, or personal identifiers. */
const {chromium}=require('playwright-core'),{createHash}=require('node:crypto'),assert=require('node:assert/strict'),fs=require('node:fs');
const role=process.env.QA_ROLE,run=process.env.GITHUB_RUN_ID,attempt=process.env.GITHUB_RUN_ATTEMPT;
assert.ok(['host','guest'].includes(role)&&run&&attempt);
const code=createHash('sha256').update('yuto-live-v1:'+run+':'+attempt).digest('hex').slice(0,20).toUpperCase();
(async()=>{
 const executablePath=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium'].find(x=>fs.existsSync(x));assert.ok(executablePath,'Chrome not installed on runner');
 const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:8173/net-check.html'+(role==='host'?'?qaHost='+code:'#join='+code),{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator(role==='host'?'#host':'#join').click();
  const expiry=Date.now()+160000;let last="",lastRetry=0;
  while(Date.now()<expiry){
   const raw=await page.locator('#report').textContent();const r=JSON.parse(raw);
   const summary=JSON.stringify({diagnosis:r.diagnosis,serverOpen:r.serverOpen,channelOpen:r.channelOpen,local:r.localCandidates,remote:r.remoteCandidates,ice:r.ice,exchange:r.exchange,selectedPair:r.selectedPair,error:r.error});
   if(summary!==last){console.log(role,summary);last=summary;}
   if(r.exchange){assert.equal(r.channelOpen,true);assert.ok(Number.isFinite(r.rttMs));console.log(role,'REAL_BIDIRECTIONAL_DATA_CHANNEL_PASS',r.rttMs,'ms');await page.waitForTimeout(5000);return;}
   if(role==='guest'&&r.diagnosis==='room-unavailable'&&Date.now()-lastRetry>18000){await page.locator('#retry').click();lastRetry=Date.now();}
   await page.waitForTimeout(1500);
  }
  throw Error('Real data channel not established: '+last);
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
