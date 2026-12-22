const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function before(s,x,y){const i=s.indexOf(x),j=s.indexOf(y);a.ok(i>=0&&j>=0&&i<j,x+' should precede '+y);}
test('existing primary launch actions are first, mode labels reflect the selection, and no duplicate controls are added',()=>{
 const maxi=read('maxi.html');before(maxi,'id="startBtn"','id="playOpts"');a.match(maxi,/study\?"早見表を開く":cfg\.opp==="local"\?"2人で対戦を開始":"CPU戦を開始（"\+LV\[cfg\.lv\]\.n\+"）"/);a.match(maxi,/\$\("startBtn"\)\.hidden=online/);
 for(const f of ['bappai','jirai']){const s=read(f+'.html');before(s,'id="start"','id="pPanel"');a.match(s,/人でゲーム開始/);a.match(s,/\$\("start"\)\.hidden=online&&!HOST\(\)/);}
 const dice=read('party-dice.html');before(dice,'id="start"','id="quick-guide"');before(dice,'id="start"','id="count"');a.match(read('shared/party-dice.js'),/\$\("start"\)\.textContent=\$\("count"\)\.value\+"人でゲーム開始"/);
 const poker=read('holdem.html');before(poker,'id="start-local"','id="mode-panel"');a.match(read('shared/holdem-ui.js'),/\$\("start-local"\)\.textContent=n\+"席で対戦開始"/);
 for(const [s,id] of [[maxi,'startBtn'],[dice,'start'],[poker,'start-local']])a.equal(s.split('id="'+id+'"').length-1,1);
});
test('board gets a compact turn row, 2048 places board before secondary actions, result actions precede long review without replacing handlers',()=>{
 const board=read('board.html');a.match(board,/<div class="yuto-turn-strip"><p id="status" role="status"><\/p><button id="undo-turn"/);
 const merge=read('2048.html');before(merge,'id="board"','id="restart"');before(merge,'id="continue"','id="restart"');
 const poker=read('holdem.html');before(poker,'id="next"','id="result"');before(poker,'id="rematch"','id="result"');
 for(const f of ['bappai','jirai']){const s=read(f+'.html'),end=s.slice(s.indexOf('function endHTML(){'),s.indexOf('function quit(){',s.indexOf('function endHTML(){')));before(end,'class="panel winner"','id="again"');before(end,'id="again"','<table class="rank"');a.match(s,/\$\("again"\)\.onclick=/);}
 const salary=read('salary.html'),fight=salary.slice(salary.indexOf('function vFight(){'),salary.indexOf('const TUT=',salary.indexOf('function vFight(){')));before(fight,'id="again"','${battleReviewHTML(bt,me)}');a.match(salary,/quick=step\.k==="battle"&&!teamBlockReason\(tc,1\)\?CPU\.findIndex\(\(_,i\)=>!D\.cleared\[i\]\):-1/);a.match(salary,/homeStep\(\)\.k!=="battle"\|\|D\.cleared\[quick\]\|\|teamBlockReason\(teamChars\(\),1\)/);
});
