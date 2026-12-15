const avg = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const dev = values => {
  const mean = avg(values);
  return Math.sqrt(avg(values.map(value => (value - mean) ** 2)));
};
const pct = value => signed(value, true);
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const cells = items => '<div class="grid">' + items.map(([label, value]) =>
  '<div class="cell"><small>' + escapeHTML(label) + '</small><b>' + escapeHTML(value) + '</b></div>'
).join('') + '</div>';

const quoteDate = time => new Date(time).toISOString().slice(0, 10);
const isStale = date => Date.parse(quoteDate(Date.now())) - Date.parse(date) > 4 * day;

function normalizeQuotes(rows) {
  const quotes = new Map();
  for (const [date, price] of rows) {
    if (Number.isFinite(Date.parse(date)) && Number.isFinite(price) && price > 0) quotes.set(date, price);
  }
  return [...quotes].sort((a, b) => a[0].localeCompare(b[0]));
}

function ema(values, period) {
  let mean = avg(values.slice(0, period));
  return values.map((price, index) => {
    if (index < period - 1) return null;
    if (index >= period) mean += (price - mean) * 2 / (period + 1);
    return mean;
  });
}

function indicators(values) {
  const deltas = values.slice(1).map((price, i) => price - values[i]);
  const returns = deltas.map((delta, i) => 100 * delta / values[i]);
  const sma = period => values.length >= period ? avg(values.slice(-period)) : null;
  let rsi = null;
  if (deltas.length >= 14) {
    let gain = avg(deltas.slice(0, 14).map(x => Math.max(0, x)));
    let loss = avg(deltas.slice(0, 14).map(x => Math.max(0, -x)));
    for (const delta of deltas.slice(14)) {
      gain = (13 * gain + Math.max(0, delta)) / 14;
      loss = (13 * loss + Math.max(0, -delta)) / 14;
    }
    rsi = gain + loss ? 100 * gain / (gain + loss) : 50;
  }
  let macd = null;
  if (values.length >= 34) {
    const fast = ema(values, 12);
    const slow = ema(values, 26);
    const line = fast.slice(25).map((x, i) => x - slow[i + 25]);
    macd = line.at(-1) - ema(line, 9).at(-1);
  }
  return {
    sma, rsi, macd,
    bandDeviation: values.length >= 20 ? dev(values.slice(-20)) : null,
    volatility: returns.length >= 30 ? dev(returns.slice(-30)) : null,
    largestMove: returns.length ? Math.max(...returns.slice(-30).map(Math.abs)) : 0,
  };
}

function tradeSignal(values, studies = indicators(values)) {
  if (values.length < 31) return null;
  const latest = values.at(-1);
  const week = 100 * (latest / values.at(-8) - 1);
  const month = 100 * (latest / values.at(-31) - 1);
  const averagesFalling = studies.sma(7) < studies.sma(30);
  const drawdown = 100 * (latest / Math.max(...values.slice(-31)) - 1);
  if (studies.largestMove >= 20 && studies.volatility >= 5) {
    return { type: 'watch', title: 'Watch', reason: 'The price jumped or dropped sharply in one day. Check recent sales of this version before deciding.' };
  }
  if (week <= -5 && month <= -8 && averagesFalling) {
    return { type: 'sell', title: 'Consider selling', reason: 'The price is down ' + pct(Math.abs(week)).replace(/^\+/, '') + ' this week and ' + pct(Math.abs(month)).replace(/^\+/, '') + ' this month. Recent price estimates are lower.' };
  }
  if (month >= 25 && week <= -5 && drawdown <= -10) {
    return { type: 'sell', title: 'Consider selling', reason: 'The price rose over the past month, then turned down. It has fallen at least 5% this week and 10% from its monthly high.' };
  }
  if (week > -2 && month > -3) {
    const reason = studies.rsi > 75
      ? 'Recent prices favor keeping it. Check again if the price starts falling.'
      : 'Prices have held up over the past week and month. You can keep it and check again when prices update.';
    return { type: 'keep', title: 'Keep', reason };
  }
  return { type: 'watch', title: 'Watch', reason: 'The price has slipped. Check again after a few more price updates.' };
}

