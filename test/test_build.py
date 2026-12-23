import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "scripts"))
import build  # noqa: E402
import plaid_sandbox  # noqa: E402


def tx(id, amount, detailed, primary, date="2026-03-05", merchant="Shop", pending=False):
    return {"transaction_id": id, "account_id": "a", "date": date, "merchant_name": merchant, "amount": amount, "pending": pending,
            "personal_finance_category": {"primary": primary, "detailed": detailed}}


class Classify(unittest.TestCase):
    def kinds(self, *rows):
        return {r["id"]: r["kind"] for r in build.load(rows).execute("SELECT id, kind FROM classified")}

    def test_each_rule(self):
        food = ("FOOD_AND_DRINK_COFFEE", "FOOD_AND_DRINK")
        self.assertEqual(self.kinds(
            tx("buy", 5, *food), tx("back", -5, *food), tx("wait", 5, *food, pending=True),
            tx("card", 90, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT", "LOAN_PAYMENTS"),
            tx("save", 40, "TRANSFER_OUT_SAVINGS", "TRANSFER_OUT"), tx("pay", -900, "INCOME_SALARY", "INCOME"),
            tx("friend", -20, "TRANSFER_IN_TRANSFER_IN_FROM_APPS", "TRANSFER_IN"),
            tx("app", 20, "TRANSFER_OUT_TRANSFER_OUT_FROM_APPS", "TRANSFER_OUT"),
            tx("car", 200, "LOAN_PAYMENTS_CAR_PAYMENT", "LOAN_PAYMENTS")),
            {"buy": "purchase", "back": "refund", "wait": "pending", "card": "card_payment", "save": "own_transfer",
             "pay": "income", "friend": "unclear_in", "app": "purchase", "car": "purchase"})

    def test_cents_are_exact(self):
        db = build.load([tx("a", 0.1, "OTHER_OTHER", "OTHER"), tx("b", 0.2, "OTHER_OTHER", "OTHER")])
        self.assertEqual(build.report(db, "monthly")[0]["real_spending"], 30)

    def test_subscription_price_rise(self):
        rows = [tx(f"s{m}", 10 if m < 5 else 12, "ENTERTAINMENT_MUSIC_AND_AUDIO", "ENTERTAINMENT", f"2026-0{m}-04", "Tunes") for m in range(1, 8)]
        rows += [tx(f"g{m}{i}", 10, "FOOD_AND_DRINK_GROCERIES", "FOOD_AND_DRINK", f"2026-0{m}-1{i}", "Grocer") for m in range(1, 8) for i in (1, 2)]
        self.assertEqual(build.report(build.load(rows), "subscriptions"),
                         [{"merchant": "Tunes", "now_cents": 1200, "old_cents": 1000, "raised_in": "2026-05"}])


class Sync(unittest.TestCase):
    def test_pages_changes_and_removals(self):
        pages = iter([
            {"added": [{"transaction_id": "1", "v": 1}, {"transaction_id": "2", "v": 1}], "modified": [], "removed": [], "next_cursor": "c1", "has_more": True},
            {"added": [], "modified": [{"transaction_id": "1", "v": 2}], "removed": [{"transaction_id": "2"}], "next_cursor": "c2", "has_more": False}])
        self.assertEqual(plaid_sandbox.sync("t", lambda path, **body: next(pages)), [{"transaction_id": "1", "v": 2}])


if __name__ == "__main__":
    unittest.main()
