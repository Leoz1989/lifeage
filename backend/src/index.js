require('dotenv').config();
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const db = require('./db');
const { calculate, LE_DATA } = require('./leData');
const { generateReport } = require('./pdf');
const { sendReport } = require('./email');

const app = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ──
app.use(express.json());
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST'],
}));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX || '20'),
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api/', limiter);

// ── Validation helpers ──
const periodSchema = [
  body('periods').isArray({ min: 1, max: 20 }).withMessage('1–20 periods required'),
  body('periods.*.code').isIn(Object.keys(LE_DATA)).withMessage('Invalid country code'),
  body('periods.*.from').isInt({ min: 1900, max: 2030 }),
  body('periods.*.to').isInt({ min: 1900, max: 2030 }),
];

const baseSchema = [
  body('birthYear').isInt({ min: 1900, max: 2020 }),
  body('gender').isIn(['M', 'F']),
  body('currentYear').isInt({ min: 1950, max: 2100 }),
  ...periodSchema,
];

// ── Routes ──

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Country list
app.get('/api/countries', (req, res) => {
  const list = Object.entries(LE_DATA)
    .map(([code, d]) => ({ code, name: d.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json(list);
});

// Calculate (no email — just returns JSON results)
app.post('/api/calculate', baseSchema, (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { birthYear, gender, currentYear, periods } = req.body;
  const results = calculate({ birthYear, gender, currentYear, periods });
  res.json(results);
});

// Calculate + email report + store in DB
app.post('/api/report',
  [
    ...baseSchema,
    body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
    body('subscribe').optional().isBoolean(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { birthYear, gender, currentYear, periods, email, subscribe } = req.body;
    const userInput = { birthYear, gender, currentYear, periods };

    try {
      const results = calculate(userInput);

      // Store in DB
      await db.query(
        `INSERT INTO calculations
           (email, subscribed, birth_year, gender, current_year,
            chrono_age, relative_age, age_diff, effective_le, reference_le, periods, results)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          email || null,
          !!subscribe,
          birthYear, gender, currentYear,
          results.chronoAge, results.relativeAge, results.ageDiff,
          results.effectiveLE, results.referenceLE,
          JSON.stringify(periods),
          JSON.stringify(results.details),
        ]
      );

      // Add to email list if subscribed
      if (email && subscribe) {
        await db.query(
          `INSERT INTO email_list (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`,
          [email]
        );
      }

      // Generate and send PDF if email provided
      if (email) {
        const pdfBuffer = await generateReport(results, userInput);
        await sendReport({ to: email, pdfBuffer, results, userInput });
      }

      res.json({ ok: true, results });
    } catch (err) {
      console.error('Report error:', err);
      res.status(500).json({ error: 'Failed to process report. Please try again.' });
    }
  }
);

app.listen(PORT, () => {
  console.log(`LifeAge API running on port ${PORT}`);
});
