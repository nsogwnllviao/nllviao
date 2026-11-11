# candlepattern_NoML_fast

نسخهٔ **سریع** بدون ML و بدون NewPredictor.

## محدودیت عمدی

| پارامتر | مقدار |
|---------|--------|
| حداکثر کندل دریافتی / تحلیل | **۴۰** |
| پنجره تمرکز (فقط الگوهای این بازه نگه داشته می‌شوند) | **۱۵ کندل آخر** |
| کندل نمودار | همان ۴۰ |
| NewPredictor | ❌ غیرفعال |

درخواست ۳۰۰ / ۴۰۰ / ۱۰۰۰ کندل **نادیده گرفته می‌شود** و به ۴۰ سقف می‌خورد.

## اجرا

```bash
python3 -c "
from candlepattern_NoML_fast import run_candlepattern
r = run_candlepattern('BTCUSDT', '15m', analysis_candles=40, chart_candles=40)
print(r['pattern_count'], r['metadata']['duration_seconds'])
"
```

بدون رسم نمودار (سریع‌تر):

```python
run_candlepattern('BTCUSDT', '15m', render=False)
```

## فلش جهت
فقط از جهت مورد انتظار الگوی تشخیص‌داده‌شده (نه AI).
