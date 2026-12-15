const saleStorageKey = 'mana-sale-records';
const minimumSaleSample = 3;
const salesLookbackDays = 7;
const saleConditions = ['Near mint', 'Lightly played', 'Moderately played', 'Heavily played', 'Damaged'];
const printingIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const printingFinishes = ['normal', 'foil', 'etched'];
let salesEntries = [];
let salesCard = null;
let quoteAdvice = null;

try {
  const stored = JSON.parse(localStorage.getItem(saleStorageKey) || '[]');
  if (Array.isArray(stored)) salesEntries = stored.filter(validSale);
} catch {}

function localCalendarDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function validSale(sale) {
  if (!sale || typeof sale.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(sale.date)) return false;
  const time = Date.parse(sale.date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === sale.date &&
    typeof sale.key === 'string' && printingIdPattern.test(sale.key) &&
    typeof sale.id === 'string' && printingIdPattern.test(sale.id) &&
    printingFinishes.includes(sale.f) && saleConditions.includes(sale.condition) &&
    Number.isFinite(sale.price) && sale.price > 0 && sale.price <= Number.MAX_SAFE_INTEGER / 100;
}

function reviewRecentSales(entries, card, condition, today = localCalendarDay()) {
  const through = Date.parse(today);
  const from = through - (salesLookbackDays - 1) * day;
  const prices = entries.filter(entry =>
    same(entry, card) && entry.condition === condition && Date.parse(entry.date) >= from && Date.parse(entry.date) <= through
  ).map(entry => entry.price).sort((a, b) => a - b);
  const count = prices.length;
  const middle = Math.floor(count / 2);
  const median = count ? (count % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2) : null;
  return { count, median };
}

function adviceWithSales(trend, sample) {
  const enoughSales = sample.count >= minimumSaleSample;
  if (enoughSales && Math.abs(sample.median - trend.price) >= Math.max(1, trend.price * .15)) {
    return {
      type: 'watch',
      title: 'Watch',
      reason: 'The sales you recorded are typically ' + money(sample.median) + ' versus a ' +
        money(trend.price) + ' price estimate. Check the version and condition before deciding.',
    };
  }
  if (!enoughSales && trend.signal.type === 'sell') {
    return {
      type: 'watch',
      title: 'Check sales',
      reason: 'Prices have been falling or reversing. Record three recent sales for this version and condition before relying on a sell call.',
    };
  }
  if (!enoughSales && trend.sharpRise && trend.signal.type === 'keep') {
    return {
      type: 'watch',
      title: 'Check sales',
      reason: 'The estimated price rose quickly. Check what buyers actually paid before counting on that higher price.',
    };
  }
  return trend.signal;
}

function showSalesCard(card, finish) {
  salesCard = item(card, finish);
  quoteAdvice = null;
  const product = new URL($('#tcgLink').href);
  $('#tcgSales').hidden = !product.pathname.startsWith('/product/');
  $('#tcgSales').href = product.href;
  const search = new URL('https://www.ebay.com/sch/i.html');
  const finishTerm = finish === 'etched' ? 'etched foil' : finish === 'foil' ? 'foil' : '';
  const name = card.name.split(' // ')[0].replaceAll('"', '');
  search.search = new URLSearchParams({
    _nkw: ['"' + name + '"', card.collector_number, finishTerm].filter(Boolean).join(' '),
    _sacat: '183454',
    LH_Sold: '1',
    LH_Complete: '1',
    _sop: '13',
  });
  $('#ebaySold').href = search.href;
  $('#salesPanel').open = false;
  $('#soldForm').reset();
  $('#soldDate').max = $('#soldDate').value = localCalendarDay();
  put('#salesStatus', '');
  paintSales();
}

function applySalesToQuote(signal, price, prices) {
  if (!signal) {
    quoteAdvice = null;
    if (salesCard) paintSales();
    return;
  }
  const weekStart = prices.at(-8);
  const monthStart = prices.at(-31);
  const sharpRise = (price - weekStart >= 1 && price / weekStart - 1 >= .15) ||
    (price - monthStart >= 1 && price / monthStart - 1 >= .25);
  quoteAdvice = { signal, price, sharpRise };
  if (salesCard) paintSales();
}

function paintSales() {
  const condition = $('#salesCondition').value;
  const { count, median } = reviewRecentSales(salesEntries, salesCard, condition);
  const entries = salesEntries.filter(entry => same(entry, salesCard) && entry.condition === condition)
    .sort((a, b) => b.date.localeCompare(a.date));
  const recent = count ? count + ' sale' + (count === 1 ? '' : 's') + ' you recorded in the last 7 days' : 'No sales recorded in the last 7 days';
  put('#savedSales', recent + (count ? ' · Typical price ' + money(median) : ''));
  put('#salesJump', count ? count + ' recent ' + (count === 1 ? 'sale' : 'sales') + ' recorded ↗' : 'Check recent sales ↗');
  const basis = count >= minimumSaleSample ? 'Price history and the sales you recorded' : 'Price history only';
  put('#adviceBasis', quoteAdvice ? basis : '');
  $('#useSoldPrice').hidden = count < minimumSaleSample;
  $('#useSoldPrice').onclick = () => {
    $('#resale').hidden = $('#saleJump').hidden = false;
    $('#salePrice').value = median.toFixed(2);
    updateResale();
    openPanel('#resale');
  };
  if (quoteAdvice) {
    const verdict = adviceWithSales(quoteAdvice, { count, median });
    setVerdict(verdict.title, verdict.reason, verdict.type);
  }

  const list = $('#recordedSales');
  list.replaceChildren();
  for (const entry of entries) {
    const row = document.createElement('li');
    const summary = document.createElement('span');
    summary.textContent = money(entry.price) + ' · ' + shortDate(entry.date) + ', ' + entry.date.slice(0, 4);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove the ' + money(entry.price) + ' sale on ' + shortDate(entry.date));
    remove.onclick = () => {
      if (confirm('Remove this recorded sale?')) saveSalesEntries(salesEntries.filter(sale => sale.key !== entry.key));
    };
    row.append(summary, remove);
    list.append(row);
  }
}

function saveSalesEntries(entries) {
  try {
    localStorage.setItem(saleStorageKey, JSON.stringify(entries));
  } catch {
    put('#salesStatus', 'This browser couldn’t save the change.');
    return false;
  }
  salesEntries = entries;
  put('#salesStatus', '');
  paintSales();
  return true;
}

function attachSalesReview() {
  $('#salesJump').onclick = () => openPanel('#salesPanel');
  $('#salesCondition').onchange = () => {
    put('#salesStatus', '');
    paintSales();
  };
  $('#soldForm').onsubmit = event => {
    event.preventDefault();
    const sale = {
      key: crypto.randomUUID(), id: salesCard.id, f: salesCard.f,
      date: $('#soldDate').value, price: $('#soldPrice').valueAsNumber,
      condition: $('#salesCondition').value,
    };
    if (!validSale(sale) || sale.date > localCalendarDay()) {
      put('#salesStatus', 'Enter a sale price above zero and a date through today.');
      return;
    }
    if (saveSalesEntries([...salesEntries, sale])) {
      $('#soldPrice').value = '';
      put('#salesStatus', 'Sale added.');
    }
  };
}
