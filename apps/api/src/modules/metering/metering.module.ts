import { Module } from '@nestjs/common';
import { CreditsModule } from '../credits/credits.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { MeteringService } from './metering.service';
import { UsageController } from './usage.controller';

@Module({
  imports: [SubscriptionsModule, CreditsModule],
  controllers: [UsageController],
  providers: [MeteringService],
  exports: [MeteringService],
})
export class MeteringModule {}
