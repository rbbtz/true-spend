const test = require('node:test');
const assert = require('node:assert/strict');
const DATA = require('../data/spending.js');
const { summarize, byCategory, counts, dollars } = require('../src/spend.js');

test('the page and the SQL agree on every number for every month', () => {
  for (const m of DATA.monthly) {
    const s = summarize(DATA.transactions, m.month);
    for (const k of ['money_out', 'card_payment', 'own_transfer', 'pending', 'refund', 'real_spending']) assert.equal(s[k], m[k], `${m.month} ${k}`);
  }
});

test('the subtractions add up exactly', () => {
  for (const m of DATA.monthly) assert.equal(m.money_out - m.card_payment - m.own_transfer - m.pending - m.refund, m.real_spending);
});

test('categories add up to real spending and match the SQL', () => {
  for (const m of DATA.monthly) {
    const totals = byCategory(DATA.transactions, m.month);
    assert.equal(Object.values(totals).reduce((a, b) => a + b, 0), m.real_spending);
    for (const c of DATA.categories.filter((x) => x.month === m.month)) assert.equal(totals[c.category] || 0, c.cents);
  }
});

test('counting a repayment lowers spending by that amount and stays balanced', () => {
  const t = DATA.transactions.find((x) => x.kind === 'unclear_in');
  const before = summarize(DATA.transactions, t.month);
  const after = summarize(DATA.transactions, t.month, { [t.id]: true });
  assert.equal(counts(t), false);
  assert.equal(before.real_spending - after.real_spending, -t.cents);
  assert.equal(after.money_out - after.card_payment - after.own_transfer - after.pending - after.refund - after.by_hand, after.real_spending);
});

test('leaving out a purchase lowers spending by that amount', () => {
  const t = DATA.transactions.find((x) => x.kind === 'purchase');
  assert.equal(summarize(DATA.transactions, t.month).real_spending - summarize(DATA.transactions, t.month, { [t.id]: false }).real_spending, t.cents);
});

test('dollars', () => { assert.equal(dollars(123456), '$1,234.56'); assert.equal(dollars(-50), '\u2212$0.50'); });
