# کردیت، Spot Strategy، Signal Finder، OTP و چارت تصویری

این راهنما پیاده‌سازی سیستم کردیت توکنی (طبق PDF قیمت‌گذاری)، تغییر نام
Alireza Strategy به Spot Strategy، بخش Signal Finder، ورود با کد یک‌بارمصرف
ایمیلی (OTP) و خروجی تصویری چارت را توصیف می‌کند.

## ۱. فرمول کردیت

برای هر فیچر دو مقدار از رجیستری فیچرها خوانده می‌شود:

- `C` = پیچیدگی (complexity)
- `D` = امتیاز زمان (timeScore، برحسب ثانیه مرجع)

```
S = 0.6*C + 0.4*D
B = 5  (S <= 4) | 10 (S <= 6) | 15 (S <= 8) | 20 (S > 8، سقف بازه‌های PDF)
charged = ceil(B * C * max(1, elapsedMs / 2000))   حداقل ۱
```

- `elapsedMs` واقعی در worker با `time.monotonic` حول محاسبه اصلی
  (استراتژی/پیش‌بینی و ساخت نتیجه) اندازه‌گیری می‌شود؛ رندر چارت تصویری و
  بلوک LLM مشاوره‌ای داخل این پنجره نیستند (PDF ۱۰.۴).
- برآورد هنگام ساخت Job با زمان مرجع رجیستری محاسبه می‌شود:
  `elapsedMs = D * 1000`.
- یک پیاده‌سازی از فرمول در API (`apps/api/src/modules/credits/credits.formula.ts`)
  و آینه آن در worker (`src/signalo/saas/feature_registry.py`) وجود دارد؛
  هر دو با تست واحد قفل شده‌اند.

## ۲. رجیستری واحد فیچرها

**تصمیم:** مقادیر C/D در فایل جداگانه `config/feature_registry.json` نگه
داشته می‌شوند، نه داخل `config/strategy_catalog.json`. دلیل: سیاست قیمت‌گذاری
مستقل از تعریف استراتژی‌هاست و می‌تواند بدون لمس کاتالوگ به‌روز شود؛ هر دو
طرف (Python worker و Nest API) همین یک فایل را می‌خوانند
(`FEATURE_REGISTRY_PATH` در API؛ مسیر `config/` در worker؛ هر دو Dockerfile
آن را کپی می‌کنند). آی‌دی‌های قدیمی `alirezastrategy*` در هر دو سمت به
آی‌دی‌های جدید نگاشت می‌شوند (alias).

| featureId | C | D | S | B |
|---|---:|---:|---:|---:|
| forecast (بدون استراتژی) | 6 | 4 | 5.2 | 10 |
| technicalview_ai | 8 | 6 | 7.2 | 15 |
| technicalview_no_ai | 5 | 3 | 4.2 | 10 |
| technicalviewsimple_ai | 6 | 4 | 5.2 | 10 |
| technicalviewsimple_no_ai | 4 | 2 | 3.2 | 5 |
| candlepattern | 7 | 5 | 6.2 | 15 |
| candlepattern_no_ml | 3 | 1.5 | 2.4 | 5 |
| scalp_* (strict، هر سه) | 4 | 2 | 3.2 | 5 |
| scalprelaxed_* (هر سه) | 4 | 2 | 3.2 | 5 |
| spot | 7 | 5 | 6.2 | 15 |
| spot_shadow | 7 | 5 | 6.2 | 15 |
| spot_relaxed | 8 | 6 | 7.2 | 15 |
| signal_finder | 9 | 9 | 9.0 | 20 |

مقادیر C/D نزدیک‌ترین ردیف جداول PDF بخش ۴ هستند (برای spot ردیف‌های
AlirezaStrategy در بخش ۴.۵). تست پایتون و تست API تضمین می‌کنند همه
استراتژی‌های کاتالوگ در رجیستری باشند و آینه داخلی API با فایل JSON یکی بماند.

## ۳. چرخه رزرو و تسویه کردیت

1. **ساخت Job:** برآورد کردیت فیچر از موجودی اشتراک کسر و در
   `UsageLedger.costUnits` رزرو می‌شود (همراه `featureId` و فیلدهای برآورد).
   اگر موجودی کافی نباشد: خطای `422 INSUFFICIENT_CREDITS`.
