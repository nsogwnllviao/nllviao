from __future__ import annotations
import numpy as np
from .config import DEFAULT_CONFIG
from .geometry import trend_at
from .pattern_registry import PATTERN_BY_ID


def detect_candlesticks(df, config=DEFAULT_CONFIG):
    o,h,l,c=[df[k].to_numpy(float) for k in ("open","high","low","close")]
    n=len(df); out=[]
    def add(pid,a,b,direction,score,evidence,trigger=None,invalidation=None):
        meta=PATTERN_BY_ID[pid];
        out.append({**meta,"direction":direction,"status":"confirmed","start_index":a,"end_index":b,"start_time":str(df.open_time.iloc[a]),"end_time":str(df.open_time.iloc[b]),"confirmation_time":str(df.close_time.iloc[b]) if "close_time" in df else str(df.open_time.iloc[b]),"detected_at_index":b,"key_points":[{"name":"pattern_start","index":a,"time":str(df.open_time.iloc[a]),"price":float(c[a])},{"name":"pattern_end","index":b,"time":str(df.open_time.iloc[b]),"price":float(c[b])}],"boundary_lines":[],"trigger_price":trigger,"invalidation_price":invalidation,"confidence_score":float(np.clip(score,0,1)),"evidence":evidence,"detection_parameters":{"doji_body_ratio":config.doji_body_ratio,"small_body_ratio":config.small_body_ratio,"strong_body_ratio":config.strong_body_ratio,"trend_lookback":config.trend_lookback}})
    def body(i): return abs(c[i]-o[i])
    def rng(i): return max(h[i]-l[i],1e-15)
    def bull(i): return c[i]>o[i]
    def bear(i): return c[i]<o[i]
    def small(i): return body(i)/rng(i)<=config.small_body_ratio
    def strong(i): return body(i)/rng(i)>=config.strong_body_ratio
    def uptrend(i): return trend_at(df,i-1,config.trend_lookback)=="up"
    def downtrend(i): return trend_at(df,i-1,config.trend_lookback)=="down"
    for i in range(n):
        r=rng(i); b=body(i); uw=h[i]-max(o[i],c[i]); lw=min(o[i],c[i])-l[i]; ratio=b/r
        if ratio<=config.doji_body_ratio:
            dragonfly=lw/r>=.60 and uw/r<=.12
            gravestone=uw/r>=.60 and lw/r<=.12
            if dragonfly: add("dragonfly_doji",i,i,"bullish" if downtrend(i) else "neutral",.86,{"lower_wick_ratio":lw/r,"upper_wick_ratio":uw/r,"prior_trend":trend_at(df,i-1)})
            elif gravestone: add("gravestone_doji",i,i,"bearish" if uptrend(i) else "neutral",.86,{"upper_wick_ratio":uw/r,"lower_wick_ratio":lw/r,"prior_trend":trend_at(df,i-1)})
            else: add("doji",i,i,"neutral",1-ratio/config.doji_body_ratio,{"body_range_ratio":ratio})
        if .08<ratio<=config.small_body_ratio and uw/r>=.22 and lw/r>=.22: add("spinning_top",i,i,"neutral",min(1,(uw+lw)/r),{"body_range_ratio":ratio,"upper_wick_ratio":uw/r,"lower_wick_ratio":lw/r})
        if bull(i) and ratio>=.80 and uw/r<=.10 and lw/r<=.10: add("bullish_marubozu",i,i,"bullish",ratio,{"body_range_ratio":ratio,"wick_limit":.10})
        if bear(i) and ratio>=.80 and uw/r<=.10 and lw/r<=.10: add("bearish_marubozu",i,i,"bearish",ratio,{"body_range_ratio":ratio,"wick_limit":.10})
        if i>=1:
            tol=max(r*config.price_tolerance_pct,1e-12)
            if downtrend(i) and bear(i-1) and bull(i) and min(o[i],c[i])<=min(o[i-1],c[i-1])+tol and max(o[i],c[i])>=max(o[i-1],c[i-1])-tol: add("bullish_engulfing",i-1,i,"bullish",.86,{"body_engulfment":True,"prior_trend":"down"},max(h[i-1],h[i]),min(l[i-1],l[i]))
            if uptrend(i) and bull(i-1) and bear(i) and min(o[i],c[i])<=min(o[i-1],c[i-1])+tol and max(o[i],c[i])>=max(o[i-1],c[i-1])-tol: add("bearish_engulfing",i-1,i,"bearish",.86,{"body_engulfment":True,"prior_trend":"up"},min(l[i-1],l[i]),max(h[i-1],h[i]))
            inside=max(o[i],c[i])<=max(o[i-1],c[i-1])+tol and min(o[i],c[i])>=min(o[i-1],c[i-1])-tol
            if downtrend(i) and bear(i-1) and bull(i) and inside and body(i)<body(i-1)*.65: add("bullish_harami",i-1,i,"bullish",.75,{"inside_body":True,"body_ratio":body(i)/max(body(i-1),tol)})
            if uptrend(i) and bull(i-1) and bear(i) and inside and body(i)<body(i-1)*.65: add("bearish_harami",i-1,i,"bearish",.75,{"inside_body":True,"body_ratio":body(i)/max(body(i-1),tol)})
            mid=(o[i-1]+c[i-1])/2
            if uptrend(i) and bull(i-1) and bear(i) and c[i]<mid and c[i]>o[i-1]: add("dark_cloud_cover",i-1,i,"bearish",.78,{"penetration":(c[i-1]-c[i])/max(body(i-1),tol)})
            if downtrend(i) and bear(i-1) and bull(i) and c[i]>mid and c[i]<o[i-1]: add("piercing_line",i-1,i,"bullish",.78,{"penetration":(c[i]-c[i-1])/max(body(i-1),tol)})
            if uptrend(i) and bull(i-1) and small(i) and lw/r>=config.wick_body_multiple*max(b/r,.03) and (max(o[i],c[i])-l[i])/r>=.65 and uw/r<=.15: add("hanging_man",i,i,"bearish",.76,{"lower_wick_body_multiple":lw/max(b,1e-12),"prior_trend":"up"})
            if downtrend(i) and bear(i-1) and small(i) and lw/r>=config.wick_body_multiple*max(b/r,.03) and (max(o[i],c[i])-l[i])/r>=.65 and uw/r<=.15: add("hammer",i,i,"bullish",.76,{"lower_wick_body_multiple":lw/max(b,1e-12),"prior_trend":"down"})
            if downtrend(i) and small(i) and uw/r>=config.wick_body_multiple*max(b/r,.03) and (h[i]-min(o[i],c[i]))/r>=.65 and lw/r<=.15: add("inverted_hammer",i,i,"bullish",.72,{"upper_wick_body_multiple":uw/max(b,1e-12),"prior_trend":"down"})
            if uptrend(i) and small(i) and uw/r>=config.wick_body_multiple*max(b/r,.03) and (h[i]-min(o[i],c[i]))/r>=.65 and lw/r<=.15: add("shooting_star",i,i,"bearish",.76,{"upper_wick_body_multiple":uw/max(b,1e-12),"prior_trend":"up"})
            if uptrend(i) and abs(h[i]-h[i-1])<=tol and bear(i) and bull(i-1): add("tweezer_top",i-1,i,"bearish",.70,{"high_difference":abs(h[i]-h[i-1]),"tolerance":tol})
            if downtrend(i) and abs(l[i]-l[i-1])<=tol and bull(i) and bear(i-1): add("tweezer_bottom",i-1,i,"bullish",.70,{"low_difference":abs(l[i]-l[i-1]),"tolerance":tol})
        if i>=2:
            middle=i-1
            if downtrend(i) and bear(i-2) and strong(i-2) and small(middle) and bull(i) and strong(i) and c[i]>(o[i-2]+c[i-2])/2: add("morning_star",i-2,i,"bullish",.82,{"middle_small":True,"recovery_above_first_body_mid":True})
            if uptrend(i) and bull(i-2) and strong(i-2) and small(middle) and bear(i) and strong(i) and c[i]<(o[i-2]+c[i-2])/2: add("evening_star",i-2,i,"bearish",.82,{"middle_small":True,"recovery_below_first_body_mid":True})
            trio=range(i-2,i+1)
            if all(bull(j) and strong(j) for j in trio) and c[i-2]<c[i-1]<c[i] and o[i-1]<=c[i-2] and o[i-1]>=o[i-2] and o[i]>=c[i-1] and o[i]<=o[i-1]+rng(i)*.35: add("three_white_soldiers",i-2,i,"bullish",.82,{"three_strong_advancing_bodies":True})
            if all(bear(j) and strong(j) for j in trio) and c[i-2]>c[i-1]>c[i] and o[i-1]>=c[i-2] and o[i-1]<=o[i-2] and o[i]<=c[i-1] and o[i]>=o[i-1]-rng(i)*.35: add("three_black_crows",i-2,i,"bearish",.82,{"three_strong_declining_bodies":True})
    return out
