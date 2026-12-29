# The spreadsheet

[sheet.csv](sheet.csv) is the spreadsheet "who gets what", as the fund has used it since 2022, saved as plain values. It was used for the payments of October 16, 2024 and August 26, 2025. What it says in column H and in column S is what was paid.

Columns are named by letter, A to S, and rows by number, as on the screen. All amounts are in dollars.

| Row | What is in it |
|---|---|
| 1 | The title. |
| 2 | Days. D2, E2, F2: the day on which Call 1, 2 and 3 was due. H2 and N2: the days of the two payments. I2, J2, K2, L2: the day on which the return of that column ends. |
| 3 | H3 and N3: the money from the sale, less the bills of the sale. R3: the Manager's part of the profit. |
| 4 | The headings. |
| 5 to 12 | One row for each person. Row 8 is the Manager. |
| 13 | The sums of the columns. |

## What is typed in

Rows 2 and 3, the codes and names, the commitments in column C, and columns D, E and F: what came in from this person for this call, copied from the bank statements.

## What is worked out

These are the formulas of row 5. The other rows have the same ones, copied down.

| Cell | Heading | Formula |
|---|---|---|
| G5 | Paid in | `=D5+E5+F5` |
| H5 | First payment | `=ROUNDDOWN(H$3*G5/G$13,2)` |
| I5 | Return 2022 | `=ROUNDDOWN(D5*8%*(I$2-D$2)/365,2)` |
| J5 | Return 2023 | `=ROUNDDOWN(((D5+I5)*365+E5*(J$2-E$2))*8%/365,2)` |
| K5 | Return 2024 | `=ROUNDDOWN(((D5+E5+J5)*366+F5*(K$2-F$2)-H5*(K$2-H$2))*8%/365,2)` |
| L5 | Return 2025 | `=ROUNDDOWN((G5-H5+K5)*(L$2-K$2)*8%/365,2)` |
| M5 | Return in all | `=I5+J5+K5+L5` |
| N5 | Second payment: share | `=ROUNDDOWN(N$3*G5/G$13,2)` |
| O5 | Capital back | `=MIN(N5,G5-H5)` |
| P5 | Preferred | `=MIN(N5-O5,M5)` |
| Q5 | Profit | `=N5-O5-P5` |
| R5 | Manager's part | `=ROUNDDOWN(Q5*R$3,2)` |
| S5 | Paid out | `=N5-R5` |

In row 8, R8 is typed in as 0, and S8 is `=N8+R13`.

Where the sum of column H or N came out a few cents below row 3, the missing cents were added by hand at the end of the formula, one each, from the largest amount in column G downward and not to the Manager.
