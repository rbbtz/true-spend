-- name: monthly
-- From "all money out" to real spending, one row per month.
SELECT
  month,
  SUM(CASE WHEN cents > 0 THEN cents ELSE 0 END)                             AS money_out,
  SUM(CASE WHEN cents > 0 AND kind = 'card_payment' THEN cents ELSE 0 END)   AS card_payment,
  SUM(CASE WHEN cents > 0 AND kind = 'own_transfer' THEN cents ELSE 0 END)   AS own_transfer,
  SUM(CASE WHEN cents > 0 AND kind = 'pending' THEN cents ELSE 0 END)        AS pending,
  SUM(CASE WHEN kind = 'refund' THEN -cents ELSE 0 END)                      AS refund,
  SUM(CASE WHEN kind IN ('purchase', 'refund') THEN cents ELSE 0 END)        AS real_spending
FROM classified
GROUP BY month
ORDER BY month;

-- name: categories
-- Real spending by category, compared with the average of up to three earlier months.
WITH months AS (SELECT DISTINCT month FROM classified),
     groups AS (SELECT DISTINCT category FROM classified WHERE kind IN ('purchase', 'refund')),
     totals AS (
       SELECT m.month, g.category, COALESCE(SUM(c.cents), 0) AS cents
       FROM months m CROSS JOIN groups g
       LEFT JOIN classified c ON c.month = m.month AND c.category = g.category AND c.kind IN ('purchase', 'refund')
       GROUP BY m.month, g.category
     )
SELECT
  month, category, cents,
  ROUND(AVG(cents) OVER (PARTITION BY category ORDER BY month ROWS BETWEEN 3 PRECEDING AND 1 PRECEDING)) AS usual_cents
FROM totals
ORDER BY month, cents DESC;

-- name: subscriptions
-- A subscription is one charge a month from the same merchant, for at least six months, at a price that rarely changes.
WITH charges AS (
  SELECT merchant, month, MAX(cents) AS cents, COUNT(*) AS n, MAX(date) AS date
  FROM classified WHERE kind = 'purchase' AND detail <> 'RENT_AND_UTILITIES_RENT'
  GROUP BY merchant, month
),
steady AS (
  SELECT merchant FROM charges
  GROUP BY merchant
  HAVING COUNT(*) >= 6 AND MAX(n) = 1 AND COUNT(DISTINCT cents) <= 2
),
history AS (
  SELECT merchant, month, date, cents, LAG(cents) OVER (PARTITION BY merchant ORDER BY month) AS before_cents
  FROM charges WHERE merchant IN (SELECT merchant FROM steady)
)
SELECT
  merchant,
  (SELECT cents FROM history x WHERE x.merchant = h.merchant ORDER BY month DESC LIMIT 1) AS now_cents,
  MAX(CASE WHEN cents > before_cents THEN before_cents END) AS old_cents,
  MAX(CASE WHEN cents > before_cents THEN month END)        AS raised_in
FROM history h
GROUP BY merchant
ORDER BY now_cents DESC;
