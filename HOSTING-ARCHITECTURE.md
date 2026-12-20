# Steinberg Swiss Finance — Hosting & File Architecture

This document explains **how the site is hosted**, **what every file does**, and **how the pieces interact**.

---

## 1. Where the site is hosted

### 1.1 Live URLs

| URL | What it is |
| --- | --- |
| `https://steinbergswiss.com` | Custom domain (canonical site) |
| `https://steinbergswiss.github.io` | GitHub user/root site (account root) |
| `https://steinbergswiss.github.io/steinberg-swiss-finance/` | GitHub Pages project site |

All three serve the same single-file app build (`dist/index.html`).

### 1.2 GitHub

| Repo | Role |
| --- | --- |
| `steinbergswiss/steinberg-swiss-finance` | Source code + GitHub Actions Pages deployment |
| `steinbergswiss/steinbergswiss.github.io` | User site — holds a synced copy of `dist/` |

### 1.3 GitHub Pages + Actions

- `.github/workflows/deploy.yml` runs on every push to `main`:
  1. `npm ci`
  2. `npm run build` → Vite produces **one** self-contained file: `dist/index.html`
     (all JS, CSS, fonts and images are inlined by `vite-plugin-singlefile`)
  3. `actions/upload-pages-artifact` uploads `dist/`
  4. `actions/deploy-pages` publishes it
- The **root site** (`steinbergswiss.github.io`) is a separate repo; the same
  `dist/index.html` is copied there (without the `CNAME` file) whenever the app
  changes, so all URLs stay in sync.

### 1.4 Custom domain (`steinbergswiss.com`)

