import type { PlanSummary, PlansResponse } from "./contracts";

/**
 * Server-component plans API. Fetches the NestJS API directly with an
 * absolute URL so pricing works during SSR/prerendering, cached for 60s
 * (same pattern as blog-api). Prices and credit quotas come from the API
 * (database-backed plans), never from literals in the web app.
 */
const SERVER_REVALIDATE_SECONDS = 60;

function serverBaseUrl(): string {
  return (
    process.env.API_INTERNAL_URL ??
    process.env.API_PROXY_TARGET ??
    "http://localhost:3001"
  ).replace(/\/+$/, "");
}

export async function fetchPlansServer(): Promise<PlanSummary[]> {
  const response = await fetch(`${serverBaseUrl()}/api/plans`, {
    next: { revalidate: SERVER_REVALIDATE_SECONDS },
  });

  if (!response.ok) {
    throw new Error(`plans API request failed: ${response.status}`);
  }

  const data = (await response.json()) as PlansResponse;
  return data.plans;
}
