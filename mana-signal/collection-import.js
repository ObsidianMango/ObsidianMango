function parseCsv(source) {
  const rows = [];
  let fields = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let rowLine = 1;
  const pushRow = () => {
    fields.push(field);
    if (fields.some(value => value.trim())) rows.push({ fields, line: rowLine });
    fields = [];
    field = '';
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (quoted || !field.trim()) {
        quoted = !quoted;
      } else {
        field += char;
      }
    } else if (!quoted && char === ',') {
      fields.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      if (quoted) field += '\n';
      else pushRow();
      line++;
      if (!quoted) rowLine = line;
    } else {
      field += char;
    }
  }
  if (quoted) throw Error('An open quote on line ' + rowLine + ' needs a closing quote.');
  pushRow();
  return rows;
}

function readImportRows(input, filename = '') {
  const source = input.replace(/^\uFEFF/, '');
  const firstLine = source.trimStart().split(/\r?\n/, 1)[0];
  const csv = /\.csv$/i.test(filename) || /^\s*\d+\s*,/.test(firstLine) ||
    /(?:^|,)\s*"?\s*(quantity|scryfall id|binder name|set code)\s*"?\s*,/i.test(firstLine);
  if (csv) {
    const rows = parseCsv(source);
    if (!rows.length) return [];
    const headers = rows[0].fields.map(name => name.trim().toLowerCase());
    const names = new Set(headers);
    const hasHeader = ['quantity', 'name', 'card name', 'collector number', 'scryfall id'].some(name => names.has(name));
    return (hasHeader ? rows.slice(1) : rows).map(({ fields, line }) => {
      const take = (...keys) => {
        const index = keys.map(key => headers.indexOf(key)).find(index => index >= 0);
        return index == null ? '' : (fields[index] || '').trim();
      };
      if (!hasHeader) {
        const [quantity, name, set, number, finish, cost] = fields.map(value => value.trim());
        return { line, quantity, name, set, number, finish, cost };
      }
      return {
        line,
        quantity: take('quantity', 'count'),
        name: take('name', 'card name'),
        id: take('scryfall id', 'scryfallid'),
        set: take('set code', 'set'),
        number: take('collector number', 'card number', 'number'),
        finish: take('foil', 'finish'),
        cost: take('purchase price', 'cost'),
        currency: take('purchase price currency', 'purchase currency', 'currency'),
        explicitCurrency: names.has('purchase price currency') || names.has('purchase currency') || names.has('currency'),
        condition: take('condition'),
        lang: take('language'),
      };
    });
  }

  const rows = [];
  let maybeboard = false;
  for (const [index, raw] of source.split(/\r?\n/).entries()) {
    let text = raw.trim();
    if (!text) continue;
    const section = text.replace(/^\/\/\s*|^\[|\]$|:$/g, '').trim().toLowerCase();
    if (['deck', 'main', 'mainboard', 'commander', 'commanders', 'companion', 'sideboard', 'maybeboard', 'maybe'].includes(section)) {
      maybeboard = ['maybeboard', 'maybe'].includes(section);
      continue;
    }
    if (maybeboard || text.startsWith('//') || text.startsWith('#')) continue;
    const cost = text.match(/\|\s*(\$?\d+(?:\.\d+)?)\s*\|\s*$/)?.[1];
    if (cost) text = text.replace(/\|[^|]*\|\s*$/, '').trim();
    const finish = text.match(/\*(F|E)\*/i)?.[1]?.toLowerCase();
    text = text.replace(/\*(?:F|E|CMDR|COMMANDER|COMPANION)\*/gi, '').trim();
    const base = text.match(/^(\d+)\s*x?\s+(.+)$/i) || text.match(/^(\d+)x(.+)$/i);
    const version = base?.[2].match(/^(.+?)\s+\(([0-9a-z]+)\)\s+(\S+)(?:\s+([a-z]{2,3}))?$/i);
    rows.push({
      line: index + 1,
      quantity: base?.[1],
      name: version?.[1] || base?.[2] || text,
      set: version?.[2],
      number: version?.[3],
      lang: version?.[4],
      finish,
      cost,
    });
  }
  return rows;
}

function importFinish(value) {
  const key = (value || 'normal').toLowerCase().replace(/[\s_-]/g, '');
  if (['normal', 'regular', 'nonfoil', 'false', 'no', '0'].includes(key)) return 'normal';
  if (['foil', 'f', 'true', 'yes', '1'].includes(key)) return 'foil';
  if (['etched', 'etchedfoil', 'e'].includes(key)) return 'etched';
  throw Error('Unrecognized finish');
}