function exactReturn(quotesByTime, newestTime, price, days) {
  const baseline = quotesByTime.get(newestTime - days * day);
  return baseline ? 100 * (price / baseline - 1) : null;
}

function signalBacktest(rows, horizon, fee, benchmark) {
  const quotes = new Map(rows.map(([date, price]) => [Date.parse(date), price]));
  const signals = [];
  const holds = [];
  const indexReturns = [];
  let sellCount = 0;
  let sellWins = 0;
  let earliestNextDate = -Infinity;
  let runStart = 0;

  for (let i = 0; i < rows.length; i++) {
    const [date, price] = rows[i];
    const startTime = Date.parse(date);
    if (i > 0 && startTime - Date.parse(rows[i - 1][0]) !== day) runStart = i;
    if (startTime < earliestNextDate || i - runStart < 30) continue;

    const exitTime = startTime + horizon * day;
    const laterPrice = quotes.get(exitTime);
    if (!laterPrice) continue;

    // The live rule uses only prices available through the signal date.
    const sell = tradeSignal(rows.slice(runStart, i + 1).map(row => row[1])).type === 'sell';
    const holdReturn = 100 * ((laterPrice / price) * (1 - fee) - 1);
    const signalReturn = sell ? -100 * fee : holdReturn;
    holds.push(holdReturn);
    signals.push(signalReturn);
    if (sell) {
      sellCount++;
      if (signalReturn > holdReturn) sellWins++;
    }
    const indexStart = benchmark.get(date);
    const indexEnd = benchmark.get(quoteDate(exitTime));
    if (indexStart && indexEnd) indexReturns.push(100 * (indexEnd / indexStart - 1));
    earliestNextDate = exitTime;
  }
  return { signals, holds, sellCount, sellWins, indexReturns };
}

let chartQuotes = [];
let chartTimes = [];
let chartRuns = [];
let chartSpan = 30;
let chartOffset = 0;
let chartStudy = 'SMA';
let peerQuotes = [];
let peerLabel = '';

function setVerdict(label, reason, tone = 'watch') {
  put('#tag', label);
  $('#tag').dataset.tone = tone;
  put('#why', reason);
}

function resetResearch(quote) {
  chartQuotes = [];
  put('#chart', '');
  put('#returns', '');
  put('#research', '');
  $('#resale').hidden = $('#saleJump').hidden = quote == null;
  $('#advancedPanel').hidden = true;
  $('#salePrice').value = quote ?? '';
  $('#saleCost').value = $('#cost').value;
  $('#saleFees').value = fees();
  $('#saleShipping').value = '0';
  updateResale();
}

function updateResale() {
  const price = $('#salePrice').valueAsNumber;
  const fee = $('#saleFees').valueAsNumber / 100;
  const shipping = $('#saleShipping').valueAsNumber;
  const cost = $('#saleCost').valueAsNumber;
  if (!(price >= 0 && fee >= 0 && fee <= 1 && shipping >= 0)) {
    put('#saleResult', 'Enter a sale price, a fee from 0 to 100%, and your shipping cost.');
    return;
  }
  const net = price * (1 - fee) - shipping;
  const figures = [['You would get', signed(net, false).replace(/^\+/, '')]];
  if (cost >= 0) {
    figures.push(['Gain or loss', signed(net - cost, false)]);
    figures.push(['Price to get your money back', fee < 1 ? money(Math.ceil(100 * (cost + shipping) / (1 - fee) - 1e-8) / 100) : '—']);
  }
  $('#saleResult').innerHTML = cells(figures);
}

