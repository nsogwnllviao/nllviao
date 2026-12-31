"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { FormField } from "@/components/auth/form-field";
import { Alert } from "@/components/ui/alert";
import { Loading } from "@/components/ui/loading";
import { useFocusFirstError } from "@/hooks/use-focus-first-error";
import { ApiError } from "@/lib/api-client";
import { normalizeIranianPhone } from "@/lib/auth-otp";
import { revalidateField, setFieldError } from "@/lib/form-errors";
import { messages } from "@/lib/messages";
import { useAuth } from "@/providers/auth-provider";

type OtpStep = "phone" | "code";

interface FieldErrors {
  phone?: string;
  code?: string;
}

function normalizeCodeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[^\d]/g, "");
}

function validatePhone(value: string): string | undefined {
  if (!value.trim()) {
    return messages.phoneRequired;
  }

  return normalizeIranianPhone(value) ? undefined : messages.phoneInvalid;
}

function validateCode(value: string): string | undefined {
  const code = value.trim();

  if (!code) {
    return messages.otpCodeRequired;
  }

  return /^\d{6}$/.test(normalizeCodeDigits(code))
    ? undefined
    : messages.otpCodeInvalid;
}

function getOtpErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (
      error.status === 0 ||
      error.code === "NETWORK_ERROR" ||
      error.code === "REQUEST_TIMEOUT"
    ) {
      return messages.networkError;
    }

    if (
      error.status === 401 ||
      error.code === "INVALID_OTP" ||
      error.code === "UNAUTHORIZED"
    ) {
      return messages.otpWrongCodeError;
    }

    if (error.status === 503 || error.code === "SMS_NOT_CONFIGURED") {
      return messages.otpSmsNotConfiguredError;
    }

    if (error.status === 429) {
      return messages.otpRateLimitedError;
    }

    if (error.code === "INVALID_PHONE") {
      return messages.phoneInvalid;
    }

    if (error.status === 400 || error.code === "INVALID_REQUEST") {
      return messages.invalidRequestError;
    }
  }

  return messages.unexpectedError;
}

export function OtpLoginForm() {
  const { status, requestOtp, loginWithOtp } = useAuth();
  const router = useRouter();
  const redirected = useRef(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [step, setStep] = useState<OtpStep>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && !redirected.current) {
      redirected.current = true;
      router.replace("/dashboard");
    }
  }, [router, status]);

  function handlePhoneChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;

    setPhone(value);
    setErrors((current) =>
      revalidateField(current, "phone", () => validatePhone(value)),
    );
    setFormError(null);
  }

  function handlePhoneBlur() {
    setErrors((current) =>
      setFieldError(current, "phone", validatePhone(phone)),
    );
  }

  function handleCodeChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;

    setCode(value);
    setErrors((current) =>
      revalidateField(current, "code", () => validateCode(value)),
    );
    setFormError(null);
  }

  function handleCodeBlur() {
    setErrors((current) =>
      setFieldError(current, "code", validateCode(code)),
    );
  }

  async function sendCode(normalized: string): Promise<boolean> {
    await requestOtp(normalized);
    setNormalizedPhone(normalized);
    setStep("code");

    return true;
  }

  async function handlePhoneSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current) {
      return;
    }

    setFormError(null);

    const phoneError = validatePhone(phone);

    if (phoneError) {
      setErrors({ phone: phoneError });
      focusFirstError();
      return;
    }

    const normalized = normalizeIranianPhone(phone);

    if (!normalized) {
      setErrors({ phone: messages.phoneInvalid });
      focusFirstError();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    setErrors({});

    try {
      await sendCode(normalized);
    } catch (error) {
      setFormError(getOtpErrorMessage(error));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current || !normalizedPhone) {
      return;
    }

    setFormError(null);

    const codeError = validateCode(code);

    if (codeError) {
      setErrors({ code: codeError });
      focusFirstError();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);

    try {
      await loginWithOtp(normalizedPhone, normalizeCodeDigits(code.trim()));

      if (!redirected.current) {
        redirected.current = true;
        router.replace("/dashboard");
      }
    } catch (error) {
      setFormError(getOtpErrorMessage(error));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    if (isResending || submitting.current || !normalizedPhone) {
      return;
    }

    setIsResending(true);
    setFormError(null);

    try {
      await requestOtp(normalizedPhone);
    } catch (error) {
      setFormError(getOtpErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  }

  if (status === "loading") {
    return <Loading />;
  }

  if (status === "authenticated") {
    return null;
  }

  if (step === "code") {
    return (
      <form
        ref={formRef}
        noValidate
        onSubmit={handleCodeSubmit}
        className="space-y-5"
      >
        {formError ? <Alert>{formError}</Alert> : null}

        <Alert tone="success" role="status">
          {messages.otpSentHint}
        </Alert>

        <FormField
          label={messages.otpCode}
          name="code"
          type="text"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={handleCodeChange}
          onBlur={handleCodeBlur}
          error={errors.code}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className="btn-primary w-full py-3"
        >
          {isSubmitting ? messages.otpVerifying : messages.otpVerify}
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
          <button
            type="button"
            onClick={() => {
              void handleResend();
            }}
            disabled={isResending || isSubmitting}
            aria-busy={isResending}
            className="link-quiet disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isResending ? messages.otpSending : messages.otpResend}
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setErrors({});
              setFormError(null);
            }}
            className="link-quiet"
          >
            {messages.otpChangePhone}
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handlePhoneSubmit}
      className="space-y-5"
    >
      {formError ? <Alert>{formError}</Alert> : null}

      <FormField
        label={messages.phone}
        name="phone"
        type="tel"
        dir="ltr"
        inputMode="tel"
        autoComplete="tel"
        required
        value={phone}
        onChange={handlePhoneChange}
        onBlur={handlePhoneBlur}
        error={errors.phone}
      />

      <button
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting}
        className="btn-primary w-full py-3"
      >
        {isSubmitting ? messages.otpSending : messages.otpSendCode}
      </button>
    </form>
  );
}
