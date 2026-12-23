/* Pure functions behind the page. A record counts toward spending by default if SQL called it a purchase or a refund. */
(function (root) {
  const COUNTS = new Set(['purchase', 'refund']);
  const counts = (t, changes) => (changes && t.id in changes ? changes[t.id] : COUNTS.has(t.kind));

  function summarize(transactions, month, changes) {
    const s = { money_out: 0, card_payment: 0, own_transfer: 0, pending: 0, refund: 0, by_hand: 0, real_spending: 0 };
    for (const t of transactions) {
      if (t.month !== month) continue;
      const on = counts(t, changes);
      if (on) s.real_spending += t.cents;
      if (t.cents > 0) {
        s.money_out += t.cents;
        if (!on) s[t.kind in s ? t.kind : 'by_hand'] += t.cents;
      } else if (on) s[t.kind === 'refund' ? 'refund' : 'by_hand'] -= t.cents;
    }
    return s;
  }

  // A repayment someone chose to count has no spending category of its own, so it lands in "Paid through apps".
  const group = (t) => (t.category === 'TRANSFER_IN' ? 'TRANSFER_OUT' : t.category);

  function byCategory(transactions, month, changes) {
    const totals = {};
    for (const t of transactions) if (t.month === month && counts(t, changes)) totals[group(t)] = (totals[group(t)] || 0) + t.cents;
    return totals;
  }

  function dollars(cents, whole) {
    const text = (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
    return `${cents < 0 ? '\u2212' : ''}$${text}`;
  }

  const api = { counts, summarize, byCategory, group, dollars };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Spend = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
