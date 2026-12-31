import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'Identifier of the paid plan to buy.',
    example: 'trader_base',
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
      'Purchase duration in months. 6 months charges 5% less per month, 12 months 25% less.',
    enum: [1, 6, 12],
    default: 1,
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @IsIn([1, 6, 12])
  durationMonths: number = 1;
}
