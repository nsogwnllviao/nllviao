import { Logger, Module } from '@nestjs/common';
import { MeteringModule } from '../metering/metering.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { JobPublisherSweeper } from './job-publisher.sweeper';
import { JobPublisherService } from './job-publisher.service';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobsTimeoutSweeper } from './jobs-timeout.sweeper';
import { ForecastResultConsumer } from './result-consumer.service';
import { ResultContractValidator } from './result-contract.validator';

@Module({
  imports: [MeteringModule, SubscriptionsModule],
  controllers: [JobsController],
  providers: [
    JobsService,
    JobPublisherService,
    JobPublisherSweeper,
    JobsTimeoutSweeper,
    ResultContractValidator,
    ForecastResultConsumer,
    {
      provide: Logger,
      useFactory: () => new Logger('JobsModule'),
    },
  ],
  exports: [JobsService],
})
export class JobsModule {}
