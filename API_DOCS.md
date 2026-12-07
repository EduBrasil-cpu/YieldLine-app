# Yieldline Lender API (v1)

Base URL: https://yieldline-live.netlify.app/api/v1

## Authentication
Create a key in the Lender dashboard (API keys). Send it on every call:

    Authorization: Bearer yl_live_xxxxxxxx

A key is shown once. Revoke it from the dashboard at any time. Up to 5 active keys per lender.

## Rules
- You only see traders who have said yes to your institution.
- Every call is written to the trader's audit log, which the trader can read.
- Amounts are in naira. Dates are YYYY-MM-DD.
- Yieldline does not move loan money. You disburse and collect on your own rails and record it here.

## Endpoints

GET /traders
Portfolio of traders who gave you access: score, confidence, trusted sales and volume, outstanding amount, overdue installments, flags.

GET /traders/{trader_id}
Full report: score breakdown, trades with verification status, references, your loans with installments, repayment summary across all lenders, self reported batches.

POST /access-requests
Body: { "phone": "0803xxxxxxx" }
Asks the trader for permission. The reply is the same whether or not the trader exists.

POST /loans
Body:
{
  "trader_id": "uuid",
  "principal": 100000,
  "total_repayable": 110000,
  "disbursed_on": "2026-11-01",
  "purpose": "Maize stock",
  "installments": [
    { "due_date": "2026-12-01", "amount": 55000 },
    { "due_date": "2027-01-01", "amount": 55000 }
  ]
}
Installments must add up to total_repayable.

POST /loans/{loan_id}/repayments
Body: { "amount": 55000, "paid_on": "2026-12-02" }
Applied to the oldest unpaid installment first. The loan becomes repaid when nothing is left.

POST /loans/{loan_id}/status
Body: { "status": "defaulted" }   (or "active")

## Errors
400 rule broken (message explains), 401 bad key, 404 unknown route, 500 server problem.

## How repayments affect the score
An installment counts as on time if fully paid within 5 days of its due date. Repayment history drives the 150 point consistency factor. A defaulted loan caps it at 30.
