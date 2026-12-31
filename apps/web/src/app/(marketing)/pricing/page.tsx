import type { Metadata } from "next";
import Link from "next/link";
import { messages } from "@/lib/messages";
import { ArrowLeftIcon, CheckIcon, ShieldCheckIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "قیمت‌گذاری سیگنالو — پلن رایگان و پلن‌های تریدر با کردیت ماهانه",
  description:
    "مقایسه پلن‌های سیگنالو بر مبنای کردیت: رایگان با ۲٬۰۰۰ کردیت ماهانه و پلن‌های تریدر تازه‌کار (۲۰٬۰۰۰)، مبنا (۴۰٬۰۰۰)، Plus (۴۸٬۰۰۰) و Pro (۶۰٬۰۰۰) از ۱٬۴۷۰٬۰۰۰ تومان در ماه. خرید ۶ و ۱۲ ماهه با تخفیف، قیمت نهایی شامل مالیات، پرداخت امن زرین‌پال.",
  keywords: [
    "قیمت سیگنالو",
    "پلن رایگان تحلیل بازار",
    "اشتراک تریدر سیگنالو",
    "کردیت تحلیل بازار",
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
    description:
      "رایگان با ۲٬۰۰۰ کردیت شروع کنید؛ پلن‌های تریدر از ۲۰٬۰۰۰ تا ۶۰٬۰۰۰ کردیت در ماه.",
  },
  robots: { index: true, follow: true },
};

interface PricingPlan {
  id: string;
  name: string;
  tagline: string;
  credits: string;
  priceLabel: string;
  priceNote: string;
  featured?: boolean;
  features: string[];
  cta: string;
}

const plans: PricingPlan[] = [
  {
    id: "free",
    name: "رایگان",
    tagline: "برای تست موتور و تحلیل‌های گاه‌به‌گاه",
    credits: "۲٬۰۰۰ کردیت در ماه",
    priceLabel: "رایگان",
    priceNote: "برای همیشه",
    features: [
      "۲٬۰۰۰ کردیت ماهانه برای همه تحلیل‌ها",
      "حداکثر ۱٬۰۰۰ کندل در هر تحلیل",
      "۲ اجرای هم‌زمان",
      "همه تحلیل‌ها: تکنیکال، بنیادی، کندل، اندیکاتور",
      "هر دو روش ML و DL + استراتژی‌های آماده از جمله Spot Strategy",
      "نمودار تعاملی، تصویر چارت و سیگنال‌یاب",
    ],
    cta: "شروع رایگان",
  },
  {
    id: "trader_starter",
    name: "تازه‌کار",
    tagline: "برای تریدر تازه‌کار با تحلیل‌های منظم",
    credits: "۲۰٬۰۰۰ کردیت در ماه",
    priceLabel: "۱٬۴۷۰٬۰۰۰",
    priceNote: "تومان / ماه",
    features: [
      "۲۰٬۰۰۰ کردیت ماهانه",
      "حداکثر ۵٬۰۰۰ کندل در هر تحلیل",
      "۵ اجرای هم‌زمان",
      "همه تحلیل‌ها و هر دو روش ML و DL",
      "استراتژی‌های آماده + سیگنال‌یاب و تصویر چارت",
      "پرداخت امن زرین‌پال",
    ],
    cta: "خرید پلن تازه‌کار",
  },
  {
    id: "trader_base",
    name: "مبنا",
    tagline: "تعادل قیمت و ظرفیت برای ترید روزانه",
    credits: "۴۰٬۰۰۰ کردیت در ماه",
    priceLabel: "۱٬۸۳۰٬۰۰۰",
    priceNote: "تومان / ماه",
    featured: true,
    features: [
      "۴۰٬۰۰۰ کردیت ماهانه",
      "حداکثر ۵٬۰۰۰ کندل در هر تحلیل",
      "۵ اجرای هم‌زمان + اولویت صف",
      "همه تحلیل‌ها و هر دو روش بدون محدودیت",
      "استراتژی‌های آماده + سیگنال‌یاب و تصویر چارت",
      "پرداخت امن زرین‌پال + پشتیبانی اولویت‌دار",
    ],
    cta: "خرید پلن مبنا",
  },
  {
    id: "trader_plus",
    name: "Plus",
    tagline: "برای اسکن چندنمادی و تحلیل سنگین‌تر",
    credits: "۴۸٬۰۰۰ کردیت در ماه",
    priceLabel: "۲٬۱۶۰٬۰۰۰",
    priceNote: "تومان / ماه",
    features: [
      "۴۸٬۰۰۰ کردیت ماهانه",
      "حداکثر ۵٬۰۰۰ کندل در هر تحلیل",
      "۵ اجرای هم‌زمان + اولویت صف",
      "همه تحلیل‌ها و هر دو روش بدون محدودیت",
      "استراتژی‌های آماده + سیگنال‌یاب و تصویر چارت",
      "پرداخت امن زرین‌پال + پشتیبانی اولویت‌دار",
    ],
    cta: "خرید پلن Plus",
  },
  {
    id: "trader_pro",
    name: "Pro",
    tagline: "برای تریدر حرفه‌ای و تیم‌ها",
    credits: "۶۰٬۰۰۰ کردیت در ماه",
    priceLabel: "۳٬۲۴۰٬۰۰۰",
    priceNote: "تومان / ماه",
    features: [
      "۶۰٬۰۰۰ کردیت ماهانه",
      "حداکثر ۵٬۰۰۰ کندل در هر تحلیل",
      "۱۰ اجرای هم‌زمان + اولویت صف",
      "همه تحلیل‌ها و هر دو روش بدون محدودیت",
      "استراتژی‌های آماده + سیگنال‌یاب و تصویر چارت",
      "پرداخت امن زرین‌پال + پشتیبانی اولویت‌دار",
    ],
    cta: "خرید پلن Pro",
  },
];

