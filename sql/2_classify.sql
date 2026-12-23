-- Decide what each record really is. The first matching rule wins, so order matters.
CREATE VIEW classified AS
SELECT
  *,
  substr(date, 1, 7) AS month,
  CASE
    -- Not settled yet. It posts as a second record, so counting both would double it.
    WHEN pending = 1 THEN 'pending'
    -- Paying the card. The purchases on the card were already counted.
    WHEN detail = 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT' THEN 'card_payment'
    -- Money moved to another account the same person owns.
    WHEN detail IN ('TRANSFER_OUT_SAVINGS', 'TRANSFER_IN_SAVINGS',
                    'TRANSFER_OUT_ACCOUNT_TRANSFER', 'TRANSFER_IN_ACCOUNT_TRANSFER',
                    'TRANSFER_OUT_INVESTMENT_AND_RETIREMENT_FUNDS', 'TRANSFER_IN_INVESTMENT_AND_RETIREMENT_FUNDS')
      THEN 'own_transfer'
    -- Money in from a payment app could be a friend paying back a share, a gift or a sale. Leave it for a person to decide.
    WHEN cents < 0 AND category = 'TRANSFER_IN' THEN 'unclear_in'
    WHEN cents < 0 AND category IN ('INCOME', 'LOAN_DISBURSEMENTS') THEN 'income'
    -- Money in from a shop is a refund, and it lowers that category.
    WHEN cents < 0 THEN 'refund'
    ELSE 'purchase'
  END AS kind
FROM transactions;
