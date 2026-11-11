from __future__ import annotations
import argparse, json, math
from pathlib import Path
from zoneinfo import ZoneInfo
import numpy as np, pandas as pd
from signalo.core.data_pipeline import CandleCrawler, MarketParser, run_stamp
from signalo.core.models import ForecastEngine, accepted_predictions
from signalo.core.newsSentiments import MarketNewsAnalyzer
from signalo.core.indi import IndicatorPredictor, indicators
from signalo.core.reporting import save_summary
from signalo.core.leverage import LeverageModel
from signalo.paths import LEVERAGE_DATASET_CSV

SESSIONS={"new_york":"America/New_York","japan":"Asia/Tokyo","california":"America/Los_Angeles","england":"Europe/London","london":"Europe/London","utc":"UTC"}

def session_filter(df, session="utc"):
    if not session or session.lower() not in SESSIONS: return df
    x=df.copy(); ts=pd.to_datetime(x.open_time,utc=True).dt.tz_convert(ZoneInfo(SESSIONS[session.lower()])); x["local_hour"]=ts.dt.hour; return x

def _risk(current,target,df,futures=False,leverage=1):
    atr=float(indicators(df).atr14.iloc[-1]); move=abs(target-current); direction="long" if target>current else "short" if target<current else "stayout"; confidence=min(99.0,max(1.0,50+move/(current+1e-12)*2500))
    if direction=="stayout" or move/(current+1e-12)<0.001: direction="stayout"
    risk_dist=min(max(atr*0.75, current*0.002), move/2) if move else atr; risk_dist=max(risk_dist, current*0.0005); sl=current-risk_dist if direction=="long" else current+risk_dist if direction=="short" else current
    tps=[current+(move*k/3 if direction=="long" else -move*k/3) for k in (1,2,3)] if direction!="stayout" else []
    rr=round(move/risk_dist,2) if risk_dist else 0.0
    return {"operation":direction,"entry":current,"stop_loss":sl,"take_profits":tps,"risk_reward":rr,"leverage":round(float(leverage),2) if futures else None,"confidence_pct":round(confidence,2),"futures":bool(futures)}

def auto_leverage(df, news, accepted, operation, risk_reward, futures=False):
    confidence=float(np.mean([r.get("direction_accuracy",0.0) for r in accepted.values()])*100) if accepted else 0.0
    score=.55*news.get("asset_score",0)+.45*news.get("market_score",0)
    model=LeverageModel(LEVERAGE_DATASET_CSV).fit()
    return model.recommend(df,news_score=score,news_confidence=news.get("confidence",0),signal_confidence=confidence,risk_reward=risk_reward,operation=operation,futures=futures)

def run_prediction(market="crypto",symbol="BTCUSDT",timeframe="4h",analysis="",method="",candles=5000,session="utc",futures=False,leverage=1,raw_csv=None,output_dir="."):
    market=(market or "crypto").lower(); symbol=symbol or ("BTCUSDT" if market=="crypto" else "EURUSD=X" if market=="forex" else "SPY"); timeframe=timeframe or "4h"; candles=int(candles or 5000); output=Path(output_dir); output.mkdir(parents=True,exist_ok=True); run_id=run_stamp(symbol)
    crawler=CandleCrawler()
    if raw_csv: df=pd.read_csv(raw_csv); data_source="local_csv"
    else: df=crawler.get_klines(market,symbol,timeframe,candles); data_source=df.attrs.get("data_source","unknown"); crawler.save_to_csv(df,symbol=symbol,directory=output,kind="raw",run_id=run_id)
    df=session_filter(df,session); parser=MarketParser(df,window=min(32,max(10,len(df)//10)),symbol=symbol,run_id=run_id); datasets=parser.build_all(output)
    analyses=[a.strip().lower() for a in analysis.split(",") if a.strip()] if isinstance(analysis,str) else list(analysis or [])
    if not analyses: analyses=["technical","fundamental","candle","indicator"]
    methods=[m.strip().lower() for m in method.split(",") if m.strip()] if isinstance(method,str) else list(method or [])
    if not methods: methods=["ml","dl"]
    engine=ForecastEngine(df,window=parser.window); news=MarketNewsAnalyzer().score(symbol,market); news_score=.55*news.get("asset_score",0)+.45*news.get("market_score",0)
    model_results={}
    for m in methods:
        for a in analyses:
            key=f"{m}_{a}"
            try:
                if a in {"indicator","indi"}: r=IndicatorPredictor(parser.window).predict(df,m)[m]
                elif a in {"candle","pattern","candle_pattern"}: r=engine.candle_pattern(m)
                elif a=="fundamental": r=engine.fundamental(m)
                elif a=="technical": r=engine.technical(m)
                else: continue
                model_results[key]=r
            except Exception as exc: model_results[key]={"error":str(exc),"passed":False}
    current=float(df.close.iloc[-1]); accepted=accepted_predictions(model_results); valid=list(accepted.values())
    preds=[float(r["prediction"]) for r in valid]; target=float(np.median(preds)) if preds else current*(1+news_score*.01); target*=1+news_score*.003
    preliminary=_risk(current,target,df,False,1); leverage_result=auto_leverage(df,news,accepted,preliminary["operation"],preliminary["risk_reward"],futures); risk=_risk(current,target,df,futures,leverage_result["applied_leverage"] if futures else 1); acc={k:{x:r.get(x) for x in ["r2","mae","rmse","direction_accuracy","passed"]} for k,r in model_results.items()}
    result={"run_id":run_id,"market":market,"symbol":symbol,"timeframe":timeframe,"session":session,"data_source":data_source,"candles":len(df),"analysis":analyses,"methods":methods,"current_price":current,"target_price":target,"news":news,"models":model_results,"accepted_models":list(accepted),"rejected_models":[k for k in model_results if k not in accepted],"test_accuracy":acc,"datasets":{k:str(v) for k,v in datasets.items()},"risk":risk,"leverage_analysis":leverage_result,"quality_gate":{"used_models":len(valid),"total_models":len(model_results),"all_passed":bool(valid),"policy":"only explicit passed=true models enter target ensemble"}}
    txt,js=save_summary(result,output); result["summary_txt"]=str(txt); result["summary_json"]=str(js); return result

def main():
    p=argparse.ArgumentParser(); p.add_argument("--market",default="crypto"); p.add_argument("--symbol",default="BTCUSDT"); p.add_argument("--timeframe",default="4h"); p.add_argument("--analysis",default=""); p.add_argument("--method",default=""); p.add_argument("--candles",type=int,default=5000); p.add_argument("--session",default="utc"); p.add_argument("--futures",action="store_true"); p.add_argument("--raw-csv"); p.add_argument("--output-dir",default="."); args=p.parse_args(); print(json.dumps(run_prediction(**vars(args)),ensure_ascii=False,indent=2,default=str))
if __name__=="__main__": main()