const rows: Array<{
  label: string;
  free: string;
  starter: string;
  base: string;
  plus: string;
  pro: string;
}> = [
  { label: "قیمت ماهانه", free: "رایگان", starter: "۱٬۴۷۰٬۰۰۰ تومان", base: "۱٬۸۳۰٬۰۰۰ تومان", plus: "۲٬۱۶۰٬۰۰۰ تومان", pro: "۳٬۲۴۰٬۰۰۰ تومان" },
  { label: "کردیت ماهانه", free: "۲٬۰۰۰", starter: "۲۰٬۰۰۰", base: "۴۰٬۰۰۰", plus: "۴۸٬۰۰۰", pro: "۶۰٬۰۰۰" },
  { label: "پیش‌بینی روزانه (سقف ضدسوءاستفاده)", free: "۵", starter: "۵۰", base: "۱۰۰", plus: "۱۵۰", pro: "۳۰۰" },
  { label: "حداکثر کندل هر تحلیل", free: "۱٬۰۰۰", starter: "۵٬۰۰۰", base: "۵٬۰۰۰", plus: "۵٬۰۰۰", pro: "۵٬۰۰۰" },
  { label: "اجرای هم‌زمان", free: "۲", starter: "۵", base: "۵", plus: "۵", pro: "۱۰" },
  { label: "تحلیل‌های مجاز", free: "تکنیکال، بنیادی، کندل، اندیکاتور", starter: "تکنیکال، بنیادی، کندل، اندیکاتور", base: "تکنیکال، بنیادی، کندل، اندیکاتور", plus: "تکنیکال، بنیادی، کندل، اندیکاتور", pro: "تکنیکال، بنیادی، کندل، اندیکاتور" },
  { label: "روش‌های مجاز", free: "ML و DL", starter: "ML و DL", base: "ML و DL", plus: "ML و DL", pro: "ML و DL" },
  { label: "استراتژی‌های آماده (از جمله Spot Strategy)", free: "دارد", starter: "دارد", base: "دارد (اولویت صف)", plus: "دارد (اولویت صف)", pro: "دارد (اولویت صف)" },
  { label: "سیگنال‌یاب چندنمادی", free: "دارد", starter: "دارد", base: "دارد", plus: "دارد", pro: "دارد" },
  { label: "تصویر چارت + نمودار تعاملی و JSON خام", free: "دارد", starter: "دارد", base: "دارد", plus: "دارد", pro: "دارد" },
  { label: "پشتیبانی", free: "بلاگ و سؤالات متداول", starter: "بلاگ و سؤالات متداول", base: "اولویت‌دار", plus: "اولویت‌دار", pro: "اولویت‌دار" },
];

