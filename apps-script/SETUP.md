# RNR booking automation — Google setup (about 20 minutes, one time)

Do this on a computer, signed in to **rnrbigbikesrental@gmail.com**.

The live website keeps working the whole time: we create a **new** web address for the new script,
and the website only switches to it when we put the new version live.

---

## 1. Make a backup (1 minute)
1. Open the Google Sheet that receives the website bookings.
2. **File → Make a copy**. Name it `RNR Bookings BACKUP`. (This also copies the old script.)

## 2. Move the Telegram settings into private Script properties (3 minutes)
The old code has the Telegram bot token written inside it. The new code reads it from Google's private
settings instead (the code is also kept on GitHub, where anyone can read it).

1. In the original Sheet: **Extensions → Apps Script**.
2. In the old **Code.gs**, find these lines near the top and keep the tab open:
   `TELEGRAM_BOT_TOKEN = "…"` and `TELEGRAM_CHAT_ID = "…"`
3. Click **Project Settings** (gear icon) → scroll to **Script properties → Add script property**, and add:
   - Property `TELEGRAM_BOT_TOKEN` → Value: the text between the quotes on the token line
   - Property `TELEGRAM_CHAT_ID` → Value: the text between the quotes on the chat id line (keep the minus sign)
   - Optional, only if you have a Semaphore SMS account: `SEMAPHORE_API_KEY` and `SMS_TO` (e.g. `09064328085,09949691188`)
4. Click **Save script properties**.

## 3. Paste the new script (3 minutes)
1. On the left, click **Triggers** (the alarm-clock icon). If you see triggers there, take a screenshot and send it to Claude before continuing.
2. Go back to **Editor** (the `< >` icon) and open **Code.gs**.
3. Open this link, press **Ctrl+A** (Mac: **Cmd+A**) and copy everything:
   https://raw.githubusercontent.com/rnrbigbikesrental/rnr-bigbikes-website/main/apps-script/Code.gs
4. In Code.gs: select everything, delete it, and paste.
5. Click **Save** (the disk icon).

## 4. Run `setup` once (2 minutes)
1. At the top, in the function dropdown, choose **setup**, then click **Run**.
2. Google asks for permission: **Review permissions → choose rnrbigbikesrental@gmail.com**.
3. You'll see "Google hasn't verified this app". That's normal for your own script:
   click **Advanced → Go to (project name) (unsafe) → Allow**.
4. At the bottom, the log should say **"Setup done"** and **"Telegram alerts: ON"**.
   - Two new tabs appear in the Sheet: **RNR Bookings** and **RNR Feedback**. Your old tabs are not touched.
   - A Drive folder **RNR Invoices** is created.
5. Choose **testAlert** in the dropdown and click **Run**: the test message should arrive in the Telegram group and by email.

## 5. (Optional) Add the signature for invoices
1. Upload a clear photo of the signature (on white paper) to Google Drive.
2. Right-click it → **Share → Copy link**. The file ID is the long code between `/d/` and `/view`.
3. In Apps Script: **Project Settings** (gear icon) → **Script properties → Add script property**
   - Property: `SIGNATURE_FILE_ID`  Value: *(the file ID)*

