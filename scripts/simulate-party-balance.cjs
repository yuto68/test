const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const h=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=h.slice(h.indexOf('const ENG='),h.indexOf('if(typeof module'));
let seed=20261216;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const math=Object.create(Math);math.random=rng;
const c={Math:math};vm.createContext(c);vm.runInContext(source+'\nthis.engine=ENG;',c);
const E=c.engine,levels=['easy','mid','hard','master'],result=[];
for(const rule of ['std','even'])for(const lv of levels)for(const side of ['A','B']){
 const N=1500,initialA=['60','110','X','150',rule==='even'?'40':'80'].sort(),initialB=['80','120','K','150','90'].sort();let wins=0,kill=0,rounds=0;
 for(let i=0;i<N;i++){let a=initialA.slice(),b=initialB.slice(),w=0,l=0,win;
  while(a.length&&w<3&&l<3){const human=side==='A'?b:a,random=human[Math.floor(rng()*human.length)],pick=E.cpuCode(lv,side,a,b,w,l,'classic',random);assert.ok((side==='A'?a:b).includes(pick));const ca=side==='A'?pick:random,cb=side==='B'?pick:random,r=E.cmp(ca,cb);rounds++;a=E.rm(a,ca);b=E.rm(b,cb);if(r==='KA'||r==='KB'){win=r.slice(1);kill++;break;}if(r==='A')w++;if(r==='B')l++;}
  win=win||(w>l?'A':'B');if(win===side)wins++;
 }
 result.push({rule,level:lv,side,n:N,wins,rate:+(100*wins/N).toFixed(1),kill,meanTurns:+(rounds/N).toFixed(2)});
}
console.log(JSON.stringify({total:result.reduce((s,r)=>s+r.n,0),baseline:{std:E.V(['60','110','X','150','80'].sort(),['80','120','K','150','90'].sort(),0,0,'classic'),even:E.V(['60','110','X','150','40'].sort(),['80','120','K','150','90'].sort(),0,0,'classic')},rows:result},null,2));
