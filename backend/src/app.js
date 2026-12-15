import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import { checkHealth } from './controllers/healthController.js';
import apiRoutes from './routes/index.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.clientOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin is not allowed: ${origin}`));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

if (env.nodeEnv !== 'test') {
  app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
}

const apiLimiter = createRateLimiter({ windowMs: 60_000, max: 300 });
const authLimiter = createRateLimiter({
  windowMs: 15 * 60_000,
  max: 60,
  message: 'Too many authentication attempts, please wait and retry.',
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use(
  ['/api/auth/verify-email', '/api/auth/resend-verification'],
  createRateLimiter({
    windowMs: 15 * 60_000,
    max: 5,
    message: 'Too many verification attempts, please wait and retry.',
  })
);
app.use('/api', apiLimiter, apiRoutes);
app.get('/', checkHealth);

app.use(notFound);
app.use(errorHandler);

export default app;
