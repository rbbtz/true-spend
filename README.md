# True Spend

**Your bank says $4,786 left your accounts in November. How much of that did you spend?**

[Open the live demo](https://rbbtz.github.io/true-spend/)

[![Test](https://github.com/rbbtz/true-spend/actions/workflows/test.yml/badge.svg)](https://github.com/rbbtz/true-spend/actions/workflows/test.yml)

![Paper receipt for November with the false charges crossed out](docs/screenshot.png)

The transactions are invented, in the same format Plaid uses for bank data. This is a portfolio project. It does not connect to a bank.

---

## The problem

Adding up every withdrawal overstates what a month cost. In the sample data, November shows $4,786 going out. Real spending was $2,916. Four things cause the gap:

| What is in the total | Amount | Why it is not spending |
|---|---|---|
| Card payment | $1,270.40 | Each purchase was already counted when it was made |
| Transfer to savings | $400.00 | The money still belongs to the person |
| Pending copies | $80.47 | The same purchase is listed while pending and again when final |
| Refunds | $118.25 | The store gave the money back |

A budget built on the first number is wrong by 64 percent before anyone looks at a category.

## Who it is for

**Primary user:** someone with a checking account, a savings account and a credit card who wants one honest number for the month.

**Job to be done:** when the month ends, tell me what it cost and what changed, so I can decide what to adjust.

## What it does

| Feature | Why it is there |
|---|---|
| Starts with the big number and subtracts | People trust a total they can follow |
| Compares each category with its recent average | $649 on food means little without knowing the usual amount |
| Finds subscriptions and price increases | Two of the five went up during the year |
| Asks about money from payment apps | It might be a repaid dinner or a gift, and only the person knows |
| Lets the person count or ignore any record | The rules will sometimes be wrong, and the fix should take one click |
| A limit for each category | Shows what is left to spend and turns coral when a limit is passed |
| Split a purchase | Counts only one share of a dinner or a trip |
| Cross out a subscription | Shows what dropping it would save in a year |
| Search and filter | Finds one record in a long month |
| Your own bank file | Reads a CSV in the browser, labels each record and never uploads or saves it |
| Download the month | A clean list for taxes or a shared budget |

## How the design works

The page is printed in two inks, like a Risograph: near black and coral. Solid ink is money that was spent. Dots are money that moved without being spent, such as transfers and card payments. The two discs in the header are drawn to scale, so the gap between the bank's number and the real one is visible before you read it. The receipt keeps every removed line on show, crossed out in coral with the reason.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## How it works

1. [`scripts/make_sample.py`](scripts/make_sample.py) writes a year of transactions in Plaid's format, using category names from [Plaid's published list](https://plaid.com/documents/pfc-taxonomy-all.csv).
2. [`sql/2_classify.sql`](sql/2_classify.sql) decides what each record is. The rules are in one place, in plain order, with a reason beside each one.
3. [`sql/3_reports.sql`](sql/3_reports.sql) builds the monthly totals, category averages and subscription list.
4. The page recalculates as the person makes changes. A test confirms that it matches the SQL to the cent for all twelve months.

Money is stored in whole cents, so sums never pick up rounding errors.

### Using Plaid's test environment

[`scripts/plaid_sandbox.py`](scripts/plaid_sandbox.py) replaces the sample file with test transactions from Plaid's free Sandbox. It needs your own Plaid keys and only contacts the Sandbox address. Its paging logic is tested with simulated responses. **I have not yet run it against Plaid itself.**

## Decisions and tradeoffs

- **Unclear money is a question, not a guess.** Calling every incoming app payment a refund would hide spending. Calling none of them refunds would overstate it.
- **Refunds count in the month they arrive.** That matches the bank statement. The cost is that a December purchase refunded in January makes December look high.
- **A subscription means one charge a month for at least six months, with no more than one price change.** This misses annual plans and anything new.
- **Payment app transfers count as spending.** Most are shared bills, but some are not, so each one can be switched off.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** share of people who say the monthly total matches what they believe they spent
- **Quality:** share of records the person has to correct, tracked by rule
- **Guardrail:** real purchases wrongly left out, since a total that is too low does more harm than one that is too high

## What I would do next

1. Test the opening screen with five people, using their own statements on paper.
2. Learn from corrections, so changing one record offers to change similar ones.
3. Match a refund to its original purchase and let the person choose which month it belongs to.

## Run it

Download the folder and open `index.html`. There is nothing to install.

To rebuild the data and run the tests, with Python 3.9 or later and Node 20 or later:

```
python3 scripts/make_sample.py
python3 scripts/build.py
npm test
```

```
index.html          the page
src/                page logic and styles
sql/                table, classification rules and reports
scripts/            sample data, SQLite build, optional Plaid Sandbox download
data/               the generated sample
test/               tests in JavaScript and Python
```

Built with Python, SQL (SQLite), JavaScript, HTML and CSS, with no frameworks.

## Quality checks

GitHub Actions runs these on every change:

| Check | Tool |
|---|---|
| Code style and common mistakes | [Biome](https://biomejs.dev) |
| Calculations | Node's built-in test runner and Python unittest |
| Every page in a real browser, at desktop and phone size | [Playwright](https://playwright.dev) |
| Accessibility rules, WCAG 2.1 AA | [axe](https://github.com/dequelabs/axe-core) |

```
npm install
npm run lint
npm test
npm run e2e
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. More of my projects are on [my GitHub profile](https://github.com/rbbtz).

MIT License.
