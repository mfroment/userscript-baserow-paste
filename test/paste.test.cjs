const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const script = readFileSync(require.resolve('../Sheets-to-Baserow.user.js'), 'utf8');
const sheets = '<google-sheets-html-origin><table></table></google-sheets-html-origin>';
const key = 'baserow.clipboardData';

// Small DOM doubles. Supply the rows a browser would parse from the HTML.
function cell(text, links = []) {
  return {
    rowSpan: 1, colSpan: 1, textContent: text,
    querySelectorAll(selector) {
      if (selector === 'br') return [];
      return links.map(([label, url]) => ({
        textContent: label, getAttribute: () => url,
        replaceWith: md => { this.textContent = this.textContent.replace(label, md); },
      }));
    },
  };
}

function fixture() {
  const option = (id, value) => ({id, value, color: 'blue'});
  const status = {id: 20, name: 'Status', type: 'single_select',
    select_options: [option(1, 'Ready'), option(2, 'Draft')]};
  const tags = {id: 30, name: 'Tags', type: 'multiple_select',
    select_options: [option(3, '東京'), option(4, '大阪')]};
  const notes = {id: 40, type: 'long_text', long_text_enable_rich_text: true};
  const grid = {selectionType: 'area', multiSelectActive: false};
  const state = {
    field: {items: [tags, notes, status, {id: 10, type: 'text'}, {id: 50, type: 'number'}],
      loaded: {tableId: 7}},
    view: {selected: {type: 'grid', table_id: 7}}, 'page/view/grid': grid,
  };
  const f = {status, tags, notes, state, grid, start: 1, ids: [10,20,30,40,50],
    rows: [], timers: [], cache: null, location: {pathname: '/database/2/table/7/8'}};
  const prefix = 'page/view/grid/';
  const store = {state, getters: {
    [prefix + 'hasSelectedCell']: true,
    get [prefix + 'getMultiSelectFieldIndexSorted']() { return [f.start, f.start]; },
    [prefix + 'getFieldIdByIndex']: i => f.ids[i] ?? -1,
  }};
  let listener;
  vm.runInNewContext(script, {
    location: f.location, crypto: {randomUUID},
    window: {addEventListener(name, fn, capture) {
      assert.equal(name, 'paste'); assert.equal(capture, true); listener = fn;
    }},
    alert: message => { f.error = message; },
    setTimeout: fn => f.timers.push(fn),
    localStorage: {
      getItem(k) { assert.equal(k, key); return f.cache; },
      setItem(k, v) { assert.equal(k, key); if (f.full) throw Error('quota'); f.cache = v; },
      removeItem(k) { assert.equal(k, key); f.cache = null; },
    },
    document: {
      querySelector: () => ({__vue_app__: {config: {globalProperties: {$store: store}}}}),
      createElement: () => ({content: {querySelectorAll: () => [
        {rows: f.rows.map(cells => ({cells}))},
      ]}}),
    },
  });
  f.paste = (text, html = '', target = {}) => {
    f.error = null;
    let prevented = false, stopped = false;
    listener({target, clipboardData: {getData: k => k === 'text/html' ? html : text},
      preventDefault() { prevented = true; }, stopImmediatePropagation() { stopped = true; }});
    assert.equal(prevented, Boolean(f.error));
    assert.equal(stopped, prevented);
    return JSON.parse(f.cache)?.json;
  };
  return f;
}

test('Excel TSV keeps CRLF cache text, Japanese, empty cells and quoted newlines', () => {
  const f = fixture();
  const text = 'Ready\t東京, 大阪\t"one\r\ntwo\t""3"""\t5\r\nDraft\t\t\t4\r\n';
  const rows = f.paste(text);
  assert.equal(JSON.parse(f.cache).text, text);
  assert.deepEqual(rows[0], [f.status.select_options[0], f.tags.select_options,
    {value: 'one\ntwo\t"3"', richText: true}, '5']);
  assert.deepEqual(rows[1][1], []);
  assert.equal(rows.length, 2);
});

