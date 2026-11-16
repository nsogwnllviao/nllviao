import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  RATE_LIMIT_BLOCK_DURATION_MS,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMITS,
} from '../rate-limit/rate-limit.constants';
import { CreateForecastDto, ListJobsQueryDto } from './dto/create-forecast.dto';
import { JobsService } from './jobs.service';

@Controller('forecast')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({
    default: {
      limit: RATE_LIMITS.forecast,
      ttl: RATE_LIMIT_WINDOW_MS,
      blockDuration: RATE_LIMIT_BLOCK_DURATION_MS,
    },
  })
  createForecast(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: CreateForecastDto,
  ) {
    return this.jobsService.createForecast(this.requireUser(user).id, dto);
  }

  @Get()
  listJobs(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query() query: ListJobsQueryDto,
  ) {
    return this.jobsService.listJobs(this.requireUser(user).id, query.limit);
  }

  @Get(':jobId')
  getJob(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Param('jobId', new ParseUUIDPipe()) jobId: string,
  ) {
    return this.jobsService.getJob(this.requireUser(user).id, jobId);
  }

  private requireUser(user: AuthenticatedUser | undefined): AuthenticatedUser {
    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'authentication required',
      });
    }

    return user;
  }
}