function render(rows) {
  const quotes = normalizeQuotes(rows);
  if (!quotes.length) {
    setVerdict('No advice yet', 'There are no usable daily prices for this version.');
    return;
  }
  const [date, price] = quotes.at(-1);
  const newestTime = Date.parse(date);
  resetResearch(price);
  chartQuotes = quotes;
  chartTimes = quotes.map(([d]) => Date.parse(d));
  chartRuns = chartTimes.map(() => 1);
  for (let i = 1; i < chartTimes.length; i++) {
    if (chartTimes[i] - chartTimes[i - 1] === day) chartRuns[i] = chartRuns[i - 1] + 1;
  }
  chartSpan = chartTimes.at(-1) - chartTimes[0] >= 30 * day ? 30 : Infinity;
  chartOffset = 0;
  chartStudy = 'Price';
  peerQuotes = [];

  const consecutive = chartRuns.at(-1);
  const allPrices = quotes.map(row => row[1]);
  const dailyPrices = allPrices.slice(-consecutive);
  const studies = indicators(dailyPrices);
  const signal = isStale(date) ? null : tradeSignal(dailyPrices, studies);
  put('#price', money(price));
  put('#source', 'Updated ' + shortDate(date) + ' · TCGplayer');
  if (signal) setVerdict(signal.title, signal.reason, signal.type);
  else if (isStale(date)) setVerdict('Older price', 'The last price is more than four days old. Check again after prices update.');
  else setVerdict('No advice yet', 'Advice needs about a month of daily prices for this version. You can still see the price history below.');
  applySalesToQuote(signal, price, dailyPrices);

  const priceByDate = new Map(quotes.map(([d, p]) => [Date.parse(d), p]));
  const windowReturns = [1, 7, 30, 90].map(days => exactReturn(priceByDate, newestTime, price, days));
  $('#returns').innerHTML = windowReturns.map((change, i) =>
    '<div><small>' + dayLabel([1, 7, 30, 90][i]) + '</small><b class="' +
    (change > 0 ? 'up' : change < 0 ? 'down' : '') + '">' +
    (change == null ? '—' : pct(change)) + '</b></div>'
  ).join('');

  $('#chart').innerHTML = '<div id="plotbox" class="surface"><div class="chart-header row"><h2>Price over time</h2><button id="expand" type="button" aria-expanded="false">Full screen</button></div><div class="strip" id="ranges" aria-label="Chart time range"></div><div id="readout"></div><div id="plot" tabindex="0" aria-label="Price chart. Use left and right arrows to see daily prices."></div><div id="legend"></div><small class="chart-help" id="chartCoverage"></small><details id="chartTools" class="inline-details"><summary>More chart tools</summary><div class="strip" id="studies"></div><div class="strip" id="compare"></div></details></div>';
  $('#expand').onclick = () => {
    const expanded = $('#plotbox').classList.toggle('big');
    put('#expand', expanded ? 'Close full screen' : 'Full screen');
    $('#expand').setAttribute('aria-expanded', expanded);
  };

  let peak = 0;
  let maxDrawdown = 0;
  for (const price of allPrices) {
    peak = Math.max(peak, price);
    maxDrawdown = Math.min(maxDrawdown, 100 * (price / peak - 1));
  }
  const tech = [
    ['Lowest / highest price', money(Math.min(...allPrices)) + ' / ' + money(Math.max(...allPrices))],
    ['Biggest drop from a high', pct(maxDrawdown)],
  ];
  if (studies.rsi != null) tech.push(['Strength of the trend (RSI)', studies.rsi.toFixed(1)]);
  if (studies.macd != null) tech.push(['Change in momentum (MACD)', studies.macd.toFixed(3)]);
  if (studies.volatility != null) tech.push(['Typical daily swings (30 days)', studies.volatility.toFixed(2) + '%']);
  if (studies.bandDeviation != null) {
    const center = studies.sma(20);
    tech.push(['20-day price bands (Bollinger)', money(center - 2 * studies.bandDeviation) + ' – ' + money(center + 2 * studies.bandDeviation)]);
  }
  for (const n of [7, 30, 50, 200]) {
    if (studies.sma(n) != null) tech.push([n + '-day average price', money(studies.sma(n))]);
  }

  const benchmark = new Map(board?.index || []);
  const pairs = [];
  for (let i = 1; i < quotes.length; i++) {
    if (chartRuns[i] < 2) continue;
    const before = benchmark.get(quotes[i - 1][0]);
    const after = benchmark.get(quotes[i][0]);
    if (before && after) pairs.push([allPrices[i] / allPrices[i - 1] - 1, after / before - 1]);
  }
  if (pairs.length >= 14) {
    const a = pairs.map(x => x[0]);
    const b = pairs.map(x => x[1]);
    const aMean = avg(a);
    const bMean = avg(b);
    const divisor = dev(a) * dev(b);
    if (divisor) tech.push(['How closely it follows the market', (avg(a.map((x, i) => (x - aMean) * (b[i] - bMean))) / divisor).toFixed(2)]);
  }

  const card = cards[$('#edition').selectedIndex];
  const regular = Number(card.prices?.usd);
  const foil = Number(card.prices?.usd_foil);
  const legalities = card.legalities || {};
  $('#advancedPanel').hidden = false;
  $('#advancedPanel').open = false;
  $('#research').innerHTML =
    '<details class="research-panel"><summary>Price indicators</summary>' + cells(tech) +
    '<small>These numbers use daily prices for the set and foil type you selected.</small></details>' +
    '<details class="research-panel"><summary>More about this card</summary>' +
    cells([
      ['English versions', cards.filter(c => c.lang === 'en').length || cards.length],
      ['Latest release', cards[0].released_at || '—'],
      ['Reserved List', card.reserved ? 'Yes' : 'No'],
      ['Commander popularity rank (EDHREC)', card.edhrec_rank || '—'],
      ['Foil price difference', regular && foil ? pct(100 * (foil / regular - 1)) : '—'],
      ['Rarity', card.rarity || '—']
    ]) + '<small>' + ['commander', 'modern', 'legacy', 'standard', 'pioneer'].map(k =>
      k.toUpperCase() + ' ' + escapeHTML(legalities[k] || '—')
    ).join(' · ') + '</small></details>' +
    '<details class="research-panel"><summary>Test past price trends</summary><div class="strip" id="horizons"></div><div id="result"></div></details>';

  function showTest(horizon) {
    put('#horizons', '');
    for (const days of [14, 30, 90, 180]) {
      button('#horizons', dayLabel(days), () => showTest(days), days === horizon);
    }
    const { signals, holds, sellCount, sellWins, indexReturns } = signalBacktest(quotes, horizon, fees() / 100, benchmark);
    if (!signals.length) {
      put('#result', 'There aren’t enough daily prices to see how this advice would have worked over ' + dayLabel(horizon) + '.');
      return;
    }
    const results = [
      ['Followed price moves', pct(avg(signals))],
      ['Kept the card', pct(avg(holds))],
      ['Worst result following price moves', pct(Math.min(...signals))]
    ];
    if (indexReturns.length === signals.length) results.push(['Overall market', pct(avg(indexReturns))]);
    const sellSummary = sellCount ? sellWins + ' of ' + sellCount + ' sell suggestions did better than keeping the card.'
      : 'The app didn’t suggest selling in those periods.';
    $('#result').innerHTML = cells(results) + '<small>' + signals.length + ' separate periods tested. ' +
      sellSummary + ' The test uses past price estimates. Card results include a ' + fees() + '% selling fee.</small>';
  }

  showTest(30);
  drawPriceChart();
}

