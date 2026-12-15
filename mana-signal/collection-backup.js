const backupFormat = 'mana-signal-backup';
const backupVersion = 1;

function backupContents() {
  return {
    format: backupFormat,
    version: backupVersion,
    savedAt: new Date().toISOString(),
    cards: lots,
    saved,
    sales: salesEntries,
    settings: { sellingFee: fees(), marketSort },
  };
}

function backupCard(card) {
  if (!card || typeof card.id !== 'string' || !printingIdPattern.test(card.id) ||
      typeof card.n !== 'string' || !card.n.trim() ||
      typeof card.s !== 'string' || !/^[a-z0-9]+$/i.test(card.s) ||
      typeof card.num !== 'string' || !card.num.trim() || !printingFinishes.includes(card.f)) {
    throw Error('A card is missing its name, set, card number or finish.');
  }
  return { id: card.id.toLowerCase(), n: card.n, s: card.s.toUpperCase(), num: card.num, f: card.f };
}

function backupHolding(card) {
  const result = backupCard(card);
  if (!Number.isSafeInteger(card.qty) || card.qty < 1 ||
      (card.cost != null && (!Number.isFinite(card.cost) || card.cost < 0)) ||
      (card.target != null && (!Number.isFinite(card.target) || card.target < 0)) ||
      (card.side != null && !['above', 'below'].includes(card.side))) {
    throw Error('A card has an invalid quantity, cost or price alert.');
  }
  const conditions = card.conditions;
  if (conditions != null && (!Array.isArray(conditions) || conditions.some(condition => typeof condition !== 'string'))) {
    throw Error('A card has an invalid condition.');
  }
  return { ...result, qty: card.qty, cost: card.cost ?? null, target: card.target ?? 0,
    side: card.side ?? 'above', ...(conditions ? { conditions: [...new Set(conditions)] } : {}) };
}

function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Error('This file isn’t a readable Mana Signal backup.');
  }
  if (data?.format !== backupFormat || data.version !== backupVersion ||
      !Array.isArray(data.cards) || !Array.isArray(data.saved) || !Array.isArray(data.sales)) {
    throw Error('Choose a backup downloaded from Mana Signal.');
  }
  const { sellingFee, marketSort: sort } = data.settings || {};
  if (!Number.isFinite(sellingFee) || sellingFee < 0 || sellingFee > 100 || !['usd', 'pct'].includes(sort)) {
    throw Error('This backup contains invalid settings.');
  }

  return {
    cards: data.cards.map(backupHolding),
    saved: data.saved.map(backupCard),
    sales: data.sales.map(sale => {
      if (!validSale(sale)) throw Error('This backup contains an invalid recorded sale.');
      const { key, id, f, condition, date, price } = sale;
      return { key: key.toLowerCase(), id: id.toLowerCase(), f, condition, date, price };
    }),
    settings: { sellingFee, marketSort: sort },
  };
}

function mergeBackupItems(current, incoming, key) {
  const seen = new Set(current.map(key));
  const added = [];
  for (const item of incoming) {
    const id = key(item);
    if (seen.has(id)) continue;
    seen.add(id);
    added.push(item);
  }
  return { entries: [...current, ...added], added: added.length };
}

// Validate and stage the full backup before changing the collection.
function restoreBackup(data) {
  const versionKey = card => card.id.toLowerCase() + '/' + card.f;
  const collection = mergeBackupItems(lots, data.cards, versionKey);
  const watchlist = mergeBackupItems(saved, data.saved, versionKey);
  const sales = mergeBackupItems(salesEntries, data.sales, sale => sale.key.toLowerCase());
  const feeKey = 'mana-fee';
  const sortKey = 'mana-market-sort';
  const fee = localStorage.getItem(feeKey) == null ? data.settings.sellingFee : fees();
  const sort = localStorage.getItem(sortKey) == null ? data.settings.marketSort : marketSort;
  const updates = [
    ['mana-lots', JSON.stringify(collection.entries)],
    ['mana-watch', JSON.stringify(watchlist.entries)],
    [saleStorageKey, JSON.stringify(sales.entries)],
    [feeKey, String(fee)],
    [sortKey, sort],
  ];
  const previous = updates.map(([key]) => [key, localStorage.getItem(key)]);
  let written = 0;
  try {
    for (const [key, value] of updates) {
      localStorage.setItem(key, value);
      written++;
    }
  } catch {
    for (const [key, value] of previous.slice(0, written).reverse()) {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    throw Error('This browser couldn’t save the backup. Your collection is still here.');
  }

  lots = collection.entries;
  saved = watchlist.entries;
  salesEntries = sales.entries;
  $('#fee').value = fee;
  marketSort = sort;
  draw();
  if (!$('#holdings').hidden) portfolio();
  else if (!$('#watch').hidden) drawWatch();
  else if (!$('article').hidden) {
    const card = cards[$('#edition').selectedIndex];
    if (card) show(current.f);
  }
  return { cards: collection.added, saved: watchlist.added, sales: sales.added };
}

function attachBackup() {
  $('#downloadBackup').onclick = () => {
    const blob = new Blob([JSON.stringify(backupContents(), null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mana-signal-' + localCalendarDay() + '.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    put('#backupStatus', 'Backup created. Keep the downloaded file somewhere you can find it again.');
  };

  const picker = $('#backupFile');
  const trigger = $('#restoreBackup');
  picker.onchange = () => {
    trigger.disabled = !picker.files.length;
    put('#backupStatus', '');
  };
  trigger.onclick = async () => {
    const file = picker.files[0];
    if (!file) return;
    trigger.disabled = picker.disabled = true;
    try {
      const restored = restoreBackup(parseBackup(await file.text()));
      put('#backupStatus', 'Added ' + restored.cards + ' card versions, ' +
        restored.saved + ' saved cards and ' + restored.sales + ' recorded sales. Existing entries were kept.');
      picker.value = '';
    } catch (error) {
      put('#backupStatus', error.message);
    } finally {
      picker.disabled = false;
      trigger.disabled = !picker.files.length;
    }
  };
}
