from __future__ import annotations
import tempfile
from pathlib import Path

def predict_from_candles(df,symbol,timeframe,market):
    try:
        from signalo.strategies.market_predictor.engine import PredictionEngine, PredictionRequest
        with tempfile.TemporaryDirectory(prefix="candlepattern_predictor_") as folder:
            csv_path=Path(folder)/"closed_market_candles.csv"
            df.to_csv(csv_path,index=False)
            req=PredictionRequest(symbol=symbol,timeframe=timeframe,analysis_type="combined",candle_count=len(df),market_type=market,raw_csv=str(csv_path),risk_profile="medium",capital=0.0)
            output=PredictionEngine().predict(req)
        p1=(output.get("prediction") or {}).get("candle_1")
        if not p1: return {"status":"unavailable","error":"NewPredictor returned no prediction.candle_1","raw":output}
        return {"status":"ok","direction":p1.get("direction"),"close":p1.get("close"),"confidence":p1.get("confidence"),"selected_model":p1.get("selected_model"),"metrics":p1.get("metrics"),"raw":output}
    except Exception as exc:
        return {"status":"error","error":f"{type(exc).__name__}: {exc}"}
