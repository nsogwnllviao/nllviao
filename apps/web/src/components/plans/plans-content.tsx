"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { UsageMeter } from "@/components/dashboard/usage-meter";
import { PlanCard } from "@/components/plans/plan-card";
import { Loading } from "@/components/ui/loading";
import { ApiError, apiFetch } from "@/lib/api-client";
import type {
  ActivateSubscriptionResponse,
  CheckoutResponse,
  MeResponse,
  PlanSummary,
  PlansResponse,
  SubscriptionSummary,
  UsageSummary,
} from "@/lib/contracts";
import { messages } from "@/lib/messages";

function getCallbackNotice(search: string): {
  success: string | null;
  error: string | null;
} {
  const params = new URLSearchParams(search);
  const payment = params.get("payment");

  if (payment === "success") {
    const refId = params.get("ref");

    return {
      success: refId
        ? messages.plansPaymentSuccessWithRef(refId)
        : messages.plansPaymentSuccess,
      error: null,
    };
  }

  if (payment === "canceled") {
    return { success: null, error: messages.plansPaymentCanceled };
  }

  if (payment === "failed" || payment === "invalid") {
    return { success: null, error: messages.plansPaymentFailed };
  }

  return { success: null, error: null };
}

function getActivationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (
      error.status === 501 ||
      error.code === "PAYMENT_PROVIDER_NOT_CONFIGURED"
    ) {
      return messages.plansActivationPaymentUnavailable;
    }

    if (
      error.status === 502 ||
      error.code === "PAYMENT_PROVIDER_ERROR"
    ) {
      return messages.plansActivationPaymentProviderError;
    }

    if (
      error.status === 422 ||
      error.code === "PLAN_NOT_PAYABLE"
    ) {
      return messages.plansActivationInvalidPlan;
    }

    if (error.code === "PLAN_ALREADY_ACTIVE") {
      return messages.plansActivationPlanAlreadyActive;
    }

    if (error.status === 404 || error.code === "NOT_FOUND") {
      return messages.plansActivationPlanNotFound;
    }

    if (error.status === 409 || error.code === "CONFLICT") {
      return messages.plansActivationConflict;
    }

    if (error.status === 401 || error.code === "UNAUTHORIZED") {
      return messages.plansActivationUnauthorized;
    }

    if (
      error.status === 0 ||
      error.code === "NETWORK_ERROR" ||
      error.code === "REQUEST_TIMEOUT"
    ) {
      return messages.plansActivationNetworkError;
    }
  }

  return messages.plansActivationError;
}

export interface PlansContentProps {
  navigate?: (url: string) => void;
  initialSearch?: string;
}

