# GridLok Email Deliverability & DNS Checklist

GridLok sends transactional verification, email-change, and 30-minute password-reset emails via **Resend** (`EMAIL_PROVIDER=resend`) or **SMTP** (`EMAIL_PROVIDER=smtp`, e.g., Brevo / Mailgun / Amazon SES).

Both **Brevo** (300 free emails/day) and **Resend** (100 free emails/day, 3,000/month) work cleanly on a zero-cost budget when paired with a custom domain (`DOMAIN=gridlok.gg`).

---

## 1. Provider Configuration (`server/.env.production`)

### Option A: Resend (`EMAIL_PROVIDER=resend`)
```env
EMAIL_PROVIDER=resend
EMAIL_FROM=GridLok <noreply@mail.yourdomain.com>
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxx
```

### Option B: Brevo via SMTP (`EMAIL_PROVIDER=smtp`)
```env
EMAIL_PROVIDER=smtp
EMAIL_FROM=GridLok <noreply@yourdomain.com>
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-brevo-smtp-login@smtp-brevo.com
SMTP_PASS=xsmtpsib-xxxxxxxxxxxxxxxxxxxxxxxx
```

---

## 2. Exact DNS Records to Add (Custom Domain)

Use a dedicated sending subdomain like `mail.yourdomain.com` (recommended by Resend) or root `yourdomain.com` (supported by Brevo).

### Option A: Resend DNS Records (`mail.yourdomain.com`)
Add all records shown in your Resend Dashboard → Domains → `mail.yourdomain.com`:

| Record Type | Host / Name | Value / Target | Purpose |
| :--- | :--- | :--- | :--- |
| **MX** | `send.mail` | `feedback-smtp.us-east-1.amazonses.com` (Priority `10`) | Bounce/feedback handling |
| **TXT (SPF)** | `send.mail` | `"v=spf1 include:amazonses.com ~all"` | Authorizes Resend/SES to send for your subdomain |
| **TXT (DKIM)** | `resend._domainkey.mail` | `"p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC..."` *(copy exact key from Resend UI)* | Cryptographic message signature |
| **TXT (DMARC)** | `_dmarc` | `"v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com; pct=100; adkim=r; aspf=r"` | Aligns SPF/DKIM & prevents spoofing |

### Option B: Brevo DNS Records (`yourdomain.com`)
Add these records in your DNS registrar / Cloudflare DNS (DNS-only, grey cloud for TXT/CNAME):

| Record Type | Host / Name | Value / Target | Purpose |
| :--- | :--- | :--- | :--- |
| **TXT (SPF)** | `@` | `"v=spf1 include:spf.brevo.com ~all"` *(merge with existing `v=spf1` if present — never create 2 SPF records)* | Authorizes Brevo SMTP relays |
| **CNAME / TXT (DKIM 1)** | `brevo1._domainkey` | `b1.<your-domain-key>.dkim.brevo.com` *(copy exact target from Brevo UI)* | Primary DKIM key rotation slot |
| **CNAME / TXT (DKIM 2)** | `brevo2._domainkey` | `b2.<your-domain-key>.dkim.brevo.com` | Secondary DKIM key rotation slot |
| **TXT (DMARC)** | `_dmarc` | `"v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com"` | Enforces policy on failed auth |

---

## 3. Pre-Launch Verification Checklist

- [ ] Custom domain verified (SPF + DKIM show **Verified** / green check in Brevo or Resend dashboard).
- [ ] Single `v=spf1 ...` TXT record per hostname (no duplicate SPF records).
- [ ] `DMARC` TXT record live at `_dmarc.yourdomain.com` (start with `p=none` for 48h to watch reports, then move to `p=quarantine` or `p=reject`).
- [ ] `EMAIL_FROM` matches the verified domain exactly.
- [ ] Logged into `/admin` → **Reports & Ops** → clicked **Send Test Email** to a Gmail/Outlook inbox and verified **SPF: PASS**, **DKIM: PASS**, **DMARC: PASS** in **Show Original** email headers.
- [ ] Tested signup verification link, password reset 30m link, and verified unverified users see the ranked-lock banner cleanly.