test('Sheets links and literal Markdown produce the same rich value', () => {
  const f = fixture();
  f.start = 3;
  f.rows = [[cell('a / b', [['a','https://example.org/a'],['b','https://example.org/b?t=1&v=2']])]];
  const expected = '[a](https://example.org/a) / [b](https://example.org/b?t=1&v=2)';
  assert.equal(f.paste('a / b', sheets)[0][0].value, expected);
  f.rows = [[cell(expected)]];
  assert.equal(f.paste(expected, sheets)[0][0].value, expected);
});

test('repeated TSV resolves fresh option IDs after table switch and column reorder', () => {
  const f = fixture();
  const text = 'Ready\t東京';
  assert.equal(f.paste(text)[0][0].id, 1);
  f.location.pathname = '/database/2/table/9';
  f.state.view.selected.table_id = 9;
  f.state.field.loaded.tableId = 9;
  f.status.select_options[0].id = 99;
  f.ids = [40,10,20,30];
  f.start = 2;
  assert.equal(f.paste(text)[0][0].id, 99);
});

test('native copies, editors and ordinary single-cell text pass through', () => {
  const f = fixture();
  f.cache = JSON.stringify({text:'Ready\t東京',json:[['native']]});
  const before = f.cache;
  f.paste('Ready\t東京');
  f.paste('Draft\t大阪', '', {isContentEditable:true});
  f.paste('Ready');
  assert.equal(f.cache, before);
  assert.equal(f.timers.length, 0);
});

test('cleanup restores the prior cache after rapid pastes and respects a newer copy', () => {
  const f = fixture();
  const old = f.cache = '{"text":"prior"}';
  f.paste('Ready\t東京'); f.paste('Draft\t大阪');
  f.timers.shift()();
  assert.equal(JSON.parse(f.cache).text, 'Draft\t大阪');
  f.timers.shift()();
  assert.equal(f.cache, old);
  f.paste('Draft\t大阪');
  f.cache = '{"text":"new"}';
  f.timers.shift()();
  assert.equal(f.cache, '{"text":"new"}');
});

test('empty select cells explicitly clear values', () => {
  assert.deepEqual(fixture().paste('\t'), [[null, []]]);
});

for (const [description, setup, text, html, reason] of [
  ['unknown in last row', null, 'Ready\t東京\nOther\t大阪', '', /unknown/],
  ['ambiguous label', f => f.status.select_options.push({id:9,value:'Ready'}), 'Ready\t東京', '', /ambiguous/],
  ['duplicate tag', null, 'Ready\t東京,東京', '', /Repeated/],
  ['whitespace', null, '  \t大阪', '', /Whitespace/],
  ['stale table', f => f.state.field.loaded.tableId = 9, 'Ready\t大阪', '', /changing/],
  ['multi-selection', f => f.grid.multiSelectActive = true, 'Ready\t大阪', '', /first destination/],
  ['short row', null, 'Ready\t東京\nDraft', '', /column count/],
  ['bad quote', null, 'Ready\t"東京', '', /Unclosed/],
  ['wrong dimensions', f => f.rows = [[cell('Ready')]], 'Ready\t東京', sheets, /dimensions/],
  ['conflicting labels', f => f.rows = [[cell('Draft')]], 'Ready', sheets, /disagree/],
  ['merged cell', f => f.rows = [[{...cell('Ready'),colSpan:2}]], 'Ready', sheets, /Merged/],
  ['unsupported mixed field', f => f.tags.type = 'link_row', 'Ready\t東京', '', /Unsupported/],
  ['quota failure', f => f.full = true, 'Ready\t東京', '', /quota/],
  ['overflow', f => f.start = 4, '1\t2', '', /visible columns/],
  ['non-web link', f => { f.start = 3; f.rows = [[cell('a', [['a','file:///example']])]]; },
    'a', sheets, /Unsupported link/],
]) {
  test('cancel before writing — ' + description, () => {
    const f = fixture();
    setup?.(f);
    f.paste(text, html);
    assert.match(f.error, reason);
    assert.equal(f.cache, null);
  });
}
