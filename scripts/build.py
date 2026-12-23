"""Load the transactions into SQLite, run the SQL files and write the data the page reads.

Usage: python3 scripts/build.py
"""
import json
import pathlib
import re
import sqlite3

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load(rows):
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.executescript((ROOT / "sql/1_schema.sql").read_text())
    db.executemany("INSERT INTO transactions VALUES (?,?,?,?,?,?,?,?)", [
        (t["transaction_id"], t["account_id"], t["date"], t["merchant_name"], round(t["amount"] * 100), int(t["pending"]),
         t["personal_finance_category"]["primary"], t["personal_finance_category"]["detailed"]) for t in rows])
    db.executescript((ROOT / "sql/2_classify.sql").read_text())
    return db


def report(db, name):
    text = (ROOT / "sql/3_reports.sql").read_text()
    query = re.search(rf"-- name: {name}\n(.*?);", text, re.S).group(1)
    return [dict(r) for r in db.execute(query)]


def main():
    rows = json.loads((ROOT / "data/plaid_sample.json").read_text())["transactions"]
    db = load(rows)
    data = {
        "transactions": [dict(r) for r in db.execute(
            "SELECT id, account, date, month, merchant, cents, category, kind FROM classified ORDER BY date DESC, id")],
        **{name: report(db, name) for name in ("monthly", "categories", "subscriptions")},
    }
    (ROOT / "data/spending.js").write_text(
        "/* Written by scripts/build.py from the SQL files. */\n(function (root) {\n  const DATA = " + json.dumps(data, separators=(",", ":"))
        + ";\n  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;\n  root.DATA = DATA;\n"
        "})(typeof globalThis !== 'undefined' ? globalThis : this);\n", encoding="utf-8")
    for m in data["monthly"]:
        print(m["month"], f"out {m['money_out'] / 100:>9.2f}  real {m['real_spending'] / 100:>9.2f}")
    for s in data["subscriptions"]:
        print(s)


if __name__ == "__main__":
    main()
