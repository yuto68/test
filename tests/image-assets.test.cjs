'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'salary.html'), 'utf8');

function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}

function fixture() {
  const probes = [];
  const ctx = vm.createContext({
    SF: {age: c => c.age0 ?? 30},
    esc: value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])),
    Image: class {constructor() {probes.push(this);}}, render() {}
  });
  vm.runInContext(section('const IMG=', 'const rarB=') + '\nglobalThis.IMG=IMG;', ctx);
  vm.runInContext(section('const IMGD=', 'const rankNo=') + '\nglobalThis.icoImg=icoImg;', ctx);
  vm.runInContext(section('const HIRE_RARITIES=', 'function hireEntryMemo('), ctx);
  return {ctx, probes};
}
const employee = (sp, seed = 0) => ({sp, seed, name: '画像テスト', age0: 30, gen: 'm', rar: 'UR'});
const imageTag = (markup, cls) => [...markup.matchAll(/<img\b[^>]*>/g)].map(m => m[0]).find(tag => tag.includes(`class="${cls}"`));
const errorHandler = tag => /onerror="([^"]*)"/.exec(tag)?.[1];

test('both robot and tsukumogami PNG variants map to actual files independently of the old human probe', () => {
  const {ctx, probes} = fixture();
  assert.equal(ctx.IMG.ok, false);
  assert.equal(probes[0].src, 'img/m20_1.jpg');
  for (const sp of ['robot', 'tsukumogami']) {
    for (const [seed, variant] of [[0, 1], [1, 2], [2, 1], [3, 2]]) {
      const c = employee(sp, seed), file = `img/${sp}_${variant}.png`;
      assert.equal(ctx.imgPath(c), file);
      assert.ok(fs.existsSync(path.join(ROOT, file)), file);
      const html = ctx.avatar(c, 80);
      assert.ok(html.includes(`src="${file}"`));
      assert.match(html, /<svg hidden /);
      assert.match(html, /style="width:80px;height:80px"/);
    }
  }
});

test('old human and known species JPG mappings remain available after the legacy probe succeeds', () => {
  const {ctx, probes} = fixture();
  probes[0].onload();
  assert.equal(ctx.IMG.ok, true);
  const human = employee('human', 3);
  assert.equal(ctx.imgPath(human), 'img/m30_4.jpg');
  assert.equal(ctx.imgPath({...human, gen: 'f', age0: 62, seed: 0}), 'img/f60_1.jpg');
  assert.match(ctx.avatar(human, 64), /src="img\/m30_4\.jpg"/);
  for (const sp of ['alien', 'fish', 'tanuki']) {
    for (const seed of [0, 1]) {
      const file = `img/${sp}_${seed + 1}.jpg`;
      assert.equal(ctx.imgPath(employee(sp, seed)), file);
      assert.ok(fs.existsSync(path.join(ROOT, file)), file);
      assert.ok(ctx.avatar(employee(sp, seed), 80).includes(`src="${file}"`));
    }
  }
});

test('unknown species never request a guessed asset and invalid seeds stay within the available variants', () => {
  const {ctx} = fixture(); ctx.IMG.ok = true;
  for (const sp of ['future-species', '__proto__', '../../missing']) {
    const c = {...employee(sp), name: '<未知の社員>'};
    assert.equal(ctx.imgPath(c), '');
    assert.match(ctx.avatar(c, 80), /^<svg /);
    assert.doesNotMatch(ctx.avatar(c, 80), /<img|src=/);
    assert.match(ctx.avatar(c, 80), /aria-label="&lt;未知の社員&gt;の顔"/);
  }
  for (const seed of [-1, undefined, NaN, Infinity, '3']) {
    assert.match(ctx.imgPath(employee('robot', seed)), /^img\/robot_[12]\.png$/);
    assert.match(ctx.imgPath(employee('tsukumogami', seed)), /^img\/tsukumogami_[12]\.png$/);
  }
});