function drawPriceChart() {
  const lastTime = chartTimes.at(-1);
  const firstTime = chartTimes[0];
  const archiveDays = (lastTime - firstTime) / day;
  const endTime = lastTime - chartOffset * day;
  const startTime = chartSpan === Infinity ? firstTime : Math.max(firstTime, endTime - chartSpan * day);
  const visible = chartQuotes.map((row, i) => ({ date: row[0], price: row[1], time: chartTimes[i], i }))
    .filter(row => row.time >= startTime && row.time <= endTime);
  const prices = visible.map(row => row.price);
  const maxDays = Math.max(1, archiveDays);
  const from = startTime === endTime ? startTime - day : startTime;
  const milliseconds = endTime - from;
  put('#ranges', '');
  put('#studies', '');
  put('#compare', '');
  for (const [days, label] of [[1, '1 day'], [7, '7 days'], [30, '30 days'], [90, '90 days'], [180, '180 days'], [365, '1 year'], [1825, '5 years'], [Infinity, 'All time']]) {
    if (days !== Infinity && days > archiveDays) continue;
    button('#ranges', label, () => {
      chartSpan = days;
      chartOffset = 0;
      drawPriceChart();
    }, days === chartSpan);
  }

  for (const [label, title, minimum] of [['Price', 'Price only', 1], ['SMA', 'Moving averages', 7], ['Bands', 'Price bands', 20], ['Index', 'Compare market', 1]]) {
    if (label === 'Index' && !board?.index?.length) continue;
    if (minimum > Math.max(...chartRuns)) continue;
    button('#studies', title, () => {
      chartStudy = label;
      drawPriceChart();
    }, label === chartStudy);
  }

  const activeDays = chartSpan === Infinity ? maxDays : chartSpan;
  if (activeDays < maxDays && startTime > firstTime) button('#studies', '‹ Earlier dates', () => {
    chartOffset = Math.min(maxDays, chartOffset + activeDays);
    drawPriceChart();
  });
  if (chartOffset > 0) button('#studies', 'Later dates ›', () => {
    chartOffset = Math.max(0, chartOffset - activeDays);
    drawPriceChart();
  });
  if (activeDays > 1) button('#studies', 'Zoom in', () => {
    chartSpan = Math.max(1, Math.floor(activeDays / 2));
    drawPriceChart();
  });
  if (activeDays < maxDays) button('#studies', 'Zoom out', () => {
    chartSpan = Math.min(maxDays, activeDays * 2);
    chartOffset = Math.min(chartOffset, maxDays - chartSpan);
    drawPriceChart();
  });

  if (saved.length) {
    const compare = document.createElement('select');
    compare.setAttribute('aria-label', 'Compare with a saved card');
    compare.add(new Option('Compare with a saved card…', ''));
    saved.forEach((card, i) => compare.add(new Option(card.n + ' · ' + card.s + ' #' + card.num + ' · ' + finishLabel(card.f), i)));
    compare.onchange = async () => {
      const card = saved[compare.value];
      const token = seq;
      if (!card) return;
      try {
        const quotes = (await historyFor(card.id))[card.id]?.[card.f];
        if (token !== seq) return;
        if (!quotes?.length) throw Error('No quotes');
        peerQuotes = quotes;
        peerLabel = card.n + ' ' + card.s;
        chartStudy = 'Compare';
        drawPriceChart();
      } catch {
        if (token === seq) put('#legend', 'No comparable prices for that version.');
      }
    };
    $('#compare').append(compare);
  }

  const periodDays = (endTime - startTime) / day + 1;
  put('#chartCoverage', visible.length < periodDays ?
    visible.length + ' of ' + periodDays + ' daily prices available. Gaps show missing prices.' :
    'Select a date on the chart to see its price.');
  if (!visible.length) {
    put('#readout', quoteDate(startTime) + ' to ' + quoteDate(endTime));
    put('#plot', 'No prices in this date range.');
    put('#legend', '');
    $('#plot').onpointerdown = $('#plot').onpointermove = $('#plot').onkeydown = null;
    return;
  }

  const color = '#11795e';
  let lines = [{ values: prices, color, name: 'Price' }];
  let percentScale = false;
  let note = '';
  if (chartStudy === 'Compare' || chartStudy === 'Index') {
    const other = new Map(chartStudy === 'Index' ? board?.index : peerQuotes);
    const shared = visible.filter(row => other.has(row.date));
    if (shared.length >= 2) {
      const base = shared[0];
      percentScale = true;
      lines = [
        { values: visible.map(row => other.has(row.date) ? 100 * (row.price / base.price - 1) : null), color, name: 'Card' },
        { values: visible.map(row => other.has(row.date) ? 100 * (other.get(row.date) / other.get(base.date) - 1) : null), color: '#99551d', name: chartStudy === 'Index' ? 'Market average' : peerLabel }
      ];
      note = ' · Compared from ' + shortDate(base.date);
    } else {
      note = ' · Two shared price dates are needed to compare';
    }
  } else if (chartStudy !== 'Price') {
    const overlays = chartStudy === 'Bands'
      ? [[20, '#3466a6', 2], [20, '#99551d', -2]]
      : [[7, '#99551d', 0], [30, '#3466a6', 0], [50, '#7b49a2', 0], [200, '#4e685d', 0]];
    for (const [period, stroke, multiplier] of overlays) {
      const values = visible.map(({ i }) => {
        if (chartRuns[i] < period) return null;
        const sample = chartQuotes.slice(i + 1 - period, i + 1).map(row => row[1]);
        return avg(sample) + (multiplier ? multiplier * dev(sample) : 0);
      });
      if (values.some(Number.isFinite)) {
        const name = multiplier ? (multiplier > 0 ? 'Upper band' : 'Lower band') : period + '-day avg.';
        lines.push({ values, color: stroke, name });
      }
    }
  }

  const values = lines.flatMap(line => line.values).filter(Number.isFinite);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const gap = (maximum - minimum || Math.max(0.05, Math.abs(maximum) * .02)) * .15;
  const low = minimum - gap;
  const high = maximum + gap;
  const x = time => 10 + 385 * (time - from) / milliseconds;
  const y = value => 16 + 169 * (high - value) / (high - low);
  const fmt = value => percentScale ? pct(value) : money(value);
  let svg = '<svg viewBox="0 0 494 224" role="img" aria-label="Daily card prices">';
  for (let i = 0; i < 5; i++) {
    const value = low + (high - low) * i / 4;
    svg += '<path class="chart-grid" d="M10 ' + y(value) + 'H395"/><text x="405" y="' +
      (y(value) + 4) + '" class="chart-axis">' + fmt(value) + '</text>';
  }
  for (const line of lines) {
    const commands = [];
    for (const [i, value] of line.values.entries()) {
      if (value == null) continue;
      const continues = i > 0 && line.values[i - 1] != null && visible[i].time - visible[i - 1].time === day;
      const px = x(visible[i].time);
      const py = y(value);
      commands.push((continues ? 'L' : 'M') + px + ' ' + py);
      const hasNext = line.values[i + 1] != null && visible[i + 1].time - visible[i].time === day;
      if (!continues && !hasNext) svg += '<circle cx="' + px + '" cy="' + py + '" r="2.5" fill="' + line.color + '"/>';
    }
    svg += '<path class="quote-line" fill="none" stroke="' + line.color + '" d="' + commands.join(' ') + '"/>';
  }
  $('#plot').innerHTML = svg + '<path id="cursor" class="chart-cursor"/><g class="chart-axis"><text x="10" y="210">' +
    shortDate(quoteDate(startTime)) + '</text><text x="395" y="210" text-anchor="end">' + shortDate(quoteDate(endTime)) + '</text></g></svg>';
  const dateIndex = new Map(visible.map((row, i) => [row.time, i]));
  let selectedTime = visible.at(-1).time;
  function selectDate(time) {
    selectedTime = time;
    $('#cursor').setAttribute('d', 'M' + x(time) + ' 10V190');
    const index = dateIndex.get(time);
    put('#readout', shortDate(quoteDate(time)) + ' · ' + (index == null ? 'No price' : money(prices[index])));
    $('#legend').innerHTML = lines.map(line => {
      const value = index == null ? null : line.values[index];
      return '<span style="color:' + line.color + '">' + escapeHTML(line.name) + ' ' + (value == null ? '—' : fmt(value)) + '</span>';
    }).join(' · ') + note;
  }
  selectDate(selectedTime);
  $('#plot').onkeydown = event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    selectDate(Math.max(startTime, Math.min(endTime, selectedTime + direction * day)));
  };
  $('#plot').onpointerdown = $('#plot').onpointermove = event => {
    const matrix = $('#plot svg').getScreenCTM();
    if (!matrix) return;
    const fraction = Math.max(0, Math.min(1, ((event.clientX - matrix.e) / matrix.a - 10) / 385));
    const time = from + Math.round(fraction * milliseconds / day) * day;
    selectDate(Math.max(startTime, time));
  };
}
