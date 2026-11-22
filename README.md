# Gimble - companion booking platform (v7)

FastAPI + SQLAlchemy backend, dependency-free vanilla-JS PWA frontend (served by the backend).
See **CHANGES.md** for the bugs found in the original upload and everything added.

## Deploying
Read **DEPLOY.md** - it explains why data vanished on hosting platforms and how to run Gimble with permanent storage.

## What's in v4
A swipe-first browsing experience, a redesigned landing page and a polished app shell - see **CHANGES.md** and `docs/screenshots/`. First start generates illustrated demo portraits (takes a few seconds).

## Run locally
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Open http://localhost:8000 (API docs: /docs). Run tests: `python -m pytest tests -q`.

Demo logins (password `DemoPass123!`): `demo@gimble.local` (customer), `aanya@gimble.local` (partner).
Admin: `admin@gimble.local` / the `ADMIN_PASSWORD` in `.env`.
In dev, verification / reset links are returned in the API response and shown in the UI (no email server needed).

Docker: `docker compose up --build` (Postgres included).

## Money model (read this)
Customers pay a membership to send requests, then pay each booking **through Gimble** after the partner accepts. Gimble holds it, credits the partner's wallet 24 h after completion (minus `PLATFORM_FEE_PERCENT`), and the partner withdraws to UPI. **Payouts are sent manually** by your staff (Admin → Payouts → record the UTR) - there is no automatic bank transfer. Holding customer money and paying out third parties may require specific RBI-regulated arrangements (e.g. Razorpay Route / a nodal account); get advice before going live.

## Before a real launch (honest checklist)
1. **Legal**: Terms/Privacy pages are *drafts*. Get an Indian lawyer to review (companionship platforms attract scrutiny - keep the no-sexual-services rule and moderation intact), plus GST/invoicing and DPDP Act compliance.
2. **Set `APP_ENV=production`**: the app refuses to start with default secrets, demo payments or demo seed data.
3. **Razorpay**: add test keys, test checkout, refunds and the webhook (`POST /api/webhooks/razorpay`, events `payment.captured`, `order.paid`, `payment.failed`, `refund.failed`), then live keys. The gateway code follows Razorpay's documented API but has only been tested with simulated responses.
4. **Email**: set `SMTP_*` (e.g. SES/Brevo) and `REQUIRE_VERIFIED_EMAIL=true`.
5. **ID verification** is a manual admin review (files deleted after the decision). Integrate a KYC provider for scale. SEO: the app uses hash routes, so search engines can't index individual pages - for SEO, add server-rendered landing/profile pages.
6. **Scale-out**: rate limiter and chat polling are in-process/simple. Add Redis + WebSockets, Alembic migrations, S3 for photos, HTTPS + a reverse proxy (`TRUST_PROXY=true`), backups, monitoring.
7. **Moderation** is keyword-based - a first line, not a substitute for human review. Staff the admin Reports queue.
8. Auth token lives in localStorage (mitigated by auto-escaping templates + CSP); move to httpOnly cookies + CSRF protection if you want stricter.

## Layout
`backend/app/routers/*` API · `backend/app/moderation.py` content rules · `backend/tests/` · `frontend/js/*` UI modules.

## Manual UPI QR payments (no gateway needed)

Used automatically when Razorpay keys are blank and `UPI_ID` is set (Razorpay stays in the code and takes over if you add keys later).

1. Set `UPI_ID`, `UPI_PAYEE_NAME` in `backend/.env` and **replace `frontend/upi-qr.png` with your own UPI QR image**.
2. Customer clicks Membership / Pay on a booking -> sees the QR, pays the exact amount (typed in their UPI app), then submits the UTR + a screenshot.
3. It appears in **Admin -> Payments**, tagged *Membership* or *Companion booking*, with the expected amount, UTR and screenshot. Check your bank/UPI statement, then **Approve** (membership activates / booking is confirmed) or **Reject** with a reason.
4. Refunds for manually paid bookings wait in the admin Bookings tab as `refund_pending`: send the UPI refund yourself, then click **Mark refunded** and enter its UTR.

Safeguards: the amount is set by the server, UTRs and identical screenshots can't be reused, only admins can see proofs, and a booking isn't auto-cancelled while its proof awaits review.

## SEO

The app is a single-page app on `#/` routes, which search engines can't index as separate pages, so the public site has **server-rendered SEO pages** (`backend/app/seo.py`, copy in `backend/app/seo_content.py`):

- `/hire-a-companion`, `/rent-a-friend`, `/partner-on-rent` (girlfriend / boyfriend / partner on rent: an honest explainer), `/blind-date-alternative`, `/event-plus-one`, `/meet-new-people`, `/safe-meeting-tips`, `/faq`, `/guides`, and `/companions/<city>`.
- Each has its own title, description, canonical URL, Open Graph tags and JSON-LD (Organization, FAQPage, BreadcrumbList). `robots.txt` and `sitemap.xml` are generated.
- API, photos and the payment QR are `noindex`; individual partner profiles are intentionally **not** public.

To go live: set `PUBLIC_URL=https://your-domain` (required in production), set `SEO_CITIES` to cities where you really have partners, then add the site in **Google Search Console** and submit `https://your-domain/sitemap.xml`. Rankings take weeks to months and depend on content and backlinks.

Copy rules: keep pages truthful and matching your Terms (friendly, public, non-sexual). Don't add keyword stuffing, hidden text, fake reviews or "money dating" / adult-service terms: search engines penalise them and payment providers look at how a site describes itself.


## Hire / Get hired (one account, two sides)

- **Signup:** choose *Hire* (find a companion) or *Get hired* (become a partner). Both sides need **photos + a bio**; only partners set rates. Customers finish a short profile on `#/setup` before using the app; partners use the dashboard as before.
- **Every login** shows two options, **Hire** and **Get hired**. You can switch any time from the top bar (`Hiring ⇄` / `Getting hired ⇄`) or Account. Switching only changes the active mode; both profiles are kept. A mode you haven't set up yet starts its own onboarding.
- **Visibility:** in Hire mode you see only partner profiles; in Get hired mode you see only customer profiles (`#/browse` becomes the swipe deck, and browsing other partners is blocked by the API).
- **Partner swipe deck:** left = pass, right = a free fixed intro message is sent: *"Hi <name>! I'm <partner> and I'm interested in being your partner. Hire me and let's explore!"*
- **Customer profiles are admin-approved** (Admin -> Approvals) before partners can see them, and customers can opt out of discovery on `#/setup`.

Safeguards on intros: only approved, available partners can swipe; the message is a server template (no free text, so no phone numbers or links); a daily cap (`INTRO_DAILY_CAP`, default 25); partners can't message again until the customer replies; customers can reply, block or report; only first name, age, city, bio and photos are shown to partners.

## Account details & sign-up visibility

- **Edit your details:** Account -> *Your details* lets people change name, date of birth (age), gender and city (`PATCH /api/auth/profile`; you must stay 18+, names/cities are screened, audit-logged by field name only). *Change email address* needs the current password and re-verifies the new address (`POST /api/auth/change-email`). Bio, photos and rates are edited in My profile (customers) or the dashboard (partners).
- **Sign-up is always one tap away:** on mobile the top bar and bottom bar show **Sign up** for logged-out visitors, the home hero leads with *Create free account*, and the login and sign-up screens each have a full-width button to switch to the other.
