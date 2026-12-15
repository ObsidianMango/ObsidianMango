const tradingCache = new Map();
let comparisonRequest = 0;

function clearPrintingContext() {
  comparisonRequest++;
  $('#printingContext').hidden = true;
  $('#printingContext').open = false;
  $('#cashReference').hidden = true;
  put('#printingRows', '');
  put('#printingNote', '');
  put('#editionPulse', '');
  put('#cashPulse', '');
}

async function snapshotsFor(oracle) {
  const prefix = oracle.slice(0, 2);
  if (!tradingCache.has(prefix)) {
    tradingCache.set(prefix, get(feed + 'trade-' + prefix + '.json').catch(error => {
      tradingCache.delete(prefix);
      throw error;
    }));
  }
  return tradingCache.get(prefix);
}

function printLabel(row) {
  return row.set.toUpperCase() + ' #' + row.number;
}

function printingMove(row, field) {
  return row.price > 0 && row[field] > 0 ? 100 * (row.price / row[field] - 1) : null;
}

function movementSummary(rows, field) {
  const eligible = rows.filter(row => printingMove(row, field) != null);
  const rising = eligible.filter(row => row.price - row[field] >= .25 && printingMove(row, field) >= 5).length;
  const falling = eligible.filter(row => row[field] - row.price >= .25 && printingMove(row, field) <= -5).length;
  return { eligible, rising, falling };
}

async function overlayPrinting(row, finish, title) {
  const token = seq;
  const request = ++comparisonRequest;
  if (!chartQuotes.length) return;
  put('#printingNote', 'Getting price history…');
  try {
    const history = (await historyFor(row.id))[row.id]?.[finish];
    if (token !== seq || request !== comparisonRequest) return;
    if (!history?.length) throw Error('Missing price history');
    peerQuotes = normalizeQuotes(history);
    peerLabel = title;
    chartStudy = 'Compare';
    drawPriceChart();
    put('#printingNote', 'Added to the chart · ' + title);
    $('#plotbox').scrollIntoView({ block: 'start' });
  } catch {
    if (token === seq && request === comparisonRequest) {
      put('#printingNote', 'Price history for ' + title + ' is unavailable.');
    }
  }
}

function paintPrintings(rows, selected, finish, snapshotDate, days) {
  const field = days === 7 ? 'week' : 'month';
  const peers = rows.filter(row => row.id !== selected);
  const { eligible, rising, falling } = movementSummary(peers, field);
  const finishLabel = { normal: 'regular', foil: 'foil', etched: 'etched' }[finish];
  put('#printingRanges', '');
  for (const option of [7, 30]) {
    button('#printingRanges', dayLabel(option), () =>
      paintPrintings(rows, selected, finish, snapshotDate, option), days === option);
  }
  const compareCount = eligible.length;
  const summary = compareCount
    ? rising + ' rising · ' + falling + ' falling · ' + (compareCount - rising - falling) + ' little change'
    : 'No other versions have prices on both dates';
  const snapshot = 'Updated ' + shortDate(snapshotDate) + ' · ' + finishLabel + ' · ' + compareCount + ' other versions with prices';
  put('#printingStats', summary);
  put('#printingDate', snapshot);
  put('#editionPulse', compareCount && !isStale(snapshotDate) ?
    'Other versions in ' + dayLabel(days) + ' · ' + rising + ' up, ' + falling + ' down' : '');
  $('#printingRows').replaceChildren();
  const sorted = rows.filter(row => row.price > 0).sort((a, b) =>
    Number(b.id === selected) - Number(a.id === selected) || a.price - b.price);
  const limit = 10;
  function appendRows(from, to) {
    for (const row of sorted.slice(from, to)) {
      const change = printingMove(row, field);
      const item = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = printLabel(row);
      if (row.id === selected) label.append(' · Selected');
      const price = document.createElement('td');
      price.textContent = money(row.price);
      const movement = document.createElement('td');
      movement.textContent = change == null ? '—' : pct(change);
      if (change) movement.className = change > 0 ? 'up' : 'down';
      const action = document.createElement('td');
      if (row.id !== selected && chartQuotes.length) {
        const overlay = document.createElement('button');
        overlay.type = 'button';
        overlay.textContent = 'Add to chart';
        overlay.setAttribute('aria-label', 'Add ' + printLabel(row) + ' to price chart');
        overlay.onclick = () => overlayPrinting(row, finish, printLabel(row));
        action.append(overlay);
      }
      item.append(label, price, movement, action);
      $('#printingRows').append(item);
    }
  }
  put('#printingMore', '');
  appendRows(0, limit);
  if (sorted.length > limit) button('#printingMore', 'Show all ' + sorted.length + ' versions', () => {
    appendRows(limit, sorted.length);
    put('#printingMore', '');
  });
  put('#printingChange', dayLabel(days));
  $('#printingTable').hidden = sorted.length === 0;
  $('#printingContext').hidden = rows.length < 2;
}

function showCashReference(row, snapshotDate) {
  const [date, price] = row?.buylist || [];
  if (!(price > 0) || isStale(date)) return;
  put('#cashPrice', money(price));
  put('#cashPulse', 'Store cash price · ' + money(price));
  const share = date === snapshotDate && row.price > 0
    ? ' · ' + Math.round(100 * price / row.price) + '% of that day’s estimated value'
    : '';
  put('#cashDate', 'Updated ' + shortDate(date) + share);
  $('#cashReference').hidden = false;
  $('#resale').hidden = $('#saleJump').hidden = false;
  $('#useCash').onclick = () => {
    $('#salePrice').value = price;
    $('#saleFees').value = 0;
    updateResale();
    $('#saleShipping').focus({ preventScroll: true });
  };
}

async function loadPrintingContext(card, finish, token) {
  if (!card.oracle_id) return;
  try {
    const { date, cards: groups } = await snapshotsFor(card.oracle_id);
    if (token !== seq) return;
    const rows = groups[card.oracle_id]?.[finish] || [];
    if (rows.length) {
      paintPrintings(rows, card.id, finish, date, 7);
      showCashReference(rows.find(row => row.id === card.id), date);
    }
  } catch {
    // The chart and sale worksheet can still be used when the comparison feed is unavailable.
  }
}
