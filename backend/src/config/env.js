import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (value, fallback) =>
  String(value || fallback)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const parsePort = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const clientOrigins = parseOrigins(
  process.env.CORS_ORIGINS || process.env.CLIENT_URL,
  'http://localhost:5173'
);

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePort(process.env.PORT, 5000),
  clientUrl: clientOrigins[0],
  clientOrigins,
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: process.env.GMAIL_APP_PASSWORD || '',
  appBaseUrl:
    process.env.APP_BASE_URL ||
    clientOrigins[0] ||
    (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173'),
});
