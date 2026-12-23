/* Pure functions behind the page. A record counts toward spending by default if SQL called it a purchase or a refund. */
((root) => {
  const COUNTS = new Set(['purchase', 'refund']);
  // `changes` holds what the person decided: true or false to count a record, or a number of people who split it.
  const decision = (t, changes) => (changes && t.id in changes ? changes[t.id] : COUNTS.has(t.kind));
  const counts = (t, changes) => Boolean(decision(t, changes));
  const people = (t, changes) => {
    const d = decision(t, changes);
    return typeof d === 'number' && d > 1 ? d : 1;
  };
  const mine = (t, changes) => (counts(t, changes) ? Math.round(t.cents / people(t, changes)) : 0);

  function summarize(transactions, month, changes) {
    const s = {
      money_out: 0,
      card_payment: 0,
      own_transfer: 0,
      pending: 0,
      refund: 0,
      by_hand: 0,
      real_spending: 0,
    };
    for (const t of transactions) {
      if (t.month !== month) continue;
      const on = counts(t, changes),
        share = mine(t, changes);
      s.real_spending += share;
      if (t.cents > 0) {
        s.money_out += t.cents;
        if (!on) s[t.kind in s ? t.kind : 'by_hand'] += t.cents;
        else s.by_hand += t.cents - share;
      } else if (on) s[t.kind === 'refund' ? 'refund' : 'by_hand'] -= share;
    }
    return s;
  }

  // A repayment someone chose to count has no spending category of its own, so it lands in "Paid through apps".
  const group = (t) => (t.category === 'TRANSFER_IN' ? 'TRANSFER_OUT' : t.category);

  function byCategory(transactions, month, changes) {
    const totals = {};
    for (const t of transactions)
      if (t.month === month && counts(t, changes))
        totals[group(t)] = (totals[group(t)] || 0) + mine(t, changes);
    return totals;
  }
  const monthsOf = (transactions) => [...new Set(transactions.map((t) => t.month))].sort();
  // The average of up to three earlier months, so a person can see what is normal for them.
  function usual(transactions, month, changes) {
    const before = monthsOf(transactions)
        .filter((m) => m < month)
        .slice(-3),
      sums = {};
    before.forEach((m) =>
      Object.entries(byCategory(transactions, m, changes)).forEach(([c, v]) => {
        (sums[c] = sums[c] || []).push(v);
      }),
    );
    return Object.fromEntries(
      Object.entries(sums).map(([c, v]) => [c, Math.round(v.reduce((a, b) => a + b, 0) / before.length)]),
    );
  }

  /* Statements from a bank. */
  function parseCsv(text) {
    const rows = [[]];
    let cell = '',
      quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') {
        rows.at(-1).push(cell.trim());
        cell = '';
      } else if (c === '\n') {
        rows.at(-1).push(cell.trim());
        cell = '';
        rows.push([]);
      } else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell.trim());
    return rows.filter((r) => r.some(Boolean));
  }
  function isoDate(v) {
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    return m
      ? `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
      : null;
  }
  const cents = (v) => {
    const n = Number(
      String(v)
        .replace(/[$,\s]/g, '')
        .replace(/^\((.*)\)$/, '-$1'),
    );
    return v && Number.isFinite(n) ? Math.round(n * 100) : null;
  };
  const GUESS = [
    [
      'FOOD_AND_DRINK',
      /cafe|coffee|restaurant|pizza|grill|deli|bakery|grocer|market|foods|doordash|uber eats|grubhub|bar\b/i,
    ],
    ['TRANSPORTATION', /mta|transit|metro|uber|lyft|taxi|shell|exxon|parking|gas\b/i],
    ['RENT_AND_UTILITIES', /rent\b|electric|con ?ed|water|internet|verizon|t-mobile|at&t|mobile|apartments/i],
    ['MEDICAL', /pharmacy|cvs|walgreens|dental|clinic|medical/i],
    ['ENTERTAINMENT', /netflix|spotify|hulu|cinema|theat|music|stream|steam/i],
    ['PERSONAL_CARE', /gym|salon|barber|fitness/i],
    ['TRAVEL', /airline|hotel|airbnb|amtrak|delta|jetblue/i],
  ];
  function classify(t, earlier) {
    const d = t.merchant;
    if (/payroll|direct dep|salary/i.test(d)) return 'income';
    if (/(card|credit).*(payment|pmt|autopay)|autopay|payment.*(received|thank you)/i.test(d))
      return 'card_payment';
    if (/transfer (to|from)|to savings|from savings|online transfer/i.test(d)) return 'own_transfer';
    if (/pending/i.test(d) || t.pending) return 'pending';
    if (t.cents > 0) return 'purchase';
    return earlier.has(d.toLowerCase()) ? 'refund' : 'unclear_in';
  }
  // Reads a bank CSV. Returns the records and the rows it could not use.
  function fromCsv(text) {
    const rows = parseCsv(text),
      at = rows.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /amount|debit/i.test(c)));
    if (at < 0) return { error: 'This file needs a row of column names with a date and an amount.' };
    const head = rows[at],
      col = (re) => head.findIndex((c) => re.test(c)),
      D = col(/date/i),
      N = col(/description|merchant|payee|name|details|memo/i),
      A = col(/amount/i),
      OUT = col(/debit|withdraw/i),
      IN = col(/credit|deposit/i),
      S = col(/status/i);
    if (N < 0) return { error: 'This file needs a description or merchant column.' };
    let list = [];
    let skipped = 0;
    rows.slice(at + 1).forEach((r, i) => {
      const date = isoDate(r[D] || ''),
        v =
          A >= 0
            ? cents(r[A])
            : cents(r[OUT]) !== null
              ? Math.abs(cents(r[OUT]))
              : cents(r[IN]) !== null
                ? -Math.abs(cents(r[IN]))
                : null;
      if (!date || !v) {
        skipped++;
        return;
      }
      list.push({
        id: `csv_${i}`,
        date,
        month: date.slice(0, 7),
        merchant: (r[N] || 'Unnamed').slice(0, 60),
        cents: v,
        pending: S >= 0 && /pending/i.test(r[S] || ''),
      });
    });
    // Banks disagree about the sign. Most records are purchases, so the common sign is money going out.
    if (A >= 0 && list.filter((t) => t.cents < 0).length > list.length / 2)
      list = list.map((t) => ({ ...t, cents: -t.cents }));
    list.sort((a, b) => a.date.localeCompare(b.date));
    const earlier = new Set();
    list.forEach((t) => {
      t.kind = classify(t, earlier);
      t.category =
        t.kind === 'unclear_in'
          ? 'TRANSFER_IN'
          : (GUESS.find(([, re]) => re.test(t.merchant)) || ['OTHER'])[0];
      if (t.cents > 0) earlier.add(t.merchant.toLowerCase());
    });
    return { transactions: list.reverse(), skipped };
  }
  // One charge a month, with no more than one change of price.
  function repeats(transactions, least = 3) {
    const by = {};
    transactions
      .filter((t) => t.kind === 'purchase' && !/RENT\b/.test(t.merchant))
      .forEach((t) => {
        (by[t.merchant] = by[t.merchant] || []).push(t);
      });
    return Object.entries(by)
      .flatMap(([merchant, l]) => {
        l.sort((a, b) => a.date.localeCompare(b.date));
        const prices = [...new Set(l.map((t) => t.cents))];
        if (l.length < least || new Set(l.map((t) => t.month)).size !== l.length || prices.length > 2)
          return [];
        const now = l.at(-1).cents,
          up = l.find((t) => t.cents === now);
        return [
          {
            merchant,
            now_cents: now,
            old_cents: prices.length === 2 ? prices[0] : null,
            raised_in: prices.length === 2 ? up.month : null,
            day: Number(l.at(-1).date.slice(8)),
          },
        ];
      })
      .sort((a, b) => b.now_cents - a.now_cents);
  }

  function dollars(cents_, whole) {
    const text = (Math.abs(cents_) / 100).toLocaleString('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    });
    return `${cents_ < 0 ? '\u2212' : ''}$${text}`;
  }

  const api = {
    counts,
    people,
    mine,
    summarize,
    byCategory,
    group,
    usual,
    monthsOf,
    fromCsv,
    repeats,
    dollars,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Spend = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
