# RNR BIGBIKES RENTAL — Website Handover

Last updated: **14 December 2026**

This document is for **whoever takes care of rnrbigbikesrental.com next**: a new developer, a new Claude Code account, or the owner. It covers:
- what the site is made of
- where everything lives and who needs access
- how to change things safely
- where the site stands now and what's left to do

> ⚠️ **This file is public.** The code is on a public GitHub repository, so anyone can read this file.
> **Never put passwords, keys, tokens, the Staff page link, or customer details here.**
> Those go in the **private** handover notes (`HANDOVER-PRIVATE`), which the owner keeps in their own Google Drive or password manager. Section 2 says what belongs there.

---

## 1. The 2-minute summary

| What | Where | Notes |
|---|---|---|
| **Website** | https://rnrbigbikesrental.com | Plain HTML/CSS/JavaScript, no build step |
| **Code** | GitHub: `rnrbigbikesrental/rnr-bigbikes-website` (branch `main`) | **Public** repository |
| **Hosting** | Netlify, team `rnrbigbikesrental` | Every change merged into `main` goes live in about 1 minute |
| **Domain** | Registered at **Name.com**. DNS is managed by Netlify (NS1 name servers) | **Expires 28 July 2027**. Keep auto-renew ON |
| **Booking system** | Google Apps Script inside the bookings Google Sheet, on **rnrbigbikesrental@gmail.com** | Code copy in `apps-script/Code.gs`; guide in `apps-script/SETUP.md` |
| **Alerts** | Telegram group (bot) + email to rnrbigbikesrental@gmail.com | Bot token is kept in Script properties only |
| **Calendar** | Google Calendar "RNR Bookings" on the same Google account | The script keeps it in sync |
| **Ads tracking** | Meta (Facebook) Pixel `1192031119999458` (RNR business portfolio) in `assets/site.js` | Starts when a page opens (see Privacy page). Events: PageView, ViewContent (bike pages), InitiateCheckout (booking form started), Lead (booking sent, with estimate), Contact (call / text / chat app chosen) |

**The golden rules** (from the owner, still in force):
1. Explain each change in simple words **before** making it.
2. Make changes on a **separate branch**, open a **pull request**, and check the **Netlify preview link** before going live.
3. Never push to `main`, delete files, or put passwords/private details in the code **without the owner's OK**.

---

## 2. Accounts and access (who needs what)

The owner should control every account below, with **2-step verification ON** and an up-to-date recovery phone and email.
A developer can be added as a collaborator, but **never share the owner's password**.

| Account | Used for | How to give a new person access |
|---|---|---|
| **Google: rnrbigbikesrental@gmail.com** | Bookings Sheet, Apps Script, Drive folders (`RNR Invoices`, `RNR Customer IDs`), Google Calendar, sending all customer emails | Owner signs in. For a developer, share **only the Sheet** as Editor (this also gives the script editor). The script must stay owned and run by this account. |
| **GitHub: rnrbigbikesrental** | The website code | GitHub → repo → Settings → Collaborators → add their GitHub username |
| **Netlify: team rnrbigbikesrental** | Hosting, deploy previews, DNS | Netlify → Team settings → Members → invite. Usually signed in with GitHub or the RNR Gmail |
| **Name.com** | The domain name | Owner only. Check that **auto-renew** and the payment card are valid before **July 2027** |
| **Telegram bot + group** | Booking alerts with buttons | The bot was made with @BotFather on the owner's Telegram. Keep the group to the owner and trusted staff (anyone in it can tap Approve / Mark paid) |
| **Meta Business / Facebook pages** | Pixel, Messenger link | Owner. The Messenger link is in `assets/contacts.js` (`RNR_MSGR`) |
| **Claude Code** | Optional helper for editing | Any Claude account works. Nothing is tied to the old account: see section 11 |

**What goes in the private notes (`HANDOVER-PRIVATE`), never in this repo:**
- the bookings Google Sheet link
- the Staff page link
- the Apps Script project link
- the Telegram group name and admins
- which email or login each account uses
- where passwords are stored (the name of the password manager, **not** the passwords)
- staff names and numbers that aren't already public

