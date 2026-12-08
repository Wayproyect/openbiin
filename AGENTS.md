# OpenBIIN Project Rules

This file contains rules and instructions for Antigravity and any other AI agents contributing to this repository.

## Language Requirements
- All communication with users may be in the user's preferred language (e.g., Spanish).
- However, **all files, code, commits, and documentation within the repository MUST be written in English.**

## Data Formatting Guidelines
- The database consists of CSV files located in `functions/data/` and named by the first two digits of the BIN (e.g., `functions/data/21.csv`, `functions/data/41.csv`, `functions/data/59.csv`).
- **Do not create CSV files with other naming conventions.**
- The CSV header and columns must strictly be: `BIN6,Ranges,Issuer,Country,Brand,Type` (no spaces after commas in headers or rows).

### Column Rules
1. **BIN6**: Must be exactly 6 digits.
2. **Ranges**: Represents the rest of the PAN digits. Use the pipe character `|` to separate distinct contiguous blocks. Example: `00-19|50-99`.
3. **Issuer**: The name of the bank or financial institution. Always use **UPPERCASE**, without accents/diacritics, allowing only `A-Z`, `0-9`, spaces, hyphens (`-`), and dots (`.`).
4. **Country**: A 2-letter ISO 3166-1 alpha-2 code (e.g., `US`, `MX`, `ES`).
5. **Brand**: Always use lowercase for brands (e.g., `visa`, `mastercard`, `amex`).
6. **Type**: Always use lowercase. Must be exactly one of: `credit`, `debit`, `prepaid`.

### Updating Data
- **Always keep the CSV files numerically sorted by the `BIN6` column.**
- Before adding a new BIN, check if the `BIN6` already exists. If it does, and you are adding a new sub-range, append the new range to the existing `Ranges` column using a pipe `|` instead of creating a duplicate row.
- Never use commas inside any of the columns. If an `Issuer` name contains a comma, either remove it or encapsulate the entire string in quotes.

## Anonymous Contributions Process
- Users can submit new BINs or corrections anonymously via the web UI modal (`src/components/ContributeModal.jsx`), which writes to the `contributions` collection in Firestore with `status: 'pending'` (validated by `firestore.rules`).
- On the first Tuesday of each month at `14:00 UTC` (one hour before the `15:00 UTC` deploy in `.github/workflows/deploy.yml`), `.github/workflows/sync-contributions.yml` runs `scripts/sync-contributions.js` using `FIREBASE_SERVICE_ACCOUNT`.
- The sync script validates pending entries against the CSV column rules, merges or updates the corresponding `<prefix>.csv` file while keeping `BIN6` numerically sorted, commits any changes, and marks processed documents as `processed` (or `rejected` if invalid).
