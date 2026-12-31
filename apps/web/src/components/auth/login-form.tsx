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
import { ApiError, apiFetch } from "@/lib/api-client";
import { revalidateField, setFieldError } from "@/lib/form-errors";
import { messages } from "@/lib/messages";
import { useAuth } from "@/providers/auth-provider";

const EMAIL_MAX_LENGTH = 320;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  email?: string;
  password?: string;
  code?: string;
}

const OTP_CODE_PATTERN = /^[0-9]{6}$/;

function validateEmail(value: string): string | undefined {
  const email = value.trim();

  if (!email) {
    return messages.emailRequired;
  }

  if (email.length > EMAIL_MAX_LENGTH) {
    return messages.emailTooLong;
  }

  if (!EMAIL_PATTERN.test(email)) {
    return messages.emailInvalid;
  }

  return undefined;
}

function validatePassword(value: string): string | undefined {
  return value ? undefined : messages.passwordRequired;
}

function validateOtpCode(value: string): string | undefined {
  return OTP_CODE_PATTERN.test(value.trim()) ? undefined : messages.otpInvalidCode;
}

function getLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (
      error.status === 0 ||
      error.code === "NETWORK_ERROR" ||
      error.code === "REQUEST_TIMEOUT"
    ) {
      return messages.networkError;
    }

    if (error.status === 401 || error.code === "UNAUTHORIZED") {
      return messages.invalidCredentialsError;
    }

    if (error.status === 400 || error.code === "INVALID_REQUEST") {
      return messages.invalidRequestError;
    }
  }

  return messages.unexpectedError;
}

export function LoginForm() {
  const { status, login, loginWithOtp } = useAuth();
  const router = useRouter();
  const redirected = useRef(false);
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const focusFirstError = useFocusFirstError(formRef);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "otp">("password");
  const [otpStep, setOtpStep] = useState<"request" | "verify">("request");
  const [code, setCode] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (status === "authenticated" && !redirected.current) {
      redirected.current = true;
      router.replace("/dashboard");
    }
  }, [router, status]);

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;

    setEmail(value);
    setErrors((current) =>
      revalidateField(current, "email", () => validateEmail(value)),
    );
    setFormError(null);
  }

  function handleEmailBlur() {
    setErrors((current) =>
      setFieldError(current, "email", validateEmail(email)),
    );
  }

  function handlePasswordChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;

    setPassword(value);
    setErrors((current) =>
      revalidateField(current, "password", () => validatePassword(value)),
    );
    setFormError(null);
  }

  function handlePasswordBlur() {
    setErrors((current) =>
      setFieldError(current, "password", validatePassword(password)),
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting.current) {
      return;
    }

    setFormError(null);
    setOtpNotice(null);

    if (mode === "otp") {
      await handleOtpSubmit();
      return;
    }

    const nextErrors: FieldErrors = {};
    const emailError = validateEmail(email);

    if (emailError) {
      nextErrors.email = emailError;
    }

    const passwordError = validatePassword(password);

    if (passwordError) {
      nextErrors.password = passwordError;
    }

    if (nextErrors.email || nextErrors.password) {
      setErrors(nextErrors);
      focusFirstError();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);

    try {
      await login(email.trim(), password);

      if (!redirected.current) {
        redirected.current = true;
        router.replace("/dashboard");
      }
    } catch (error) {
      setFormError(getLoginErrorMessage(error));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleOtpSubmit() {
    const emailError = validateEmail(email);

    if (emailError) {
      setErrors({ email: emailError });
      focusFirstError();
      return;
    }

    if (otpStep === "request") {
      submitting.current = true;
      setIsSubmitting(true);

      try {
        await apiFetch("/auth/otp/request", {
          method: "POST",
          body: JSON.stringify({ email: email.trim() }),
          skipAuthRefresh: true,
        });
        setOtpStep("verify");
        setOtpNotice(messages.otpCodeSent);
      } catch (error) {
        setFormError(
          error instanceof ApiError &&
            (error.status === 0 || error.code === "NETWORK_ERROR")
            ? messages.networkError
            : messages.otpRequestFailed,
        );
      } finally {
        submitting.current = false;
        setIsSubmitting(false);
      }
      return;
    }

    const codeError = validateOtpCode(code);

    if (codeError) {
      setErrors({ code: codeError });
      focusFirstError();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);

    try {
      await loginWithOtp(email.trim(), code.trim());

      if (!redirected.current) {
        redirected.current = true;
        router.replace("/dashboard");
      }
    } catch (error) {
      setFormError(
        error instanceof ApiError && error.status === 401
          ? messages.otpInvalidCode
          : getLoginErrorMessage(error),
      );
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  if (status === "loading") {
    return <Loading />;
  }

  if (status === "authenticated") {
    return null;
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={handleSubmit}
      className="space-y-5"
    >
      {formError ? (
        <Alert>{formError}</Alert>
      ) : null}

      {otpNotice ? (
        <Alert tone="success" role="status">
          {otpNotice}
        </Alert>
      ) : null}

      <div className="flex gap-2" role="group" aria-label={messages.login}>
        <button
          type="button"
          aria-pressed={mode === "password"}
          onClick={() => {
            setMode("password");
            setFormError(null);
            setOtpNotice(null);
          }}
          className="btn-secondary flex-1 py-2.5"
        >
          {messages.otpModePassword}
        </button>
        <button
          type="button"
          aria-pressed={mode === "otp"}
          onClick={() => {
            setMode("otp");
            setFormError(null);
            setOtpNotice(null);
          }}
          className="btn-secondary flex-1 py-2.5"
        >
          {messages.otpModeCode}
        </button>
      </div>

      <FormField
        label={messages.email}
        name="email"
        type="email"
        dir="ltr"
        autoComplete="email"
        required
        value={email}
        onChange={handleEmailChange}
        onBlur={handleEmailBlur}
        error={errors.email}
      />

      {mode === "password" ? (
        <FormField
          label={messages.password}
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          value={password}
          onChange={handlePasswordChange}
          onBlur={handlePasswordBlur}
          error={errors.password}
        />
      ) : otpStep === "verify" ? (
        <FormField
          label={messages.otpCodeLabel}
          name="code"
          type="text"
          dir="ltr"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={6}
          value={code}
          onChange={(event) => {
            const value = event.target.value.replace(/[^0-9]/g, "");
            setCode(value);
            setErrors((current) =>
              revalidateField(current, "code", () => validateOtpCode(value)),
            );
            setFormError(null);
          }}
          onBlur={() => {
            setErrors((current) =>
              setFieldError(current, "code", validateOtpCode(code)),
            );
          }}
          error={errors.code}
        />
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        aria-busy={isSubmitting}
        className="btn-primary w-full py-3"
      >
        {isSubmitting
          ? mode === "otp"
            ? otpStep === "request"
              ? messages.otpSendingCode
              : messages.otpVerifying
            : messages.loggingIn
          : mode === "otp"
            ? otpStep === "request"
              ? messages.otpSendCode
              : messages.otpVerify
            : messages.login}
      </button>
    </form>
  );
}
