// fund/ledger.json, for the browser. A test compares the two.
export const LEDGER = `{
  "fund": {
    "name": "Pellwick Mill Fund I, L.P.",
    "manager": "PMM",
    "register": [
      { "code": "DAL", "name": "Dalia Renwick", "commitment_cents": 30000000 },
      { "code": "FEN", "name": "Fennimore Oyelaran", "commitment_cents": 40000000 },
      { "code": "KOR", "name": "Korrin Vasquez-Thiele", "commitment_cents": 15000000 },
      { "code": "PMM", "name": "Pellwick Mill Management LLC", "commitment_cents": 10000000 },
      { "code": "QUE", "name": "Quenby Family Trust", "commitment_cents": 100000000 },
      { "code": "SAN", "name": "Ives and Perpetua Sandoval", "commitment_cents": 30000000 },
      { "code": "TOL", "name": "Tolliver Boat Yard, Inc.", "commitment_cents": 75000000 },
      { "code": "WIL", "name": "Wilhelmina Okafor-Dunn", "commitment_cents": 125000000, "side_letter": { "carry_bps": 1250, "from": "2025-01-01" } }
    ]
  },
  "ledger": {
    "calls": [
      { "id": "C1", "due": "2022-03-15", "note": "To buy the share in Ostlerby Kiln Works" },
      { "id": "C2", "due": "2023-02-01", "note": "To buy the share in Fenwether Bottling" },
      { "id": "C3", "due": "2024-04-10", "note": "Management fee and running costs, and more shares in Fenwether Bottling" },
      { "id": "C4", "due": "2026-03-02", "note": "Management fee and running costs, and a new roof for Fenwether Bottling" }
    ],
    "payments": [
      { "call": "C1", "person": "PMM", "received": "2022-03-11", "amount_cents": 4000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "DAL", "received": "2022-03-15", "amount_cents": 12000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "FEN", "received": "2022-03-15", "amount_cents": 16000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "QUE", "received": "2022-03-15", "amount_cents": 40000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "SAN", "received": "2022-03-15", "amount_cents": 12000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "TOL", "received": "2022-03-15", "amount_cents": 30000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "WIL", "received": "2022-03-15", "amount_cents": 50000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "KOR", "received": "2022-03-18", "amount_cents": 6000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "QUE", "received": "2023-01-27", "amount_cents": 30000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "DAL", "received": "2023-02-01", "amount_cents": 9000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "FEN", "received": "2023-02-01", "amount_cents": 12000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "KOR", "received": "2023-02-01", "amount_cents": 4500000, "late_charge_cents": 0 },
      { "call": "C2", "person": "PMM", "received": "2023-02-01", "amount_cents": 3000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "SAN", "received": "2023-02-01", "amount_cents": 9000000, "late_charge_cents": 0 },
      { "call": "C2", "person": "WIL", "received": "2023-02-01", "amount_cents": 37500000, "late_charge_cents": 0 },
      { "call": "C2", "person": "TOL", "received": "2023-03-20", "amount_cents": 22781250, "late_charge_cents": 281250 },
      { "call": "C3", "person": "QUE", "received": "2024-03-28", "amount_cents": 15000000, "late_charge_cents": 0 },
      { "call": "C3", "person": "FEN", "received": "2024-04-09", "amount_cents": 2400000, "late_charge_cents": 0 },
      { "call": "C3", "person": "DAL", "received": "2024-04-10", "amount_cents": 2250000, "late_charge_cents": 0 },
      { "call": "C3", "person": "KOR", "received": "2024-04-10", "amount_cents": 2250000, "late_charge_cents": 0 },
      { "call": "C3", "person": "PMM", "received": "2024-04-10", "amount_cents": 1500000, "late_charge_cents": 0 },
      { "call": "C3", "person": "SAN", "received": "2024-04-10", "amount_cents": 4500000, "late_charge_cents": 0 },
      { "call": "C3", "person": "TOL", "received": "2024-04-10", "amount_cents": 11250000, "late_charge_cents": 0 },
      { "call": "C3", "person": "WIL", "received": "2024-04-10", "amount_cents": 18750000, "late_charge_cents": 0 },
      { "call": "C3", "person": "FEN", "received": "2024-05-20", "amount_cents": 3600000, "late_charge_cents": 0 },
      { "call": "C4", "person": "WIL", "received": "2026-02-26", "amount_cents": 12500000, "late_charge_cents": 0 },
      { "call": "C4", "person": "DAL", "received": "2026-03-02", "amount_cents": 3000000, "late_charge_cents": 0 },
      { "call": "C4", "person": "FEN", "received": "2026-03-02", "amount_cents": 4000000, "late_charge_cents": 0 },
      { "call": "C4", "person": "PMM", "received": "2026-03-02", "amount_cents": 1000000, "late_charge_cents": 0 },
      { "call": "C4", "person": "QUE", "received": "2026-03-02", "amount_cents": 10000000, "late_charge_cents": 0 },
      { "call": "C4", "person": "TOL", "received": "2026-03-02", "amount_cents": 7500000, "late_charge_cents": 0 },
      { "call": "C4", "person": "KOR", "received": "2026-03-06", "amount_cents": 1500000, "late_charge_cents": 0 },
      { "call": "C4", "person": "SAN", "received": "2026-03-09", "amount_cents": 3000000, "late_charge_cents": 0 }
    ],
    "expenses": [
      { "id": "E01", "date": "2022-04-20", "kind": "management_fee", "amount_cents": 6375000, "paid_from": "contributions", "note": "Management fee 2022" },
      { "id": "E02", "date": "2022-06-02", "kind": "legal", "amount_cents": 1480000, "paid_from": "contributions", "note": "Papers for Ostlerby Kiln Works" },
      { "id": "E03", "date": "2023-03-24", "kind": "management_fee", "amount_cents": 8500000, "paid_from": "contributions", "note": "Management fee 2023" },
      { "id": "E04", "date": "2023-06-30", "kind": "audit", "amount_cents": 910000, "paid_from": "contributions", "note": "Audit of the books for 2022" },
      { "id": "E05", "date": "2024-04-22", "kind": "management_fee", "amount_cents": 8500000, "paid_from": "contributions", "note": "Management fee 2024" },
      { "id": "E06", "date": "2024-06-28", "kind": "audit", "amount_cents": 945000, "paid_from": "contributions", "note": "Audit of the books for 2023" },
      { "id": "E07", "date": "2024-10-09", "kind": "sale", "amount_cents": 3825000, "paid_from": "proceeds", "note": "Broker, first sale of Ostlerby Kiln Works" },
      { "id": "E08", "date": "2024-10-16", "kind": "bank", "amount_cents": 4550, "paid_from": "proceeds", "note": "Transfers to eight accounts" },
      { "id": "E09", "date": "2024-11-22", "kind": "legal", "amount_cents": 121000, "paid_from": "contributions", "note": "Letter for Ms. Okafor-Dunn" },
      { "id": "E10", "date": "2025-06-27", "kind": "audit", "amount_cents": 968000, "paid_from": "contributions", "note": "Audit of the books for 2024" },
      { "id": "E11", "date": "2025-08-14", "kind": "sale", "amount_cents": 6140000, "paid_from": "proceeds", "note": "Broker, second sale of Ostlerby Kiln Works" },
      { "id": "E12", "date": "2025-08-19", "kind": "legal", "amount_cents": 987525, "paid_from": "proceeds", "note": "Papers for the second sale" },
      { "id": "E13", "date": "2025-08-26", "kind": "bank", "amount_cents": 4550, "paid_from": "proceeds", "note": "Transfers to eight accounts" },
      { "id": "E14", "date": "2026-03-20", "kind": "management_fee", "amount_cents": 8500000, "paid_from": "contributions", "note": "Management fee 2026" },
      { "id": "E15", "date": "2026-06-30", "kind": "audit", "amount_cents": 992000, "paid_from": "contributions", "note": "Audit of the books for 2025" },
      { "id": "E16", "date": "2026-10-05", "kind": "tax", "amount_cents": 418775, "paid_from": "proceeds", "note": "Tax filing after the second sale" },
      { "id": "E17", "date": "2026-11-18", "kind": "travel", "amount_cents": 318460, "paid_from": "proceeds", "note": "Three trips to the buyer of Fenwether Bottling" },
      { "id": "E18", "date": "2026-12-14", "kind": "sale", "amount_cents": 2790000, "paid_from": "proceeds", "note": "Broker, sale of a part of Fenwether Bottling" },
      { "id": "E19", "date": "2026-12-18", "kind": "legal", "amount_cents": 736250, "paid_from": "proceeds", "note": "Papers for the sale of a part of Fenwether Bottling" }
    ],
    "distributions": [
      { "id": "D1", "notice_date": "2024-10-02", "pay_date": "2024-10-16", "proceeds_cents": 191248036, "note": "First sale of Ostlerby Kiln Works", "paid": { "DAL": 12128325, "FEN": 17736046, "KOR": 6651016, "PMM": 4434011, "QUE": 44340114, "SAN": 13302033, "TOL": 33401799, "WIL": 55425142 } },
      { "id": "D2", "notice_date": "2025-08-11", "pay_date": "2025-08-26", "proceeds_cents": 338691507, "note": "Second sale of Ostlerby Kiln Works", "paid": { "DAL": 20361692, "FEN": 29696903, "KOR": 11136338, "PMM": 25120416, "QUE": 74242257, "SAN": 22272677, "TOL": 55926328, "WIL": 92802821 } }
    ]
  },
  "distribution": { "id": "D3", "notice_date": "2026-12-21", "pay_date": "2027-01-08", "proceeds_cents": 148620291, "note": "Sale of a part of Fenwether Bottling" }
}`;
