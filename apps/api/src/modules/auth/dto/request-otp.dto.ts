import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, MaxLength } from 'class-validator';
import { NormalizeEmail } from './normalize-email';

export class RequestOtpDto {
  @ApiProperty({
    description: 'Email address that receives the one-time code.',
    example: 'user@example.com',
    format: 'email',
    maxLength: 320,
  })
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(320)
  email!: string;
}
