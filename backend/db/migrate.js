require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const schema = `
CREATE TABLE IF NOT EXISTS calculations (
  id            SERIAL PRIMARY KEY,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email         TEXT,
  subscribed    BOOLEAN NOT NULL DEFAULT FALSE,
  birth_year    INTEGER NOT NULL,
  gender        CHAR(1) NOT NULL CHECK (gender IN ('M','F')),
  current_year  INTEGER NOT NULL,
  chrono_age    INTEGER NOT NULL,
  relative_age  NUMERIC(5,1) NOT NULL,
  age_diff      NUMERIC(5,1) NOT NULL,
  effective_le  NUMERIC(5,1) NOT NULL,
  reference_le  NUMERIC(5,1) NOT NULL,
  periods       JSONB NOT NULL,
  results       JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calculations_email ON calculations(email);
CREATE INDEX IF NOT EXISTS idx_calculations_created_at ON calculations(created_at);

CREATE TABLE IF NOT EXISTS email_list (
  id          SERIAL PRIMARY KEY,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  email       TEXT NOT NULL UNIQUE,
  source      TEXT DEFAULT 'calculator'
);
`;

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Running migrations...');
    await client.query(schema);
    console.log('Migrations complete.');
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
