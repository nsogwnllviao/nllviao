# Market Forecasting Pipeline v2

این نسخه یک pipeline یکپارچه برای **کریپتو، فارکس و سهام** است. دادهٔ خام از Binance برای کریپتو و Yahoo Finance Chart برای فارکس/سهام دریافت می‌شود. سپس دقیقاً سه CSV ساخته می‌شود: `output_technical.csv`، `output_fundamental.csv` و `output_candle_patterns.csv`.

> من AI هستم، نه مشاور مالی دارای مجوز؛ این خروجی تحلیل و کدنویسی است، نه تضمین یا توصیهٔ قطعی معامله. بازارهای مالی، به‌ویژه کریپتو و معاملات اهرمی، ریسک از دست رفتن سرمایه دارند.

## اجرا

```bash
pip install -r requirements.txt
python testfinal.py --raw-csv crypto_data.csv --candles 5000
python main2.py --market crypto --symbol BTCUSDT --timeframe 4h --analysis technical,fundamental,candle,indicator --method ml,dl --candles 5000
uvicorn fast:app --host 0.0.0.0 --port 8000
```

اگر `--analysis` یا `--method` خالی باشد، همهٔ تحلیل‌ها و هر دو روش اجرا می‌شوند. پیش‌فرض‌ها کریپتو، BTCUSDT، تایم‌فریم 4h، تعداد 5000 کندل و هر دو روش هستند. برای فارکس نمونهٔ `--market forex --symbol EURUSD=X` و برای سهام نمونهٔ `--market stock --symbol SPY` است.

## معماری

`data_pipeline.py` دریافت داده، نرمال‌سازی UTC و ساخت سه dataset را انجام می‌دهد. `newsSentiments.py` اخبار دارایی و هم‌زمان اخبار گستردهٔ بازار، اقتصاد کلان و ژئوپلیتیک را جمع می‌کند و اگر منبعی در دسترس نباشد، با امتیاز خنثی و اعلام پوشش پایین ادامه می‌دهد. `indi.py` شاخص‌های EMA، MACD، RSI، Bollinger، ATR، Stochastic، OBV، جریان خرید/فروش و کانال قیمت را می‌سازد. `models.py` برای هر شاخه از split زمانی 80/20 بدون shuffle استفاده می‌کند؛ ML از Histogram Gradient Boosting و DL از شبکهٔ عصبی چندلایهٔ sequence-feature استفاده می‌کند. این انتخاب نسبت به LSTM قدیمی سبک‌تر و سریع‌تر است و از flatten خام OHLC عبور می‌کند.

الگوی کندلی فقط به یک مدل رگرسیون واگذار نمی‌شود: ویژگی‌های مورفولوژی بدنه، سایه‌ها، دامنه، موقعیت close و جریان پول ساخته می‌شوند و نزدیک‌ترین توالی‌های تاریخی نیز با فاصلهٔ اقلیدسی نرمال‌نشده گزارش می‌گردند. دقت جهت، MAE، RMSE و R² برای هر مدل در خروجی می‌آید. کیفیت مدل‌ها با `passed` مشخص می‌شود و مدل‌های نامعتبر از aggregate حذف می‌شوند.

خروجی `risk` شامل operation از میان `long`، `short` و `stayout`، entry، stop loss، سه TP، R:R، confidence، futures و leverage است. برای سیگنال جهت‌دار stop طوری محدود می‌شود که ترجیحاً R:R حداقل 2:1 باشد؛ اگر حرکت پیش‌بینی‌شده کوچک باشد، سیستم `stayout` می‌دهد. هیچ سفارش یا معامله‌ای توسط این کد ارسال نمی‌شود.

## API

```json
{
  "market":"crypto", "symbol":"BTCUSDT", "timeframe":"4h",
  "analysis":"technical,fundamental,candle,indicator", "method":"ml,dl",
  "candles":5000, "session":"new_york", "futures":false, "leverage":1
}
```

درخواست به `POST /predict` ارسال می‌شود و `GET /health` برای بررسی سرویس است. `session` زمان محلی را به featureهای داده اضافه می‌کند تا مدل بتواند رژیم زمانی بازار نیویورک، ژاپن، کالیفرنیا، لندن یا UTC را تفکیک کند.

## منابع انتخاب روش

روش تشخیص الگوی کندلی و تطبیق شباهت توالی از مقالهٔ Liang و همکاران الهام گرفته شده است؛ آن مقاله مورفولوژی چندبعدی کندل، sequential pattern mining و sequence similarity را بررسی می‌کند و بر اهمیت اعتبارسنجی روی دادهٔ واقعی تأکید دارد [1]. ترکیب جداگانهٔ sentiment اخبار با ویژگی‌های تکنیکال و آزمون حذف ویژگی‌ها با پژوهش Lee، Kim و Jung هم‌راستا است [2]. نتایج این مطالعات معیار انتخاب معماری هستند، نه تضمین عملکرد آینده روی دارایی یا بازار خاص.

## References

[1]: https://www.sciencedirect.com/science/article/pii/S0957417422009071 "A stock time series forecasting approach incorporating candlestick patterns and sequence similarity"
[2]: https://www.nature.com/articles/s41598-024-61106-2 "Deep-learning-based stock market prediction incorporating ESG sentiment and technical indicators"

## Unique artifacts and data-source fallback

Every execution creates a UTC run identifier such as `BTCUSDT_20260822_132545_755Z`. Raw API data, the three parsed CSV datasets, and the summary files share this identifier. Existing files are never overwritten; if a collision still occurs, `_01`, `_02`, and similar suffixes are added.

For crypto candles, the source order is Binance, Wallex UDF, then Nobitex UDF. Wallex and Nobitex endpoints can be overridden with `WALLEX_CANDLE_URL` and `NOBITEX_CANDLE_URL`. The selected source is returned in `data_source`.

`fasttest.py` prints English progress messages and a clean user summary. It writes `{run_id}_summary.txt`, `{run_id}_summary.json`, `{run_id}_raw.csv`, `{run_id}_technical.csv`, `{run_id}_fundamental.csv`, and `{run_id}_candle_patterns.csv` into the selected output directory.

## Automatic leverage model

`leverage.py` uses `leverage_dataset.csv`, a real BTCUSDT USDS-M Futures dataset downloaded from Binance public historical futures klines. The dataset contains realized volatility, ATR percentage, drawdown, trend strength, volume z-score, funding-rate field, news/signal confidence and a risk-budget target leverage label. The label is derived from forward volatility and adverse excursion; it is a conservative risk-management target, not a guarantee of optimal leverage.

The automatic recommendation combines a fitted Random Forest with a volatility-budget rule and caps leverage under high volatility, large drawdown, strong news shock, elevated funding, weak confidence, `stayout`, or R:R below 2. The `leverage` input was removed from the interactive runner, CLI and FastAPI request model. For non-futures outputs, the recommendation is reported but the applied leverage remains `1x`; for futures, the model-selected value is placed in `risk.leverage`.

References used for the dataset design are the [Binance Futures kline documentation](https://developers.binance.com/en/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data) and research on conditional volatility targeting, including [Bongaerts, Kang & van Dijk (2020)](https://www.tandfonline.com/doi/abs/10.1080/0015198X.2020.1790853). The model remains a risk-control heuristic and must be independently validated before live use.
