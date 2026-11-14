import type { UsageSummary } from "@/lib/contracts";
import { messages } from "@/lib/messages";

const dateFormatter = new Intl.DateTimeFormat("fa-IR", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("fa-IR", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDate(value: string): string {
  return dateFormatter.format(new Date(value));
}

function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

function getPlanLabel(planId: string): string {
  if (planId === "free") {
    return messages.planFree;
  }

  if (planId === "pro") {
    return messages.planPro;
  }

  return planId;
}

function getPercent(used: number, limit: number): number {
  if (limit <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((used / limit) * 100));
}

interface UsageBarProps {
  label: string;
  used: number;
  limit: number;
}

function UsageBar({ label, used, limit }: UsageBarProps) {
  const percent = getPercent(used, limit);
  const barColor =
    percent >= 100
      ? "bg-red-600"
      : percent >= 80
        ? "bg-amber-500"
        : "bg-emerald-600";

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-700">{label}</p>
        <p dir="ltr" className="text-sm text-slate-600">
          {used.toLocaleString("fa-IR")} / {limit.toLocaleString("fa-IR")}
        </p>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={used}
        aria-label={label}
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-xs text-slate-500">
        {percent.toLocaleString("fa-IR")}٪
      </p>
    </div>
  );
}

export function UsageMeter({ usage }: { usage: UsageSummary }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <dl className="grid gap-4 border-b border-slate-200 pb-5 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-medium text-slate-500">
            {messages.plan}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">
            {getPlanLabel(usage.planId)}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">
            {messages.billingPeriod}
          </dt>
          <dd className="mt-1 flex flex-wrap items-center gap-1 text-sm text-slate-700">
            <time dir="ltr" dateTime={usage.periodStart}>
              {formatDate(usage.periodStart)}
            </time>
            <span aria-hidden="true">—</span>
            <time dir="ltr" dateTime={usage.periodEnd}>
              {formatDate(usage.periodEnd)}
            </time>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">
            {messages.maxCandles}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">
            {usage.maxCandles.toLocaleString("fa-IR")}
          </dd>
        </div>
      </dl>

      <div className="space-y-5 pt-5">
        <div>
          <UsageBar
            label={messages.dailyUsage}
            used={usage.daily.used}
            limit={usage.daily.limit}
          />
          <p className="mt-1 text-xs text-slate-500">
            {messages.dailyResetsAt}:{" "}
            <time dir="ltr" dateTime={usage.daily.resetsAt}>
              {formatDateTime(usage.daily.resetsAt)}
            </time>
          </p>
        </div>
        <UsageBar
          label={messages.monthlyUsage}
          used={usage.monthly.used}
          limit={usage.monthly.limit}
        />
        <UsageBar
          label={messages.concurrentUsage}
          used={usage.concurrent.used}
          limit={usage.concurrent.limit}
        />
      </div>
    </div>
  );
}
