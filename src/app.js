(() => {
  const { counts, people, mine, summarize, byCategory, usual, monthsOf, fromCsv, repeats, dollars } =
    window.Spend;
  const $ = (id) => document.getElementById(id),
    KEY = 'true-spend-v2';
  const NAMES = {
    RENT_AND_UTILITIES: 'Rent and utilities',
    FOOD_AND_DRINK: 'Food and drink',
    TRANSPORTATION: 'Transportation',
    GENERAL_MERCHANDISE: 'Shopping',
    ENTERTAINMENT: 'Entertainment',
    PERSONAL_CARE: 'Personal care',
    MEDICAL: 'Medical',
    TRAVEL: 'Travel',
    HOME_IMPROVEMENT: 'Home',
    TRANSFER_OUT: 'Paid through apps',
    TRANSFER_IN: 'Paid through apps',
    OTHER: 'Everything else',
  };
  const label = (c) => NAMES[c] || (c.charAt(0) + c.slice(1).toLowerCase()).replace(/_/g, ' ');
  const KINDS = {
    card_payment: 'Card payment',
    own_transfer: 'Move between own accounts',
    pending: 'Pending copy',
    refund: 'Refund',
    income: 'Income',
    unclear_in: 'Money from a payment app',
  };
  let transactions,
    months,
    month,
    subs,
    own = false,
    changes = {},
    limits = {},
    cut = new Set();
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) || {};
    changes = s.changes || {};
    limits = s.limits || {};
    cut = new Set(s.cut || []);
  } catch (_e) {
    /* start with no changes */
  }
  // A statement someone opens is never written to storage.
  const save = () => {
    if (own) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ changes, limits, cut: [...cut] }));
    } catch (_e) {
      /* kept until the page closes */
    }
  };
  function load(list) {
    transactions = list;
    months = monthsOf(list).slice(-12);
    month = months.at(-1);
    const day = Object.fromEntries(repeats(list, 3).map((x) => [x.merchant, x.day]));
    subs = own ? repeats(list, 3) : window.DATA.subscriptions.map((x) => ({ ...x, day: day[x.merchant] }));
  }

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'on') n.addEventListener(...v);
      else if (k === 'style') Object.assign(n.style, v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.filter(Boolean));
    return n;
  }
  const when = (m, o) => new Date(`${m}-15T12:00:00`).toLocaleDateString('en-US', o),
    longMonth = (m) => when(m, { month: 'long', year: 'numeric' });
  const shortDate = (d) =>
    new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const line = (a, b, cls = '') =>
    el('div', { class: `ln ${cls}` }, el('span', { text: a }), el('span', { text: b }));
  function decide(id, v) {
    const t = transactions.find((x) => x.id === id);
    if (v === counts(t)) delete changes[id];
    else changes[id] = v;
    save();
    render();
  }
  const again = (sel) => {
    const n = document.querySelector(sel);
    if (n) n.focus({ preventScroll: true });
  };

  function slip(s, list) {
    const out = [
      ['Card payment', s.card_payment, 'Those purchases are already listed below.'],
      ['Moved to savings', s.own_transfer, 'Still yours, in another account.'],
      ['Pending copies', s.pending, 'Same purchase, listed twice.'],
      ['Refunds', s.refund, 'The store gave it back.'],
      ['Your changes', s.by_hand, 'Splits and items you left out.'],
    ].filter((x) => x[1]);
    $('slip').replaceChildren(
      el('h2', { text: longMonth(month) }),
      el('p', { class: 'c', text: `${transactions.filter((t) => t.month === month).length} records` }),
      el('hr'),
      line('Money out', dollars(s.money_out)),
      el('hr'),
      ...out.flatMap(([n, v, why]) => [line(n, dollars(-v), 'void'), el('p', { class: 'why', text: why })]),
      el('hr'),
      ...list.map(([c, v]) => line(label(c), dollars(v))),
      el('hr'),
      line('You spent', dollars(s.real_spending), 'big'),
      el('p', {
        class: 'c',
        text: s.money_out
          ? `${Math.round((1 - s.real_spending / s.money_out) * 100)}% of the money out was not spending`
          : '',
      }),
      el('div', { class: 'bars', 'aria-hidden': 'true' }),
    );
  }
  function render() {
    const s = summarize(transactions, month, changes),
      usualBy = usual(transactions, month, changes);
    $('headline').replaceChildren(
      el('span', { text: `${when(month, { month: 'long' })} looks like ${dollars(s.money_out, true)}.` }),
      el('span', { text: `You spent ${dollars(s.real_spending, true)}.` }),
    );
    // Two discs whose areas match the two amounts in the headline.
    document
      .querySelector('.discs')
      .style.setProperty('--k', Math.sqrt(Math.min(1, s.real_spending / (s.money_out || 1))).toFixed(3));
    const list = Object.entries(byCategory(transactions, month, changes))
      .filter(([, v]) => v)
      .sort((a, b) => b[1] - a[1]);
    slip(s, list);

    const unclear = transactions.filter(
      (t) => t.month === month && t.kind === 'unclear_in' && !(t.id in changes),
    );
    $('asks').hidden = !unclear.length;
    if (unclear.length) {
      const t = unclear[0];
      $('ask').replaceChildren(
        el('span', {
          text: `Someone sent you ${dollars(-t.cents)} through a payment app on ${shortDate(t.date)}. Did it pay you back for something?`,
        }),
        el('button', {
          type: 'button',
          text: 'Yes, lower my spending',
          on: ['click', () => decide(t.id, true)],
        }),
        el('button', {
          type: 'button',
          text: 'No, leave it out',
          on: [
            'click',
            () => {
              changes[t.id] = false;
              save();
              render();
            },
          ],
        }),
      );
    }

    const all = months.map((m) => summarize(transactions, m, changes)),
      top = Math.max(...all.map((x) => x.money_out), 1);
    $('months').replaceChildren(
      ...months.map((m, i) =>
        el(
          'button',
          {
            type: 'button',
            'aria-pressed': String(m === month),
            'data-m': m,
            'aria-label': `${when(m, { month: 'short' })} ${dollars(all[i].real_spending, true)} spent, ${dollars(all[i].money_out, true)} money out, ${longMonth(m)}`,
            title: `${longMonth(m)}: ${dollars(all[i].real_spending)} of ${dollars(all[i].money_out)}`,
            on: [
              'click',
              () => {
                month = m;
                render();
                again(`[data-m="${m}"]`);
              },
            ],
          },
          when(m, { month: 'short' }),
          el('small', { text: ` ${dollars(all[i].real_spending, true)}` }),
          el('i', {
            class: 'real',
            style: { height: `${(Math.max(0, all[i].real_spending) / top) * 215}px` },
          }),
          el('i', {
            class: 'not',
            style: { height: `${(Math.max(0, all[i].money_out - all[i].real_spending) / top) * 215}px` },
          }),
        ),
      ),
    );

    const most = Math.max(...list.map(([c, v]) => Math.max(v, usualBy[c] || 0, limits[c] || 0)), 1);
    $('cats').replaceChildren(
      ...list.map(([c, v]) => {
        const u = usualBy[c],
          cap = limits[c],
          over = cap && v > cap,
          note = cap
            ? over
              ? `${dollars(v - cap, true)} over your limit`
              : `${dollars(cap - v, true)} left`
            : u
              ? Math.abs(v - u) < 500
                ? 'About usual'
                : `${dollars(Math.abs(v - u), true)} ${v > u ? 'above' : 'below'} usual`
              : '';
        return el(
          'li',
          {},
          el('b', { text: label(c) }),
          el('span', { class: 'amt', text: dollars(v) }),
          el(
            'div',
            { class: `bar${over ? ' over' : ''}` },
            el('i', { style: { width: `${(Math.max(0, v) / most) * 100}%` } }),
            cap || u
              ? el('u', {
                  title: cap ? 'Your limit' : 'Your usual amount',
                  style: { left: `${Math.min(99.4, ((cap || u) / most) * 100)}%` },
                })
              : null,
          ),
          el('small', { text: note }),
          el(
            'label',
            { class: 'set' },
            'Limit $',
            el('input', {
              type: 'number',
              min: 0,
              step: 10,
              value: cap ? cap / 100 : '',
              'data-l': c,
              'aria-label': `Monthly limit for ${label(c)} in dollars`,
              on: [
                'change',
                (e) => {
                  const n = Math.round(Number(e.target.value) * 100);
                  if (n > 0) limits[c] = n;
                  else delete limits[c];
                  save();
                  render();
                  again(`[data-l="${c}"]`);
                },
              ],
            }),
          ),
        );
      }),
    );

    const keep = subs.filter((x) => !cut.has(x.merchant)),
      sum = keep.reduce((n, x) => n + x.now_cents, 0),
      saved = subs.reduce((n, x) => n + x.now_cents, 0) - sum;
    $('subtotal').textContent = !subs.length
      ? 'No charge repeats every month in these records.'
      : `${dollars(sum)} a month, or ${dollars(sum * 12, true)} a year.${saved ? ` Dropping the crossed out ones saves ${dollars(saved * 12, true)} a year.` : ' Cross one out to see what dropping it saves.'}`;
    $('subs').replaceChildren(
      ...[...subs]
        .sort((a, b) => (a.day || 0) - (b.day || 0))
        .map((x) =>
          el(
            'li',
            { class: cut.has(x.merchant) ? 'cut' : undefined },
            el('span', { class: 'day', title: 'Day of the month', text: x.day || '' }),
            el(
              'div',
              {},
              el('b', { text: x.merchant }),
              x.old_cents
                ? el('small', {
                    class: x.now_cents > x.old_cents ? 'up' : undefined,
                    text: `${x.now_cents > x.old_cents ? 'Raised' : 'Lowered'} from ${dollars(x.old_cents)} in ${longMonth(x.raised_in)}`,
                  })
                : el('small', { text: 'Same price every month' }),
            ),
            el('span', { class: 'p', text: dollars(x.now_cents) }),
            el('button', {
              type: 'button',
              'data-s': x.merchant,
              'aria-label': `${cut.has(x.merchant) ? 'Keep' : 'Cross out'} ${x.merchant}`,
              text: cut.has(x.merchant) ? 'Keep' : 'Cross out',
              on: [
                'click',
                () => {
                  if (!cut.delete(x.merchant)) cut.add(x.merchant);
                  save();
                  render();
                  again(`[data-s="${CSS.escape(x.merchant)}"]`);
                },
              ],
            }),
          ),
        ),
    );
    records();
    $('undo').hidden = !Object.keys(changes).length;
  }
  function records() {
    const q = $('find').value.trim().toLowerCase(),
      show = $('show').value,
      rows = transactions.filter(
        (t) =>
          t.month === month &&
          (!q || t.merchant.toLowerCase().includes(q)) &&
          (show === 'all' || counts(t, changes) === (show === 'on')),
      );
    $('listtitle').textContent = `Every record for ${longMonth(month)}`;
    $('rows').replaceChildren(
      ...(rows.length
        ? rows.map((t) => {
            const on = counts(t, changes);
            return el(
              'tr',
              { class: on ? undefined : 'off' },
              el(
                'td',
                {},
                el('input', {
                  type: 'checkbox',
                  checked: on,
                  'data-t': t.id,
                  'aria-label': `Count ${t.merchant}, ${dollars(t.cents)}`,
                  on: [
                    'change',
                    (e) => {
                      decide(t.id, e.target.checked);
                      again(`[data-t="${t.id}"]`);
                    },
                  ],
                }),
              ),
              el('td', { class: 'when', text: shortDate(t.date) }),
              el('td', { text: t.merchant }),
              el('td', { text: KINDS[t.kind] || label(t.category) }),
              el(
                'td',
                {},
                on && t.cents > 0
                  ? (() => {
                      const s = el(
                        'select',
                        {
                          'aria-label': `Split ${t.merchant}`,
                          'data-p': t.id,
                          on: [
                            'change',
                            (e) => {
                              const n = Number(e.target.value);
                              if (n === 1) decide(t.id, true);
                              else {
                                changes[t.id] = n;
                                save();
                                render();
                              }
                              again(`[data-p="${t.id}"]`);
                            },
                          ],
                        },
                        ...[1, 2, 3, 4, 5, 6].map((n) =>
                          el('option', {
                            value: n,
                            text: n === 1 ? 'Nobody' : `${n - 1} other${n > 2 ? 's' : ''}`,
                          }),
                        ),
                      );
                      s.value = people(t, changes);
                      return s;
                    })()
                  : null,
              ),
              el('td', { class: 'n', text: dollars(on ? mine(t, changes) : t.cents) }),
            );
          })
        : [
            el(
              'tr',
              {},
              el('td', { colspan: 6, text: 'No records match. Clear the search or show everything.' }),
            ),
          ]),
    );
  }
  $('undo').addEventListener('click', () => {
    changes = {};
    save();
    render();
  });
  $('find').addEventListener('input', records);
  $('show').addEventListener('change', records);
  $('export').addEventListener('click', () => {
    const cell = (v) => {
      let s = String(v);
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [
      ['Date', 'Merchant', 'What it is', 'Counted', 'Your cost'],
      ...transactions
        .filter((t) => t.month === month)
        .map((t) => [
          t.date,
          t.merchant,
          KINDS[t.kind] || label(t.category),
          counts(t, changes) ? 'Yes' : 'No',
          mine(t, changes) / 100,
        ]),
    ];
    const u = URL.createObjectURL(
        new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }),
      ),
      a = el('a', { href: u, download: `spending-${month}.csv` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  });
  $('file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = fromCsv(await f.text());
    e.target.value = '';
    if (r.error || !r.transactions.length) {
      $('filemsg').textContent = r.error || 'No dated amounts were found in that file.';
      return;
    }
    own = true;
    changes = {};
    limits = {};
    cut = new Set();
    load(r.transactions);
    $('sample').hidden = false;
    $('filemsg').textContent =
      `${r.transactions.length} records read${r.skipped ? `, ${r.skipped} rows skipped` : ''}. The labels are guesses, so look them over.`;
    render();
    scrollTo({ top: 0 });
  });
  $('sample').addEventListener('click', () => location.reload());
  load(window.DATA.transactions);
  render();
  $('months').scrollLeft = 1e4;
})();
