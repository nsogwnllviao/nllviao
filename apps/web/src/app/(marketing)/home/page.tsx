import Link from "next/link";
import { messages } from "@/lib/messages";

export default function HomePage() {
  return (
    <section className="space-y-10">
      <div className="relative overflow-hidden rounded-[2rem] border border-line bg-paper p-6 shadow-card sm:p-8 lg:p-10">
        <div className="relative max-w-2xl">
          <p className="eyebrow">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint-500" />
            {messages.authArtEyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-ink sm:text-4xl">
            {messages.authArtTitle}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-8 text-muted">
            {messages.authArtBody}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/register" className="btn-primary">
              {messages.register}
            </Link>
            <Link href="/login" className="btn-secondary">
              {messages.login}
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          messages.authFeatureAnalysis,
          messages.authFeatureModels,
          messages.authFeatureRisk,
        ].map((feature) => (
          <div
            key={feature}
            className="rounded-2xl border border-line bg-paper p-5 text-sm font-semibold text-ink-soft shadow-card"
          >
            {feature}
          </div>
        ))}
      </div>
    </section>
  );
}
