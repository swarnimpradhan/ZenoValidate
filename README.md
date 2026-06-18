# ZenoValidate — Transaction Audit Dashboard

A client-side CRM transaction auditing tool built for retail operations. Upload any CSV transaction log and instantly validate phone numbers, dates, payment modes, and arithmetic totals.

## Features
- 📂 **CSV Upload & Auto-Mapping** — Drag-and-drop or upload any CSV; headers are auto-matched to the schema
- ✅ **Validation Engine** — Phone regex, date format, arithmetic checks, missing field detection
- 📊 **Analytics Dashboard** — Chart.js powered error breakdown and payment mode charts
- 🗂️ **Kanban Audit Board** — Cards organized by Clean / Format Errors / Math Mismatches / Missing Fields
- 📥 **Export Studio** — Download clean CSV, error reports, or split ZIP archives

## Tech Stack
- **HTML5 / CSS3 / Vanilla JS** — No framework dependencies
- **PapaParse** — Client-side CSV parsing
- **Chart.js** — Data visualization
- **JSZip** — Client-side ZIP packaging
- **Lucide Icons** — SVG icon set

## Running Locally
```bash
# From the project folder
python -m http.server 8000
```
Then open: **http://localhost:8000/index.html**

## Project Structure
```
ZenoValidate/
├── index.html              # Main app shell & layout
├── app.js                  # Core validation logic & event handlers
├── style.css               # Premium CRM theme (light/dark modes)
├── test_transactions.csv   # Sample dataset for testing
├── StudentPhoto (1).jpg    # Lead Auditor profile image
└── ...                     # Additional test CSV datasets
```
