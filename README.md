# RollCall — Student Attendance Tracker

A fast, mobile-first, offline-ready attendance and monthly reporting web app designed for teachers in Cambodia. Supports natural **Khmer (ខ្មែរ)** and **English**, works offline in class, and exports manager-ready monthly reports in a few taps.

## Features

- **Today Roll-Call** — Quick List with swipe gestures (right = Present, left = Absent + Undo), one-by-one Roll-Call mode, Mark All Present with undo, pre-logged permissions, late minutes, reasons/notes, cancelled/holiday session toggles, and celebration banners with streaks.
- **Progress Analytics** — Monthly attendance trends (Recharts), KPI strip, "Needs Attention" follow-up flags, student profile drawer with calendar heatmap and customizable parent follow-up templates.
- **Monthly Reports** — Mobile compact student cards (`< 640px`), sticky-column desktop table, Telegram auto-split copy, formal multi-sheet Excel (`.xlsx`) workbook export (Executive Summary, Student Table, and Daily Attendance Matrix), UTF-8 CSV export (with spreadsheet formula sanitization), direct multi-page A4 `.pdf` export and save/share on iOS (Safari & installed PWA), Android, and desktop with full Khmer script support, full-screen A4 PDF Print Preview modal (dark-mode immune) with Cambodian school signature lines, and month locking.
- **Classes & Rosters** — Create/edit/archive classes (for term transitions), search students, bulk import up to 200 names with duplicate warnings, and archive/restore history safely.
- **Offline-First Cloud Sync + Local Mode** — Firebase Authentication (Email/Password + Google Sign-In) with Firestore persistent offline cache, or zero-setup Local Offline Mode (IndexedDB).
- **Classroom Privacy & Security** — 4–6 digit local Classroom PIN Lock (locks on launch/reload and after inactivity, exponential brute-force lockout), tap-to-reveal privacy blur, PIN-stripped JSON backups with pre-restore/pre-clear safety downloads, and strict Firestore rules.
- **Installable PWA** — Web App Manifest, custom app icons, offline app-shell caching, in-app install button, and update refresh toast.

## Tech Stack

- **React 19** + **TypeScript** + **Vite 8**
- **Tailwind CSS v4** ("Classroom Stickers" design tokens, light & dark modes)
- **Firebase v10+ Modular SDK** (Auth + Firestore with persistent multi-tab cache)
- **IndexedDB** local fallback layer
- **Recharts** (lazy-loaded on Progress & Reports tabs) & **Lucide Icons**
- **Vitest** for unit tests

## Screenshots

> _Add mobile and desktop screenshots here (e.g., `docs/today-km.png`, `docs/reports-dark.png`)._

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables** (optional — required only for Cloud Sync):
   Copy `.env.example` to `.env` and fill in your Firebase Web App credentials:
   ```env
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
   Without these variables, RollCall runs seamlessly in **Local Offline Mode** using IndexedDB.

3. **Run locally:**
   ```bash
   npm run dev
   ```

4. **Build, lint, and test:**
   ```bash
   npm run build
   npm run lint
   npm test
   ```

## Firebase Console & Security Rules Setup

1. In [Firebase Console](https://console.firebase.google.com), open your project.
2. Go to **Build → Authentication → Get started** and enable **Email/Password** and **Google** under **Sign-in method**.
3. Under **Authentication → Settings → Authorized domains**, add your preview and production domains.
4. Go to **Build → Firestore Database → Create database** (production mode).
5. Paste the contents of [`firestore.rules`](./firestore.rules) into the **Rules** tab and click **Publish**.

## Security Model

- **Strict tenant isolation**: Every Firestore document lives under `users/{uid}/...` and rules allow access only when `request.auth.uid == uid`, with default deny elsewhere.
- **Schema & lock enforcement**: `firestore.rules` validates document IDs, status enums, string length limits (matching UI `maxLength`), list bounds, and blocks attendance/session edits when `monthLocks/{YYYY-MM}` is locked.
- **Classroom PIN lock**: Stored as a salted SHA-256 hash, enforced immediately on launch/reload and after inactivity (`visibilitychange`), with exponential lockout persisted in `localStorage`. On cloud accounts, "Forgot PIN" requires re-authentication and never wipes cloud data.
- **Safe backups**: Exported JSON files strip `pinHash`, `pinSalt`, and `pinLength`. Restoring validates file size (≤ 10 MB), IDs, statuses, and lengths while preserving the current device's PIN and automatically downloading a safety backup first.
- **Local mode notice**: Data stored in Local Offline Mode (IndexedDB) is not encrypted on disk. Avoid storing sensitive details on shared devices and download JSON backups regularly.
- **Output hardening**: CSV exports neutralize formula injection prefixes (`=`, `+`, `-`, `@`, tab, CR), and `index.html` declares a Content-Security-Policy meta tag restricting origins.
