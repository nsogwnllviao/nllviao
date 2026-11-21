import Link from "next/link";

export default function FeaturesPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-black tracking-tight text-ink">قابلیت‌ها</h1>
      <p className="max-w-2xl text-sm leading-8 text-muted">
        تحلیل تکنیکال، بنیادی، الگوهای کندلی و مدل‌های ML/DL در یک اجرا.
      </p>
      <Link href="/register" className="btn-primary inline-flex">
        شروع کنید
      </Link>
    </section>
  );
}
