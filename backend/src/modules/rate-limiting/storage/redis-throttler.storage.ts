import { Inject, Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import type Redis from 'ioredis';

export const REDIS_RATE_LIMIT_CLIENT = 'REDIS_RATE_LIMIT_CLIENT';

const INCREMENT_LUA_SCRIPT = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttlMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDurationMs = tonumber(ARGV[3])

local blockedPttl = redis.call('PTTL', blockKey)
if blockedPttl > 0 then
  local hits = tonumber(redis.call('GET', hitKey) or limit)
  local hitPttl = redis.call('PTTL', hitKey)
  if hitPttl < 0 then hitPttl = ttlMs end
  return { hits, hitPttl, 1, blockedPttl }
end

local hits = redis.call('INCR', hitKey)
if hits == 1 then
  redis.call('PEXPIRE', hitKey, ttlMs)
end

local hitPttl = redis.call('PTTL', hitKey)
if hitPttl < 0 then
  redis.call('PEXPIRE', hitKey, ttlMs)
  hitPttl = ttlMs
end

if hits > limit then
  local effectiveBlockMs = blockDurationMs > 0 and blockDurationMs or hitPttl
  if blockDurationMs > 0 then
    redis.call('SET', blockKey, '1', 'PX', effectiveBlockMs)
  end
  return { hits, hitPttl, 1, effectiveBlockMs }
end

return { hits, hitPttl, 0, 0 }
`;

@Injectable()
export class RedisThrottlerStorage
  implements ThrottlerStorage, OnModuleDestroy
{
  constructor(
    @Optional()
    @Inject(REDIS_RATE_LIMIT_CLIENT)
    private readonly redis: Redis | null,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    if (!this.redis) {
      throw new Error('Redis rate-limit client is not initialized');
    }

    const hitKey = `throttle:${throttlerName}:${key}`;
    const blockKey = `${hitKey}:blocked`;

    const raw = (await this.redis.eval(
      INCREMENT_LUA_SCRIPT,
      2,
      hitKey,
      blockKey,
      String(ttl),
      String(limit),
      String(blockDuration),
    )) as [number, number, number, number];

    const [totalHits, hitPttlMs, isBlockedNum, blockPttlMs] = raw;
    const isBlocked = isBlockedNum === 1;

    return {
      totalHits: Number(totalHits),
      timeToExpire: Math.max(1, Math.ceil(Number(hitPttlMs) / 1000)),
      isBlocked,
      timeToBlockExpire: isBlocked
        ? Math.max(1, Math.ceil(Number(blockPttlMs) / 1000))
        : 0,
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis && typeof this.redis.quit === 'function') {
      await this.redis.quit().catch(() => undefined);
    }
  }
}