- DNS is managed by **Cloudflare**:
  - Apex `A` records → GitHub Pages IPs
    (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`)
  - `www` `CNAME` → `steinbergswiss.github.io`
- GitHub Pages serves the domain because:
  - The repository's Pages settings have the custom domain set, and
  - a `CNAME` file containing `steinbergswiss.com` is placed at the root of the
    published artifact (`public/CNAME` → copied into `dist/` by Vite).

### 1.5 Supabase (shared database)

Free-tier Supabase project (`ref: xtrbmxhfqjonuczoksew`) provides everything
server-side:

| Supabase part | Purpose |
| --- | --- |
| Postgres table `app_rows` | One row per record (`kind` + `id` + `data jsonb`). Users, transactions, tickets, cards, settings, counter, etc. live here as individual rows. |
| Postgres table `app_seq` + function `next_seq(kind)` | **Atomic ID allocation in the database** — every new record gets its ID from here, so two devices can never create the same ID. |
| Table `app_state` | Legacy single-row storage (kept for history; no longer used by the app). |
| Storage bucket `images` | Public profile-picture uploads (anon read/write via RLS policies). |
| Edge Function `send-contact-email` | Sends real emails through Gmail SMTP. The SMTP app password lives in Supabase **secrets**, never in the frontend. |

### 1.6 Third-party services embedded in the page

- **Smartsupp** — chat bubble (hidden automatically for admin sessions).
- **Google Translate (gtx endpoint)** with MyMemory fallback — in-place page
  translation; no redirects, so the session is never lost.
- **Gmail SMTP** — outgoing email via the Supabase Edge Function.

---

## 2. File architecture

```
Steinberg Swiss Finance/
├── index.html                     # Vite entry — becomes the single-file build
├── package.json                   # scripts: dev / build / preview
├── vite.config.js                 # React + singlefile plugins, base './', build stamp
├── public/
│   └── CNAME                      # steinbergswiss.com (copied into dist by Vite)
├── .github/workflows/deploy.yml   # GitHub Pages deploy pipeline
├── dist/
│   └── index.html                 # THE built app — one file, double-clickable
└── src/
    ├── main.jsx                   # React root: ErrorBoundary → StoreProvider → HashRouter → App
    ├── App.jsx                    # All routes + language/route-restore effects
    │
    ├── components/
    │   ├── layout.jsx             # Brand, PublicHeader/Footer, AppShell (customer/admin shell),
    │   │                          # FlashHost (notifications), RequireRole (route guard)
    │   ├── ui.jsx                 # Field, Alert, Modal, badges, empty states
    │   ├── LanguageSelect.jsx     # Language dropdown (in-place translation)
    │   ├── CountrySelect.jsx      # Searchable country + dial-code dropdown
    │   └── SuccessOverlay.jsx     # Full-page transfer-success animation
    │
    ├── lib/
    │   ├── banking.js             # ALL banking rules & mutations (validation, transfers,
    │   │                          # wires, signup, tickets, suspend, adjust funds, …)
    │   ├── store.jsx              # State + session context; localStorage cache;
    │   │                          # Supabase per-row sync; suspend polling
    │   ├── supabase.js            # Supabase client (public anon key)
    │   ├── uploadImage.js         # Browser compression → WebP → Storage upload
    │   ├── mailer.js              # Calls the email Edge Function
    │   ├── translate.js           # In-place page translation (fetch-based)
    │   └── format.js              # Money + date formatting
    │
    ├── data/
    │   ├── seed.js                # Seed users, transactions, settings (SEED_VERSION)
    │   └── countries.js           # All countries + dial codes + flags
    │
    ├── pages/
    │   ├── public/                # Home, About, Contact, Rates, SignIn, Register
    │   ├── customer/              # Dashboard, Accounts, Transactions(+Detail),
    │   │                          # Transfer, Deposit, Wire, Beneficiaries, Cards,
    │   │                          # Statements, Tickets(+Detail), Profile
    │   └── admin/                 # Dashboard, Users, Accounts, Deposits,
    │                              # WireTransfers, Transactions(+Detail),
    │                              # PendingTransfers, Notices, Settings
    │
    └── styles/
        └── design.css             # All styling (Webflow Banca-derived tokens, responsive rules)
```

---

## 3. How the pieces interact

### 3.1 Page load (any URL)

```
Browser → https://steinbergswiss.com
   │  Cloudflare DNS → GitHub Pages
   ▼
dist/index.html (single file: HTML + inlined JS/CSS/fonts/images)
   │
   ├─ Boot loader (spinning SS logo + progress bar) shows while JS executes
   ├─ Smartsupp chat script loads (external, async)
   ├─ React mounts:
   │     main.jsx → ErrorBoundary → StoreProvider → HashRouter → App
   │
   ▼
StoreProvider:
   1. Loads cached state from localStorage (instant UI)
   2. Hydrates from Supabase `app_rows` (per-record rows) — cloud wins
   3. Session restored from localStorage (`steinberg-session-v1`)
   4. Starts the 6-second poll of the signed-in user's own row
      (detects admin suspension / changes)
   ▼
HashRouter renders the route:
   - Public pages → PublicLayout
   - #/app/* → RequireRole(customer) → AppShell → page
   - #/admin/* → RequireRole(admin) → AppShell → page
```

### 3.2 Every user action (transfer, signup, adjust funds, ticket…)

```
Page component
   ▼
banking.js  (the only place money logic lives)
   1. Validates with PHP-parity rules
   2. Allocates new record IDs from the database: supabase.rpc('next_seq', kind)
   3. Builds the new state (ledger rows, balances, statuses)
   ▼
store.jsx apply(result)
   ├─ Updates React state (UI re-renders instantly)
   ├─ Saves full state to localStorage (offline cache)
   └─ Debounced sync (800 ms) pushes ONLY the changed rows:
        upsert changed/new rows into Supabase app_rows
        delete only rows that were explicitly removed
```

This per-row sync is why **a stale device can no longer erase another
account** — it only touches rows it knows about.

### 3.3 Login & session

```
SignIn.jsx
   Step 1: email + password  → store.verifyCredentials()
   Step 2: 4-digit passcode  → store.signInWithPin()
   ▼
session { userId, role } stored in localStorage
   ▼
Every protected route is wrapped by RequireRole
   - wrong role      → redirected
   - suspended user  → alert + automatic sign-out (poll detects it within ~6 s)
```

### 3.4 Emails

```
Contact form / Signup / Transfers / Wire approvals / Password reset
   ▼
mailer.js sendEmail() → POST to Edge Function send-contact-email
   ▼
Edge Function (Supabase, server-side only)
   ├─ reads SMTP_APP_PASSWORD from Supabase secrets
   └─ nodemailer → smtp.gmail.com → sends as support@steinbergswiss.com
```

### 3.5 Profile pictures

```
<input type="file"> (signup / profile / admin user edit)
   ▼
uploadImage.js compressAndUploadImage()
   1. browser-image-compression (max 0.5 MB, 1920 px, WebP)
   2. uploads to Supabase Storage bucket "images" (public, anon RLS)
   ▼
Returns the public URL → stored in the user record → shown in header/dashboard
```

### 3.6 Translation

```
LanguageSelect (every header)
   ▼
translate.js translateDom(lang)
   ├─ collects visible text nodes
   ├─ translates via translate.googleapis.com (gtx), MyMemory as fallback
   └─ replaces text in place — NO redirect, NO new tab, session survives
   ▼
App.jsx re-applies the chosen language after every route change
```

### 3.7 Deployment pipeline

```
git push main (project repo)
   ▼
GitHub Actions (.github/workflows/deploy.yml)
   npm ci → vite build → upload artifact → deploy Pages
   ▼
Live at steinbergswiss.com + project URL
   ▼
dist/index.html is also copied to the user-site repo
(steinbergswiss.github.io) so the account root serves the same build
```

---

## 4. Security model (what is public vs secret)

| Item | Where | Exposure |
| --- | --- | --- |
| Supabase anon key | `src/lib/supabase.js` (in the bundle) | Public by design — restricted by RLS policies |
| SMTP app password | Supabase secrets (Edge Function only) | Server-side only, never in the frontend |
| GitHub PAT | used only in push commands | Never committed, never in git config |
| Customer passwords/passcodes | inside the shared database rows | Demo-level only — a real deployment must hash them server-side |

---

## 5. Key design decisions

1. **One file, three URLs** — `vite-plugin-singlefile` makes `dist/index.html`
   self-contained, so the same build works on GitHub Pages, the root site and
   the custom domain.
2. **HashRouter** — `#/...` routes need no server rewrites on static hosting.
3. **Per-row cloud storage** — fixed the "account disappeared" bug caused by
   last-write-wins whole-state overwrites.
4. **Database-allocated IDs** — `next_seq()` makes simultaneous signups
   collision-proof.
5. **Server-side mail** — SMTP credentials never touch the browser.
6. **In-place translation** — keeps visitors signed in while translating.
