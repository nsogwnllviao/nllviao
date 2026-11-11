# نقشه ساختار پروژه (STRUCTURE)

## هسته (`src/signalo/core/`)

| ماژول | مسئولیت |
|---|---|
| `data_pipeline` | دریافت کندل (Binance/Wallex/Nobitex)، نرمال‌سازی و ساخت دیتاست‌های تکنیکال/فاندامنتال/کندلی |
| `models` | موتور پیش‌بینی ML/DL بدون نشت داده + گیت کیفیت `accepted_predictions` |
| `indi` | اندیکاتورها (EMA، MACD، RSI، Bollinger، ATR، ...) و کانال قیمت |
| `newsSentiments` | سنتیمنت اخبار دارایی و بازار با fallback آفلاین |
| `leverage` | پیشنهاد محافظه‌کارانه لوریج (مدل + قانون نوسان) |
| `reporting` | ذخیره خلاصه اجراها (`summary.txt/json`) |
| `terminal_report` | رندر گزارش ترمینال اجراهای fasttest |
| `result_store` | ذخیره‌سازی نتایج اجراها |
| `market_discovery` / `asset_discovery` | کشف بازارها و دارایی‌های قابل اسکن |
| `data_validator` | اعتبارسنجی کیفیت داده ورودی |
| `cost_model` | مدل هزینه (کارمزد، اسپرد، لغزش) |
| `robustness` | امتیاز پایداری و دسته‌بندی متریک‌ها |
| `ranking` | رتبه‌بندی نتایج استراتژی‌ها |
| `strategy_registry` / `strategy_research` | رجیستری و منابع تحقیق استراتژی‌ها |
| `timeframe_registry` | تایم‌فریم‌های استاندارد Binance |
| `chart_artifacts` | یافتن امن چارت‌های PNG تولیدشده |

## استراتژی‌ها (`src/signalo/strategies/`)

| پکیج | مسئولیت |
|---|---|
| `scalp` | سه ستاپ اسکالپ: breakout_retest، vwap_pullback، support_resistance_rejection |
| `technicalview` | ویو تکنیکال + چارت و فیبوناچی روی LEG |
| `candlepattern` | الگوهای کندلی/چارتی و پایپ‌لاین تشخیص |
| `alirezastrategy` | استراتژی سه‌گام فیبوناچی + Order Block |
| `fast_signal_finder` | اسکن سریع ۲۴ساعته و رتبه‌بندی سیگنال |
| `personal_full_run` | ارکستراسیون اسکن کامل (روی `legacy_run.py` سوار است) |
| `market_predictor` | موتور پیش‌بینی general (قبلاً `NewPredictor`) |

## سرویس‌ها و اجرا

| مسیر | مسئولیت |
|---|---|
| `src/signalo/cli.py` | `run_prediction()` — نقطه ورود اصلی پیش‌بینی |
| `src/signalo/app.py` | FastAPI پیش‌بینی (`POST /predict`، `GET /health`) |
| `src/signalo/runners/` | اجراهای آماده: `testfinal` (CLI اصلی)، `fasttest*` |
| `src/signalo/api/` | روترهای مالی، ترکیبی و fasttest |
| `src/signalo/scheduler/` | اجرای چرخه‌ای روی استراتژی‌ها |
| `src/signalo/finance/` | موتور مدیریت مالی شخصی (+ دانش در `config/knowledge_base/`) |
| `src/signalo/intelligence/` | بک‌تست، ریسک، مونت‌کارلو، واک‌فوروارد، رژیم، ... |

## مسیرهای بحرانی

1. **پیش‌بینی تکی**: `cli.run_prediction` → `core.data_pipeline.CandleCrawler` → `core.models.ForecastEngine` + `core.indi` + `core.newsSentiments` → `core.leverage` → `core.reporting`
2. **اسکن استراتژی**: `strategies/<name>.core.Service` → `core.data_pipeline` → detector/strategy → `core.chart_artifacts` (PNG) → `data/outputs/`
3. **بک‌تست چنداستراتژی**: `runners.fasttest_final2` → `core.strategy_registry` + `intelligence.walk_forward/monte_carlo` + `core.cost_model/ranking/robustness` → `core.result_store`
4. **مالی**: `api.fastapi_managment` → `finance.engine.analyze_finances` → `config/knowledge_base`

## وضعیت تست‌ها (تأییدشده)

- `pytest` (یعنی `tests/`): سبز (۱۸ تست سریع + ۵ تست سرتاسری سنگین)
- `pytest src/signalo/strategies`: سبز (۲۷۷ تست؛ شامل ۶۷ تست alirezastrategy)
- قراردادهای اعمال‌شده در استراتژی alireza: بدون جهت HTF leg ساخته نمی‌شود،
  فیبوناچی چارت فقط وقتی HTF با leg هم‌جهت باشد، گیت directionality اکیداً
  غالب‌بودن مسیر را می‌خواهد (نسبت > آستانه)، و انتخاب پیش‌فرض جدیدترین leg
  هم‌جهت HTF است.
