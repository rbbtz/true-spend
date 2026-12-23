(function () {
  const { counts, summarize, byCategory, dollars } = window.Spend;
  const { transactions, monthly, categories, subscriptions } = window.DATA;
  const $ = (id) => document.getElementById(id);
  const KEY = 'true-spend-v1';
  const NAMES = {
    RENT_AND_UTILITIES: 'Rent and utilities', FOOD_AND_DRINK: 'Food and drink', TRANSPORTATION: 'Transportation', GENERAL_MERCHANDISE: 'Shopping',
    ENTERTAINMENT: 'Entertainment', PERSONAL_CARE: 'Personal care', MEDICAL: 'Medical', TRAVEL: 'Travel', HOME_IMPROVEMENT: 'Home',
    TRANSFER_OUT: 'Paid through apps'
  };
  const label = (c) => NAMES[c] || (c.charAt(0) + c.slice(1).toLowerCase()).replace(/_/g, ' ');
  const KINDS = { card_payment: 'Card payment', own_transfer: 'Move between own accounts', pending: 'Pending copy', refund: 'Refund', income: 'Income', unclear_in: 'Money from a payment app' };
  const months = monthly.map((m) => m.month);
  let month = months[months.length - 1];
  let changes = {};
  try { changes = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* start with no changes */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(changes)); } catch (e) { /* kept until the page closes */ } };

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === false) continue;
      if (k === 'text') n.textContent = v; else if (k === 'on') n.addEventListener(...v); else if (k === 'style') Object.assign(n.style, v); else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(Boolean));
    return n;
  }
  const when = (m, o) => new Date(`${m}-15T12:00:00`).toLocaleDateString('en-US', o);
  const longMonth = (m) => when(m, { month: 'long', year: 'numeric' });
  const shortDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  function toggle(id, on) {
    const t = transactions.find((x) => x.id === id);
    if (on === counts(t)) delete changes[id]; else changes[id] = on;
    save(); render();
  }

  function render() {
    const s = summarize(transactions, month, changes);
    $('headline').replaceChildren(el('span', { text: `${when(month, { month: 'long' })} looks like ${dollars(s.money_out, true)}.` }), el('span', { text: `Real spending was ${dollars(s.real_spending, true)}.` }));

    const steps = [
      ['Card payment', s.card_payment, 'The purchases were already counted on the card.'],
      ['Moved to savings', s.own_transfer, 'Still yours, in another account.'],
      ['Pending copies', s.pending, 'Listed once while pending and again when final.'],
      ['Refunds', s.refund, 'Came back from the store.'],
      ['Your changes', s.by_hand, 'Items you chose below.']
    ].filter((x) => x[1]);
    const strip = $('strip');
    strip.replaceChildren(el('i', { class: 'real', title: `Real spending ${dollars(s.real_spending)}`, style: { flexGrow: Math.max(0, s.real_spending) } }),
      ...steps.map(([n, v]) => el('i', { class: 'not', title: `${n} ${dollars(v)}`, style: { flexGrow: Math.max(0, v) } })));
    strip.setAttribute('aria-label', `Of ${dollars(s.money_out)} that left the accounts, ${dollars(s.real_spending)} was spending`);
    $('steps').replaceChildren(el('div', {}, el('dt', { text: 'Real spending' }), el('dd', { class: 'amt', text: dollars(s.real_spending) }), el('dd', { text: 'What the month cost.' })),
      ...steps.map(([n, v, why]) => el('div', {}, el('dt', { text: n }), el('dd', { class: 'amt', text: dollars(-v) }), el('dd', { text: why }))));

    const unclear = transactions.find((t) => t.month === month && t.kind === 'unclear_in' && !(t.id in changes));
    $('ask').replaceChildren(...(unclear ? [`Someone sent ${dollars(-unclear.cents)} through a payment app on ${shortDate(unclear.date)}. If it paid back a shared bill, it lowers this month's spending.`,
      el('button', { type: 'button', text: 'Count it as a repayment', on: ['click', () => toggle(unclear.id, true)] })] : []));

    const all = months.map((m) => summarize(transactions, m, changes));
    const top = Math.max(...all.map((x) => x.money_out));
    $('months').replaceChildren(...months.map((m, i) => el('button', { type: 'button', 'aria-pressed': String(m === month), 'data-m': m,
      'aria-label': `${longMonth(m)}: ${dollars(all[i].real_spending)} real spending, ${dollars(all[i].money_out)} money out`, title: `${longMonth(m)}: ${dollars(all[i].real_spending)} of ${dollars(all[i].money_out)}`,
      on: ['click', () => { month = m; render(); document.querySelector(`[data-m="${m}"]`).focus(); }] },
    el('span', { class: 'plot' }, el('i', { class: 'not', style: { height: `${((all[i].money_out - all[i].real_spending) / top) * 100}%` } }), el('i', { class: 'real', style: { height: `${(all[i].real_spending / top) * 100}%` } })),
    when(m, { month: 'short' }), el('small', { text: dollars(all[i].real_spending, true) }))));

    const totals = byCategory(transactions, month, changes);
    const usual = Object.fromEntries(categories.filter((c) => c.month === month).map((c) => [c.category, c.usual_cents]));
    const list = Object.entries(totals).filter(([, v]) => v).sort((a, b) => b[1] - a[1]);
    const most = Math.max(...list.map(([c, v]) => Math.max(v, usual[c] || 0)), 1);
    $('cats').replaceChildren(...list.map(([c, v]) => {
      const u = usual[c];
      const note = u ? (Math.abs(v - u) < 500 ? 'About usual' : `${dollars(Math.abs(v - u), true)} ${v > u ? 'above' : 'below'} usual`) : '';
      return el('li', {}, el('div', { class: 'top' }, el('b', { text: label(c) }), el('span', { text: dollars(v) })),
        el('div', { class: 'bar' }, el('i', { class: 'real', style: { width: `${(Math.max(0, v) / most) * 100}%` } }), u ? el('u', { style: { left: `${Math.min(99.4, (u / most) * 100)}%` } }) : null),
        note ? el('small', { class: 'key', text: note }) : null);
    }));

    $('listtitle').textContent = `Every record for ${longMonth(month)}`;
    $('rows').replaceChildren(...transactions.filter((t) => t.month === month).map((t) => {
      const on = counts(t, changes);
      return el('tr', { class: on ? undefined : 'off' },
        el('td', {}, el('input', { type: 'checkbox', checked: on, 'data-t': t.id, 'aria-label': `Count ${t.merchant}, ${dollars(t.cents)}`, on: ['change', (e) => { toggle(t.id, e.target.checked); document.querySelector(`[data-t="${t.id}"]`).focus({ preventScroll: true }); }] })),
        el('td', { text: shortDate(t.date) }), el('td', { text: t.merchant }), el('td', { text: KINDS[t.kind] || label(t.category) }), el('td', { class: 'n', text: dollars(t.cents) }));
    }));
    $('undo').hidden = !Object.keys(changes).length;
  }

  const sum = subscriptions.reduce((n, x) => n + x.now_cents, 0);
  $('subtotal').textContent = `${dollars(sum)} a month, or ${dollars(sum * 12, true)} a year.`;
  $('subs').replaceChildren(...subscriptions.map((x) => el('li', {}, el('div', { class: 'top' }, el('b', { text: x.merchant }), el('span', { text: dollars(x.now_cents) })),
    x.old_cents ? el('small', { class: 'up', text: `Raised from ${dollars(x.old_cents)} in ${longMonth(x.raised_in)}` }) : el('small', { text: 'Same price all year' }))));
  $('undo').addEventListener('click', () => { changes = {}; save(); render(); });
  render();
})();