2. **پایان موفق (DONE):** worker در envelope فیلد `metering`
   (`featureId, elapsedMs, complexity, timeScore`) برمی‌گرداند. consumer در
   همان تراکنش ذخیره نتیجه، کردیت واقعی را محاسبه و تفاوت
   (رزرو − واقعی) را به موجودی برمی‌گرداند/کسر می‌کند و ستون‌های
   `elapsedMs, baseCredits, complexityLevel, timeScore, timeMultiplier,
   chargedCredits` را پر می‌کند. یکتایی با `UsageLedger.jobId` حفظ می‌شود.
   jobهای قدیمی بدون metering با همان برآورد تسویه می‌شوند.
3. **شکست نهایی (FAILED/EXPIRED):** رزرو آزاد می‌شود (`releaseUsage`):
   کردیت برگردانده و ردیف ledger حذف می‌شود.
4. **شمارش مصرف:** مصرف ماهانه در `/me/usage` از `SUM(COALESCE(chargedCredits,
   costUnits))` در بازه دوره اشتراک محاسبه می‌شود (نه COUNT). پاسخ usage
   فیلد additive زیر را هم دارد:
   `credits: { balance, monthlyQuota, usedThisPeriod, carriedCreditAmount,
   creditBalanceAtPurchase }` و `monthly.used/limit` اکنون کردیتی هستند.
5. **سقف‌های تعداد اجرا:** سقف روزانه/ماهانه تعداد Job فقط برای پلن رایگان
   (تریال) به‌عنوان سقف سخت ضدسوءاستفاده اعمال می‌شود. پلن‌های پولی بر اساس
   موجودی کردیت مدیریت می‌شوند (مقادیر تعداد اجرای پلن‌های پولی در seed
   بزرگ نگه داشته شده‌اند تا نقش سقف پشتیبان داشته باشند).

## ۴. پلن‌ها، قیمت و مدت اشتراک

قیمت‌ها قیمت نهایی پرداختی‌اند (تومان) و مالیات دوباره روی آن‌ها اعمال نمی‌شود:

| پلن | کردیت ماهانه | قیمت ماهانه (تومان) |
|---|---:|---:|
| free (تریال) | ۲٬۰۰۰ | ۰ |
| trader_beginner | ۲۰٬۰۰۰ | ۱٬۴۷۰٬۰۰۰ |
| trader | ۴۰٬۰۰۰ | ۱٬۸۳۰٬۰۰۰ |
| trader_plus | ۴۸٬۰۰۰ | ۲٬۱۶۰٬۰۰۰ |
| trader_pro | ۶۰٬۰۰۰ | ۳٬۲۴۰٬۰۰۰ |

- **فرض تریال:** پلن `free` فعلی با ۲٬۰۰۰ کردیت باقی مانده است تا فلو
  ثبت‌نام و ساخت اشتراک رایگان در `createFreeForUser` نشکند.
- پلن قدیمی `pro` در migration غیرفعال می‌شود (ردیف‌ها و پرداخت‌های قبلی حفظ می‌شوند)؛
  seed هم همین وضعیت را روی دیتابیس تازه می‌سازد (idempotent).
- **مدت:** `Payment.durationMonths ∈ {1, 6, 12}`. قیمت سرور-محاسبه از
  `priceToman` پلن: ۶ ماهه ‎٪۵ و ۱۲ ماهه ‎٪۲۵ تخفیف ماهانه (PDF ۶.۲). فرانت
  فقط برای نمایش همان فاکتورها را دارد؛ مبلغ پرداخت‌شده همیشه پاسخ سرور است.
- **فرض استخر چندماهه:** موجودی خرید چندماهه = کردیت ماهانه × تعداد ماه،
  به‌صورت یک استخر واحد تا پایان دوره (فیلد `creditBalance`)؛ ریست ماهانه
  جداگانه وجود ندارد.

## ۵. قانون carry (انتقال مانده)

هنگام اعطای اشتراک جدید بعد از پرداخت موفق (PDF ۷.۲/۷.۳):

