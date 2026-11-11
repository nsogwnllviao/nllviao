from __future__ import annotations
import numpy as np
import pandas as pd


def atr(df, period=14):
    c=df.close.astype(float); tr=pd.concat([(df.high-df.low).abs(),(df.high-c.shift()).abs(),(df.low-c.shift()).abs()],axis=1).max(axis=1)
    return tr.rolling(period,min_periods=1).mean()

def confirmed_swings(df,left=2,right=2):
    highs=[]; lows=[]; hi=df.high.to_numpy(float); lo=df.low.to_numpy(float)
    for i in range(left,len(df)-right):
        if hi[i] > max(hi[i-left:i]) and hi[i] >= max(hi[i+1:i+right+1]): highs.append(i)
        if lo[i] < min(lo[i-left:i]) and lo[i] <= min(lo[i+1:i+right+1]): lows.append(i)
    return highs,lows

def trend_at(df,end,lookback=8):
    start=max(0,end-lookback+1)
    if end-start<3: return "unknown"
    y=df.close.iloc[start:end+1].to_numpy(float); slope=np.polyfit(np.arange(len(y)),y,1)[0]
    scale=max(float(np.mean(np.abs(y))),1e-12)
    return "up" if slope/scale>0.00015 else "down" if slope/scale<-.00015 else "sideways"

def line_fit(indices, values):
    if len(indices)<2: return None
    x=np.asarray(indices,float); y=np.asarray(values,float); slope,intercept=np.polyfit(x,y,1)
    residual=float(np.sqrt(np.mean((y-(slope*x+intercept))**2)))
    return {"slope":float(slope),"intercept":float(intercept),"rmse":residual,"x1":float(x[0]),"x2":float(x[-1]),"y1":float(slope*x[0]+intercept),"y2":float(slope*x[-1]+intercept)}

def line_value(line,x): return float(line["slope"]*x+line["intercept"])