function usdCost(row) {
  if (row.explicitCurrency && row.currency.toUpperCase() !== 'USD') return null;
  const text = (row.cost || '').replace(/^\$/, '').replace(',', '.').trim();
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

async function resolveImportRow(row, lookups) {
  const quantity = row.quantity === '' ? 1 : Number(row.quantity);
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw Error('Quantity must be a positive whole number');
  const finish = importFinish(row.finish);
  const exactId = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(row.id || '') ? row.id.toLowerCase() : '';
  const set = row.set?.toLowerCase();
  const number = row.number;
  if (exactId && row.name && set && number) {
    // A ManaBox export supplies matching Scryfall metadata, so large collections need no per-card API lookup.
    return { id: exactId, n: row.name, s: set.toUpperCase(), num: number, f: finish, qty: quantity };
  }
  let path;
  if (exactId) path = exactId;
  else if (set && number) {
    const lang = row.lang?.toLowerCase();
    path = encodeURIComponent(set) + '/' + encodeURIComponent(number);
    if (/^[a-z]{2,3}$/.test(lang || '')) path += '/' + encodeURIComponent(lang);
  } else {
    throw Error('Include the set and card number, or use a ManaBox collection CSV');
  }
  if (!lookups.has(path)) {
    await new Promise(resolve => setTimeout(resolve, 150));
    try {
      lookups.set(path, await get('https://api.scryfall.com/cards/' + path));
    } catch {
      throw Error('Couldn’t find this version. Check the set and card number');
    }
  }
  const card = lookups.get(path);
  const front = name => name?.normalize('NFKC').trim().toLowerCase().split(' // ')[0];
  if (row.name && ![front(card.name), front(card.printed_name)].includes(front(row.name))) {
    throw Error('The name and card number point to different cards');
  }
  if (!card.finishes.includes(finish === 'normal' ? 'nonfoil' : finish)) {
    throw Error('This version doesn’t come in that foil type');
  }
  return { ...item(card, finish), qty: quantity };
}

function attachImport() {
  const picker = $('#collectionFile');
  const deck = $('#deck');
  const trigger = $('#importBtn');
  const errors = $('#importErrors');
  let filename = '';
  deck.oninput = () => { filename = ''; };
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    trigger.disabled = true;
    try {
      deck.value = await file.text();
      filename = file.name;
      put('#status', file.name + ' is ready to import.');
      errors.hidden = true;
    } catch {
      put('#status', 'Unable to open that file. Choose it again or paste its contents.');
    } finally {
      trigger.disabled = false;
      picker.value = '';
    }
  };
  $('#clearImport').onclick = () => {
    deck.value = '';
    filename = '';
    put('#status', '');
    errors.hidden = true;
    deck.focus();
  };
  trigger.onclick = async () => {
    if (trigger.disabled) return;
    trigger.disabled = picker.disabled = deck.disabled = $('#clearImport').disabled = true;
    errors.hidden = true;
    put('#status', 'Reading your list…');
    try {
      const rows = readImportRows(deck.value, filename);
      if (!rows.length) {
        put('#status', 'Choose a CSV or deck text file, or paste a list.');
        return;
      }
      const lookups = new Map();
      const pending = new Map();
      const problems = [];
      for (const [index, row] of rows.entries()) {
        try {
          const position = await resolveImportRow(row, lookups);
          const key = position.id + '/' + position.f;
          const group = pending.get(key) || { ...position, qty: 0, totalCost: 0, costKnown: true, conditions: [] };
          const cost = usdCost(row);
          group.qty += position.qty;
          if (cost == null) group.costKnown = false;
          else group.totalCost += cost * position.qty;
          if (row.condition && !group.conditions.includes(row.condition)) group.conditions.push(row.condition);
          pending.set(key, group);
        } catch (error) {
          problems.push('Line ' + row.line + ' · ' + (row.name || row.id || 'Card') + ' · ' + error.message);
        }
        if ((index + 1) % 100 === 0) {
          put('#status', 'Read ' + (index + 1) + ' of ' + rows.length + ' rows…');
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      const existing = new Set(lots.map(lot => lot.id + '/' + lot.f));
      const added = [];
      let skipped = 0;
      for (const [key, { totalCost, costKnown, ...lot }] of pending) {
        if (existing.has(key)) {
          skipped++;
          continue;
        }
        added.push({ ...lot, cost: costKnown ? Math.round(totalCost / lot.qty * 10000) / 10000 : null, target: 0 });
      }
      lots.push(...added);
      if (added.length) persist();
      const copies = added.reduce((sum, lot) => sum + lot.qty, 0);
      put('#status', copies + (copies === 1 ? ' copy added' : ' copies added') + ' · ' + skipped + ' versions already in My cards' + (problems.length ? ' · ' + problems.length + ' rows to review' : ''));
      if (problems.length) {
        $('#importIssues').textContent = problems.slice(0, 60).join('\n') +
          (problems.length > 60 ? '\nShowing the first 60 rows that need review.' : '');
        errors.hidden = false;
      }
      if (added.length && portfolioOpen) portfolio();
    } catch (error) {
      put('#status', error.message);
    } finally {
      trigger.disabled = picker.disabled = deck.disabled = $('#clearImport').disabled = false;
    }
  };
}
