import dotenv from 'dotenv';

dotenv.config();

const parseIntEnv = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseBoolEnv = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return String(value).toLowerCase() === 'true' || value === '1';
};

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntEnv(process.env.PORT, 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz_live',
  jwtSecret: process.env.JWT_SECRET || 'dev-krikbuzz-live-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminName: process.env.ADMIN_NAME || 'Match Admin',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@12345',
  simulatorEnabled: parseBoolEnv(process.env.SIMULATOR_ENABLED, true),
  ballIntervalMs: parseIntEnv(process.env.BALL_INTERVAL_MS, 3000),
  demoMatchId: process.env.DEMO_MATCH_ID || 'demo',
  wsRequireAuth: parseBoolEnv(process.env.WS_REQUIRE_AUTH, false),
  wsMaxConnections: parseIntEnv(process.env.WS_MAX_CONNECTIONS, 10000),
  redisUrl: process.env.REDIS_URL || '',
  aiProvider: (process.env.AI_PROVIDER || 'auto').toLowerCase(),
  aiTimeoutMs: parseIntEnv(process.env.AI_TIMEOUT_MS, 4000),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'dev-krikbuzz-live-secret-change-in-production') {
  throw new Error('JWT_SECRET must be explicitly set in production');
}
