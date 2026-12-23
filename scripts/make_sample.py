"""Write a year of invented bank activity in the shape of Plaid's transaction records.

Every merchant and amount is made up. The random seed is fixed, so the file is the same on every run.
Amounts follow Plaid's sign rule: positive is money out of the account, negative is money in.

Usage: python3 scripts/make_sample.py
"""
import calendar
import datetime as dt
import json
import pathlib
import random

rng = random.Random(1216)
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "plaid_sample.json"
MONTHS = [(2025, 12)] + [(2026, m) for m in range(1, 12)]
CHECKING, SAVINGS, CARD = "acct_checking", "acct_savings", "acct_card"
rows = []


def add(day, account, name, amount, detailed, primary, pending=False, pending_of=None):
    row = {
        "transaction_id": f"tx_{len(rows) + 1:04d}",
        "account_id": account,
        "date": day.isoformat(),
        "merchant_name": name,
        "amount": round(amount, 2),
        "iso_currency_code": "USD",
        "pending": pending,
        "pending_transaction_id": pending_of,
        "personal_finance_category": {"primary": primary, "detailed": f"{primary}_{detailed}"},
    }
    rows.append(row)
    return row["transaction_id"]


# name, category, visits per month, low, high
HABITS = [
    ("Juniper Pantry", "GROCERIES", "FOOD_AND_DRINK", 6, 28, 96),
    ("Tomato and Vine", "RESTAURANT", "FOOD_AND_DRINK", 3, 24, 78),
    ("Noodle Lantern", "RESTAURANT", "FOOD_AND_DRINK", 2, 16, 34),
    ("Slow Kettle Coffee", "COFFEE", "FOOD_AND_DRINK", 9, 4, 9),
    ("City Transit Card", "PUBLIC_TRANSIT", "TRANSPORTATION", 4, 20, 33),
    ("Hopper Cab", "TAXIS_AND_RIDE_SHARES", "TRANSPORTATION", 2, 14, 41),
    ("Corner Pharmacy", "PHARMACIES_AND_SUPPLEMENTS", "MEDICAL", 1, 9, 48),
    ("Parcel and Post Market", "ONLINE_MARKETPLACES", "GENERAL_MERCHANDISE", 3, 12, 88),
]
# name, category, day, price, (month of change, new price)
SUBSCRIPTIONS = [
    ("Marquee Stream", "TV_AND_MOVIES", "ENTERTAINMENT", 4, 15.99, ((2026, 6), 18.99)),
    ("Loop Music", "MUSIC_AND_AUDIO", "ENTERTAINMENT", 11, 10.99, None),
    ("Ironworks Gym", "GYMS_AND_FITNESS_CENTERS", "PERSONAL_CARE", 2, 45.00, ((2026, 9), 52.00)),
    ("Halfmoon Mobile", "TELEPHONE", "RENT_AND_UTILITIES", 18, 40.00, None),
    ("Brightline Internet", "INTERNET_AND_CABLE", "RENT_AND_UTILITIES", 21, 60.00, None),
]
ONE_TIME = {
    (2025, 12): [("Paper Lantern Gifts", "GIFTS_AND_NOVELTIES", "GENERAL_MERCHANDISE", 12, 214.60)],
    (2026, 2): [("Northside Dental", "DENTAL_CARE", "MEDICAL", 17, 180.00)],
    (2026, 5): [("Skylark Air", "FLIGHTS", "TRAVEL", 9, 342.80), ("Harbor Inn", "LODGING", "TRAVEL", 23, 296.40)],
    (2026, 8): [("Oak and Rail Furniture", "FURNITURE", "HOME_IMPROVEMENT", 14, 428.00)],
    (2026, 11): [("Fieldcoat Outfitters", "CLOTHING_AND_ACCESSORIES", "GENERAL_MERCHANDISE", 6, 236.50)],
}
REFUNDS = {
    (2026, 1): [("Paper Lantern Gifts", "GIFTS_AND_NOVELTIES", "GENERAL_MERCHANDISE", 6, 58.20)],
    (2026, 8): [("Parcel and Post Market", "ONLINE_MARKETPLACES", "GENERAL_MERCHANDISE", 25, 41.75)],
    (2026, 11): [("Fieldcoat Outfitters", "CLOTHING_AND_ACCESSORIES", "GENERAL_MERCHANDISE", 16, 118.25)],
}

for year, month in MONTHS:
    last = calendar.monthrange(year, month)[1]
    day = lambda d: dt.date(year, month, min(d, last))  # noqa: E731
    first_row = len(rows)

    add(day(1), CHECKING, "Rent", 1450.00, "RENT", "RENT_AND_UTILITIES")
    for d in (15, last):
        add(day(d), CHECKING, "Payroll deposit", -2180.00, "SALARY", "INCOME")
    add(day(20), CHECKING, "Valley Electric", rng.uniform(48, 112), "GAS_AND_ELECTRICITY", "RENT_AND_UTILITIES")

    for name, cat, primary, visits, low, high in HABITS:
        for _ in range(max(1, visits + rng.choice([-1, 0, 0, 1]))):
            add(day(rng.randint(1, last)), CARD, name, rng.uniform(low, high), cat, primary)
    for name, cat, primary, d, price, change in SUBSCRIPTIONS:
        if change and (year, month) >= change[0]:
            price = change[1]
        add(day(d), CARD, name, price, cat, primary)
    for name, cat, primary, d, amount in ONE_TIME.get((year, month), []):
        add(day(d), CARD, name, amount, cat, primary)
    for name, cat, primary, d, amount in REFUNDS.get((year, month), []):
        add(day(d), CARD, name, -amount, cat, primary)

    # Splitting a bill: the whole amount leaves, then a friend sends half back.
    if month % 3 == 2:
        bill = round(rng.uniform(70, 130), 2)
        add(day(13), CHECKING, "Payment app, sent", bill, "TRANSFER_OUT_FROM_APPS", "TRANSFER_OUT")
        add(day(14), CHECKING, "Payment app, received", -round(bill / 2, 2), "TRANSFER_IN_FROM_APPS", "TRANSFER_IN")

    # Two purchases that show up twice: once pending, once posted.
    purchases = [r for r in rows[first_row:] if r["account_id"] == CARD and r["amount"] > 20]
    for r in rng.sample(purchases, 2):
        early = max(dt.date.fromisoformat(r["date"]) - dt.timedelta(days=1), day(1))
        r["pending_transaction_id"] = add(early, CARD, r["merchant_name"], r["amount"],
                                          r["personal_finance_category"]["detailed"].removeprefix(r["personal_finance_category"]["primary"] + "_"),
                                          r["personal_finance_category"]["primary"], pending=True)

    # Money moving between the person's own accounts. Each move has two sides.
    saved = 400.00
    add(day(16), CHECKING, "Transfer to savings", saved, "SAVINGS", "TRANSFER_OUT")
    add(day(16), SAVINGS, "Transfer from checking", -saved, "SAVINGS", "TRANSFER_IN")
    owed = sum(r["amount"] for r in rows[first_row:] if r["account_id"] == CARD and not r["pending"])
    add(day(27), CHECKING, "Card payment", owed, "CREDIT_CARD_PAYMENT", "LOAN_PAYMENTS")
    add(day(27), CARD, "Payment received, thank you", -owed, "CREDIT_CARD_PAYMENT", "LOAN_PAYMENTS")

rows.sort(key=lambda r: (r["date"], r["transaction_id"]))
OUT.write_text(json.dumps({"transactions": rows}, indent=1) + "\n", encoding="utf-8")
print(f"Wrote {len(rows)} transactions to {OUT}")
