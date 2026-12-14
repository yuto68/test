'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'salary.html'), 'utf8');
const start = source.indexOf('function employeeName('), end = source.indexOf('function vTrain(){', start);
assert.ok(start > 0 && end > start);
const copy = value => JSON.parse(JSON.stringify(value));
function fixture() {
  const c = {id:'keep-id',name:'佐藤',rar:'UR',sp:'robot',lock:true,item:'pen',weaponLv:2,sub:'sub',st:{pow:70},cap:{pow:95}};
  const D = {money:100,roster:[c,{id:'sub',name:'山田'}],sel:c.id,team:[c.id],hist:[],items:{pen:1}};
  const saves = [], messages = [];
  const ctx = vm.createContext({D,allowed:true,byId:id=>D.roster.find(x=>x.id===id),careerReady:()=>ctx.allowed,
    hist:text=>D.hist.push(text),saveD:()=>saves.push(copy(D)),toast:text=>messages.push(text),sfx() {}});
  vm.runInContext(source.slice(start,end),ctx);
  return {ctx,D,c,saves,messages};
}
test('renaming a protected employee is free and preserves stable team, mentor, weapon and ability references', () => {
  const f=fixture(), original=copy(f.D), before=copy(f.c);
  assert.equal(f.ctx.renameEmployee(f.c,'  開発  太郎  '),true);
  assert.equal(f.c.name,'開発 太郎'); assert.equal(f.D.money,original.money);
  assert.deepEqual({...f.c,name:before.name},before);
  assert.deepEqual(f.D.team,original.team); assert.equal(f.D.sel,original.sel); assert.deepEqual(f.D.items,original.items);
  assert.equal(f.saves.length,1); assert.equal(f.saves[0].roster[0].name,'開発 太郎');
  assert.match(f.D.hist[0],/佐藤.*開発 太郎/);
});
test('empty, overlong and identical names do not write a save or consume a fee', () => {
  const f=fixture(),before=JSON.stringify(f.D);
  for(const name of ['', ' \n\t ', 'あ'.repeat(13), '佐藤']) assert.equal(f.ctx.renameEmployee(f.c,name),false);
  assert.equal(f.saves.length,0);assert.equal(JSON.stringify(f.D),before);
});
test('twelve Unicode characters and normalized accented letters are accepted without truncating a surrogate pair', () => {
  const f=fixture(),name='😀'.repeat(12);
  assert.equal(f.ctx.renameEmployee(f.c,name),true);assert.equal(Array.from(f.c.name).length,12);
  assert.equal(f.ctx.renameEmployee(f.c,'か\u3099'),true);assert.equal(f.c.name,'が');
  assert.equal(f.ctx.renameEmployee(f.c,'\u202E新人\u2069'),true);assert.equal(f.c.name,'新人');
});
test('a departed target, replacement with the same ID and business or battle guard block stale rename actions', () => {
  const f=fixture(),before=JSON.stringify(f.D);
  f.ctx.allowed=false;assert.equal(f.ctx.renameEmployee(f.c,'新名'),false);
  assert.equal(JSON.stringify(f.D),before);
  f.ctx.allowed=true;f.D.roster[0]={...f.c};
  assert.equal(f.ctx.renameEmployee(f.c,'古い対象'),false);assert.equal(f.saves.length,0);
  f.D.roster=[];assert.equal(f.ctx.renameEmployee(f.c,'退職済み'),false);assert.equal(f.saves.length,0);
});