export function PlansContent({
  navigate = (url) => window.location.assign(url),
  initialSearch,
}: PlansContentProps = {}) {
  const initialNotice = getCallbackNotice(initialSearch ?? "");
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [subscription, setSubscription] =
    useState<SubscriptionSummary | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activatingPlanId, setActivatingPlanId] = useState<string | null>(null);
  const [activationError, setActivationError] = useState<string | null>(
    initialNotice.error,
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(
    initialNotice.success,
  );
  const [usageRefreshError, setUsageRefreshError] = useState<string | null>(
    null,
  );
  const retrying = useRef(false);
  const activating = useRef(false);
  const retryController = useRef<AbortController | null>(null);
  const activationController = useRef<AbortController | null>(null);

  const loadData = useCallback(async (signal: AbortSignal) => {
    try {
      const [plansResponse, me, nextUsage] = await Promise.all([
        apiFetch<PlansResponse>("/plans", { signal }),
        apiFetch<MeResponse>("/me", { signal }),
        apiFetch<UsageSummary>("/me/usage", { signal }),
      ]);

      if (signal.aborted) {
        return;
      }

      setPlans(plansResponse.plans);
      setSubscription(me.subscription ?? null);
      setUsage(nextUsage);
      setLoadError(null);
    } catch (error) {
      if (signal.aborted) {
        return;
      }

      setLoadError(messages.plansLoadError);
      throw error;
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        await loadData(controller.signal);
      } catch {
        // `loadData` already records the user-facing error.
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [loadData]);

  useEffect(
    () => () => {
      retryController.current?.abort();
      activationController.current?.abort();
    },
    [],
  );

  async function handleRetry() {
    if (retrying.current) {
      return;
    }

    retrying.current = true;
    setIsRetrying(true);
    retryController.current?.abort();

    const controller = new AbortController();
    retryController.current = controller;

    try {
      await loadData(controller.signal);
    } catch {
      // `loadData` already records the user-facing error.
    } finally {
      retrying.current = false;

      if (retryController.current === controller) {
        retryController.current = null;
      }

      if (!controller.signal.aborted) {
        setIsRetrying(false);
      }
    }
  }

  async function handleActivate(plan: PlanSummary) {
    if (activating.current || subscription?.plan.id === plan.id) {
      return;
    }

    activating.current = true;
    setActivatingPlanId(plan.id);
    setActivationError(null);
    setSuccessMessage(null);
    setUsageRefreshError(null);

    const controller = new AbortController();
    activationController.current = controller;

    try {
      if (plan.id === "free") {
        const response = await apiFetch<ActivateSubscriptionResponse>(
          "/subscriptions",
          {
            method: "POST",
            body: JSON.stringify({ planId: plan.id }),
            signal: controller.signal,
          },
        );

        if (controller.signal.aborted) {
          return;
        }

        setSubscription(response.subscription);
        setSuccessMessage(messages.plansActivationSuccess);

        try {
          const nextUsage = await apiFetch<UsageSummary>("/me/usage", {
            signal: controller.signal,
          });

          if (!controller.signal.aborted) {
            setUsage(nextUsage);
          }
        } catch {
          if (!controller.signal.aborted) {
            setUsageRefreshError(messages.plansUsageRefreshError);
          }
        }
      } else {
        const response = await apiFetch<CheckoutResponse>("/payments/checkout", {
          method: "POST",
          body: JSON.stringify({ planId: plan.id }),
          signal: controller.signal,
        });

        if (controller.signal.aborted) {
          return;
        }

        navigate(response.payment.redirectUrl);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setActivationError(getActivationErrorMessage(error));
      }
    } finally {
      if (activationController.current === controller) {
        activationController.current = null;
      }

      if (!controller.signal.aborted) {
        activating.current = false;
        setActivatingPlanId(null);
      }
    }
  }

  return (
    <section aria-labelledby="plans-title" className="space-y-6">
      <h1 id="plans-title" className="text-2xl font-bold text-slate-900">
        {messages.plans}
      </h1>

      {isLoading ? <Loading /> : null}

      {!isLoading && loadError ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{loadError}</p>
          <button
            type="button"
            onClick={() => {
              void handleRetry();
            }}
            disabled={isRetrying}
            aria-busy={isRetrying}
            className="self-start rounded-md bg-red-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            {messages.retry}
          </button>
        </div>
      ) : null}

      {!isLoading && !loadError ? (
        <>
          {successMessage ? (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {successMessage}
            </p>
          ) : null}

          {activationError ? (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {activationError}
            </p>
          ) : null}

          <section
            aria-labelledby="plans-usage-title"
            className="space-y-3"
          >
            <h2
              id="plans-usage-title"
              className="text-lg font-semibold text-slate-900"
            >
              {messages.plansUsageTitle}
            </h2>
            {usage ? (
              <UsageMeter usage={usage} />
            ) : (
              <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                {messages.plansUsageUnavailable}
              </p>
            )}
            {usageRefreshError ? (
              <p role="alert" className="text-sm text-amber-700">
                {usageRefreshError}
              </p>
            ) : null}
          </section>

          <section
            aria-labelledby="plans-list-title"
            className="space-y-3"
          >
            <h2
              id="plans-list-title"
              className="text-lg font-semibold text-slate-900"
            >
              {messages.plansListTitle}
            </h2>

            {plans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-sm text-slate-600">{messages.plansEmpty}</p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {plans.map((plan) => {
                  const isCurrent = subscription?.plan.id === plan.id;

                  return (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      isCurrent={isCurrent}
                      isActivating={activatingPlanId === plan.id}
                      isDisabled={activatingPlanId !== null}
                      currentPeriodStart={
                        isCurrent ? subscription?.currentPeriodStart : null
                      }
                      currentPeriodEnd={
                        isCurrent ? subscription?.currentPeriodEnd : null
                      }
                      onActivate={(selected) => {
                        void handleActivate(selected);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
