from __future__ import annotations
import numpy as np
from .config import DEFAULT_CONFIG
from .geometry import atr, confirmed_swings, trend_at, line_fit, line_value
from .pattern_registry import PATTERN_BY_ID


def _record(df,pid,a,b,direction,status,trigger,invalid,points,lines,evidence,score=.65,confirm=None,cfg=DEFAULT_CONFIG):
    a=max(0,int(a)); b=min(len(df)-1,int(b)); cp=[]
    for name,i,price in points:
        i=int(i); cp.append({"name":name,"index":i,"time":str(df.open_time.iloc[i]),"confirmed_at_time":str(df.open_time.iloc[min(i+cfg.swing_right,len(df)-1)]),"price":float(price)})
    return {**PATTERN_BY_ID[pid],"direction":direction,"status":status,"start_index":a,"end_index":b,"start_time":str(df.open_time.iloc[a]),"end_time":str(df.open_time.iloc[b]),"confirmation_time":str(df.close_time.iloc[confirm]) if confirm is not None and "close_time" in df else (str(df.open_time.iloc[confirm]) if confirm is not None else None),"detected_at_index":len(df)-1,"key_points":cp,"boundary_lines":lines,"trigger_price":float(trigger) if trigger is not None else None,"invalidation_price":float(invalid) if invalid is not None else None,"confidence_score":float(np.clip(score,0,1)),"evidence":evidence,"detection_parameters":{"swing_left":cfg.swing_left,"swing_right":cfg.swing_right,"price_tolerance_pct":cfg.price_tolerance_pct,"atr_tolerance":cfg.atr_tolerance}}

