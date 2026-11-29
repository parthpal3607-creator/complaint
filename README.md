# ResolveHub — Online Complaint Management System (OCMS)

A complete, production-style **Online Complaint Management System** built strictly with **HTML5, CSS3, and Vanilla JavaScript (ES6)** — **no Node.js, no npm, and no external CDNs required**.

## Features
- **Dashboard Overview**: Live KPI cards, SLA alerts, status breakdown progress bars, and recent tickets table.
- **Structured Complaint Submission**: Category & dynamic sub-category selection, automatic department & officer routing, priority-based SLA deadline calculation (`Critical`: 4h, `High`: 24h, `Medium`: 48h, `Low`: 72h), attachment preview (up to 500 KB), anonymous reporting toggle, and instant Ticket ID generation (`OCMS-YYYY-XXXX`).
- **Real-Time Ticket Tracking**: Search by Ticket ID or email, visual 5-stage progress stepper, complete audit trail, follow-up comments, and printable ticket receipt.
- **Complaints Directory**: Search, multi-criteria filtering (category, status, priority), sorting, pagination, CSV export, lossless JSON backup & restore, and demo data reset.
- **Role-Based Access Demo**: Instant switching or sign-in across **Citizen**, **Support Officer**, and **Administrator** roles, plus citizen account registration.
- **Offline HTML5 Canvas Analytics**: Status Donut Chart, Category Bar Chart, Priority Breakdown Chart, 7-Day Submission vs. Resolution Trend Chart, and Department Performance Table.
- **Notifications & Dark/Light Theme**: Activity bell with unread counter and persistent light/dark mode toggle.

## How to Run (No Node.js Required)
1. Simply double-click `index.html` to open it directly in **Google Chrome**, **Microsoft Edge**, or **Firefox**.
2. Or serve locally using any lightweight static server (e.g., VS Code Live Server).

## Project Files
- `index.html` — Application shell and semantic views/modals
- `css/styles.css` — Responsive CSS3 design system with light/dark themes and print styles
- `js/data.js` — Domain configuration, SLA matrix, seed records, and `localStorage` persistence manager
- `js/charts.js` — Pure HTML5 Canvas 2D chart rendering module
- `js/app.js` — Main application controller, validation, workflow transitions, and exports
- `report/OCMS_Project_Report.html` & `report/OCMS_Project_Report.pdf` — Complete 100-page academic & engineering project report
