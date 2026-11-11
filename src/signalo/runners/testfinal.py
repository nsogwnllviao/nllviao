"""Single entry point for full or selective market forecasting."""
from __future__ import annotations
import argparse, json
from signalo.cli import run_prediction

def run(**kwargs): return run_prediction(**kwargs)

def main():
    p=argparse.ArgumentParser(description="Full ML/DL market forecasting pipeline")
    p.add_argument("--market",default="crypto",choices=["crypto","forex","stock"]); p.add_argument("--symbol",default=None); p.add_argument("--timeframe",default="4h"); p.add_argument("--analysis",default="",help="technical,fundamental,candle,indicator"); p.add_argument("--method",default="",help="ml,dl or both"); p.add_argument("--candles",type=int,default=5000); p.add_argument("--session",default="utc"); p.add_argument("--futures",action="store_true"); p.add_argument("--raw-csv",default=None); p.add_argument("--output-dir",default="."); args=p.parse_args(); result=run(**vars(args)); print(json.dumps(result,ensure_ascii=False,indent=2,default=str)); return result
if __name__=="__main__": main()
