"""Optional: replace the sample file with test transactions from Plaid's free Sandbox.

Needs a Plaid account. Set PLAID_CLIENT_ID and PLAID_SECRET (the Sandbox secret) first.
This script only ever talks to sandbox.plaid.com, so it cannot reach a real bank account.

Usage: python3 scripts/plaid_sandbox.py
"""
import json
import os
import pathlib
import time
import urllib.request

HOST = "https://sandbox.plaid.com"
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "plaid_sample.json"
FIELDS = ["transaction_id", "account_id", "date", "merchant_name", "amount", "iso_currency_code",
          "pending", "pending_transaction_id", "personal_finance_category"]


def call(path, **body):
    body.update(client_id=os.environ["PLAID_CLIENT_ID"], secret=os.environ["PLAID_SECRET"])
    request = urllib.request.Request(HOST + path, json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def sync(token, post=call):
    """Follow the cursor until Plaid says there is nothing more, applying changes and removals."""
    found, cursor = {}, None
    while True:
        page = post("/transactions/sync", access_token=token, **({"cursor": cursor} if cursor else {}))
        for t in page["added"] + page["modified"]:
            found[t["transaction_id"]] = t
        for t in page["removed"]:
            found.pop(t["transaction_id"], None)
        cursor = page["next_cursor"]
        if not page["has_more"]:
            return list(found.values())


def main():
    if not {"PLAID_CLIENT_ID", "PLAID_SECRET"} <= os.environ.keys():
        raise SystemExit("Set PLAID_CLIENT_ID and PLAID_SECRET to your Plaid Sandbox keys first.")
    public = call("/sandbox/public_token/create", institution_id="ins_109508", initial_products=["transactions"])
    token = call("/item/public_token/exchange", public_token=public["public_token"])["access_token"]
    rows = []
    for _ in range(10):  # Sandbox prepares transactions in the background
        rows = sync(token)
        if rows:
            break
        time.sleep(3)
    if not rows:
        raise SystemExit("Plaid returned no transactions yet. Run the script again in a minute.")
    clean = []
    for t in rows:
        row = {k: t.get(k) for k in FIELDS}
        row["merchant_name"] = t.get("merchant_name") or t.get("name")
        category = t.get("personal_finance_category") or {}
        row["personal_finance_category"] = {"primary": category.get("primary", "OTHER"), "detailed": category.get("detailed", "OTHER_OTHER")}
        clean.append(row)
    OUT.write_text(json.dumps({"transactions": sorted(clean, key=lambda r: r["date"])}, indent=1) + "\n", encoding="utf-8")
    print(f"Saved {len(clean)} sandbox transactions. Now run: python3 scripts/build.py")


if __name__ == "__main__":
    main()
