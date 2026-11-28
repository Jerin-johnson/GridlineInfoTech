import Joi from 'joi';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

export const configValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  MONGODB_URI: Joi.string().required(),
  JWT_ACCESS_SECRET: Joi.string().required().min(32),
  JWT_REFRESH_SECRET: Joi.string().required().min(32),
  JWT_ACCESS_EXPIRATION: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRATION: Joi.string().default('7d'),
  GOOGLE_CLIENT_ID: Joi.string().required(),
  COOKIE_SECRET: Joi.string().optional(),
  CLOUDINARY_CLOUD_NAME: Joi.string().optional(),
  CLOUDINARY_API_KEY: Joi.string().optional(),
  CLOUDINARY_API_SECRET: Joi.string().optional(),
  CRYPTO_RPC_URL: Joi.string().uri().optional().allow(''),
  CRYPTO_CHAIN_ID: Joi.number().integer().default(11155111),
  CRYPTO_NETWORK: Joi.string().default('Sepolia'),
  CRYPTO_TOKEN_SYMBOL: Joi.string().default('USDC'),
  CRYPTO_TOKEN_ADDRESS: Joi.string()
    .pattern(/^0x[a-fA-F0-9]{40}$/)
    .invalid(ZERO_ADDRESS)
    .optional()
    .allow(''),
  CRYPTO_TOKEN_DECIMALS: Joi.number().integer().min(0).max(18).default(6),
  CRYPTO_REQUIRED_CONFIRMATIONS: Joi.number().integer().min(1).default(3),
  PAYMENT_WALLET_ADDRESS: Joi.string()
    .pattern(/^0x[a-fA-F0-9]{40}$/)
    .invalid(ZERO_ADDRESS)
    .optional()
    .allow(''),
  TRUST_PROXY: Joi.string().default('false'),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .optional()
    .allow(''),
  THROTTLE_ENABLED: Joi.boolean().default(true),
  THROTTLE_STORAGE: Joi.string().valid('memory', 'redis').optional(),
  THROTTLE_GLOBAL_TTL_MS: Joi.number().integer().min(1000).default(60000),
  THROTTLE_GLOBAL_LIMIT: Joi.number().integer().min(1).default(120),
  THROTTLE_AUTH_LOGIN_TTL_MS: Joi.number().integer().min(1000).default(60000),
  THROTTLE_AUTH_LOGIN_LIMIT: Joi.number().integer().min(1).default(5),
  THROTTLE_AUTH_REGISTER_TTL_MS: Joi.number()
    .integer()
    .min(1000)
    .default(300000),
  THROTTLE_AUTH_REGISTER_LIMIT: Joi.number().integer().min(1).default(5),
  THROTTLE_AUTH_REFRESH_TTL_MS: Joi.number().integer().min(1000).default(60000),
  THROTTLE_AUTH_REFRESH_LIMIT: Joi.number().integer().min(1).default(20),
  THROTTLE_PAYMENT_INITIATE_TTL_MS: Joi.number()
    .integer()
    .min(1000)
    .default(60000),
  THROTTLE_PAYMENT_INITIATE_LIMIT: Joi.number().integer().min(1).default(10),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'log', 'debug', 'verbose')
    .optional(),
  LOG_FORMAT: Joi.string().valid('pretty', 'json').optional(),
  LOG_HTTP_ENABLED: Joi.boolean().default(true),
});