## 6. While testing: point emails at the preview
Customer emails contain a link to the Pay page. Until the new site is live, add one more script property:
- Property: `SITE_URL`  Value: *(your Netlify preview address, e.g. https://deploy-preview-1--yoursite.netlify.app)*

Delete this property after go-live (then links use https://rnrbigbikesrental.com).

> Note: anyone in the Telegram group can tap Approve / Mark paid. Keep the group to the owner and trusted staff.

## 7. Deploy as a NEW web app (2 minutes)
1. **Deploy → New deployment**.
2. Click the gear next to "Select type" → **Web app**.
3. Description: `RNR booking automation`
4. **Execute as: Me (rnrbigbikesrental@gmail.com)**
5. **Who has access: Anyone**
6. Click **Deploy** and copy the **Web app URL** (ends with `/exec`).
7. Send that URL to Claude. It is not a password: it's the address the website sends bookings to.

Do **not** edit or delete the old deployment: the live website still uses it until go-live.

## 8. Test together
Claude connects the preview to the new URL. Then:
1. On the preview, send a booking with your own email (name: `TEST`).
2. Check: the owner email **and the Telegram group** get the booking with **Approve / Decline** buttons; the customer email says "don't pay yet".
3. Tap **Approve**, enter a full total → customer email with the Pay link.
4. Open the link, then tap **Mark paid** in the owner email → invoice PDF arrives and is saved in **RNR Invoices**.
5. Send another booking for the same bike and dates → the website should say it's already booked.
6. In the **RNR Bookings** tab, change the test rows' Status to `CANCELLED`.

---

## Update: ID uploads (about 5 minutes)
Do this when Claude says a new version of the script is ready. The website address stays the same.

1. Open **Extensions → Apps Script** → **Code.gs**.
2. Open https://raw.githubusercontent.com/rnrbigbikesrental/rnr-bigbikes-website/main/apps-script/Code.gs
   → **Cmd+A**, copy → in Code.gs select everything, delete, paste → **Save**.
3. Choose **setup** in the dropdown → **Run**. Google asks for permission again (Drive is now used for IDs):
   **Review permissions → your account → Advanced → Go to … (unsafe) → Allow**.
   - This adds a Drive folder **RNR Customer IDs** and a daily check that deletes old ID files.
   - New columns appear on the right of **RNR Bookings**: `IDs`, `IDs note`, `IDs folder`, `IDs uploaded at`, `IDs deleted at`.
4. **Deploy → Manage deployments** → click the pencil ✏️ on *RNR booking automation* →
   **Version: New version** → **Deploy**. (Do *not* use "New deployment" — that would change the address.)
5. Test: choose **uploadLinks** in the dropdown → **Run**. The log shows an upload link for each paid booking
   that has no IDs yet. Open the RNR-1001 link and upload any 3 photos.

**How it works**
- After **Mark paid**, the customer's email has an **Upload your IDs** button
  (no email? the Telegram message shows the link to send on Messenger).
- Their files go to **Drive → RNR Customer IDs → (booking ref)**. The folder is private: only this Google account can open it.
- Telegram/email: **🪪 IDs uploaded** → tap **Review IDs** → open the files (they open in Google Drive) →
  **✅ IDs OK**, or type a reason and **↩️ Ask to upload again** (the customer gets a new email).
- Every day the script moves ID folders to Drive Trash **6 months after the return date**,
  and writes the date in `IDs deleted at`. Drive empties the Trash after 30 days.

## Update: Site V2 booking form, calendar & vouchers (about 5 minutes)
1. Paste the new **Code.gs** the same way (steps 1–2 above) → **Save**.
2. Run **setup** once. Google asks for permission again — this time for **Google Calendar**. Allow it.
   - Creates a Google Calendar called **RNR Bookings** and puts every approved / paid / maintenance booking on it.
   - Adds a **RNR Vouchers** sheet tab and new columns on the right of **RNR Bookings**:
     `Social`, `Route km`, `Map pin`, `Voucher`, `Cal event`, `Cal sync`, `Feedback asked`, `Feedback at`.
   - Adds a daily 10 AM check that emails "How was your ride?" after the return date.
3. **Deploy → Manage deployments** → ✏️ → **Version: New version** → **Deploy** (same address as before).
4. **Share the calendar with staff:** open Google Calendar on a computer → left side, **RNR Bookings** → ⋮ →
   **Settings and sharing** → **Share with specific people** → add each staff Gmail → **See all event details**.
   Staff then see it in the Google Calendar app on their phones. (Don't give them "Make changes" — the script keeps it updated.)

**How it works**
- The calendar updates when you Approve / Mark paid / Decline, and every hour (so `CANCELLED` or `MAINTENANCE` typed
  in the Sheet shows up within the hour). Colours: yellow = waiting for payment, blue = reservation paid, green = paid in full, grey = maintenance.
- After a rental, the customer gets one "How was your ride?" email. If it was their **first paid rental**, sending feedback
  (any rating) emails them a one-time **30% voucher** (valid 6 months, for their email/number only). You get a Telegram note.
- When a booking comes in with a voucher, Telegram shows it, and the Approve page reminds you to take 30% off the **rental fee**
  before typing the full total. When you Mark paid, the voucher is marked `USED`.
- **Make your own voucher:** add a row in **RNR Vouchers** — `Code` (e.g. RNR-VIP10), `Status` ACTIVE, `Percent`,
  `Email` and/or `Contact` of the customer, and `Expires` (optional). To cancel one, set `Status` to `CANCELLED`.
- **1-hour gap between rentals:** a new pick-up must be at least 1 hour after the previous return (time to clean,
  check and deliver the bike). The website calendar and the booking check both follow it. To change it, edit
  `GAP_MINUTES: 60` near the top of Code.gs → Save → Deploy a **New version**.
- **Upload only the bad files again:** on the **Review IDs** page, tick only the file(s) with a problem (e.g. Driver's
  license), optionally type **another file you need** (e.g. "Back of your driver's license"), add the reason, then tap
  **Ask to upload again**. The customer's upload page shows only those boxes; their good files stay in the Drive folder.
  Tick nothing (and leave "another file" empty) to ask for everything again. The Sheet keeps it in `IDs redo` / `IDs extra`.

**Staff page (whiteboard, phone, Messenger and walk-in bookings)**
- After **setup**, look at the log (View → Logs / Execution log): it shows the **Staff page link**. You can also run
  **staffLink** anytime to see it again. Open it on each staff phone and **bookmark it / Add to Home Screen**.
- Keep the link private — anyone with it can add or cancel bookings. If a staff member leaves, run **newStaffLink**:
  a new link is made and the old one stops working right away (send the new link to your current staff).
- **➕ Add:** pick the bike, dates and times, status (Booked / Reservation paid / Paid in full), customer name, number,
  amount paid, delivery and notes. It warns you if the bike is already booked (including the 1-hour gap) — change
  the dates, or tap **Save anyway** only if you're sure. The booking gets an `RNR-…` reference, shows on the website
  calendar and the staff Google Calendar right away, and Telegram tells everyone who added it.
- **🔧 Block bike:** for repairs or personal use. Tap **Bike ready** when it's done.
- **📋 Bookings:** every upcoming booking (website and staff), by date. Buttons: **Change dates**, **Returned** (frees any
  remaining days; it stays on the calendar as "returned"), **Cancel** (frees the dates, removes it from the calendar;
  add the reason and refund, and optionally email the customer).
- Cancelled bookings are **not deleted** — they stay in the Sheet as `CANCELLED` with the reason, so refunds, invoices
  and voucher checks stay correct. Type your name at the top once; it's saved on that phone and recorded with every change.

---

### Everyday use
- **New booking (email or Telegram)** → tap **Approve** (enter the full total) or **Decline**.
- **Payment arrives** → tap **Mark paid** in the "waiting for payment" email or Telegram message → invoice goes out automatically.
- **Messenger / phone / walk-in / whiteboard bookings, maintenance** → use the **Staff page** (➕ Add / 🔧 Block bike).
  Cancel, change dates or mark returned from its **📋 Bookings** list. (Typing rows in the Sheet still works, but the
  bike name must match the website exactly, e.g. `Kawasaki Z650 (649cc)`.)
- Unpaid after 24 hours → released automatically, and both of you get an email.
- **IDs uploaded** → tap **Review IDs** → **IDs OK** or **Ask to upload again**. The `IDs` column shows `UPLOADED`, `OK`, `REUPLOAD` or `DELETED`.

### Statuses
`REQUESTED` → `APPROVED` (on hold, 24h) → `PAID-RESERVATION` / `PAID-FULL` → `DONE`
Others: `DECLINED`, `EXPIRED`, `CANCELLED`, `BOOKED` (offline booking), `MAINTENANCE`.
Bikes count as taken for: APPROVED, PAID-RESERVATION, PAID-FULL, DOCS-OK, BOOKED, MAINTENANCE.

## Update: 2027 prices, extension hours & auto total (same paste + New version)

- **Prices live in one place:** `assets/bikes.js` on the website. Each bike has its `rates` (150 / 250 km per day)
  and `ext` (₱ per extra km, ₱ per extra hour). The website and this script both read it, so a price change there
  updates the bike pages, the booking form estimate and the approve page (the script refreshes its copy within 6 hours).
- **Days & extension:** every full 24 hours is 1 day (minimum 1 day). Leftover hours are charged per hour,
  e.g. 28 hours = 1 day + 4 hours extension.
- **Approve page:** "Full total for this rental" is filled in for you (rental + extension hours + km over the
  allowance + helmets/jackets − voucher). Type the delivery / pick-up fee in its box and the total updates.
  You can still change the total by hand.
- **Block a bike on the website until a date:** in `assets/bikes.js` add `bookedUntil:"2027-01-30"` to that bike.
  The calendar shows it red up to and including that day, and website bookings for it are refused.
  Remove the line to open it again. (The Staff page can still save over it with "Save anyway".)
- **Gap between rentals** is now 1 hour (`GAP_MINUTES: 60`).

### Calendar shows a booking that was cancelled (or the same booking twice)?
Run **`cleanCalendar`** once in the script editor (pick it in the function list → Run). It removes calendar events of
cancelled / declined / deleted bookings and any doubles, then puts every active booking back. Events you typed into
the calendar yourself (without "Ref: RNR-…") are never touched. Cancelling now also removes every copy by itself.

## Update: spam guard (same paste + New version)
- The booking form now has a hidden box that only bots fill in. Those "bookings" are quietly ignored (no Sheet row, no alerts).
- Each email / phone number can send **4 booking requests per hour**, and the whole website **25 per hour**. Over that,
  the customer sees "You've already sent a few booking requests…" and is asked to chat or call. Website feedback (not from the
  email link) is limited to **20 per hour**. "Bike already booked" checks don't count.
- To change the limits: edit `SPAM` (just above `handleBooking_`) in Code.gs → Save → Deploy a **New version**.

## Update: "Came from" on bookings (same paste + New version)
- Website bookings now carry where the visitor came from. The `Source` column shows e.g.
  `Website · Facebook/Instagram ad · Dec test · video1`, and new-booking alerts show a **Came from** line.
- For this to name the campaign and ad, every Meta ad needs these **URL parameters** (Ads Manager → ad → Tracking → URL parameters):
  `utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}`