- اگر خرید تا ۳ روز مانده به پایان اشتراک فعلی باشد
  (`currentPeriodEnd - now <= 3d` و دوره هنوز تمام نشده باشد) **و** موجودی
  باقی‌مانده `> 500` کردیت باشد، همان مقدار به موجودی اول دوره جدید اضافه و
  در `carriedCreditAmount` ثبت می‌شود؛ در غیر این صورت منتقل نمی‌شود.
- `creditBalanceAtPurchase` = کردیت پایه خرید (ماهانه × ماه‌ها، بدون carry)؛
  `creditBalance = creditBalanceAtPurchase + carriedCreditAmount`.
- `renewalWindowEndsAt` = پایان دوره منهای ۳ روز (آخرین مهلت خرید واجد carry).
- همین قاعده در تمدید زنجیره‌ای همان پلن هم اعمال می‌شود. صفحه خرید در وب
  این قانون را شفاف نمایش می‌دهد.

## ۶. Spot Strategy

در `config/strategy_catalog.json`:

| آی‌دی قدیم | آی‌دی جدید | نام |
|---|---|---|
| alirezastrategy | spot | Spot Strategy |
| alirezastrategy_shadow | spot_shadow | Spot Strategy Shadow |
| alirezastrategy_relaxed | spot_relaxed | Spot Strategy Relaxed |

- موتور داخلی (`family`/`engine = alirezastrategy` و پکیج پایتون
  `signalo/strategies/alirezastrategy`) دست‌نخورده است.
- `src/signalo/core/strategy_catalog.py` نگاشت `STRATEGY_ID_ALIASES` دارد و
  `get_strategy` آی‌دی قدیمی را resolve می‌کند تا کلاینت‌های قدیمی نشکنند.
- ارجاع‌های وب/API/fixtures و تست‌های مرتبط به‌روز شده‌اند؛ پوشه‌ها و کلاس‌های
  legacy rename نشدند.

## ۷. Signal Finder

- entry جدید کاتالوگ: `id=signal_finder`، `family/engine=signal_finder`،
  preset=`scan`.
- سازگاری در worker: `src/signalo/saas/signal_finder_adapter.py` اسکن سریع
  موجود (`FastSignalFinderService`) را با مدل پایه Spot Shadow اجرا می‌کند.
  اسکن واقعی (از خود ماژول): رتبه‌بندی نمادهای USDT اسپات Binance بر اساس
  نوسان ۲۴ساعته و حجم معاملات، ترکیب متناوب دو رتبه‌بندی (هر کدام top 10،
  حداکثر ۲۰ نماد)، توقف پس از ۳ سیگنال اجرایی.
- **سقف‌های محافظه‌کارانه در worker:** `analysis_candles` بین ۸۰ تا ۵۰۰
  (از روی درخواست)، حداکثر ۱۰ سیگنال برگشتی. timeframe درخواست برای اعتبارسنجی
  کاتالوگ و نتیجه پایه استفاده می‌شود؛ خود اسکنر روی timeframeهای تعریف‌شده
  مدل اجرا می‌شود (API اسکنر timeframe ورودی ندارد).
- نتیجه پایه از روی همان کندل‌های درخواست با Spot Shadow ساخته می‌شود و
  بلوک `strategy` با `id/name/family` مربوط به Signal Finder و فهرست رتبه‌بندی
  آن با `signals[]` (رتبه، نماد، timeframe، جهت، وضعیت، ورود/هدف/حد ضرر و
  رتبه‌های بازار — فقط فیلدهایی که خروجی واقعی اسکنر دارد) جایگزین می‌شود.
- وب سکشن «Signal Finder» را فقط وقتی این استراتژی انتخاب شده رندر می‌کند.
- اسکنر injectable است (تست‌ها شبکه را لمس نمی‌کنند)؛ خطای اسکنر یعنی خطای Job
  و رزرو کردیت آزاد می‌شود.

## ۸. OTP ایمیلی

- تنها کانال ایمیل است (`MailService`)؛ **SMS provider در پروژه وجود ندارد**.
- مدل `OtpChallenge`: `email, codeHash (SHA-256), expiresAt` پنج دقیقه،
  `attempts`, `consumedAt`, `createdAt`. کد خام هرگز ذخیره یا log نمی‌شود؛
  فقط هش در دیتابیس و خود کد در ایمیل خروجی است.
