-- One row per bank record. Amounts keep Plaid's sign: positive is money out, negative is money in.
-- Money is stored in cents so that sums are exact.
CREATE TABLE transactions (
  id          TEXT PRIMARY KEY,
  account     TEXT NOT NULL,
  date        TEXT NOT NULL,
  merchant    TEXT NOT NULL,
  cents       INTEGER NOT NULL,
  pending     INTEGER NOT NULL,
  category    TEXT NOT NULL,
  detail      TEXT NOT NULL
);
