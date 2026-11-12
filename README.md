# سیگنالو (Signalo) — موتور یکپارچه پیش‌بینی بازار

پایپ‌لاین یکپارچه تحلیل و پیش‌بینی **کریپتو، فارکس و سهام**: دریافت داده خام، ساخت دیتاست‌های
تکنیکال/فاندامنتال/کندلی، اجرای مدل‌های ML و DL، موتور مالی شخصی، استراتژی‌های سیگنال و API.

> خروجی این پروژه تحلیل و کدنویسی است، نه توصیه مالی. بازارهای مالی (به‌ویژه کریپتو و معاملات
> اهرمی) ریسک از دست رفتن سرمایه دارند. هیچ سفارش یا معامله‌ای توسط این کد ارسال نمی‌شود.

## ساختار پروژه

```text
signalo/
├── src/signalo/            # کد اصلی (پکیج نصب‌شدنی)
│   ├── cli.py              # نقطه ورود CLI و تابع run_prediction
│   ├── app.py              # اپ FastAPI پیش‌بینی (POST /predict)
│   ├── paths.py            # مسیرهای مرکزی داده/کانفیگ (تک‌منبع)
│   ├── core/               # هسته پایپ‌لاین: داده، مدل‌ها، اندیکاتور، اخبار، گزارش
│   ├── strategies/         # استراتژی‌ها: scalp, technicalview, candlepattern,
│   │                       #   alirezastrategy, fast_signal_finder,
│   │                       #   personal_full_run, market_predictor
│   ├── runners/            # اجراهای آماده: testfinal, fasttest_*
│   ├── api/                # روترهای FastAPI مالی/ترکیبی
│   ├── scheduler/          # اجرای چرخه‌ای (cycle_runner)
│   ├── finance/            # موتور مدیریت مالی شخصی
│   └── intelligence/       # موتورهای تحلیل پیشرفته (بک‌تست، ریسک، مونت‌کارلو، ...)
├── tests/                  # تست‌ها (pytest)
├── scripts/                # اسکریپت‌های یک‌بارمصرف/تولید خروجی
├── config/                 # کانفیگ‌ها + رجیستری استراتژی‌ها + دانش مالی
├── data/                   # نمونه داده + خروجی‌ها (غیرقابل کامیت، بازتولیدپذیر)
└── docs/                   # گزارش‌ها، راهنماها و دیاگرام‌های معماری
```

نقشه دقیق ماژول‌ها: [`docs/STRUCTURE.md`](docs/STRUCTURE.md)

## نصب

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pip install -e .            # نصب پکیج signalo به‌صورت editable
```

## اجرا

```bash
# پیش‌بینی کامل (ML+DL) روی نمونه داده محلی
python -m signalo.runners.testfinal --raw-csv data/samples/crypto_data.csv --candles 5000

# اجرای تعاملی مرحله‌به‌مرحله
python -m signalo.runners.fasttest

# API پیش‌بینی
uvicorn signalo.app:app --host 0.0.0.0 --port 8000
# POST /predict  |  GET /health

# API مالی شخصی
uvicorn signalo.api.fastapi_managment:app --host 0.0.0.0 --port 8001

# API ترکیبی مالی + بازار
uvicorn signalo.api.fastapi_combined:app --host 0.0.0.0 --port 8002
```

پارامترهای اصلی CLI: `--market {crypto,forex,stock}`، `--symbol`، `--timeframe`،
`--analysis technical,fundamental,candle,indicator`، `--method ml,dl`، `--candles`،
`--session`، `--futures`، `--raw-csv`، `--output-dir`.

## تست

```bash
pytest                 # تست‌های اصلی (~۱ دقیقه)
pytest src/signalo/strategies -q   # تست‌های استراتژی‌ها
pytest tests/test_smoke.py -q      # تست دودکش سرتاسری (کند، ~چند دقیقه)
```

## داده‌ها و خروجی‌ها

- ورودی نمونه: `data/samples/crypto_data.csv` — دیتاست واقعی `leverage_dataset.csv` در `data/`
- همه خروجی‌های اجرا در `data/outputs/` نوشته می‌شوند و **کامیت نمی‌شوند** (بازتولیدپذیرند).
- جزئیات: [`data/README.md`](data/README.md)

## پیکربندی

| فایل | کاربرد |
|---|---|
| `config/fasttest_config.yaml` | بازارها، تایم‌فریم‌ها، هزینه‌ها، واک‌فوروارد |
| `config/management_config.json` | تنظیمات موتور مالی |
| `config/strategy_registry.json` | رجیستری استراتژی‌های بک‌تست |
| `config/knowledge_base/` | قوانین دانش مالی/بازار |

## داکیومنت‌ها

- [`docs/STRUCTURE.md`](docs/STRUCTURE.md) — نقشه ماژول‌ها و مسیرهای بحرانی
- [`docs/plans/`](docs/plans/) — برنامه‌های اجرایی و تسک‌های پروژه (شروع از [SaaS](docs/plans/SAAS_LAYER_TASKS_FA.md))
- [`docs/guides/`](docs/guides/) — راهنماهای تحلیلی (تایم‌فریم، تریدینگ، یافته‌های تحقیق)
- [`docs/reports/`](docs/reports/) — گزارش‌های فارسی دوره‌های توسعه
- [`docs/diagrams/`](docs/diagrams/) — معماری، DFD و UML
