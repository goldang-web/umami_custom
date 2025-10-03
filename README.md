# Umami Analytics - Custom Enhanced Version

<p align="center">
  <img src="https://content.umami.is/website/images/umami-logo.png" alt="Umami Logo" width="100">
  <br><br>
  <strong>🚀 Enhanced Umami with Website-Specific Domain Control & Copy Features</strong>
</p>

---

## 📋 Table of Contents
- [✨ Custom Features](#-custom-features)
- [🛠 What's Changed](#-whats-changed)
- [⚙️ Installation](#️-installation)
- [📊 Usage Guide](#-usage-guide)
- [🚀 Deployment](#-deployment)
- [🔧 Configuration](#-configuration)

---

## ✨ Custom Features

### 1. 🎯 **Website-Specific Domain Allowlist**
- **Per-Website Domain Control**: Each website can have its own allowed domain list
- **Wildcard Subdomain Support**: `mail.my` automatically allows `*.mail.my`
- **UI Management**: Add/edit domains directly in website settings
- **Fallback Support**: Uses global `ALLOWED_HOST_PATTERNS` if website allowlist is empty
- **Security**: Blocks unauthorized domains from sending analytics data

### 2. 📋 **Domain Copy Button**
- **Quick Copy**: One-click copy domain names from Referrers table
- **Visual Feedback**: Toast notification on successful copy
- **Smart Display**: Only shows for valid domains (hides for '(direct)')

---

## 🛠 What's Changed

### Database Schema
```sql
-- Added to 'website' table
ALTER TABLE website ADD COLUMN allowed_domains VARCHAR(2000);
```

### Modified Files
```
✅ prisma/schema.prisma              # Database schema
✅ src/app/api/send/route.ts         # Domain verification per website
✅ src/app/api/websites/route.ts     # Create website with domains
✅ src/app/api/websites/[websiteId]/route.ts  # Update website domains
✅ src/lib/middleware/verify.ts      # Domain validation logic
✅ src/app/(main)/settings/websites/[websiteId]/WebsiteEditForm.tsx  # UI form
✅ src/components/metrics/ReferrersTable.tsx  # Copy button feature
```

---

## ⚙️ Installation

### Prerequisites
- Node.js 18+
- PostgreSQL database (Neon, Supabase, or local)

### Setup

1. **Clone the repository**
```bash
git clone https://github.com/DokGae/umami-custom.git
cd umami-custom
```

2. **Install dependencies**
```bash
npm install
```

3. **Configure environment**
```bash
# Copy environment template
cp .env.example .env

# Edit .env with your settings
DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require
APP_SECRET=your-random-secret-key
```

4. **Initialize database**
```bash
# Push schema to database
npx prisma db push

# Generate Prisma client
npx prisma generate
```

5. **Run development server**
```bash
npm run dev
```

Visit: `http://localhost:3000`

---

## 📊 Usage Guide

### 1. Add Tracking Code to Your Website

**Basic Installation:**
```html
<script
  defer
  src="https://your-umami-domain.com/script.js"
  data-website-id="your-website-id"
></script>
```

**Example:**
```html
<!-- Place before </head> tag -->
<script
  defer
  src="https://analytics.yourdomain.com/script.js"
  data-website-id="f6206cf2-9f1e-4186-9525-2709b1f900e0"
></script>
```

### 2. Configure Website-Specific Allowed Domains

#### Via Web UI (Recommended)
1. Login to your Umami dashboard
2. Go to **Settings** → **Websites**
3. Select your website
4. Click **Details** tab
5. Find **"Allowed Domains"** field
6. Enter domains (comma-separated):
   ```
   mail.my, shop.io, blog.com
   ```
7. Click **Save**

**How it works:**
- `mail.my` → Allows `mail.my`, `*.mail.my` (all subdomains)
- `shop.io` → Allows `shop.io`, `*.shop.io`
- Other domains → Blocked ❌

#### Domain Examples
```
# Single domain with subdomains
Allowed Domains: example.com
✅ example.com
✅ www.example.com
✅ blog.example.com
✅ shop.example.com

# Multiple domains
Allowed Domains: mail.my, shop.io, blog.com
✅ mail.my, mail2.mail.my
✅ shop.io, api.shop.io
✅ blog.com, www.blog.com
❌ hacker.com (blocked)
```

### 3. Copy Domain Names

**In Referrers Table:**
1. Go to **Visitor Flows** page
2. Select **Domain** view
3. Find domain name in the list
4. Click **Copy icon** (📋) next to domain
5. Domain copied to clipboard! 🎉

---

## 🚀 Deployment

### Vercel (Recommended)

1. **Push to GitHub**
```bash
git add .
git commit -m "Initial commit"
git push origin master
```

2. **Deploy to Vercel**
- Go to [Vercel Dashboard](https://vercel.com)
- Import your GitHub repository
- Add environment variables:
  ```
  DATABASE_URL=postgresql://...
  APP_SECRET=your-secret-key
  ```
- Deploy!

3. **Vercel will automatically:**
- Run `npx prisma generate`
- Run `npm run build`
- Deploy your application

### Other Platforms

**Docker:**
```bash
docker build -t umami-custom .
docker run -p 3000:3000 -e DATABASE_URL=... umami-custom
```

**Railway, Render, Fly.io:**
- Similar to Vercel
- Set environment variables
- Deploy from GitHub

---

## 🔧 Configuration

### Environment Variables

#### Required
| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@host/db?sslmode=require` |
| `APP_SECRET` | JWT secret key | Random 32+ character string |

#### Optional
| Variable | Description | Default |
|----------|-------------|---------|
| `ALLOWED_HOST_PATTERNS` | Global domain fallback | None (website-specific used first) |
| `DEBUG_DOMAIN_CHECK` | Enable domain verification logs | `false` |
| `STRICT_DOMAIN_CHECK` | Block requests without Origin/Referer | `false` |
| `CLIENT_IP_HEADER` | IP header for Vercel/Cloudflare | `x-forwarded-for` |

### Database Support
- ✅ PostgreSQL (Neon, Supabase, Railway)
- ✅ MySQL
- ✅ SQLite (development only)

---

## 🔍 Features in Detail

### Domain Verification Flow

```
1. Browser sends analytics request
   ↓
2. Server checks request headers (Origin/Referer)
   ↓
3. Lookup website by website-id
   ↓
4. Check website.allowedDomains
   ↓ (if empty)
5. Fallback to ALLOWED_HOST_PATTERNS
   ↓
6. Validate domain with wildcard support
   ↓
7. ✅ Allow or ❌ Block
```

### Wildcard Matching Logic

**Pattern:** `mail.my`
```javascript
// Exact match
'mail.my' → ✅ Allowed

// Subdomain match
'www.mail.my' → ✅ Allowed (endsWith '.mail.my')
'shop.mail.my' → ✅ Allowed
'api.shop.mail.my' → ✅ Allowed

// Not matched
'notmail.my' → ❌ Blocked
'mail.mysite.com' → ❌ Blocked
```

---

## 📝 Differences from Original Umami

### ✅ Added Features
1. **Website-specific domain allowlists** (DB field: `allowed_domains`)
2. **Domain copy button** in Referrers table
3. **Per-website verification** logic

### 🔄 Modified Behavior
1. **Domain verification**: Now checks website-specific list first, then global env var
2. **API routes**: Updated to save/load `allowedDomains`
3. **UI**: Added domain management in website settings

### 🎯 Use Cases

**Scenario 1: Multiple Projects**
```
Website A (E-commerce)
  └─ Allowed: shop.my, checkout.my

Website B (Blog)
  └─ Allowed: blog.io, www.blog.io

Website C (SaaS)
  └─ Allowed: app.saas.com, api.saas.com
```

**Scenario 2: Development Workflow**
```
Production Website
  └─ Allowed: example.com

Staging Website
  └─ Allowed: staging.example.com, localhost
```

---

## 🤝 Contributing

This is a customized fork of [Umami Analytics](https://github.com/umami-software/umami).

### Development
```bash
# Install dependencies
npm install

# Run dev server
npm run dev

# Run tests
npm test

# Build for production
npm run build
```

---

## 📄 License

MIT License - Based on [Umami Analytics](https://github.com/umami-software/umami)

---

## 🔗 Links

- **Original Umami**: https://umami.is
- **Documentation**: https://umami.is/docs
- **GitHub**: https://github.com/DokGae/umami-custom

---

<p align="center">
  <strong>Built with ❤️ by DokGae</strong>
  <br>
  Enhanced version of Umami Analytics
</p>
