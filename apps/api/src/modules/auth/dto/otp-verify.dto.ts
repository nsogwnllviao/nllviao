import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class OtpVerifyDto {
  @ApiProperty({
    description:
      'Iranian mobile number the code was requested for (09…, 98… or +98… forms).',
    example: '09123456789',
    minLength: 10,
    maxLength: 20,
  })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  phone!: string;

  @ApiProperty({
    description: 'The 6-digit OTP code sent by SMS.',
    example: '123456',
    pattern: '^\\d{6}$',
    minLength: 6,
    maxLength: 6,
  })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}
