import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { Model } from 'mongoose';
import { RateLimit, RateLimitDocument } from '../schemas/rate-limit.schema';

@Injectable()
export class MongoThrottlerStorage implements ThrottlerStorage {
  constructor(
    @InjectModel(RateLimit.name)
    private readonly rateLimitModel: Model<RateLimitDocument>,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const namespacedKey = `${throttlerName}:${key}`;
    const now = new Date();
    const nextExpiresAt = new Date(now.getTime() + ttl);
    const nextBlockedUntil =
      blockDuration > 0
        ? new Date(now.getTime() + blockDuration)
        : nextExpiresAt;

    // Atomic pipeline update: reset window if expired or missing; otherwise increment hits
    const doc = await this.rateLimitModel
      .findOneAndUpdate(
        { key: namespacedKey },
        [
          {
            $set: {
              key: namespacedKey,
              isExpired: {
                $or: [
                  { $eq: [{ $ifNull: ['$expiresAt', null] }, null] },
                  { $lte: ['$expiresAt', now] },
                ],
              },
            },
          },
          {
            $set: {
              totalHits: {
                $cond: ['$isExpired', 1, { $add: ['$totalHits', 1] }],
              },
              expiresAt: {
                $cond: ['$isExpired', nextExpiresAt, '$expiresAt'],
              },
              blockedUntil: {
                $cond: [
                  '$isExpired',
                  null,
                  {
                    $cond: [
                      {
                        $and: [
                          { $gte: [{ $add: ['$totalHits', 1] }, limit + 1] },
                          {
                            $or: [
                              {
                                $eq: [
                                  { $ifNull: ['$blockedUntil', null] },
                                  null,
                                ],
                              },
                              { $lte: ['$blockedUntil', now] },
                            ],
                          },
                        ],
                      },
                      nextBlockedUntil,
                      '$blockedUntil',
                    ],
                  },
                ],
              },
            },
          },
          { $unset: 'isExpired' },
        ],
        { upsert: true, new: true },
      )
      .lean()
      .exec();

    const expiresAtMs = doc?.expiresAt
      ? new Date(doc.expiresAt).getTime()
      : nextExpiresAt.getTime();
    const timeToExpire = Math.max(
      1,
      Math.ceil((expiresAtMs - now.getTime()) / 1000),
    );

    const totalHits = doc?.totalHits ?? 1;
    const blockedUntilMs = doc?.blockedUntil
      ? new Date(doc.blockedUntil).getTime()
      : 0;
    const isBlocked = blockedUntilMs > now.getTime() || totalHits > limit;
    const timeToBlockExpire = isBlocked
      ? Math.max(
          1,
          Math.ceil(
            ((blockedUntilMs > now.getTime() ? blockedUntilMs : expiresAtMs) -
              now.getTime()) /
              1000,
          ),
        )
      : 0;

    return {
      totalHits,
      timeToExpire,
      isBlocked,
      timeToBlockExpire,
    };
  }
}
