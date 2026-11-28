# تحلیل تکمیلی LLM (مشاوره‌ای، Opt-in)

این بخش یک بلوک **جدا و مشاوره‌ای** کنار تحلیل‌های فعلی (`technical/fundamental/candle/indicator`) است.
LLM هیچ‌وقت `target_price`، `signal` و `risk` را تغییر نمی‌دهد.

## فعال‌سازی

```bash
LLM_ENABLED=true
LLM_BASE_URL=https://api.openai.com/v1   # سازگار با OpenAI؛ برای vLLM/Ollama آدرس خودتان
LLM_API_KEY=...                          # فقط در worker؛ هرگز به API/وب ندهید
LLM_MODEL=gpt-4o-mini
LLM_TIMEOUT_SECONDS=15
LLM_MAX_TOKENS=600
```

* پیش‌فرض خاموش است. فقط وقتی کاربر `includeLlm=true` بفرستد (یا `--include-llm` / `--analysis ...,llm`) و env کامل باشد، تماس گرفته می‌شود.
* در غیر این صورت بلوک `llm` با `status=disabled` برمی‌گردد و `WARNING LLM_UNAVAILABLE` ثبت می‌شود.

## ضد توهم

* دما همیشه `0`، `response_format=json_object`، پرامپت نسخه‌دار `llm-prompt-v1`.
* زمینه فقط اعداد محاسبه‌شده است: OHLC tail (۲۰ کندل)، اسنپ‌شات اندیکاتور، امتیاز خبر، خلاصه مدل‌های accepted.
* خروجی JSON سخت‌گیرانه با Pydantic اعتبارسنجی می‌شود؛ هر عدد/قیمت ساخته‌شده → `status=invalid` و نادیده گرفته شدن.
* `input_hash` (sha256 زمینه) + `latency_ms` + `model` برای ردیابی ثبت می‌شود.

## قرارداد

* درخواست: `includeLlm?: boolean` (اختیاری، پیش‌فرض `false`).
* نتیجه: `llm?: {status, direction, confidencePct, summaryFa, reasons[≤۵], risks[≤۵], model, promptVersion, inputHash, latencyMs}`.
* هشدار: `LLM_UNAVAILABLE` وقتی `status != ok`.

## مثال

```bash
python -m signalo.runners.testfinal --raw-csv data/samples/crypto_data.csv --candles 500 --include-llm
curl -X POST /api/forecast -d '{"market":"crypto","symbol":"BTCUSDT","timeframe":"4h","analysis":["technical"],"method":["ml"],"candles":500,"includeLlm":true}'
```
