import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, Matches, MaxLength } from 'class-validator';
import { NormalizeEmail } from './normalize-email';

export class VerifyOtpDto {
  @ApiProperty({
    description: 'Email address the code was sent to.',
    example: 'user@example.com',
    format: 'email',
    maxLength: 320,
  })
  @NormalizeEmail()
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({
    description: 'Six-digit one-time code from the email.',
    example: '483920',
    pattern: '^[0-9]{6}$',
  })
  @Matches(/^[0-9]{6}$/)
  code!: string;
}
