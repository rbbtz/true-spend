const test = require('node:test');
const assert = require('node:assert/strict');
const DATA = require('../data/spending.js');
const { summarize, byCategory, counts, dollars } = require('../src/spend.js');

test('the page and the SQL agree on every number for every month', () => {
  for (const m of DATA.monthly) {
    const s = summarize(DATA.transactions, m.month);
    for (const k of ['money_out', 'card_payment', 'own_transfer', 'pending', 'refund', 'real_spending'])
      assert.equal(s[k], m[k], `${m.month} ${k}`);
  }
});

test('the subtractions add up exactly', () => {
  for (const m of DATA.monthly)
    assert.equal(m.money_out - m.card_payment - m.own_transfer - m.pending - m.refund, m.real_spending);
});

test('categories add up to real spending and match the SQL', () => {
  for (const m of DATA.monthly) {
    const totals = byCategory(DATA.transactions, m.month);
    assert.equal(
      Object.values(totals).reduce((a, b) => a + b, 0),
      m.real_spending,
    );
    for (const c of DATA.categories.filter((x) => x.month === m.month))
      assert.equal(totals[c.category] || 0, c.cents);
  }
});

test('counting a repayment lowers spending by that amount and stays balanced', () => {
  const t = DATA.transactions.find((x) => x.kind === 'unclear_in');
  const before = summarize(DATA.transactions, t.month);
  const after = summarize(DATA.transactions, t.month, { [t.id]: true });
  assert.equal(counts(t), false);
  assert.equal(before.real_spending - after.real_spending, -t.cents);
  assert.equal(
    after.money_out - after.card_payment - after.own_transfer - after.pending - after.refund - after.by_hand,
    after.real_spending,
  );
});

test('leaving out a purchase lowers spending by that amount', () => {
  const t = DATA.transactions.find((x) => x.kind === 'purchase');
  assert.equal(
    summarize(DATA.transactions, t.month).real_spending -
      summarize(DATA.transactions, t.month, { [t.id]: false }).real_spending,
    t.cents,
  );
});

test('dollars', () => {
  assert.equal(dollars(123456), '$1,234.56');
  assert.equal(dollars(-50), '\u2212$0.50');
});

const S = require('../src/spend.js');
test('the usual amount matches the SQL for every category and month', () => {
  for (const m of DATA.monthly) {
    const u = S.usual(DATA.transactions, m.month);
    for (const c of DATA.categories.filter((x) => x.month === m.month && x.usual_cents))
      assert.ok(
        Math.abs((u[c.category] || 0) - c.usual_cents) <= 1,
        `${m.month} ${c.category} ${u[c.category]} ${c.usual_cents}`,
      );
  }
});
test('splitting a purchase three ways counts one share and stays balanced', () => {
  const t = DATA.transactions.find((x) => x.kind === 'purchase'),
    a = summarize(DATA.transactions, t.month),
    b = summarize(DATA.transactions, t.month, { [t.id]: 3 });
  assert.equal(a.real_spending - b.real_spending, t.cents - Math.round(t.cents / 3));
  assert.equal(
    b.money_out - b.card_payment - b.own_transfer - b.pending - b.refund - b.by_hand,
    b.real_spending,
  );
});
test('a bank file: signs, quotes, card payments, transfers and refunds', () => {
  const r = S.fromCsv(
    'Account,1234\nDate,Description,Amount\n11/02/2026,"Corner Cafe, Inc",-12.50\n11/03/2026,Shoe Shop,"-1,080.00"\n11/05/2026,Shoe Shop,80.00\n11/06/2026,CREDIT CARD PAYMENT,-500\n11/07/2026,Online transfer to savings,-200\n11/08/2026,Dana P,40.00\nnot a date,x,1',
  );
  const by = Object.fromEntries(r.transactions.map((t) => [t.date.slice(8), [t.kind, t.cents]]));
  assert.deepEqual(by, {
    '02': ['purchase', 1250],
    '03': ['purchase', 108000],
    '05': ['refund', -8000],
    '06': ['card_payment', 50000],
    '07': ['own_transfer', 20000],
    '08': ['unclear_in', -4000],
  });
  assert.equal(r.skipped, 1);
  assert.equal(summarize(r.transactions, '2026-11').real_spending, 101250);
});
test('separate debit and credit columns, and a file with no headings', () => {
  const r = S.fromCsv('Posted Date,Payee,Debit,Credit\n2026-10-01,Gym,30,\n2026-10-02,Payroll,,900');
  assert.deepEqual(
    r.transactions.map((t) => t.cents),
    [-90000, 3000],
  );
  assert.ok(S.fromCsv('a,b\n1,2').error);
});
test('repeating charges find the price increase', () => {
  const tx = ['08', '09', '10', '11'].map((m, i) => ({
    month: `2026-${m}`,
    date: `2026-${m}-04`,
    merchant: 'Gym',
    cents: i < 2 ? 4500 : 5200,
    kind: 'purchase',
  }));
  assert.deepEqual(S.repeats(tx), [
    { merchant: 'Gym', now_cents: 5200, old_cents: 4500, raised_in: '2026-10', day: 4 },
  ]);
});
test('repeating charges agree with the SQL on the sample', () => {
  const mine = S.repeats(DATA.transactions, 6).map((x) => x.merchant);
  for (const s of DATA.subscriptions) assert.ok(mine.includes(s.merchant), s.merchant);
});
