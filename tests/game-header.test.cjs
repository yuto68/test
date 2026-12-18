const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../shared/game-header'),'utf8');
function fixture(page,playing){
 const ids={},nodes=[];function el(tag='div'){const o={tagName:tag.toUpperCase(),textContent:'',children:[],dataset:{},classList:{add(){}},hidden:false,open:false,attrs:{},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},querySelectorAll(){return []},querySelector(){return null},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){if(k==='hidden')this.hidden=false},before(x){nodes.push(x)},closest(s){if(s==='[hidden]')return this.hidden?this:null;return this.parent||null},scrollIntoView(){this.scrolled=true},cloneNode(){return el(tag)},showModal(){this.shown=true},addEventListener(){},remove(){}};nodes.push(o);return o;}
 const old=el('header'),setup=el('section'),extra=el('details'),guide=el('details'),rules=el('ol'),body=el('body');setup.hidden=playing;ids.setup=setup;ids['dice-extra']=extra;ids.guide=guide;ids.rulesList=rules;
 if(page==='bappai.html')delete ids.guide;
 const pane=el(),homeCalls=[];pane.parent=setup;const document={body,documentElement:el(),readyState:'complete',createElement:el,getElementById:id=>ids[id],querySelector:s=>s==='main > header, .wrap > .head, .apphead, main header'?old:s==='[data-gp-pane="guide"]'&&page==='bappai.html'?pane:null,addEventListener(){}};
 const location={pathname:'/test/'+page,search:'',href:'https://yuto68.github.io/test/'+page},window={document,GamePolish:{homeSelect(...x){homeCalls.push(x);return true;}},SiteConfig:{FEEDBACK_URL:'https://forms.gle/SZiP3ha8RkWUWv8W6'}};
 if(page==='2048.html')ids.theme=el('button');
 vm.runInNewContext(src,{document,window,location,URLSearchParams,alert:()=>{}});
 return {click:t=>nodes.find(x=>x.tagName==='BUTTON'&&x.textContent===t).onclick(),nodes,location,extra,homeCalls};
}
test('dice setup settings open local details; active game opens a modal without navigation',()=>{let f=fixture('party-dice.html',false);f.click('設定');a.equal(f.extra.open,true);f=fixture('party-dice.html',true);f.click('設定');a.ok(f.nodes.some(x=>x.tagName==='DIALOG'&&x.shown));a.match(f.location.href,/party-dice.html$/);});
test('active Bappai guide opens a modal without changing the hidden home tab',()=>{const f=fixture('bappai.html',true);f.click('遊び方');a.ok(f.nodes.some(x=>x.tagName==='DIALOG'&&x.shown));a.equal(f.homeCalls.length,0);});
test('2048 settings stays on the current game',()=>{const f=fixture('2048.html',true);f.click('設定');a.match(f.location.href,/2048.html$/);a.ok(f.nodes.some(x=>x.tagName==='DETAILS'&&x.open));});
