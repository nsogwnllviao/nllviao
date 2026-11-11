# TechnicalViewSimple

`technicalviewsimple` is the less-cluttered sibling of TechnicalView. It uses the existing market-data crawler and NewPredictor, displays the requested final 15–50 candles, and calculates structure from the full analysis sample.

## Run

Interactive terminal mode:

```bash
python3 technicalviewsimple/test.py
```

The prompts default to `INJUSDT`, `5m`, 500 analysis candles, and 40 displayed candles. The requested example can also be run directly:

```bash
python3 technicalviewsimple/test.py --symbol INJ --timeframe 5m --analysis-candles 500 --chart-candles 40 --market crypto
```

`INJ` is normalized to `INJUSDT` for crypto. Images and a JSON report are saved to `results/technicalviewsimple/` by default. Filenames include symbol, timeframe, displayed-candle count, analyzed-candle count, and a UTC timestamp. PNG rendering uses the same Matplotlib/Pillow path as TechnicalView.

## Reused logic and chart definitions

- **Market data:** existing `data_pipeline.CandleCrawler`; one extra bar is requested so an unfinished exchange candle can be discarded while retaining the requested number of closed candles.
- **Swing points:** closed-bar local extrema confirmed by two bars on each side, matching the default pivot confirmation in `alirezastrategy.strategy_rules`.
- **Support/resistance:** active levels are still formed from the full analysis dataset by the existing ATR-aware detector and later-close invalidation rules. The chart draws at most three visible supports and three visible resistances, ranked primarily by active rejection count (ties: newest rejection, then proximity). Broken/inactive levels are excluded; selected levels are also listed in the compact footer.
- **Channel:** regression centerline and residual-width bands, following the movement-channel approach in `alirezastrategy.core._render_chart`, fitted to as many as 120 of the full analysis candles and projected through the visible/future chart area.
- **LEG:** detection still reuses the shared LEG engine across the full sample. If a valid LEG exists, only the latest one is drawn; older detections remain in the JSON report but are omitted from the chart. Channel and order-block rendering are unchanged.
- **Fibonacci: intentionally not drawn in TechnicalView.** `fibonacci.status` is `DISABLED_IN_TECHNICALVIEW`, no levels are computed or drawn, and Fibonacci never influences the price axis. Fibonacci belongs to AlirezaStrategy only.
- **Chart Fibonacci orientation:** not applicable here — TechnicalView draws no Fibonacci at all (see above).
- **Order block:** reuses AlirezaStrategy's custom LTF spinning-top/connected-pair detection over the complete supplied dataset (not just the last 50 bars). A later close through the block's invalidation edge removes it; an older still-active block is extended forward to the future area.
- **Flag:** an independent optional visualization heuristic (impulse plus compact counter-slope consolidation), not an AlirezaStrategy rule.
- **`lag`:** no separate `lag` detector/definition was found in the source; it is not silently replaced with `flag` and is not drawn unless a project definition/detector is added.
- **Rule-based direction:** separate explanatory bias assembled from confirmed swing structure, channel slope/position, proximity to surviving three-reversal support/resistance levels, and the optional flag heuristic. It is not the NewPredictor decision.
- **AI arrow:** from NewPredictor's one-candle `prediction.candle_1`; its distinct cyan (UP) or pink (DOWN) arrow is explicitly labeled `AI PREDICTION`. No projected candle bars are fabricated.

The structural direction and ML prediction can disagree; both are intentionally shown rather than silently reconciled. Prediction, support/resistance, and technical patterns are analysis outputs, not guarantees or trading instructions. The JSON report retains the NewPredictor metrics and the technical detections.