def detect_reversals(df,cfg=DEFAULT_CONFIG):
    hi,lo=confirmed_swings(df,cfg.swing_left,cfg.swing_right); out=[]; last=len(df)-1; close=float(df.close.iloc[-1]); av=float(atr(df).iloc[-1]); tol=max(av*cfg.atr_tolerance,abs(close)*cfg.price_tolerance_pct)
    # Latest confirmed triples of alternating highs/lows.
    # Pattern end = right shoulder / last top (or the breakout candle when confirmed).
    for k in (2,3):
        if len(hi)>=k and len(lo)>=k-1:
            hs=hi[-k:]; between=[min((x for x in lo if hs[j]<x<hs[j+1]),key=lambda x:abs(x-(hs[j]+hs[j+1])/2),default=None) for j in range(k-1)]
            if all(x is not None for x in between):
                prices=df.high.iloc[hs].to_numpy(float); trough=df.low.iloc[between].to_numpy(float); span=hs[-1]-hs[0]
                if span<=cfg.max_pattern_bars and trend_at(df,hs[0])=="up" and np.ptp(prices)<=2*tol:
                    trigger=float(np.mean(trough))
                    # Find the first close that breaks the neckline after the right top
                    confirm_idx = None
                    for bi in range(hs[-1], min(last + 1, hs[-1] + 6)):
                        if float(df.close.iloc[bi]) < trigger - tol:
                            confirm_idx = bi
                            break
                    broken = confirm_idx is not None
                    pattern_end = confirm_idx if broken else hs[-1]
                    pid="double_top" if k==2 else "triple_top"
                    out.append(_record(df,pid,hs[0],pattern_end,"bearish","confirmed" if broken else "forming",trigger,float(np.max(prices))+tol,[("top",i,df.high.iloc[i]) for i in hs]+[("neckline",i,df.low.iloc[i]) for i in between],[],{"top_spread":float(np.ptp(prices)),"tolerance":tol,"neckline":trigger,"breakout_close":float(df.close.iloc[confirm_idx]) if broken else None},.82 if broken else .68,confirm_idx,cfg))
                # H&S: middle head higher and shoulders within tolerance.
                if k==3 and trend_at(df,hs[0])=="up" and prices[1]>max(prices[0],prices[2])+tol*.5 and abs(prices[0]-prices[2])<=2*tol:
                    neck=float(np.mean(trough))
                    confirm_idx = None
                    for bi in range(hs[-1], min(last + 1, hs[-1] + 6)):
                        if float(df.close.iloc[bi]) < neck - tol:
                            confirm_idx = bi
                            break
                    broken = confirm_idx is not None
                    pattern_end = confirm_idx if broken else hs[-1]
                    out.append(_record(df,"head_and_shoulders_top",hs[0],pattern_end,"bearish","confirmed" if broken else "forming",neck,float(prices[1])+tol,[("left_shoulder",hs[0],prices[0]),("head",hs[1],prices[1]),("right_shoulder",hs[2],prices[2]),("neck_left",between[0],trough[0]),("neck_right",between[1],trough[1])],[{"type":"neckline","start_index":between[0],"end_index":between[1],"start_price":trough[0],"end_price":trough[1]}],{"shoulder_difference":float(abs(prices[0]-prices[2])),"head_clearance":float(prices[1]-max(prices[0],prices[2])),"neckline":neck},.85 if broken else .72,confirm_idx,cfg))
    for k in (2,3):
        if len(lo)>=k and len(hi)>=k-1:
            ls=lo[-k:]; between=[max((x for x in hi if ls[j]<x<ls[j+1]),key=lambda x:abs(x-(ls[j]+ls[j+1])/2),default=None) for j in range(k-1)]
            if all(x is not None for x in between):
                prices=df.low.iloc[ls].to_numpy(float); peaks=df.high.iloc[between].to_numpy(float); span=ls[-1]-ls[0]
                if span<=cfg.max_pattern_bars and trend_at(df,ls[0])=="down" and np.ptp(prices)<=2*tol:
                    trigger=float(np.mean(peaks))
                    confirm_idx = None
                    for bi in range(ls[-1], min(last + 1, ls[-1] + 6)):
                        if float(df.close.iloc[bi]) > trigger + tol:
                            confirm_idx = bi
                            break
                    broken = confirm_idx is not None
                    pattern_end = confirm_idx if broken else ls[-1]
                    pid="double_bottom" if k==2 else "triple_bottom"
                    out.append(_record(df,pid,ls[0],pattern_end,"bullish","confirmed" if broken else "forming",trigger,float(np.min(prices))-tol,[("bottom",i,df.low.iloc[i]) for i in ls]+[("neckline",i,df.high.iloc[i]) for i in between],[],{"bottom_spread":float(np.ptp(prices)),"tolerance":tol,"neckline":trigger},.82 if broken else .68,confirm_idx,cfg))
                if k==3 and trend_at(df,ls[0])=="down" and prices[1]<min(prices[0],prices[2])-tol*.5 and abs(prices[0]-prices[2])<=2*tol:
                    neck=float(np.mean(peaks))
                    confirm_idx = None
                    for bi in range(ls[-1], min(last + 1, ls[-1] + 6)):
                        if float(df.close.iloc[bi]) > neck + tol:
                            confirm_idx = bi
                            break
                    broken = confirm_idx is not None
                    pattern_end = confirm_idx if broken else ls[-1]
                    out.append(_record(df,"inverse_head_and_shoulders",ls[0],pattern_end,"bullish","confirmed" if broken else "forming",neck,float(prices[1])-tol,[("left_shoulder",ls[0],prices[0]),("head",ls[1],prices[1]),("right_shoulder",ls[2],prices[2]),("neck_left",between[0],peaks[0]),("neck_right",between[1],peaks[1])],[{"type":"neckline","start_index":between[0],"end_index":between[1],"start_price":peaks[0],"end_price":peaks[1]}],{"shoulder_difference":float(abs(prices[0]-prices[2])),"head_clearance":float(min(prices[0],prices[2])-prices[1]),"neckline":neck},.85 if broken else .72,confirm_idx,cfg))
    # Smooth rounded basins/crests and V turns are distinguished by curvature/slope changes.
    w=min(50,len(df)); y=np.log(df.close.tail(w).to_numpy(float)); x=np.linspace(-1,1,w); q=np.polyfit(x,y,2); center=float(np.polyval(q,0)); edge=float((y[0]+y[-1])/2); residual=y-np.polyval(q,x); fit=1-float(np.std(residual))/max(float(np.std(y)),1e-12)
    if q[0]>0 and edge-center>0.012 and fit>.45:
        above=df.close.iloc[-1]>float(np.quantile(df.close.tail(w).to_numpy(),.65)); out.append(_record(df,"rounding_bottom",len(df)-w,last,"bullish","confirmed" if above else "forming",float(df.close.tail(w).quantile(.65)),float(df.close.tail(w).min())-tol,[("rounding_low",len(df)-w+int(np.argmin(y)),df.close.iloc[-w+int(np.argmin(y))])],[],{"quadratic_curvature":float(q[0]),"fit_quality":fit},fit,last if above else None,cfg))
    if q[0]<0 and center-edge>.012 and fit>.45:
        broken=close<float(df.close.tail(w).quantile(.35)); out.append(_record(df,"rounding_top",len(df)-w,last,"bearish","confirmed" if broken else "forming",float(df.close.tail(w).quantile(.35)),float(df.close.tail(w).max())+tol,[("rounding_high",len(df)-w+int(np.argmax(y)),df.close.iloc[-w+int(np.argmax(y))])],[],{"quadratic_curvature":float(q[0]),"fit_quality":fit},fit,last if broken else None,cfg))
    if len(hi)>=3 and len(lo)>=3:
        ih=hi[-4:]; il=lo[-4:]; fh=line_fit(ih,df.high.iloc[ih]); fl=line_fit(il,df.low.iloc[il])
        if fh and fl:
            width0=line_value(fh,min(ih[0],il[0]))-line_value(fl,min(ih[0],il[0])); width1=line_value(fh,last)-line_value(fl,last)
            if width0>0 and width1>width0*1.25 and fh["slope"]>0 and fl["slope"]<0:
                out.append(_record(df,"broadening_formation",min(ih[0],il[0]),last,"neutral","forming",None,None,[("swing_high",ih[-1],df.high.iloc[ih[-1]]),("swing_low",il[-1],df.low.iloc[il[-1]])],[{"type":"upper","start_index":ih[0],"end_index":ih[-1],"start_price":fh["y1"],"end_price":fh["y2"]},{"type":"lower","start_index":il[0],"end_index":il[-1],"start_price":fl["y1"],"end_price":fl["y2"]}],{"width_start":width0,"width_end":width1,"upper_slope":fh["slope"],"lower_slope":fl["slope"]},.68,None,cfg))
                if trend_at(df,ih[0])=="up": out.append(_record(df,"broadening_top",min(ih[0],il[0]),last,"bearish","forming",None,None,[("high",ih[-1],df.high.iloc[ih[-1]])],[],{"uptrend_before_pattern":True,"expanding_range":True},.60,None,cfg))
    # Fast reversal from local extreme; confirmed on a closed rebound/decline.
    if len(df)>=12:
        z=df.close.to_numpy(float); tail=z[-8:]; i0=len(df)-8+int(np.argmin(tail)); vbottom=(z[-1]-z[i0])>2*av and (z[-8]-z[i0])>2*av and i0>=len(df)-7
        if vbottom: out.append(_record(df,"v_bottom",i0,last,"bullish","confirmed",float(z[i0]+av*.5),float(z[i0]-av),[("pivot_low",i0,z[i0]),("rebound",last,z[-1])],[],{"decline_atr":float((z[-8]-z[i0])/av),"rebound_atr":float((z[-1]-z[i0])/av)},.70,last,cfg))
        itop=len(df)-8+int(np.argmax(tail)); vtop=(z[itop]-z[-1])>2*av and (z[itop]-z[-8])>2*av and itop>=len(df)-7
        if vtop: out.append(_record(df,"v_top",itop,last,"bearish","confirmed",float(z[itop]-av*.5),float(z[itop]+av),[("pivot_high",itop,z[itop]),("decline",last,z[-1])],[],{"rise_atr":float((z[itop]-z[-8])/av),"decline_atr":float((z[itop]-z[-1])/av)},.70,last,cfg))
    # Bump-and-run: mild lead-in, steep acceleration, then a closed-bar break
    # through the projected lead-in trendline (the bearish mirror is symmetric).
    if len(df)>=36:
        z=df.close.to_numpy(float); split=len(df)//3; xx=np.arange(split); lead_slope,lead_intercept=np.polyfit(xx,z[:split],1); mid=z[split:2*split]; base=np.polyval([lead_slope,lead_intercept],np.arange(split,2*split)); bump=max(float(np.max(np.abs(mid-base))),0.0); end_line=float(lead_slope*(len(df)-1)+lead_intercept); slope_end=float(np.polyfit(np.arange(len(df)-split,len(df)),z[-split:],1)[0]);
        if lead_slope>0 and bump>2*av and slope_end<lead_slope*.25 and close<end_line-tol:
            out.append(_record(df,"bump_and_run_reversal",0,last,"bearish","confirmed",end_line,float(np.max(z)),[("lead_start",0,z[0]),("bump_extreme",split+int(np.argmax(mid-base)),float(np.max(mid-base)+np.polyval([lead_slope,lead_intercept],split+int(np.argmax(mid-base))))),("breakdown",last,close)],[{"type":"lead_in_trendline","start_index":0,"end_index":split-1,"start_price":float(lead_intercept),"end_price":float(np.polyval([lead_slope,lead_intercept],split-1))}],{"lead_slope":float(lead_slope),"bump_excursion_atr":bump/av,"break_below_lead_line":True},.72,last,cfg))
        elif lead_slope<0 and bump>2*av and slope_end>lead_slope*.25 and close>end_line+tol:
            out.append(_record(df,"bump_and_run_reversal",0,last,"bullish","confirmed",end_line,float(np.min(z)),[("lead_start",0,z[0]),("bump_extreme",split+int(np.argmin(mid-base)),float(np.min(mid-base)+np.polyval([lead_slope,lead_intercept],split+int(np.argmin(mid-base))))),("breakout",last,close)],[{"type":"lead_in_trendline","start_index":0,"end_index":split-1,"start_price":float(lead_intercept),"end_price":float(np.polyval([lead_slope,lead_intercept],split-1))}],{"lead_slope":float(lead_slope),"bump_excursion_atr":bump/av,"break_above_lead_line":True},.72,last,cfg))
    return out
