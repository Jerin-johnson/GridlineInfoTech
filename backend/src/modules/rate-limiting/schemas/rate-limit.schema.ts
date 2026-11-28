import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type RateLimitDocument = HydratedDocument<RateLimit>;

@Schema({ timestamps: false, collection: 'rate_limits' })
export class RateLimit {
  @Prop({ required: true, unique: true })
  key!: string;

  @Prop({ required: true, default: 0 })
  totalHits!: number;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop()
  blockedUntil?: Date;
}

export const RateLimitSchema = SchemaFactory.createForClass(RateLimit);

// Automatically purge expired rate-limit windows
RateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
