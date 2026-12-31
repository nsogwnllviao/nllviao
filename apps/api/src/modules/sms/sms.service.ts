import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SmsMode } from '../../config/env.validation';

function notConfigured(): ServiceUnavailableException {
  return new ServiceUnavailableException({
    code: 'SMS_NOT_CONFIGURED',
    message: 'sms delivery is not configured',
  });
}

/**
 * SMS delivery edge for phone OTP codes. `disabled` (the default) rejects
 * every send; `log` writes the code to the application log for local
 * development only (rejected in production by env validation, like
 * MAIL_MODE=log). The real gateway integration lands here once credentials
 * exist; callers only depend on `configured` and `sendOtpCode`.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly mode: SmsMode;

  constructor(config: ConfigService) {
    this.mode = config.getOrThrow<SmsMode>('SMS_MODE');
  }

  get configured(): boolean {
    return this.mode !== 'disabled';
  }

  sendOtpCode(phone: string, code: string): Promise<void> {
    if (this.mode === 'disabled') {
      throw notConfigured();
    }

    // Log mode is development-only (env validation rejects it in
    // production): the code goes to the local log/console so a developer can
    // complete the OTP flow without a real gateway.
    this.logger.log(`sms_otp_log phone=${phone} code=${code}`);
    return Promise.resolve();
  }
}
