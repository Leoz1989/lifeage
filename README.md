# LifeAge

Calculate your age adjusted for the life expectancy of every country you've lived in.

## Project Structure

```
lifeage/
├── frontend/        # Static HTML/CSS/JS site
│   ├── public/      # index.html, assets
│   └── src/         # JS modules
├── backend/         # Node.js API server
│   ├── src/         # API routes, services
│   └── db/          # Database migrations/schema
└── README.md
```

## Stack

- **Frontend**: Vanilla HTML/CSS/JS (no build step required)
- **Backend**: Node.js + Express
- **Database**: PostgreSQL (via `pg`)
- **Email**: Resend (or swap for SendGrid)
- **PDF**: PDFKit
- **Hosting**: AWS Amplify (frontend) + Railway or Render (backend)

## Quick Start

### Backend
```bash
cd backend
npm install
cp .env.example .env   # fill in your secrets
npm run migrate        # create tables
npm start
```

### Frontend
```bash
cd frontend
# No build step — open public/index.html directly, or:
npx serve public
```

## Environment Variables

See `backend/.env.example` for all required variables.

## Deployment

See DEPLOY.md for step-by-step AWS / Vercel / Railway instructions.
 
