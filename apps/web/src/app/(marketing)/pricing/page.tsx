import Link from "next/link";

export default function PricingPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-black tracking-tight text-ink">قیمت‌گذاری</h1>
      <p className="max-w-2xl text-sm leading-8 text-muted">
        پلن‌ها و سهمیه‌ها را مقایسه کنید.
      </p>
      <Link href="/plans" className="btn-primary inline-flex">
        مشاهده پلن‌ها
      </Link>
    </section>
  );
}
