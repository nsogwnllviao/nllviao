import type { Metadata } from "next";
import Link from "next/link";
import { messages } from "@/lib/messages";
import { fetchPlansServer } from "@/lib/plans-api";
import type { PlanSummary } from "@/lib/contracts";
import { getPlanLabel } from "@/lib/format";
import { ArrowLeftIcon, CheckIcon, ShieldCheckIcon } from "@/components/ui/icons";

// Plans are database-backed and must be read from the API at request time;
// a build-time prerender would bake in an empty (API-unreachable) response.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "قیمت‌گذاری سیگنالو — پلن‌های کردیتی تریدر با پرداخت امن زرین‌پال",
  description:
    "مقایسه پلن‌های سیگنالو: تریال رایگان و چهار پلن تریدر با کردیت ماهانه، قیمت‌های ۱/۶/۱۲ ماهه و پرداخت امن زرین‌پال. مصرف بر اساس کردیت محاسبه می‌شود و مانده کردیت در شرایط مشخص به دوره بعد منتقل می‌شود.",
  keywords: [
    "قیمت سیگنالو",
    "پلن کردیتی تحلیل بازار",
    "اشتراک تریدر سیگنالو",
    "خرید سیگنال ارز دیجیتال",
    "زرین‌پال",
  ],
  alternates: { canonical: "/pricing" },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: "/pricing",
    siteName: "سیگنالو",
    title: "قیمت‌گذاری سیگنالو",
    description: "پلن‌های کردیتی تریدر سیگنالو؛ از تریال رایگان تا تریدر پرو.",
  },
  robots: { index: true, follow: true },
};

const faqs = [
  {
    q: "کردیت چیست و چطور مصرف می‌شود؟",
    a: "هر تحلیل بر اساس پیچیدگی استراتژی و زمان اجرایش کردیت مصرف می‌کند. قبل از اجرا، برآورد کردیت از موجودی‌تان رزرو می‌شود و پس از پایان، مصرف واقعی (بر اساس زمان واقعی اجرا) تسویه می‌شود؛ اگر اجرا ناموفق باشد، رزرو آزاد می‌شود. موجودی و مصرف را در بخش پلن‌ها و مصرف داشبورد می‌بینید.",
  },
  {
    q: "قیمت‌ها شامل مالیات است؟",
    a: "مبالغ پلن‌ها قیمت نهایی پرداختی هستند؛ مبلغ اضافه‌ای تحت عنوان مالیات دوباره روی آن‌ها اعمال نمی‌شود. قیمت نهایی خرید ۶ ماهه با ۵٪ و ۱۲ ماهه با ۲۵٪ تخفیف ماهانه در صفحه خرید و درگاه نمایش داده می‌شود؛ مبلغ قابل پرداخت همیشه توسط سرور محاسبه می‌شود.",
  },
  {
    q: "مانده کردیت به دوره بعد منتقل می‌شود؟",
    a: "بله، با دو شرط: خرید جدید را تا ۳ روز مانده به پایان دوره فعلی انجام دهید و موجودی باقی‌مانده‌تان بیش از ۵۰۰ کردیت باشد. در این صورت همان مقدار به موجودی اول دوره جدید اضافه و در اشتراک ثبت می‌شود؛ در غیر این صورت منتقل نمی‌شود.",
  },
  {
    q: "پرداخت چگونه انجام می‌شود؟",
    a: "با زدن دکمه خرید در صفحه پلن‌ها (داخل داشبورد) و انتخاب مدت ۱، ۶ یا ۱۲ ماه، به درگاه امن زرین‌پال منتقل می‌شوید. پس از پرداخت موفق، اشتراک و کردیت دوره فعال و شماره پیگیری نمایش داده می‌شود.",
  },
  {
    q: "اگر پرداخت ناموفق یا لغو شود چه می‌شود؟",
    a: "هیچ تغییری در پلن فعلی ایجاد نمی‌شود. اگر مبلغی کسر شده باشد، با شماره پیگیری زرین‌پال به پشتیبانی پیام دهید تا بررسی شود.",
  },
  {
    q: "آیا می‌توانم اشتراک را تمدید نکنم؟",
    a: "بله. پس از پایان دوره، در صورت عدم تمدید، به‌صورت خودکار به تریال رایگان برمی‌گردید و داده‌ها و گزارش‌های قبلی حفظ می‌شوند.",
  },
];

function fmt(value: number): string {
  return value.toLocaleString("fa-IR");
}

function JsonLd({ plans }: { plans: PlanSummary[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: "اشتراک سیگنالو",
          description: "تحلیل و پیش‌بینی بازار با مصرف کردیتی بر اساس پیچیدگی و زمان اجرا",
          brand: { "@type": "Brand", name: "سیگنالو" },
          offers: plans.map((plan) => ({
            "@type": "Offer",
            name: getPlanLabel(plan.id),
            price: String(plan.priceToman),
            priceCurrency: plan.currency,
          })),
        }),
      }}
    />
  );
}

