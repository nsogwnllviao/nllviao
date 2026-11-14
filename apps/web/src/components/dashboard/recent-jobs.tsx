import Link from "next/link";
import { StatusBadge } from "@/components/dashboard/status-badge";
import type { JobListItem } from "@/lib/contracts";
import { messages } from "@/lib/messages";

const createdAtFormatter = new Intl.DateTimeFormat("fa-IR", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const headerCellClasses =
  "whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-slate-600";
const bodyCellClasses = "whitespace-nowrap px-4 py-3 text-sm text-slate-700";

export function RecentJobs({ jobs }: { jobs: JobListItem[] }) {
  if (jobs.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm text-slate-600">{messages.noJobsYet}</p>
        <Link
          href="/forecast/new"
          className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {messages.newForecast}
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200">
        <caption className="sr-only">{messages.recentJobsCaption}</caption>
        <thead className="bg-slate-50">
          <tr>
            <th scope="col" className={headerCellClasses}>
              {messages.jobSymbol}
            </th>
            <th scope="col" className={headerCellClasses}>
              {messages.jobTimeframe}
            </th>
            <th scope="col" className={headerCellClasses}>
              {messages.jobStatus}
            </th>
            <th scope="col" className={headerCellClasses}>
              {messages.jobCreatedAt}
            </th>
            <th scope="col" className={headerCellClasses}>
              {messages.viewJob}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {jobs.map((job) => (
            <tr key={job.id}>
              <td dir="ltr" className={`${bodyCellClasses} text-left`}>
                {job.symbol ?? messages.notAvailable}
              </td>
              <td dir="ltr" className={`${bodyCellClasses} text-left`}>
                {job.timeframe ?? messages.notAvailable}
              </td>
              <td className={bodyCellClasses}>
                <StatusBadge status={job.status} />
              </td>
              <td className={bodyCellClasses}>
                <time dateTime={job.createdAt}>
                  {createdAtFormatter.format(new Date(job.createdAt))}
                </time>
              </td>
              <td className={bodyCellClasses}>
                <Link
                  href={`/forecast/${job.id}`}
                  className="font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-800"
                >
                  {messages.viewJob}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
