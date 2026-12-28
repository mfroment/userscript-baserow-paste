// ==UserScript==
// @name         Sheets to Baserow – selects and links
// @namespace    local.sheets.baserow
// @version      1.3.0
// @description  Prepare typed clipboard data for Google Sheets and Excel pastes into a Baserow grid.
// @match        https://baserow.io/*
// @license      MIT
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==

(() => {
  'use strict';
  const key = 'baserow.clipboardData';
  const source = 'local.sheets.baserow';
  const normalize = text => text.replace(/\r\n?/g, '\n');
  const fail = message => { throw new Error(message); };

  // Parse spreadsheet TSV without changing the text used for Baserow's cache key.
  // One final record separator terminates the last row. Preserve trailing empty cells.
  function parseTSV(text) {
    const input = normalize(text);
    const rows = [];
    let cells = [], value = '', quoted = false, closed = false;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quoted) {
        if (ch !== '"') value += ch;
        else if (input[i + 1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === '\t' || ch === '\n') {
        cells.push(value);
        value = '';
        closed = false;
        if (ch === '\n') { rows.push(cells); cells = []; }
      } else if (closed) fail('Invalid text after closing quote in row ' + (rows.length + 1));
      else if (ch === '"' && !value) quoted = true;
      else value += ch;
    }
    if (quoted) fail('Unclosed quote in spreadsheet text.');
    if (!input.endsWith('\n')) rows.push([...cells, value]);
    return rows;
  }

  function htmlRows(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const tables = template.content.querySelectorAll('table');
    if (tables.length !== 1 || !tables[0].rows.length) fail('Expected one spreadsheet table.');
    return Array.from(tables[0].rows, tr => Array.from(tr.cells, cell => {
      if (cell.colSpan !== 1 || cell.rowSpan !== 1) fail('Merged cells are unsupported.');
      return cell;
    }));
  }

  function convert(cell, field, row, plain) {
    const rich = field.type === 'long_text' && field.long_text_enable_rich_text !== false;
    // Prefer Excel's text over indentation and layout whitespace in Office HTML.
    const useHTML = rich && cell?.querySelectorAll('a[href]').length && !plain.includes('](');
    if (cell && field.type.endsWith('_select') && cell.textContent.trim() !== plain.trim())
      fail('HTML and text disagree on a select value in row ' + row);
    if (useHTML) {
      for (const br of cell.querySelectorAll('br')) br.replaceWith('\n');
    }
    if (useHTML && normalize(cell.textContent).trim() !== plain.trim())
      fail('The linked text differs from the clipboard text in row ' + row);
    if (useHTML) {
      for (const a of cell.querySelectorAll('a[href]')) {
        const url = a.getAttribute('href');
        if (!/^https?:\/\//i.test(url) || /[\s<>\\]/.test(url)) fail('Unsupported link in row ' + row);
        const label = a.textContent.replace(/[\\[\]]/g, '\\$&');
        a.replaceWith('[' + label + '](' + url.replaceAll('(', '%28').replaceAll(')', '%29') + ')');
      }
    }
    const value = useHTML ? cell.textContent : plain;
    if (field.type === 'long_text') return { value, richText: rich };
    if (field.type === 'text' || field.type === 'number') return value;

    if (!['single_select', 'multiple_select'].includes(field.type))
      fail('Unsupported destination field ' + field.name + ' (' + field.type + ')');
    if (value && !value.trim()) fail('Whitespace-only select value in row ' + row);
    const options = field.select_options;
    if (!Array.isArray(options)) fail('Select options are unavailable.');
    const resolve = label => {
      if (!label.trim()) fail('Empty option in row ' + row);
      const matches = options.filter(o => o.value === label.trim());
      if (matches.length !== 1) fail('Row ' + row + ', ' + field.name +
        ' — unknown or ambiguous option “' + label + '”');
      const {id, value, color} = matches[0];
      return {id, value, color};
    };
    if (field.type === 'single_select') return value.trim() ? resolve(value) : null;
    if (!value) return [];
    if (value.includes(',') && options.some(o => o.value.includes(',')))
      fail('Cannot safely split comma-containing labels in ' + field.name);
    const result = value.split(',').map(resolve);
    if (new Set(result.map(o => o.id)).size !== result.length)
      fail('Repeated option in row ' + row + ', ' + field.name);
    return result;
  }

  // Restore the prior cache after a burst of pastes, unless it has changed.
  let pending;
  function publish(text, json, raw) {
    const previous = pending && pending.payload === raw ? pending.previous : raw;
    const payload = JSON.stringify({text, json, source, stamp: crypto.randomUUID()});
    localStorage.setItem(key, payload);
    pending = { payload, previous };
    setTimeout(() => {
      if (pending?.payload !== payload) return;
      pending = undefined;
      if (localStorage.getItem(key) !== payload) return;
      if (previous === null) localStorage.removeItem(key);
      else localStorage.setItem(key, previous);
    }, 1000);
  }

  window.addEventListener('paste', event => {
    // Baserow changes tables without reloading the page. Resolve everything on each paste.
    const tableId = location.pathname.match(/\/table\/(\d+)(?:\/|$)/)?.[1];
    if (!tableId) return;
    const target = event.target;
    if (event.defaultPrevented || target.isContentEditable || target.closest?.('input,textarea,[role="textbox"]')) return;
    const html = event.clipboardData?.getData('text/html') || '';
    const text = event.clipboardData?.getData('text/plain') || '';
    const sheets = /<google-sheets-html-origin\b/i.test(html);
    const excel = /urn:schemas-microsoft-com:office:excel|mso-number-format:|<meta[^>]+Microsoft Excel/i.test(html);
    // Browsers may omit the Office header or all HTML. Only infer a spreadsheet
    // from tabular text, and give native Baserow copies priority in that case.
    const fallback = !sheets && !excel;
    if (fallback && (!text.includes('\t') && !/[^\r\n][\r\n]+[^\r\n]/.test(text))) return;
    if (fallback && html.trim() && !/<table\b/i.test(html)) return;

    try {
      const raw = localStorage.getItem(key);
      let cache;
      try { cache = JSON.parse(raw); } catch { /* Ignore malformed cache entries. */ }
      const ours = cache?.source === source;
      if (fallback && !ours && Array.isArray(cache?.json) && typeof cache.text === 'string' &&
          normalize(cache.text) === normalize(text)) return;
      const store = document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$store;
      if (!store) fail('Cannot access the Baserow Vuex store.');
      const get = name => store.getters['page/view/grid/' + name];
      if (get('hasSelectedCell') === false) return;
      const view = store.state.view.selected;
      const fieldState = store.state.field;
      const loadedTable = fieldState.loaded?.tableId;
      if (String(view?.table_id) !== tableId || fieldState.loading ||
          (loadedTable != null && String(loadedTable) !== tableId))
        fail('The table is still changing. Wait for it to load and paste again.');
      if (view.type !== 'grid') return;
      const grid = store.state['page/view/grid'];
      const [start, end] = get('getMultiSelectFieldIndexSorted');
      if (get('hasSelectedCell') !== true || grid.multiSelectActive ||
          grid.selectionType !== 'area' || !Number.isInteger(start) || start < 0 || start !== end)
        fail('Click just the first destination cell before pasting.');

      if (!text) fail('No plain text found.');
      const markup = sheets || /<table\b/i.test(html) ? htmlRows(html) : null;
      const rows = parseTSV(text);
      if (markup && (markup.length !== rows.length ||
          markup.some((r, i) => r.length !== rows[i].length)))
        fail('Clipboard HTML and text have different dimensions.');
      if (rows.some(row => row.length !== rows[0].length)) fail('Inconsistent column count.');
      const fields = fieldState.items;
      const fieldAt = get('getFieldIdByIndex');
      const dest = Array.from(rows[0], (_, i) => {
        const id = fieldAt(start + i, fields);
        return fields.find(f => String(f.id) === String(id)) ||
          fail('Paste extends beyond the visible columns.');
      });
      if (!dest.some(f => ['single_select','multiple_select','long_text'].includes(f.type))) return;
      const json = rows.map((row, i) =>
        row.map((value, j) => convert(markup?.[i][j], dest[j], i + 1, value)));
      publish(text, json, raw === pending?.payload || !ours ? raw : null);
    } catch (error) {
      event.preventDefault();
      event.stopImmediatePropagation();
      alert('Sheets to Baserow — paste cancelled.\n' + error.message);
    }
  }, true);
})();