- `POST /auth/otp/request`: پاسخ عمومی ۲۰۲ (عدم افشای وجود حساب)؛ cooldown
  ارسال مجدد ۶۰ ثانیه روی آخرین رکورد؛ سقف تلاش هر کد ۵.
- `POST /auth/otp/verify`: اگر کاربر هست و disabled نیست، همان مسیر سشن موجود
  (refresh cookie) صادر می‌شود و `emailVerifiedAt` ست می‌شود؛ اگر نیست، کاربر
  با پسورد هش تصادفی در همان تراکنش با `createFreeForUser` ساخته می‌شود.
- در صفحه login وب حالت OTP کنار لاگین پسوردی به‌صورت فرم دومرحله‌ای هست
  (صفحه verify جدا لازم نیست).
- پاک‌سازی رکوردهای منقضی/مصرف‌شده با sweeper موجود retention انجام می‌شود.

## ۹. چارت تصویری بالای نتیجه

- worker بعد از محاسبه و **خارج از زمان metering** با matplotlib (import داخل
  تابع رندر، نه top-level) از سری کندل + سطوح سیگنال یک PNG حداکثر ~۸۰۰px
  می‌سازد و در فیلد اختیاری additive به نام `chartImage` به‌صورت **data URI**
  (`data:image/png;base64,...`) برمی‌گرداند؛ سقف حجم باینری ۵۱۲KB و سقف
  طول رشته در schema برابر ۷۰۰٬۰۰۰ کاراکتر است.
- خطا در رندر fail-soft است: Job شکست نمی‌خورد، `chartImage` حذف می‌شود و
  هشدار `CHART_IMAGE_UNAVAILABLE` به نتیجه اضافه می‌شود. اگر اضافه شدن تصویر
  نتیجه را از سقف حجم wire بگذراند، تصویر حذف می‌شود.
- وب در `ForecastResultView` سکشن چارت را به بالاترین قسمت منتقل کرده است:
  اگر `chartImage` باشد اول `<img>` با alt مناسب، وگرنه همان `PriceChart`
  تعاملی فعلی در همان جایگاه اول؛ بقیه کارت‌ها زیر آن می‌آیند و سکشن
  Signal Finder (در صورت مربوط) بعد از چارت است.

## ۱۰. تغییرات قرارداد wire (contracts/v1، فقط additive)

- `result-envelope`: فیلد اختیاری `metering`
  (`featureId, elapsedMs, complexity, timeScore`).
- `forecast-result`: فیلد اختیاری `chartImage` (data URI)؛ در
  `StrategyInfo` فیلد اختیاری `signals[]` از نوع جدید `SignalFinderSignal`.
- استثنای مستند (سابقه T80): مقدار جدید `CHART_IMAGE_UNAVAILABLE` به enum
  کدهای هشدار اضافه شد؛ کلاینت‌های قدیمی این کد را فقط وقتی می‌بینند که
  رندر تصویر در worker جدید ناموفق بوده باشد.
- fixtureهای معتبر جدید: metering در `result-envelope.ok.json` و فایل
  مستقل `forecast-result.signal-finder.json`.

## ۱۱. اسکیما و migration

Migration جدید `20261218120000_add_credit_system_and_otp` (SQL دستی):

- `plans.monthly_credit_quota` + پلن‌های trader_* و غیرفعال‌سازی `pro` و
  تریال ۲٬۰۰۰ کردیتی free؛ backfill موجودی اشتراک‌های ACTIVE.
- `subscriptions`: `credit_balance`, `credit_balance_at_purchase`,
  `renewal_window_ends_at`, `carried_credit_amount`.
- `usage_ledger`: `feature_id, elapsed_ms, base_credits, complexity_level,
  time_score, time_multiplier, charged_credits` (همه nullable برای سازگاری).
- `payments.duration_months` با پیش‌فرض ۱.
- جدول `otp_challenges` (+ ایندکس ایمیل/زمان و انقضا). گرنت runtime role با
  `GRANT ... ON ALL TABLES` و `ALTER DEFAULT PRIVILEGES` موجود پوشش داده می‌شود.

`prisma/seed.sql` هم با همین پلن‌ها به‌روز شده (idempotent).
