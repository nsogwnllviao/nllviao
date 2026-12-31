import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class OtpRequestDto {
  @ApiProperty({
    description:
      'Iranian mobile number. Accepts 09…, 98… and +98… forms; normalized to 09… server-side.',
    example: '09123456789',
    minLength: 10,
    maxLength: 20,
  })
  @IsString()
  @MinLength(10)
  @MaxLength(20)
  phone!: string;
}