export default async function PricingPage() {
  let plans: PlanSummary[] = [];

  try {
    plans = await fetchPlansServer();
  } catch {
    plans = [];
  }

  const rows: Array<{ label: string; values: string[] }> = [
    {
      label: "قیمت ماهانه",
      values: plans.map((plan) =>
        plan.priceToman === 0 ? "رایگان" : `${fmt(plan.priceToman)} تومان`,
      ),
    },
    {
      label: "کردیت در ماه",
      values: plans.map((plan) => fmt(plan.monthlyCreditQuota)),
    },
    {
      label: "پیش‌بینی روزانه (سقف تریال)",
      values: plans.map((plan) => fmt(plan.dailyJobQuota)),
    },
    {
      label: "حداکثر کندل هر تحلیل",
      values: plans.map((plan) => fmt(plan.maxCandles)),
    },
    {
      label: "اجرای هم‌زمان",
      values: plans.map((plan) => fmt(plan.maxConcurrentJobs)),
    },
    {
      label: "تحلیل‌ها و روش‌ها",
      values: plans.map(() => "تکنیکال، بنیادی، کندل، اندیکاتور — ML و DL"),
    },
  ];

  return (
    <>
      <JsonLd plans={plans} />
      <section aria-labelledby="pricing-hero" className="relative overflow-hidden rounded-panel border border-line bg-paper p-6 shadow-card sm:p-8 lg:p-10">
        <div className="relative max-w-3xl">
          <p className="eyebrow">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint-500" />
            قیمت‌گذاری شفاف بر اساس کردیت — بدون هزینه پنهان
          </p>
          <h1 id="pricing-hero" className="mt-3 text-3xl font-black leading-[1.4] tracking-tight text-ink sm:text-4xl">
            رایگان شروع کنید، با کردیت دقیق‌تر ادامه دهید
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-muted sm:text-subtitle sm:leading-9">
            مصرف هر تحلیل بر اساس پیچیدگی استراتژی و زمان واقعی اجرایش
            محاسبه می‌شود؛ ساده‌تر ارزان‌تر، سنگین‌تر گران‌تر. چهار پلن
            تریدر با کردیت ماهانه متفاوت دارید و خرید ۶ یا ۱۲ ماهه تخفیف
            ماهانه دارد.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/register" className="btn-primary">
              فعال‌سازی رایگان
              <ArrowLeftIcon className="h-4 w-4" />
            </Link>
            <Link href="/features" className="btn-secondary">
              مقایسه قابلیت‌ها
            </Link>
          </div>
        </div>
      </section>

      {/* CARDS */}
      <section aria-labelledby="pricing-cards" className="mt-8">
        <h2 id="pricing-cards" className="sr-only">پلن‌ها</h2>
        {plans.length === 0 ? (
          <p className="rounded-2xl border border-line bg-paper px-4 py-3.5 text-sm text-muted">
            اطلاعات پلن‌ها در حال حاضر در دسترس نیست؛ لطفاً چند دقیقه دیگر دوباره تلاش کنید.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => {
              const featured = plan.id === "trader_plus";
              const isFree = plan.priceToman === 0;

              return (
                <article
                  key={plan.id}
                  className={`relative flex flex-col rounded-card bg-paper p-6 shadow-card sm:p-8 ${featured ? "border-2 border-mint-500" : "border border-line"}`}
                >
                  {featured ? (
                    <span className="absolute -top-3.5 start-6 rounded-full bg-mint-500 px-3.5 py-1 text-caption font-black text-white shadow">
                      پیشنهاد سیگنالو
                    </span>
                  ) : null}
                  <h3 className="text-lg font-black text-ink">{getPlanLabel(plan.id)}</h3>
                  <p className="mt-4 flex items-end gap-2">
                    <span className="text-4xl font-black text-ink">
                      {isFree ? "رایگان" : fmt(plan.priceToman)}
                    </span>
                    <span className="pb-1.5 text-xs text-muted">
                      {isFree ? "تریال شروع" : "تومان / ماه"}
                    </span>
                  </p>
                  <ul className="mt-5 space-y-2.5 text-body leading-7 text-muted">
                    {[
                      `${fmt(plan.monthlyCreditQuota)} کردیت در ماه`,
                      `حداکثر ${fmt(plan.maxCandles)} کندل در هر تحلیل`,
                      `${fmt(plan.maxConcurrentJobs)} اجرای هم‌زمان`,
                      "همه تحلیل‌ها و هر دو روش ML و DL",
                      "استراتژی‌های آماده شامل Spot و Signal Finder",
                      isFree ? "بدون نیاز به کارت بانکی" : "پرداخت امن زرین‌پال",
                    ].map((t) => (
                      <li key={t} className="flex items-start gap-2">
                        <CheckIcon className="mt-1.5 h-4 w-4 shrink-0 text-mint-600" />
                        {t}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/register"
                    className={`${featured ? "btn-primary" : "btn-secondary"} mt-6 w-full`}
                  >
                    {isFree ? "شروع رایگان" : `خرید ${getPlanLabel(plan.id)}`}
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* TABLE */}
      {plans.length > 0 ? (
        <section aria-labelledby="pricing-table" className="mt-10 space-y-4">
          <h2 id="pricing-table" className="section-heading text-2xl">مقایسه دقیق پلن‌ها</h2>
          <div
            className="overflow-x-auto rounded-2xl border border-line bg-paper shadow-card focus-visible:outline-2 focus-visible:outline-offset-2"
            role="region"
            aria-label={messages.pricingComparisonTableLabel}
            tabIndex={0}
          >
            <table className="w-full min-w-[42rem] border-collapse text-start text-body">
              <caption className="sr-only">جدول مقایسه پلن‌های سیگنالو</caption>
              <thead>
                <tr className="border-b border-line bg-canvas/60">
                  <th scope="col" className="px-4 py-3 text-xs font-black text-ink">قابلیت</th>
                  {plans.map((plan) => (
                    <th
                      key={plan.id}
                      scope="col"
                      className={`px-4 py-3 text-xs font-black ${plan.id === "trader_plus" ? "text-mint-800" : "text-ink"}`}
                    >
                      {getPlanLabel(plan.id)}{plan.id === "trader_plus" ? " ★" : ""}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.label} className={i % 2 === 0 ? "bg-paper" : "bg-canvas/40"}>
                    <th scope="row" className="px-4 py-3 font-bold text-ink-soft">{r.label}</th>
                    {r.values.map((value, j) => (
                      <td
                        key={`${r.label}-${plans[j]?.id ?? j}`}
                        className={plans[j]?.id === "trader_plus" ? "px-4 py-3 font-semibold text-ink" : "px-4 py-3 text-muted"}
                      >
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-6 text-muted">
            سقف‌های روزانه و ماهانه تعداد اجرا فقط برای تریال رایگان به‌عنوان حد ضدسوءاستفاده اعمال می‌شوند؛ پلن‌های پولی بر اساس موجودی کردیت مدیریت می‌شوند. خرید ۶ ماهه ۵٪ و ۱۲ ماهه ۲۵٪ تخفیف ماهانه دارد و مانده کردیت در شرایط اعلام‌شده (تا ۳ روز مانده به پایان دوره و بیش از ۵۰۰ کردیت) منتقل می‌شود.
          </p>
        </section>
      ) : null}

      {/* GUARANTEES */}
      <section aria-label="تضمین‌ها" className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          { t: "بدون هزینه پنهان", d: "قیمت نهایی همان است که در درگاه می‌بینید؛ مالیات دوباره‌ای روی مبالغ پلن اعمال نمی‌شود." },
          { t: "لغو آسان", d: "هر وقت بخواهید تمدید نکنید؛ به‌صورت خودکار به تریال رایگان برمی‌گردید و داده‌ها حفظ می‌شود." },
          { t: "پرداخت امن", d: "درگاه زرین‌پال با شماره پیگیری رسمی؛ در صورت مغایرت، پشتیبانی بررسی می‌کند." },
        ].map((g) => (
          <div key={g.t} className="rounded-2xl border border-line bg-paper p-5 shadow-card">
            <p className="flex items-center gap-2 text-sm font-black text-ink">
              <ShieldCheckIcon className="h-5 w-5 text-mint-700" />
              {g.t}
            </p>
            <p className="mt-2 text-body leading-7 text-muted">{g.d}</p>
          </div>
        ))}
      </section>

      {/* FAQ */}
      <section aria-labelledby="pricing-faq" className="mt-10 space-y-3">
        <h2 id="pricing-faq" className="section-heading text-2xl">سؤال‌های پرتکرار خرید</h2>
        {faqs.map((f) => (
          <details key={f.q} className="group rounded-2xl border border-line bg-paper px-5 py-4 shadow-card">
            <summary className="flex min-h-11 cursor-pointer list-none items-center text-sm font-black text-ink [&::-webkit-details-marker]:hidden">
              <span className="flex w-full items-center justify-between gap-3">
                {f.q}
                <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-line text-muted group-open:rotate-45 group-open:border-mint-500 group-open:text-mint-700">+</span>
              </span>
            </summary>
            <p className="mt-2 text-body leading-7 text-muted">{f.a}</p>
          </details>
        ))}
      </section>

      {/* CTA */}
      <section aria-labelledby="pricing-cta" className="mt-8 rounded-panel border border-mint-200 bg-mint-50 p-6 text-center shadow-card sm:p-10">
        <h2 id="pricing-cta" className="mx-auto max-w-xl text-2xl font-black leading-snug text-ink">
          هنوز مطمئن نیستید؟ با تریال رایگان شروع کنید
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-8 text-muted">
          با کردیت تریال رایگان کیفیت موتور را بسنجید؛ هر وقت به سقف خوردید، ارتقا فقط یک کلیک است.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link href="/register" className="btn-primary">
            ساخت حساب رایگان
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <Link href="/faq" className="btn-secondary">سؤال‌های متداول</Link>
        </div>
      </section>
    </>
  );
}
