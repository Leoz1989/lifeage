# Deploying LifeAge

## Overview
- **Frontend**: Static files → AWS Amplify (or Netlify/Vercel — all free tiers work)
- **Backend**: Node.js API → Railway (simplest) or Render
- **Database**: PostgreSQL → Railway's built-in DB, or Neon (free tier)

---

## 1. GitHub

```bash
cd /home/claude/lifeage
git init
git add .
git commit -m "Initial commit"
# Create a repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/lifeage.git
git push -u origin main
```

---

## 2. Database (Railway — easiest)

1. Go to [railway.app](https://railway.app) → New Project → PostgreSQL
2. Copy the `DATABASE_URL` from the Variables tab
3. Run the migration once your backend is deployed:
   ```bash
   DATABASE_URL=your_url node backend/db/migrate.js
   ```

---

## 3. Backend (Railway)

1. In the same Railway project → Add Service → GitHub Repo → select `lifeage`
2. Set **Root Directory**: `backend`
3. Set **Start Command**: `node src/index.js`
4. Add environment variables (Variables tab):
   ```
   DATABASE_URL=        # from step 2
   RESEND_API_KEY=      # from resend.com
   EMAIL_FROM=noreply@lifeage.com
   EMAIL_FROM_NAME=LifeAge
   FRONTEND_URL=https://your-amplify-url.amplifyapp.com
   NODE_ENV=production
   ```
5. Note the generated URL, e.g. `https://lifeage-api.up.railway.app`

---

## 4. Frontend (AWS Amplify)

1. Go to [console.aws.amazon.com/amplify](https://console.aws.amazon.com/amplify)
2. Host web app → GitHub → select `lifeage` repo
3. Set **App root**: `frontend`
4. Set **Build settings** (Amplify auto-detects static, but confirm):
   - Build command: *(none — static site)*
   - Output directory: `public`
5. Deploy

**Update `API_BASE` in `frontend/public/app.js`** once you have both URLs:
```js
const API_BASE = window.location.hostname === 'localhost'
  ? 'http://localhost:3001/api'
  : 'https://lifeage-api.up.railway.app/api'; // ← your Railway URL
```

---

## 5. Custom domain (once you have it)

- In Amplify: Domain management → Add domain → `lifeage.com`
- Update `FRONTEND_URL` in Railway env vars to `https://lifeage.com`
- Update `EMAIL_FROM` to match a verified domain in Resend

---

## Local development

```bash
# Terminal 1 — backend
cd backend && cp .env.example .env   # fill in values
npm install && npm run dev

# Terminal 2 — frontend
cd frontend/public && npx serve .   # or just open index.html
```