test('a failed portrait hides only its image, reveals the SVG attribute and keeps fixed layout dimensions', () => {
  const {ctx} = fixture();
  for (const sp of ['robot', 'tsukumogami']) {
    const html = ctx.avatar({...employee(sp), name: '名前&顔'}, 72), img = imageTag(html, 'ava');
    assert.match(img, /width="72" height="72"/);
    assert.match(img, /alt="名前&amp;顔"/);
    const fallback = {attributes: new Set(['hidden']), removeAttribute(key) {this.attributes.delete(key);}};
    const node = {hidden: false, nextElementSibling: fallback};
    vm.runInNewContext(`(function(){${errorHandler(img)}}).call(node);`, {node});
    assert.equal(node.hidden, true);
    assert.equal(fallback.attributes.has('hidden'), false, 'SVG visibility changes by removing its real attribute');
    assert.match(html, /^<span class="avw" style="width:72px;height:72px">/);
  }
});

test('file and timer icons use PNGs with the existing emoji fallback and no change to other item mappings', () => {
  const {ctx} = fixture();
  for (const [id, emoji] of [['file', '📁'], ['timer', '⏲️'], ['pen', '🖊️']]) {
    const html = ctx.icoImg({id, e: emoji}, 'itemico');
    assert.ok(html.includes(`src="img/item_${id}.png"`));
    assert.ok(fs.existsSync(path.join(ROOT, `img/item_${id}.png`)));
    let replacement;
    const node = {replaceWith(value) {replacement = value;}};
    vm.runInNewContext(`(function(){${errorHandler(/<img\b[^>]*>/.exec(html)[0])}}).call(node);`, {node});
    assert.equal(replacement, emoji);
    assert.match(html, /^<span class="itemico" aria-hidden="true">/);
  }
  assert.doesNotMatch(ctx.icoImg({id: 'fist', e: '✊'}, 'wi'), /<img/);
  assert.doesNotMatch(ctx.icoImg({id: 'sig_robot', e: '🔋', exclusive: 'robot'}, 'wi'), /<img/);
});

test('new hire backgrounds cover the scene above a retained SVG, and an image failure removes only the overlay', () => {
  const {ctx} = fixture();
  for (const [sp, effect] of [['robot', 'hire-scanline'], ['tsukumogami', 'hire-paper-dance']]) {
    const html = ctx.hireSceneHTML(employee(sp), 'UR'), img = imageTag(html, 'hire-scene-bg');
    assert.ok(img.includes(`src="img/hire_bg_${sp}.jpg"`));
    assert.ok(fs.existsSync(path.join(ROOT, `img/hire_bg_${sp}.jpg`)));
    assert.match(img, /alt="" aria-hidden="true"/);
    assert.match(html, /<svg class="hire-scene-art" viewBox="0 0 400 208"/);
    assert.ok(html.includes(effect));
    assert.ok(html.indexOf('</svg>') < html.indexOf(img), 'The image is painted above the retained SVG');
    let removed = false;
    vm.runInNewContext(`(function(){${errorHandler(img)}}).call(node);`, {node: {remove() {removed = true;}}});
    assert.equal(removed, true);
    assert.doesNotMatch(/<svg class="hire-scene-art"[^>]*>/.exec(html)[0], /(?:^|\s)hidden(?:\s|=|>)/);
  }
  assert.match(source, /\.hire-scene-bg\{[^}]*position:absolute;[^}]*object-fit:cover;[^}]*object-position:50% 42%/);
  assert.match(source, /data-scene="tsukumogami"\] \.hire-scene-bg\{object-position:50% 38%/);
});

test('existing hire scenes keep their SVG art and do not attempt unavailable background images', () => {
  const {ctx} = fixture();
  for (const [sp, rarity, key, effect] of [
    ['human', 'N', 'office', 'F7FAFD'], ['human', 'SSR', 'board', 'FFF8E6'],
    ['alien', 'UR', 'alien', 'hire-ufo'], ['fish', 'UR', 'fish', 'hire-bubbles'],
    ['tanuki', 'UR', 'tanuki', 'hire-leaves'], ['future-species', 'UR', 'special', 'DFCEEA']
  ]) {
    const html = ctx.hireSceneHTML(employee(sp), rarity);
    assert.ok(html.includes(`data-scene="${key}"`));
    assert.ok(html.includes(effect));
    assert.equal(imageTag(html, 'hire-scene-bg'), undefined);
  }
});
