from __future__ import annotations
import numpy as np
from .config import DEFAULT_CONFIG
from .geometry import atr,confirmed_swings
from .pattern_registry import PATTERN_BY_ID
from .reversal_patterns import _record

def detect_breakouts(df,cfg=DEFAULT_CONFIG):
    out=[]; n=len(df); last=n-1; close=df.close.to_numpy(float); high=df.high.to_numpy(float); low=df.low.to_numpy(float); av=float(atr(df).iloc[-1]); tol=max(av*cfg.atr_tolerance,abs(close[-1])*cfg.price_tolerance_pct); hs,ls=confirmed_swings(df,cfg.swing_left,cfg.swing_right)
    levels=[]
    if hs: levels.append(("resistance",float(np.median(high[hs[-4:]]),),max(hs[-4:])))
    if ls: levels.append(("support",float(np.median(low[ls[-4:]]),),max(ls[-4:])))
    for side,level,pivot_i in levels:
        start=max(1,pivot_i+cfg.swing_right)
        events=[]
        for i in range(start,n):
            prev=close[i-1]; now=close[i]
            up=side=="resistance" and prev<=level+tol and now>level+tol
            dn=side=="support" and prev>=level-tol and now<level-tol
            if up or dn: events.append((i,"bullish" if up else "bearish"))
        for i,direction in events[-2:]:
            # Event is classified at each close; no future outcome backfilled into its historical state.
            out.append(_record(df,"breakout",pivot_i,i,direction,"confirmed",level,level-tol if direction=="bullish" else level+tol,[("prior_level",pivot_i,level),("breakout_close",i,close[i])],[{"type":side,"start_index":pivot_i,"end_index":i,"start_price":level,"end_price":level}],{"close_beyond_level":True,"tolerance":tol,"event_index":i},.76,i,cfg))
            future_end=min(n,i+cfg.max_retest_bars+1); retrace=None; invalidated=False
            for j in range(i+1,future_end):
                near=abs(close[j]-level)<=2*tol
                held=(close[j]>level+tol if direction=="bullish" else close[j]<level-tol)
                if near and held: retrace=j; break
                if (direction=="bullish" and close[j]<level-tol) or (direction=="bearish" and close[j]>level+tol): invalidated=True; retrace=j; break
            if retrace is not None:
                if invalidated:
                    out.append(_record(df,"false_breakout",i,retrace,"bearish" if direction=="bullish" else "bullish","confirmed",level,close[i],[("broken_level",i,level),("reversal_close",retrace,close[retrace])],[],{"failure_after_breakout":True,"breakout_index":i},.83,retrace,cfg))
                    out.append(_record(df,"bull_trap" if direction=="bullish" else "bear_trap",i,retrace,"bearish" if direction=="bullish" else "bullish","confirmed",level,close[i],[("trap_break",i,close[i]),("return_below_or_above",retrace,close[retrace])],[],{"failed_breakout":True,"level":level},.80,retrace,cfg))
                else:
                    out.append(_record(df,"breakout_and_retest",i,retrace,direction,"confirmed",level,level-tol if direction=="bullish" else level+tol,[("breakout",i,close[i]),("retest",retrace,close[retrace])],[{"type":"retested_level","start_index":i,"end_index":retrace,"start_price":level,"end_price":level}],{"retest_observed":True,"level_held_on_close":True},.82,retrace,cfg))
            elif last-i>=cfg.max_retest_bars:
                out.append(_record(df,"breakout_and_retest",i,last,direction,"expired",level,None,[("breakout",i,close[i])],[],{"retest_window_expired":True},.45,None,cfg))
    # Genuine adjacent-bar price gaps only; missing timestamp intervals are not gaps.
    gap_rows=[]
    for i in range(1,n):
        if low[i]>high[i-1]*(1+cfg.gap_min_pct): gap_rows.append((i,"bullish",float(low[i]-high[i-1])))
        elif high[i]<low[i-1]*(1-cfg.gap_min_pct): gap_rows.append((i,"bearish",float(low[i-1]-high[i])))
    if gap_rows:
        i,direction,size=gap_rows[-1]; age=last-i; touched=(low[i+1:].min()<=high[i-1]) if direction=="bullish" and i<last else (high[i+1:].max()>=low[i-1] if i<last else False);
        kind="common_gap" if age<3 else "breakaway_gap" if size>av*1.2 else "runaway_measuring_gap" if not touched else "exhaustion_gap"
        out.append(_record(df,"gap_patterns",i-1,last,direction,"confirmed",float(low[i] if direction=="bullish" else high[i]),float(high[i-1] if direction=="bullish" else low[i-1]),[("previous_edge",i-1,high[i-1] if direction=="bullish" else low[i-1]),("gap_edge",i,low[i] if direction=="bullish" else high[i])],[],{"gap_size":size,"gap_type":kind,"adjacent_candles":True,"gap_touched":bool(touched)},.75,last,cfg))
        # Island reversal requires two actual opposing gaps around at least one candle.
        for j,first_direction,_ in gap_rows[:-1]:
            second=[g for g in gap_rows if g[0]>j and g[1]!=first_direction and g[0]<=j+cfg.max_retest_bars]
            if second:
                k=second[-1][0]; rev="bearish" if first_direction=="bullish" else "bullish"
                out.append(_record(df,"island_reversal",j-1,k,rev,"confirmed",float(close[k]),float(close[j]),[("gap_in",j,close[j]),("opposite_gap",k,close[k])],[],{"two_opposing_real_gaps":True,"island_bars":k-j-1},.86,k,cfg)); break
    return out
