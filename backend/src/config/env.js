const { z } = require('zod');

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  // NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL').default('http://localhost:5173'),
  TELEGRAM_WEBHOOK_SECRET: z.string().min(1, 'TELEGRAM_WEBHOOK_SECRET is required'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('Invalid environment configuration:');
  result.error.issues.forEach((issue) => {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  });
  throw new Error('Environment validation failed');
}

const env = Object.freeze(result.data);

module.exports = env;
