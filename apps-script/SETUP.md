# RNR booking automation — Google setup (about 20 minutes, one time)

Do this on a computer, signed in to **rnrbigbikesrental@gmail.com**.

The live website keeps working the whole time: we create a **new** web address for the new script,
and the website only switches to it when we put the new version live.

---

## 1. Make a backup (1 minute)
1. Open the Google Sheet that receives the website bookings.
2. **File → Make a copy**. Name it `RNR Bookings BACKUP`. (This also copies the old script.)

## 2. Paste the new script (3 minutes)
1. In the original Sheet: **Extensions → Apps Script**.
2. On the left, click **Triggers** (the alarm-clock icon). If you see triggers there, take a screenshot and send it to Claude before continuing.
3. Go back to **Editor** (the `< >` icon) and open **Code.gs**.
4. Open this link, press **Ctrl+A** (Mac: **Cmd+A**) and copy everything:
   https://raw.githubusercontent.com/rnrbigbikesrental/rnr-bigbikes-website/site-restructure/apps-script/Code.gs
5. In Code.gs: select everything, delete it, and paste.
6. Click **Save** (the disk icon).

## 3. Run `setup` once (2 minutes)
1. At the top, in the function dropdown, choose **setup**, then click **Run**.
2. Google asks for permission: **Review permissions → choose rnrbigbikesrental@gmail.com**.
3. You'll see "Google hasn't verified this app". That's normal for your own script:
   click **Advanced → Go to (project name) (unsafe) → Allow**.
4. At the bottom, the log should say **"Setup done"**.
   - Two new tabs appear in the Sheet: **RNR Bookings** and **RNR Feedback**. Your old tabs are not touched.
   - A Drive folder **RNR Invoices** is created.

## 4. (Optional) Add the signature for invoices
1. Upload a clear photo of the signature (on white paper) to Google Drive.
2. Right-click it → **Share → Copy link**. The file ID is the long code between `/d/` and `/view`.
3. In Apps Script: **Project Settings** (gear icon) → **Script properties → Add script property**
   - Property: `SIGNATURE_FILE_ID`  Value: *(the file ID)*

## 5. While testing: point emails at the preview
Customer emails contain a link to the Pay page. Until the new site is live, add one more script property:
- Property: `SITE_URL`  Value: *(your Netlify preview address, e.g. https://deploy-preview-1--yoursite.netlify.app)*

Delete this property after go-live (then links use https://rnrbigbikesrental.com).

## 6. Deploy as a NEW web app (2 minutes)
1. **Deploy → New deployment**.
2. Click the gear next to "Select type" → **Web app**.
3. Description: `RNR booking automation`
4. **Execute as: Me (rnrbigbikesrental@gmail.com)**
5. **Who has access: Anyone**
6. Click **Deploy** and copy the **Web app URL** (ends with `/exec`).
7. Send that URL to Claude. It is not a password: it's the address the website sends bookings to.

Do **not** edit or delete the old deployment: the live website still uses it until go-live.

## 7. Test together
Claude connects the preview to the new URL. Then:
1. On the preview, send a booking with your own email (name: `TEST`).
2. Check: the owner email arrives with **Approve / Decline**; the customer email says "don't pay yet".
3. Tap **Approve**, enter a full total → customer email with the Pay link.
4. Open the link, then tap **Mark paid** in the owner email → invoice PDF arrives and is saved in **RNR Invoices**.
5. Send another booking for the same bike and dates → the website should say it's already booked.
6. In the **RNR Bookings** tab, change the test rows' Status to `CANCELLED`.

---

### Everyday use
- **New booking email** → tap **Approve** (enter the full total) or **Decline**.
- **Payment arrives** → tap **Mark paid** in the "waiting for payment" email → invoice goes out automatically.
- **Messenger / phone / walk-in bookings, maintenance**: add a row in **RNR Bookings** with Bike, Pickup, Return and Status
  `BOOKED` or `MAINTENANCE` (until the staff form is ready). Cancel by setting Status to `CANCELLED`.
- Unpaid after 24 hours → released automatically, and both of you get an email.

### Statuses
`REQUESTED` → `APPROVED` (on hold, 24h) → `PAID-RESERVATION` / `PAID-FULL` → `DONE`
Others: `DECLINED`, `EXPIRED`, `CANCELLED`, `BOOKED` (offline booking), `MAINTENANCE`.
Bikes count as taken for: APPROVED, PAID-RESERVATION, PAID-FULL, DOCS-OK, BOOKED, MAINTENANCE.
