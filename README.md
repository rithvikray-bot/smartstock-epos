# SmartStock EPOS

SmartStock is a browser-based retail inventory and electronic point-of-sale prototype for convenience stores. It combines stock management, point-of-sale transactions and explainable replenishment recommendations in one interface.

## Features

- Point of sale, sales history, receipts and transaction voids
- Inventory and barcode lookup, stock receiving and reconciliation
- Demand forecasting, stockout estimates and smart replenishment
- Reorder recommendations, expiry risk and dead-stock alerts
- Suppliers, purchase orders, purchasing optimisation and waste tracking
- Store-level dashboards and analytics, using generated demonstration data

## Run locally

No package installation, API key or build step is required. From this directory run:

```sh
python -m http.server 8000
```

Open http://localhost:8000 in a modern browser. The page loads its fonts from Google Fonts. For camera barcode scanning, use localhost or HTTPS, grant camera permission and use a browser supporting `BarcodeDetector`; manual barcode input is available as a fallback.

## Deploy

### Netlify

Import this repository into Netlify, leave the build command empty and use `.` as the publish directory. The included `netlify.toml` sets the publish directory. Alternatively, drag the extracted project folder into Netlify Drop (https://app.netlify.com/drop).

### GitHub Pages

Create a repository and upload the files at its root. In Settings > Pages, select Deploy from a branch, then `main` and `/ (root)`. Save.

### Git command line

Create an empty repository on GitHub, then run the following from the extracted folder. Replace `YOUR_USERNAME` with your GitHub username.

```sh
git init
git add .
git commit -m "Initial SmartStock EPOS prototype"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/smartstock-epos.git
git push -u origin main
```

## Repository structure

- `index.html` — original application, including embedded CSS, JavaScript and demo data.
- `netlify.toml` — static hosting configuration.
- `.gitignore` — local environment and editor exclusions.
- `README.md` — project documentation.

## Prototype limitations

The supplied application is preserved without changes. It generates demo inventory and sales history; EPOS transactions are stored in browser IndexedDB and some replenishment preferences in localStorage. The application now also saves a device-local state snapshot. No server-side database, production authentication, external POS integration or payment gateway is included. Forecasts and ordering recommendations are deterministic calculations rather than a hosted AI model. Do not use this prototype as the sole system of record for real sales or sensitive customer data.

No software license has been added; the project owner can choose one before publishing.

## Vercel deployment and offline use

Import this GitHub repository into Vercel using the Other framework preset, repository root, no build command and output directory `.`. The included `vercel.json` configures static hosting. Use the public production domain, not a changing preview URL.

1. Open the production URL while connected to the internet.
2. Wait for the "Offline ready" indicator.
3. Disconnect from the network, reload normally and verify that the application opens.
4. Complete a test sale, reload and verify it appears in Sales History.

The service worker caches the single-file app and falls back to it when navigation cannot reach the server. It attempts to refresh the cached HTML whenever online. External fonts may fall back to system fonts. Completed sales are stored locally in IndexedDB. The device snapshot now preserves product catalogue, inventory and related application state across normal reloads. Sales receipts remain in IndexedDB. Browser storage can be cleared or evicted; use one tab and one stable URL. This is not an audited production POS database. No cross-device synchronization, production authentication or remote backup is provided. Offline functionality requires HTTPS or localhost and an initial successful visit. Use one stable production URL for device-local storage.

## AI-assisted development

Use the connected GitHub repository with ChatGPT or a coding agent. Review `AGENTS.md` before making changes. When Vercel is linked to this repo, production-branch commits can trigger production redeployments; use preview branches for larger changes.

## Scanner and thermal receipt setup

- Point of Sale > Scanner input: pair or connect a USB/Bluetooth HID keyboard scanner and configure Enter as the suffix. A matching barcode adds one item to the cart. Unknown barcodes open registration; enter the product name, cost, sale price, stock and SKU. Barcodes retain leading zeros. Use Camera scan on supported browsers with camera permission, or type the code manually.
- After checkout, choose 58 mm or 80 mm and Print receipt. Select the installed thermal printer and matching paper size in the browser/OS print dialog. No silent printing, raw ESC/POS protocol, cash-drawer trigger, card payment integration, or vendor-specific Bluetooth SDK is implemented.
- For offline use, visit the same production URL online once, then confirm offline access. Products and receipts are device-local; hardware compatibility and browser-offline end-to-end testing must be verified on the actual till.
