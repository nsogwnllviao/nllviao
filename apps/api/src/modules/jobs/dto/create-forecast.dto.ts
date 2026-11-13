import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  FORECAST_ANALYSES,
  FORECAST_MARKETS,
  FORECAST_METHODS,
  FORECAST_SESSIONS,
  FORECAST_TIMEFRAMES,
  type ForecastAnalysis,
  type ForecastMarket,
  type ForecastMethod,
  type ForecastSession,
  type ForecastTimeframe,
} from '../jobs.types';

const SYMBOL_PATTERN = /^[A-Za-z0-9._=/-]+$/;

export class CreateForecastDto {
  @IsIn(FORECAST_MARKETS)
  market!: ForecastMarket;

  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Matches(SYMBOL_PATTERN)
  symbol!: string;

  @IsIn(FORECAST_TIMEFRAMES)
  timeframe!: ForecastTimeframe;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(FORECAST_ANALYSES, { each: true })
  analysis!: ForecastAnalysis[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsIn(FORECAST_METHODS, { each: true })
  method!: ForecastMethod[];

  @IsInt()
  @Min(100)
  @Max(5000)
  candles!: number;

  @IsIn(FORECAST_SESSIONS)
  session: ForecastSession = 'utc';
}

export class ListJobsQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
