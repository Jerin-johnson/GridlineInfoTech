import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_POLICY_KEY = 'RATE_LIMIT_POLICY';

export type RateLimitPolicyName =
  'auth_login' | 'auth_register' | 'auth_refresh' | 'payment_initiate';

export const RateLimitPolicy = (policy: RateLimitPolicyName) =>
  SetMetadata(RATE_LIMIT_POLICY_KEY, policy);
