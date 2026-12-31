import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'Identifier of the paid plan to buy.',
    example: 'pro',
    minLength: 1,
    maxLength: 32,
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  planId!: string;

  @ApiPropertyOptional({
    description:
      'Subscription duration in months. 6 months gets 5% off per month, 12 months 25% off per month; the server recomputes the payable amount.',
    enum: [1, 6, 12],
    default: 1,
    example: 1,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && value.trim().length > 0
      ? Number(value)
      : value,
  )
  @IsIn([1, 6, 12])
  durationMonths: 1 | 6 | 12 = 1;
}