const durationRows: Array<{
  label: string;
  monthly: string;
  sixMonthsTotal: string;
  sixMonthsPerMonth: string;
  twelveMonthsTotal: string;
  twelveMonthsPerMonth: string;
}> = [
  {
    label: "تازه‌کار",
    monthly: "۱٬۴۷۰٬۰۰۰ تومان",
    sixMonthsTotal: "۸٬۳۷۹٬۰۰۰ تومان",
    sixMonthsPerMonth: "۱٬۳۹۶٬۵۰۰ تومان در ماه",
    twelveMonthsTotal: "۱۳٬۲۳۰٬۰۰۰ تومان",
    twelveMonthsPerMonth: "۱٬۱۰۲٬۵۰۰ تومان در ماه",
  },
  {
    label: "مبنا",
    monthly: "۱٬۸۳۰٬۰۰۰ تومان",
    sixMonthsTotal: "۱۰٬۴۳۱٬۰۰۰ تومان",
    sixMonthsPerMonth: "۱٬۷۳۸٬۵۰۰ تومان در ماه",
    twelveMonthsTotal: "۱۶٬۴۷۰٬۰۰۰ تومان",
    twelveMonthsPerMonth: "۱٬۳۷۲٬۵۰۰ تومان در ماه",
  },
  {
    label: "Plus",
    monthly: "۲٬۱۶۰٬۰۰۰ تومان",
    sixMonthsTotal: "۱۲٬۳۱۲٬۰۰۰ تومان",
    sixMonthsPerMonth: "۲٬۰۵۲٬۰۰۰ تومان در ماه",
    twelveMonthsTotal: "۱۹٬۴۴۰٬۰۰۰ تومان",
    twelveMonthsPerMonth: "۱٬۶۲۰٬۰۰۰ تومان در ماه",
  },
  {
    label: "Pro",
    monthly: "۳٬۲۴۰٬۰۰۰ تومان",
    sixMonthsTotal: "۱۸٬۴۶۸٬۰۰۰ تومان",
    sixMonthsPerMonth: "۳٬۰۷۸٬۰۰۰ تومان در ماه",
    twelveMonthsTotal: "۲۹٬۱۶۰٬۰۰۰ تومان",
    twelveMonthsPerMonth: "۲٬۴۳۰٬۰۰۰ تومان در ماه",
  },
];

const faqs = [
  {
    q: "چگونه پلن رایگان را فعال کنم؟",
    a: "کافی است ثبت‌نام کنید؛ اشتراک رایگان با ۲٬۰۰۰ کردیت ماهانه به‌صورت خودکار فعال می‌شود و نیازی به کارت بانکی یا پرداخت نیست. موجودی کردیت و مصرف را در داشبورد می‌بینید.",
  },
  {
    q: "کردیت چگونه محاسبه و کسر می‌شود؟",
    a: "هزینه هر اجرا از ترکیب پیچیدگی مدل و زمان اجرای واقعی آن ساخته می‌شود؛ تحلیل‌های ساده معمولاً حدود ۵۰ تا ۱۲۰ کردیت و اجراهای سنگین ML یا Spot Strategy حدود ۳۰۰ کردیت یا بیشتر هزینه دارند. کردیت فقط پس از موفقیت اجرا کسر می‌شود و اجرای ناموفق هزینه‌ای ندارد.",
  },
  {
    q: "پرداخت پلن‌های تریدر چگونه انجام می‌شود؟",
    a: "با زدن دکمه خرید در صفحه پلن‌ها (داخل داشبورد) و انتخاب مدت ۱، ۶ یا ۱۲ ماهه، به درگاه امن زرین‌پال منتقل می‌شوید. پس از پرداخت موفق، اشتراک فعال و شماره پیگیری نمایش داده می‌شود.",
  },
  {
    q: "اگر پرداخت ناموفق یا لغو شود چه می‌شود؟",
    a: "هیچ تغییری در پلن فعلی ایجاد نمی‌شود. اگر مبلغی کسر شده باشد، با شماره پیگیری زرین‌پال به پشتیبانی پیام دهید تا بررسی شود.",
  },
  {
    q: "آیا می‌توانم به پلن رایگان برگردم؟",
    a: "بله. پس از پایان دوره اشتراک، در صورت عدم تمدید، به‌صورت خودکار به پلن رایگان برمی‌گردید و داده‌ها و گزارش‌های قبلی حفظ می‌شوند.",
  },
  {
    q: "کردیت باقی‌مانده چه زمانی منتقل (carry) می‌شود؟",
    a: "اگر خرید جدید را در ۳ روز پایانی دوره فعلی انجام دهید و موجودی پنجره جاری بیش از ۵۰۰ کردیت باشد، موجودی به دوره جدید منتقل می‌شود و در پنجره اول (ماه اول) دوره جدید اعتبار دارد؛ پس از آن منقضی می‌شود.",
  },
  {
    q: "آیا قیمت‌ها شامل مالیات است؟",
    a: "بله. مبالغ نمایشی نهایی‌اند و همان مبلغ در درگاه پرداخت دریافت می‌شود؛ مالیات یا کارمزد اضافه‌ای دوباره روی مبلغ محاسبه نمی‌شود.",
  },
];

function JsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Product",
          name: "اشتراک سیگنالو",
          description: "پیش‌بینی هوشمند بازار با تحلیل چندلایه و مدل‌های ML/DL بر مبنای کردیت ماهانه",
          brand: { "@type": "Brand", name: "سیگنالو" },
          offers: [
            { "@type": "Offer", name: "رایگان", price: "0", priceCurrency: "IRT" },
            { "@type": "Offer", name: "تازه‌کار ماهانه", price: "1470000", priceCurrency: "IRT" },
            { "@type": "Offer", name: "مبنا ماهانه", price: "1830000", priceCurrency: "IRT" },
            { "@type": "Offer", name: "Plus ماهانه", price: "2160000", priceCurrency: "IRT" },
            { "@type": "Offer", name: "Pro ماهانه", price: "3240000", priceCurrency: "IRT" },
          ],
        }),
      }}
    />
  );
}

export default function PricingPage() {
  return (
    <>
      <JsonLd />
      <section aria-labelledby="pricing-hero" className="relative overflow-hidden rounded-panel border border-line bg-paper p-6 shadow-card sm:p-8 lg:p-10">
        <div className="relative max-w-3xl">
          <p className="eyebrow">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-mint-500" />
            قیمت‌گذاری شفاف — بدون هزینه پنهان
          </p>
          <h1 id="pricing-hero" className="mt-3 text-3xl font-black leading-[1.4] tracking-tight text-ink sm:text-4xl">
            رایگان شروع کنید، با کردیت به اندازه نیازتان تحلیل بگیرید
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-muted sm:text-subtitle sm:leading-9">
            پلن رایگان با ۲٬۰۰۰ کردیت در ماه برای آشنایی با موتور کافی است: همه
            تحلیل‌ها، هر دو روش ML/DL، استراتژی‌های آماده و سیگنال‌یاب. پلن‌های
            تریدر از ۲۰٬۰۰۰ تا ۶۰٬۰۰۰ کردیت ماهانه دارند تا تحلیل‌های ساده و
            اجراهای سنگین ML یا Spot Strategy بدون نگرانی از سقف شمارشی انجام
            شوند.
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className={
                plan.featured
                  ? "relative flex flex-col rounded-card border-2 border-mint-500 bg-paper p-6 shadow-card sm:p-8"
                  : "flex flex-col rounded-card border border-line bg-paper p-6 shadow-card sm:p-8"
              }
            >
              {plan.featured ? (
                <span className="absolute -top-3.5 start-6 rounded-full bg-mint-500 px-3.5 py-1 text-caption font-black text-white shadow">
                  پیشنهاد سیگنالو
                </span>
              ) : null}
              <h3 className="text-lg font-black text-ink">{plan.name}</h3>
              <p className="mt-1 text-xs leading-6 text-muted">{plan.tagline}</p>
              <p className="mt-4 flex items-end gap-2">
                <span className="text-4xl font-black text-ink">{plan.priceLabel}</span>
                <span className="pb-1.5 text-xs text-muted">{plan.priceNote}</span>
              </p>
              <p className="mt-2 text-sm font-bold text-mint-800">{plan.credits}</p>
              <ul className="mt-5 space-y-2.5 text-body leading-7 text-muted">
                {plan.features.map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <CheckIcon className="mt-1.5 h-4 w-4 shrink-0 text-mint-600" />
                    {t}
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className={`${plan.featured ? "btn-primary" : plan.id === "free" ? "btn-secondary" : "btn-primary"} mt-6 w-full`}
              >
                {plan.cta}
                {plan.id !== "free" ? <ArrowLeftIcon className="h-4 w-4" /> : null}
              </Link>
              {plan.id === "free" ? (
                <p className="mt-2 text-center text-caption text-muted">بدون نیاز به کارت بانکی</p>
              ) : (
                <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-caption text-muted">
                  <ShieldCheckIcon className="h-3.5 w-3.5 text-mint-700" />
                  پرداخت امن از طریق زرین‌پال — خرید ۱، ۶ یا ۱۲ ماهه
                </p>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* CREDIT MODEL */}
      <section aria-labelledby="pricing-credits" className="mt-10 space-y-4">
        <h2 id="pricing-credits" className="section-heading text-2xl">کردیت چگونه کار می‌کند؟</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-paper p-5 shadow-card">
            <p className="text-sm font-black text-ink">هزینه هر اجرا = پیچیدگی × زمان اجرا</p>
            <p className="mt-2 text-body leading-7 text-muted">
              هزینه هر پیش‌بینی از ترکیب پیچیدگی مدل انتخاب‌شده و زمان واقعی اجرای
              آن ساخته می‌شود. تحلیل ساده معمولاً حدود ۵۰ تا ۱۲۰ کردیت هزینه
              دارد و اجراهای سنگین ML یا Spot Strategy حدود ۳۰۰ کردیت یا بیشتر؛
              مبلغ دقیق پس از موفقیت اجرا از موجودی کسر می‌شود و اجرای ناموفق
              هزینه‌ای ندارد. سیگنال‌یاب برای هر نماد جداگانه، با همان هزینه
              مدل آن نماد، محاسبه می‌شود.
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-5 shadow-card">
            <p className="text-sm font-black text-ink">انتقال کردیت باقی‌مانده (carry)</p>
            <p className="mt-2 text-body leading-7 text-muted">
              اگر خرید جدید را در ۳ روز پایانی دوره فعلی انجام دهید و موجودی
              پنجره جاری بیش از ۵۰۰ کردیت باشد، موجودی به دوره جدید منتقل
              می‌شود و در پنجره اول (ماه اول) دوره جدید اعتبار دارد؛ پس از آن منقضی می‌شود.
              موجودی و پنجره زمانی کردیت همیشه در داشبورد قابل مشاهده است.
            </p>
          </div>
        </div>
        <p className="text-xs leading-6 text-muted">
          قیمت‌های نمایش‌داده‌شده نهایی و شامل مالیات‌اند؛ همان مبلغ در درگاه
          پرداخت دریافت می‌شود و هزینه اضافه‌ای دوباره محاسبه نمی‌شود.
        </p>
      </section>

      {/* DURATIONS */}
      <section aria-labelledby="pricing-durations" className="mt-10 space-y-4">
        <h2 id="pricing-durations" className="section-heading text-2xl">خرید ۶ و ۱۲ ماهه با تخفیف</h2>
        <p className="text-sm leading-8 text-muted">
          خرید ۶ ماهه برای هر ماه ۵٪ و خرید ۱۲ ماهه برای هر ماه ۲۵٪ تخفیف دارد.
          مبلغ نهایی هر دوره همان مبلغ دریافتی در درگاه است.
        </p>
        <div
          className="overflow-x-auto rounded-2xl border border-line bg-paper shadow-card focus-visible:outline-2 focus-visible:outline-offset-2"
          role="region"
          aria-label="جدول قیمت دوره‌های ۱، ۶ و ۱۲ ماهه"
          tabIndex={0}
        >
          <table className="w-full min-w-[42rem] border-collapse text-start text-body">
            <caption className="sr-only">جدول جمع قیمت خریدهای ۱، ۶ و ۱۲ ماهه پلن‌های تریدر</caption>
            <thead>
              <tr className="border-b border-line bg-canvas/60">
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">پلن</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">۱ ماهه</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">۶ ماهه (جمع)</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">۱۲ ماهه (جمع)</th>
              </tr>
            </thead>
            <tbody>
              {durationRows.map((r, i) => (
                <tr key={r.label} className={i % 2 === 0 ? "bg-paper" : "bg-canvas/40"}>
                  <th scope="row" className="px-4 py-3 font-bold text-ink-soft">{r.label}</th>
                  <td className="px-4 py-3 text-muted">{r.monthly}</td>
                  <td className="px-4 py-3 text-muted">
                    {r.sixMonthsTotal}
                    <span className="block text-xs">{r.sixMonthsPerMonth}</span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {r.twelveMonthsTotal}
                    <span className="block text-xs">{r.twelveMonthsPerMonth}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FEATURES */}
      <section aria-labelledby="pricing-features" className="mt-10 space-y-4">
        <h2 id="pricing-features" className="section-heading text-2xl">سیگنال‌یاب و تصویر چارت</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-line bg-paper p-5 shadow-card">
            <p className="text-sm font-black text-ink">سیگنال‌یاب چندنمادی</p>
            <p className="mt-2 text-body leading-7 text-muted">
              یک مدل را روی چند نماد هم‌زمان اجرا کنید و سیگنال‌های آماده را به
              ترتیب آمادگی ببینید؛ هر ردیف مستقیم به تحلیل تک‌نمادی همان نماد و
              مدل وصل می‌شود.
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-paper p-5 shadow-card">
            <p className="text-sm font-black text-ink">تصویر چارت در صدر نتیجه</p>
            <p className="mt-2 text-body leading-7 text-muted">
              نتیجه هر پیش‌بینی با تصویر واقعی چارت و لایه‌های همان اجرا شروع
              می‌شود و نمودار تعاملی پایین‌تر برای بررسی جزئیات در دسترس است.
            </p>
          </div>
        </div>
      </section>

      {/* TABLE */}
      <section aria-labelledby="pricing-table" className="mt-10 space-y-4">
        <h2 id="pricing-table" className="section-heading text-2xl">مقایسه دقیق پلن‌ها</h2>
        <div
          className="overflow-x-auto rounded-2xl border border-line bg-paper shadow-card focus-visible:outline-2 focus-visible:outline-offset-2"
          role="region"
          aria-label={messages.pricingComparisonTableLabel}
          tabIndex={0}
        >
          <table className="w-full min-w-[56rem] border-collapse text-start text-body">
            <caption className="sr-only">جدول مقایسه پلن رایگان و پلن‌های تریدر</caption>
            <thead>
              <tr className="border-b border-line bg-canvas/60">
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">قابلیت</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">رایگان</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">تازه‌کار</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-mint-800">مبنا ★</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">Plus</th>
                <th scope="col" className="px-4 py-3 text-xs font-black text-ink">Pro</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.label} className={i % 2 === 0 ? "bg-paper" : "bg-canvas/40"}>
                  <th scope="row" className="px-4 py-3 font-bold text-ink-soft">{r.label}</th>
                  <td className="px-4 py-3 text-muted">{r.free}</td>
                  <td className="px-4 py-3 text-muted">{r.starter}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{r.base}</td>
                  <td className="px-4 py-3 text-muted">{r.plus}</td>
                  <td className="px-4 py-3 text-muted">{r.pro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs leading-6 text-muted">
          سهمیه‌ها از پنل «پلن‌ها» داخل داشبورد هم قابل مشاهده و خرید است. تغییر سهمیه پلن‌ها فوراً روی اشتراک فعال اعمال می‌شود ولی دوره فعلی بازنشانی نمی‌شود.
        </p>
      </section>

      {/* GUARANTEES */}
      <section aria-label="تضمین‌ها" className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          { t: "بدون هزینه پنهان", d: "قیمت نهایی همان است که در درگاه می‌بینید؛ مالیات و کارمزد دوباره روی مبلغ محاسبه نمی‌شود." },
          { t: "لغو آسان", d: "هر وقت بخواهید تمدید نکنید؛ به‌صورت خودکار به رایگان برمی‌گردید و داده‌ها حفظ می‌شود." },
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
          هنوز مطمئن نیستید؟ با رایگان شروع کنید
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-8 text-muted">
          ۲٬۰۰۰ کردیت رایگان کافی است تا کیفیت موتور را بسنجید؛ هر وقت به سقف خوردید، ارتقا فقط یک کلیک است.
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
