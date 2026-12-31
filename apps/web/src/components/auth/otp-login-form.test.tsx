import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-client";
import { messages } from "@/lib/messages";
import { OtpLoginForm } from "./otp-login-form";

const mocks = vi.hoisted(() => ({
  status: "unauthenticated" as "loading" | "authenticated" | "unauthenticated",
  requestOtp: vi.fn(),
  loginWithOtp: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
}));

vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({
    status: mocks.status,
    requestOtp: mocks.requestOtp,
    loginWithOtp: mocks.loginWithOtp,
  }),
}));

beforeEach(() => {
  mocks.status = "unauthenticated";
  mocks.requestOtp.mockReset();
  mocks.requestOtp.mockResolvedValue(undefined);
  mocks.loginWithOtp.mockReset();
  mocks.loginWithOtp.mockResolvedValue(undefined);
  mocks.replace.mockReset();
});

async function goToCodeStep(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(messages.phone), "09123456789");
  await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

  expect(await screen.findByLabelText(messages.otpCode)).toBeInTheDocument();
}

describe("OtpLoginForm", () => {
  it("shows validation errors and does not request a code for an invalid phone", async () => {
    const user = userEvent.setup();

    render(<OtpLoginForm />);

    await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

    expect(screen.getByText(messages.phoneRequired)).toBeInTheDocument();

    await user.type(screen.getByLabelText(messages.phone), "1234");
    await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

    expect(screen.getByText(messages.phoneInvalid)).toBeInTheDocument();
    expect(mocks.requestOtp).not.toHaveBeenCalled();
  });

  it("normalizes a +98 phone, sends the code, and moves to the code step", async () => {
    const user = userEvent.setup();

    render(<OtpLoginForm />);

    await user.type(screen.getByLabelText(messages.phone), "+98 912 345 6789");
    await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

    await waitFor(() => {
      expect(mocks.requestOtp).toHaveBeenCalledWith("09123456789");
    });
    expect(await screen.findByLabelText(messages.otpCode)).toBeInTheDocument();
    expect(screen.getByText(messages.otpSentHint)).toBeInTheDocument();
  });

  it("verifies the code and redirects to the dashboard", async () => {
    const user = userEvent.setup();

    render(<OtpLoginForm />);
    await goToCodeStep(user);

    await user.type(screen.getByLabelText(messages.otpCode), "123456");
    await user.click(screen.getByRole("button", { name: messages.otpVerify }));

    await waitFor(() => {
      expect(mocks.loginWithOtp).toHaveBeenCalledWith("09123456789", "123456");
    });
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("shows the wrong-code message for a 401 response", async () => {
    const user = userEvent.setup();
    mocks.loginWithOtp.mockRejectedValue(
      new ApiError(401, "INVALID_OTP", "invalid otp code"),
    );

    render(<OtpLoginForm />);
    await goToCodeStep(user);

    await user.type(screen.getByLabelText(messages.otpCode), "000000");
    await user.click(screen.getByRole("button", { name: messages.otpVerify }));

    expect(
      await screen.findByText(messages.otpWrongCodeError),
    ).toBeInTheDocument();
    expect(screen.queryByText("invalid otp code")).not.toBeInTheDocument();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("shows the SMS-not-configured message for a 503 response", async () => {
    const user = userEvent.setup();
    mocks.requestOtp.mockRejectedValue(
      new ApiError(503, "SMS_NOT_CONFIGURED", "sms delivery is not configured"),
    );

    render(<OtpLoginForm />);

    await user.type(screen.getByLabelText(messages.phone), "09123456789");
    await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

    expect(
      await screen.findByText(messages.otpSmsNotConfiguredError),
    ).toBeInTheDocument();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("shows the rate-limit message for a 429 response", async () => {
    const user = userEvent.setup();
    mocks.requestOtp.mockRejectedValue(
      new ApiError(429, "RATE_LIMITED", "too many requests"),
    );

    render(<OtpLoginForm />);

    await user.type(screen.getByLabelText(messages.phone), "09123456789");
    await user.click(screen.getByRole("button", { name: messages.otpSendCode }));

    expect(
      await screen.findByText(messages.otpRateLimitedError),
    ).toBeInTheDocument();
  });

  it("resends the code from the code step", async () => {
    const user = userEvent.setup();

    render(<OtpLoginForm />);
    await goToCodeStep(user);

    await user.click(screen.getByRole("button", { name: messages.otpResend }));

    await waitFor(() => {
      expect(mocks.requestOtp).toHaveBeenCalledTimes(2);
    });
    expect(mocks.requestOtp).toHaveBeenLastCalledWith("09123456789");
  });

  it("redirects an already authenticated user and hides the form", async () => {
    mocks.status = "authenticated";

    render(<OtpLoginForm />);

    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith("/dashboard");
    });
    expect(screen.queryByLabelText(messages.phone)).not.toBeInTheDocument();
  });
});