---

## 3. How the website is built

Plain files: each `.html` file is a page. Shared look and behaviour come from `assets/`.
There is no build step: edit a file, commit, and Netlify publishes it.

### Pages
| File | Page |
|---|---|
| `index.html` | Home (promo banner, hero, fleet preview, Riders' Wall reviews, feedback pop-up) |
| `fleet.html` | All motorcycles |
| `bike-<id>.html` (18 files) | One page per bike (specs, rates, availability calendar) |
| `rates.html` | Rates, deposits, FAQ, and the **booking form** (`#booking`) |
| `policies.html` | Rental policies, deposits, excess charges, payment and reschedule rules |
| `pay.html` | Payment page the customer opens from the approval email (bank QR codes + PayPal) |
| `upload.html` | Private ID upload page (opened from the email link) |
| `help.html` | "Need Help?" — emergency numbers, ride guides, roadside tips |
| `gallery.html` | Rides & gallery |
| `about.html`, `contact.html`, `privacy.html`, `404.html` | As named |
| `sitemap.xml`, `robots.txt` | For Google. Add new pages to the sitemap |
| `netlify.toml` | Security headers (including the Content-Security-Policy), caching, and hides `/apps-script/` and this file from the public site |
| `assets/vendor/` | Fixed copies of the calendar (flatpickr 4.6.13) and map (Leaflet 1.9.4) libraries, served from our own site |

### The files you will edit most
| To change… | Edit | Notes |
|---|---|---|
| **Prices, specs, bike photo, "fully booked until"** | `assets/bikes.js` | The **single source of prices**. `rates:[150 km price, 250 km price]`, `ext:{km: ₱ per extra km, hr: ₱ per extra hour}`, `bookedUntil:"YYYY-MM-DD"` blocks a bike on the website. The booking script reads this file too (it refreshes within 6 hours) |
| **"From ₱…" prices typed on pages** | Search the `.html` files for `2,799` | Some "from" prices and the home promo banner are typed by hand |
| **Phone numbers, Messenger link, chat apps** | `assets/contacts.js` | `RNR_CONTACTS` (name, number, apps), `RNR_MAIN`, `RNR_MSGR`, `RNR_MSGR_NOTE`. Every page updates from this one file |
| **Booking form behaviour** | `assets/booking.js` (+ the form HTML in `rates.html`) | Estimate, address search, map pin, vouchers, validation |
| **Destinations list and distances** | `assets/destinations.js` | Used for the route km and estimate |
| **Ride guides (Need Help? page)** | `assets/rides.js` | |
| **Riders' Wall reviews** | `assets/reviews.js` + photos in `assets/reviews/` | Use real customer words only |
| **Availability calendar** | `assets/availability.js` | Reads booked dates (no names) from the booking script |
| **Where forms send data** | `assets/forms.js` | `RNR_BOOKING_API` = booking script web app address. `RNR_SHEET_ENDPOINT` is the **old** script (fallback only) |
| **Pixel, ad tracking, cookie bar** | `assets/site.js` | Also remembers which ad/site brought the visitor (30 days) and sends it with the booking. It shows as `Source` = "Website · Facebook/Instagram ad · campaign · ad" in the Sheet and "Came from" in alerts |
| **Look and feel** | `assets/style.css` | |
| **Payment QR codes** | `assets/pay/qr-*.jpg` | Keep the same file names |
| **Delivery address lists** | `assets/address/*.json` | Provinces, cities, barangays, ZIP codes for the 16 delivery provinces |
| **Logos** | `assets/logo.jpg` (original), `logo-sm.jpg` (header), `logo-md.jpg` (home hero) | |

---

## 4. The booking system (Google Apps Script)

**Where it is:** open the bookings Google Sheet (signed in as rnrbigbikesrental@gmail.com) → **Extensions → Apps Script**.
The code there must match `apps-script/Code.gs` in the repo. The full guide for owners and staff is in [`apps-script/SETUP.md`](apps-script/SETUP.md).

**What it does:**
1. The website sends a booking.
2. The script checks the bike is free (including the 1-hour gap).
3. It gives a reference (`RNR-…`) and alerts the owner by **Telegram + email** with Approve / Decline buttons.
4. **Approve:** the customer gets the Pay link and has **24 hours** to pay. Unpaid bookings are released automatically (checked every hour).
5. **Mark paid:** a PDF invoice is emailed and saved in Drive `RNR Invoices`. The customer gets a private link to **upload their IDs**.
   - ID files go to Drive `RNR Customer IDs`, are reviewed by the owner, and are **trashed 6 months after the return date**.
6. **Every day at 10 AM:** "How was your ride?" emails go out. First-time customers get a one-time **30% voucher**.
7. The script keeps the **RNR Bookings** Google Calendar in sync and gives the website the booked dates (no customer details).
8. The **Staff page** (private link, always the `/exec` address, never `/dev`) has tabs **📋 Upcoming / 🏍️ In use / 🕘 History / ➕ Add booking / 🔧 Block bike**.
   - Staff pick their name (**Shai, Jessie, Francis**) once; every action is saved as "by <name>" in Staff notes and in Telegram.
   - Buttons by status: Approve / Decline, Mark paid, 💰 Fully paid, 🏍️ Release (bike goes out, deposit received), ✅ Returned (deposit returned), 💲 Edit charges, 📅 Change dates, ✖ Cancel (with reason), 🪪 IDs, 🖨️ ID copy.
   - History shows Returned / Cancelled / Declined / Expired from the last 60 days, 30 at a time, with search (any date) and a bike filter.
   - Telegram warns when an in-use bike is more than 1 hour late.
9. **🖨️ ID copy:** when a customer uploads IDs, the script makes a printable A4 PDF (booking details + the IDs at card size + signature lines) in the customer's ID folder. The email and Telegram alerts have a "Print ID copy" button.

**Sheet tabs:**
- `RNR Bookings` (one row per booking)
- `RNR Feedback`
- `RNR Vouchers`
- the old tabs from before the new system (kept untouched as history)

**Statuses:**
- Main flow: `REQUESTED` → `APPROVED` → `PAID-RESERVATION` / `PAID-FULL` → `IN-USE` (bike released) → `DONE` (returned)
- Others: `DECLINED`, `EXPIRED`, `CANCELLED`, `BOOKED` (offline booking), `MAINTENANCE`
- Cancelled rows are kept, never deleted.

**Script properties** (Apps Script → ⚙️ Project Settings → Script properties). Names only; the values are secret:
| Property | Meaning |
|---|---|
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Telegram alerts |
| `SECRET` | Signs the email buttons. Made by `setup`; don't change it, or every old email link stops working |
| `STAFF_KEY` | The Staff page key. Change it by running `newStaffLink` |
| `NEXT_REF`, `NEXT_INVOICE` | The next booking number and invoice number |
| `CALENDAR_ID` | The RNR Bookings calendar (made by `setup`) |
| `SIGNATURE_FILE_ID` | Optional signature image on invoices (not set yet) |
| `SEMAPHORE_API_KEY`, `SMS_TO` | Optional SMS alerts (not set) |
| `SHEET_ID` | Optional; only needed if the script is ever moved out of the Sheet |
| `SITE_URL` | Only while testing on a preview. **Must be empty/deleted on the live site** |
| `STAFF_NAMES` | Optional: the names in the "Who are you?" picker, e.g. `Shai, Jessie, Francis`. Without it the list in `CFG.STAFF_NAMES` is used |
| `WEBAPP_URL` | Optional: only if the `/exec` address ever changes. Without it `CFG.WEBAPP_URL` is used (links must never point to `/dev`) |
| `TELEGRAM_LAST_ERROR` | Written by the script when a Telegram alert fails. Read it with `testTelegram` |

**Automatic triggers** (made by `setup`):
- `releaseExpired`: every hour
- `purgeOldIds`: daily at 3 AM
- `afterRide`: daily at 10 AM
- The calendar sync runs hourly too.

**Useful functions to run from the editor:**
| Function | What it does |
|---|---|
| `setup` | Run after every paste of new code |
| `testAlert` | Sends a test alert to Telegram and email |
| `testTelegram` | Sends one Telegram test and logs the last saved Telegram problem |
| `staffLink` | Shows the Staff page link in the log |
| `newStaffLink` | Makes a new Staff page link; the old one stops working. Use it when a staff member leaves |
| `cleanCalendar` | Fixes doubled or cancelled events |
| `uploadLinks` | Shows ID upload links for paid bookings |

**How to update the script after a code change:**
1. Apps Script → `Code.gs` → select all → paste the new code from `main`: `https://raw.githubusercontent.com/rnrbigbikesrental/rnr-bigbikes-website/main/apps-script/Code.gs` → **Save**.
2. Run **setup** once and allow any new permission Google asks for.
3. **Deploy → Manage deployments → ✏️ → Version: New version → Deploy.**
   - **Never** use "New deployment": that changes the web address, and the website would stop sending bookings.

**Web app address** (also in `assets/forms.js`):
`https://script.google.com/macros/s/AKfycbwoLK9kpC9ieU6bD4Wh_6-hx7Td_lVzV2QTerESRdTZEAjxwiWyEQQv8LeWZNLfonOXNA/exec`
This address isn't secret: the website needs it. Quick health check: open it with `?a=availability` at the end. You should see `"ok":true`.

**Testing without bothering anyone:** a real test booking sends Telegram and email alerts, so warn the owner first. Use the name `TEST` and cancel it afterwards (Staff page → Bookings → Cancel). Offline tests can use the fake Google services described in section 10.

---

## 5. How to make a change safely

### With Claude Code (recommended)
1. Clone the repo, then create a branch (e.g. `fix-prices`). Never work on `main`.
2. Make the change and check it locally: `python3 -m http.server 8765` in the repo folder, then open `http://localhost:8765/`.
3. Push the branch. Then open a pull request:
   - with the `gh` CLI, or
   - with this link: `https://github.com/rnrbigbikesrental/rnr-bigbikes-website/compare/main...<branch>` → **Create pull request**.
4. Netlify posts a **Deploy Preview** link on the pull request (`deploy-preview-<number>--rnrbigbikesrental.netlify.app`). The owner checks it on a phone.
5. After the owner says "go live": merge the pull request (or fast-forward `main`). The live site updates in about 1 minute.
6. If `apps-script/Code.gs` changed, the owner must also paste it and deploy a **New version** (section 4).

> Netlify only makes previews for **pull requests**; it doesn't make plain branch previews. Each pull request closes when it's merged, so the next change needs a new one.

### Without Claude Code (small text or price edits)
1. On github.com, open the file (e.g. `assets/bikes.js`) → ✏️ Edit.
2. Make the change → **Commit changes** → choose **"Create a new branch… and start a pull request"**.
3. Wait for the Netlify preview link in the pull request, check it, then **Merge**.

### Undo a bad change
Netlify → Deploys → pick the last good deploy → **Publish deploy**. This rolls back instantly. Then fix the code on a branch.

---

## 6. Common tasks (recipes)

- **Change a price:** `assets/bikes.js` → `rates:[150 km, 250 km]` and `ext`. If the lowest price changes, also update the hand-typed "from ₱…" texts (search for the old number) and the promo banner in `index.html`.
- **Block a bike until a date** (sold out, repair, personal use):
  - Website-wide: `bookedUntil:"2027-01-30"` in `bikes.js`.
  - Short repairs: use the Staff page → 🔧 Block bike.
- **Add a new bike:**
  1. Add an entry in `bikes.js` (copy a similar bike, give it a new `id`).
  2. Add the photo `assets/bikes/<id>.jpg`.
  3. Copy a bike page to `bike-<id>.html` and replace the old id everywhere in it (title, description, og tags, `data-avail-cal`, the `x.id===` line, the "Book This Bike" link).
  4. Add it to `sitemap.xml`.
  5. Add it to `BIKE_LIST` in `apps-script/Code.gs`. That's only a backup list; the script reads `bikes.js`.
- **Remove a bike:** delete it from `bikes.js` and `sitemap.xml`, and make its page redirect or show "no longer available". **Ask the owner first** (deleting files needs their OK).
- **Change phone numbers / Messenger page:** `assets/contacts.js` only.
- **Change the gap between rentals:** `GAP_MINUTES` in `Code.gs` (the website calendar picks it up from the script). Also update the fallback `GAP_MIN` in `assets/availability.js` and the text on `policies.html`.
- **Make a voucher:** add a row in the `RNR Vouchers` tab with:
  - `Code`
  - `Status` = ACTIVE
  - `Percent`
  - `Email` and/or `Contact`
  - `Expires`
- **A staff member leaves or joins:** update the name list (Script property `STAFF_NAMES`, or `CFG.STAFF_NAMES` in `Code.gs`). If someone leaves, also run `newStaffLink`, send the new link to the remaining staff, and remove them from the Telegram group.
- **Change gear prices:** `rnrGearRate` in `assets/bikes.js`, `gearRate_` in `Code.gs` and the table in `policies.html` §6.
- **Change deposits:** `rnrDeposit` in `assets/bikes.js` and `deposit_` in `Code.gs` (both use the bike's `ccNum`), plus `policies.html`.
- **New payment method or QR:** replace the image in `assets/pay/`. A new method also needs editing `pay.html`, `policies.html` and `METHODS` in `Code.gs`.

---

## 7. Where things stand (13 Dec 2026)

**Live and working:**
- Full site restructure (V2) is live:
  - 18 bikes; 6 are "fully booked until 30 Jan 2027" and reopen by themselves on 31 Jan at their current prices.
  - Kymco Xciting VS400 page added.
  - 2027 prices.
  - Help page with emergency numbers and ride guides.
- **Booking form:**
  - Live availability calendar; the 1-hour gap is enforced.
  - Auto estimate: days are counted by full 24 hours, extra hours charged per hour, plus km over the allowance and helmets/jackets.
  - Any social media type for verification.
  - Delivery address:
    - **Quick Find** (type a barangay or city)
    - type-to-search Province / City / Barangay / country code
    - map with **place search**, **Bigger Map**, Use My Location
    - **Landmark / meeting point** field
- **Booking script:**
  - Approve with an auto-calculated total, then the 24-hour pay window and automatic release.
  - Invoices, ID uploads with partial re-upload, and auto-deletion of IDs.
  - Calendar sync (cancel fix included), feedback emails and first-time vouchers.
  - Staff page.
  - `SITE_URL` was deleted after go-live (correct).
- **Contact:**
  - The ☎ button opens a pop-up of all numbers.
  - The 💬 button opens Messenger + Viber / WhatsApp / Telegram / LINE / Text / Call for each number.
  - LINE is included: it copies the number and opens LINE's Add friends screen, because LINE can't open a chat from a phone number.
  - The phone bottom bar was removed, except on the Help page (Call RNR + 911).
- Branded and plain **QR codes** pointing to the site were made for print (kept by the owner, not in the repo).

**Changes on 13–14 Dec 2026 (all live, `main` = `c2f5c65`):**
- **Meta:** new Pixel `1192031119999458` plus full ad tracking (e5e9ce0). The Meta **domain verification** tag is in `index.html` (4d4bee4), and the owner verified the domain in Meta.
- **Script deployed** (the owner pasted it and deployed a New version):
  - Spam guard.
  - "Came from" (ad source) in alerts.
  - Email fix (c2f5c65): calmer payment-email wording, a visible link under every button, a plain-text copy of every email, and a "check Spam/Promotions" note in the request email and on the booking success box. Before this fix, Gmail put the payment email in Spam.
- **SITE_URL:** the property had been re-added with a typo, so pay links pointed to a wrong domain. It was **deleted** on 14 Dec. Pay links now open correctly. **Never add `SITE_URL` on the live script.**
- **Telegram:** alerts now go to a **new bot** in a **new group**. Only the Script properties changed. Check the to-do list for cleaning up the old bot and group.
- **Meta ads:** a ₱60/day test started around 14 Dec, using the Traffic objective and landing page views. It lands on the **homepage** and uses the UTM parameters in section 8. Ad 1 is a video, Ad 2 is a fleet carousel. After 3 days, turn off the weaker ad. After 7 days, review the numbers.
- **Staff training:** a Tagalog flow chart of the whole booking process (customer / automatic / staff steps, statuses, rules, troubleshooting) was made for the staff. It's kept by the owner, not in the repo.

**Business rules decided by the owner** (the site, emails and policies follow these):
- **Booking and payment:**
  - Request → owner confirms → customer pays within **24 hours**, otherwise the slot is released. Never ask for payment before confirmation.
  - Pay either a **reservation** (₱1,000/day/bike, deducted from the total) or the **full amount**. The security deposit is always paid **in person at pick-up**.
  - PayPal adds **+5%**. Methods: GCash, BDO, UnionBank, GoTyme, EastWest, PayPal, Cash.
  - One free reschedule within **7 days** of the original date. Beyond 7 days, the payment is forfeited.
- **Requirements and deposits:**
  - **2 valid IDs** (one must be a driver's license) + proof of billing.
  - Deposits are tiered: 400–500cc and 550–1,300cc. A lower deposit applies with a PH passport (local citizens only).
  - Helmets and riding jackets cost the same per day. Other gear is on request and paid.
- **Rental time and staff:**
  - Gap between rentals: **1 hour**. Extension is **hourly**; each full 24 hours counts as 1 day.
  - Staff use the shared RNR Gmail for now.

---

## 8. Next steps (to-do)

**Owner (no coding):**
- [ ] On the Staff page, **cancel the test bookings** RNR-1007, RNR-1008, RNR-1009 (Z1000, March 2027) and the ZX-6R 24–26 Dec test.
- [ ] Check whether any real customer received a pay link with the wrong domain before 14 Dec. If so, resend them the correct link.
- [ ] **Telegram cleanup:** in @BotFather, delete the **old** bot (`/deletebot`). Turn off "Allow Groups" for the new bot after it joins the group. Delete or clean up the old group (its old Approve buttons still work). Note the new bot and group in the private notes.
- [ ] Enter the current **whiteboard bookings** on the Staff page, so the website shows those dates as taken.
- [ ] Check `NEXT_INVOICE` = **8** in Script properties (the test used INV0007).
- [ ] Optional: upload a **signature** image and set `SIGNATURE_FILE_ID`.
- [ ] Make the **delivery fee table** (the site says the fee is confirmed in the quote until then).
- [ ] On a phone: check the Messenger link opens the right chat, try the 💬 app buttons, and call MMDA **(02) 136** to confirm it connects.
- [ ] Turn on **2-step verification** for Google, GitHub, Netlify and Name.com. Check Name.com **auto-renew** before **28 July 2027**.
- [ ] Take **real photos** of each unit for the bike pages (see "Photos" below).

**Meta ads:** in every ad, set **URL parameters** to
`utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}`
so bookings show which campaign and ad they came from.

**Developer:**
- [ ] Security hardening that's left (section 9, *To do* list).
- [ ] **More photos per bike:** add a small photo slider on bike pages once the owner sends photos (`photos:[…]` in `bikes.js`).
- [ ] Optional: shorter Google page titles.
- [ ] When the main Facebook page works again: change `RNR_MSGR` in `contacts.js` and `messenger` in `Code.gs`.
- [ ] Unverified, so kept off the Help page: the PNP text line and the HPG hotline. Big-bike rules for Skyway / NAIAX (the ride guides avoid them).
- [ ] Optional: archive the **old** Apps Script deployment (`AKfycbw2zl…`) once nothing uses it (`RNR_SHEET_ENDPOINT` is only a fallback).

### 8b. Client's requests (14–18 Dec 2026): BUILT on branch `site-restructure`, not live yet

Built and tested offline (278 tests pass). Waiting for the owner to check the preview and say "go live".

**Website**
- Bigger, easier-to-read booking form text.
- **Riding gear:** separate Helmet / Riding jacket / Gloves boxes. Per item per day: 1 day ₱500, 2 days ₱450, 3 days ₱400, 4–7 days ₱350, **8+ days ₱300**. Free balaclava with a helmet. Brand-new gear is pre-order and **paid in advance** (added to the reservation). Gloves show "price on request" until the client gives a price.
- **Security deposit per bike** shown on the form, the quote, `pay.html` and emails (**show only**, never paid online): 400–500cc ₱10,000 (₱5,000 with a PH passport); 550cc+ ₱15,000 (₱10,000).
- **Fully booked → "✅ You can pick these motorcycles"** chips with the bikes free on the same dates.
- Chat number (Viber / WhatsApp / Telegram) is now **Shai 0930 159 2731** (`RNR_CHAT` in `contacts.js`). Calls still use `RNR_MAIN`.
- `pay.html` supports a **balance** link (`bal=`) for Edit charges and Fully paid.

**Script (`Code.gs`)**: new status `IN-USE`, "Who" picker everywhere, cancel/decline reasons, separate Delivery and Pick-up fees, rate-per-day override, Edit charges (only the change is added to or taken off the total, the customer gets a balance link), Fully paid / Release / Returned with deposit tracking, History tab, late-return Telegram alert, printable ID copy, Telegram failures saved in `TELEGRAM_LAST_ERROR`, 60-second availability cache. New Sheet columns are added automatically at the end (old rows untouched).

**To go live (in this order, at a quiet time):**
1. Back up the Sheet: File → Make a copy.
2. Merge the branch to `main` (website goes live).
3. Paste the new `Code.gs`, Save, run `setup`, then **Deploy → Manage deployments → ✏️ → New version**.
4. Optional: run `newStaffLink` and send the new `/exec` link to Shai, Jessie and Francis.
5. Run `testTelegram` once.

**Still waiting for the client:** gloves price; WeChat ID or QR (WeChat not added yet).

**Batch C (owner decision, not built): Apple Pay / Google Pay** needs a payment gateway (PayMongo or Maya Business; business registration; about 2–4% per payment). Suggested as a separate, later project.

**Legal note given to the owner (not legal advice):**
- **Never hold a customer's passport.** Under RA 11983 a passport is government property, and only the DFA may confiscate it.
- Embassy advisories also warn against using any ID as collateral, and the Data Privacy Act applies to customer IDs.
- Safer practice, which the system already uses: customers upload ID photos, staff check the originals at pick-up and hand them back, and the cash security deposit is the guarantee. Ask a lawyer or DTI before holding any ID.

**Photos:** use **real photos of the actual units** (side, front, rear, dashboard, 4–6 per bike, plate covered).
AI-generated "same unit" photos can show wrong details (decals, mirrors, scratches). Customers may then feel misled when the real bike looks different.
If AI is used for backgrounds or edits, start from a real photo and keep the bike itself unchanged.

---

## 9. Security

**Already in place:**
- HTTPS everywhere (HTTP and www redirect to https://rnrbigbikesrental.com) with HSTS.
- Security headers in `netlify.toml`: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- `/apps-script/` is not served on the website (returns 404).
- No secrets in the code: the Telegram token, staff key and signing secret live in Script properties only.
- Email buttons (Approve / Mark paid / Review IDs) are **signed links**; changed links are refused.
- The availability feed shows bikes and dates only, never names.
- Calendar and map libraries are stored on our own site with fixed versions (`assets/vendor/`), so an outside update can't change them.
  - To update one later: download the new version from npm, check it, add it as a new folder, and point the pages at it.
- **Content-Security-Policy** header (`netlify.toml`): browsers only load code, images, maps and videos from the sites listed there.
  - If you add a new outside service (another video host, chat widget, analytics), add its address to the policy, or it will be blocked.
- **Spam guard on the booking form:**
  - A hidden "website" box catches bots: bookings with it filled in are quietly ignored.
  - Each email / number can send **4 requests per hour**, and the whole site **25 per hour**. Website feedback (not from an email link) is limited to **20 per hour**.
  - Change the limits in `SPAM` near `handleBooking_` in `Code.gs`.
- Customer IDs:
  - stored in a private Drive folder that only the RNR Google account can open
  - file types checked
  - auto-trashed 6 months after the rental
- The Staff page needs its private key; `newStaffLink` revokes the old key instantly.
- Cancelled bookings are kept, which leaves an audit trail.

**To do / recommended:**
- [ ] **2-step verification** on all accounts (section 2). This is the most important item.
- [ ] Consider making the GitHub repo **private**. Netlify still works. The `raw.githubusercontent` paste link in SETUP.md then needs a signed-in copy instead.
- [ ] Keep the Telegram group small; anyone in it can approve bookings and mark them paid.
- [ ] Once a year, review who has access to Google, GitHub, Netlify, Name.com and Telegram, and remove people who left.

---

## 10. Troubleshooting

| Problem | Check |
|---|---|
| Bookings don't arrive | Open the web app address with `?a=availability`; it should show `"ok":true`. Apps Script → **Executions** shows errors. Was a "New deployment" made by mistake? The address in `forms.js` must match |
| No Telegram alerts | Run `testAlert`. Check `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` and that the bot is still in the group |
| Customer emails stop | Gmail daily sending limit, or Google asked for permission again: run `setup` |
| Calendar shows cancelled or double bookings | Run `cleanCalendar` |
| Emails link to a preview site or a misspelled domain | The `SITE_URL` script property is set; delete it |
| Customer says no payment email | Ask them to check **Spam / Promotions**. The Staff page Cancel and Change dates only email the customer if "Email the customer" is ticked (it's unticked by default) |
| Telegram alert missing but email arrived | `alert_` hides Telegram errors. Run a test that logs Telegram's reply, and check the bot is still in the group and the chat ID is the full number (e.g. `-100…`, not rounded) |
| Website shows old prices in the approve page | The script caches `bikes.js` for up to 6 hours |
| Site broken after a change | Netlify → Deploys → publish the last good deploy |

**Offline script tests (developers):** the previous developer tested `Code.gs` with fake Google services (SpreadsheetApp, CalendarApp, PropertiesService, CacheService, LockService) run through `osascript -l JavaScript`.
The test files aren't in the repo. The owner keeps a copy in the private handover package (folder `offline-tests`, with a README). The last run had 216 passing and 0 failing. Never run real bookings without warning the owner.

---

## 11. Prompt for the next Claude Code session

Copy everything in the box into a new Claude Code session, opened in a folder where you cloned the repo:

```
You are taking over maintenance of rnrbigbikesrental.com for RNR BIGBIKES RENTAL
(big-bike rentals, Batasan Hills, Quezon City, Philippines).

Start by reading HANDOVER.md and apps-script/SETUP.md in this repo completely, then
summarize back to me in simple words: how the site is hosted, how bookings work, and
the open to-do list (section 8 and the client's requests in 8b). Don't change
anything yet. If I also give you the "RNR-Handover" folder (kept in the RNR Google
Drive), read its LATEST-NOTES.md and offline-tests/README.md too.

Rules you must follow every time:
1. Explain what you'll change in simple words BEFORE doing it, and wait for my OK.
   I'm not technical; I may write in Taglish.
2. Work on a new git branch, never on main. Push the branch and give me the link to
   open a pull request so Netlify makes a preview. Only merge/go live when I say
   "go live", then check the live site.
3. Never push to main, delete files, or put passwords, tokens, the Staff page link,
   the Google Sheet link, or customer details in the code or in any file in this
   repo without asking me. The repo is PUBLIC. Never ask me to paste passwords or
   tokens into the chat.
4. Prices live in assets/bikes.js (also read by the booking script). Contact numbers
   live in assets/contacts.js.
5. If you change apps-script/Code.gs, tell me exactly how to paste it into Apps
   Script and deploy a NEW VERSION (never a "New deployment").
6. Before sending any real test booking, warn me: it alerts Telegram and email.
7. Keep HANDOVER.md up to date (section 7 "Where things stand" and section 8
   "Next steps") whenever something changes.
```

---

*Previous maintainer's note:* every decision above came from the owner. If something here looks odd, ask the owner before "fixing" it. Most of these choices were made on purpose for how RNR works.
