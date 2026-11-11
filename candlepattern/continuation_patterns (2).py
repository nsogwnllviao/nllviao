from __future__ import annotations
import numpy as np
from .config import DEFAULT_CONFIG
from .geometry import atr,confirmed_swings,line_fit,line_value,trend_at
from .pattern_registry import PATTERN_BY_ID
from .reversal_patterns import _record

def detect_continuations(df,cfg=DEFAULT_CONFIG):
    hi,lo=confirmed_swings(df,cfg.swing_left,cfg.swing_right); out=[]; n=len(df); last=n-1; close=float(df.close.iloc[-1]); av=float(atr(df).iloc[-1]); tol=max(av*cfg.atr_tolerance,close*cfg.price_tolerance_pct)
    # Paired swing-boundary lines identify triangles, wedges, broadening structures, and channels.
    hs=hi[-4:]; ls=lo[-4:]
    if len(hs)>=2 and len(ls)>=2:
        uh=line_fit(hs,df.high.iloc[hs]); lh=line_fit(ls,df.low.iloc[ls]); start=min(hs[0],ls[0]); w0=line_value(uh,start)-line_value(lh,start); w1=line_value(uh,last)-line_value(lh,last)
        if w0>0 and w1>0:
            converging=w1<w0*.82; diverging=w1>w0*1.18; parallel=abs(uh["slope"]-lh["slope"])<max(av*.06,abs(close)*.001)
            uflat=abs(uh["slope"])<av*.04; lflat=abs(lh["slope"])<av*.04
            lines=[{"type":"upper","start_index":hs[0],"end_index":last,"start_price":line_value(uh,hs[0]),"end_price":line_value(uh,last)},{"type":"lower","start_index":ls[0],"end_index":last,"start_price":line_value(lh,ls[0]),"end_price":line_value(lh,last)}]
            points=[("swing_high",i,df.high.iloc[i]) for i in hs]+[("swing_low",i,df.low.iloc[i]) for i in ls]
            common={"upper_slope":uh["slope"],"lower_slope":lh["slope"],"width_start":w0,"width_end":w1,"upper_fit_rmse":uh["rmse"],"lower_fit_rmse":lh["rmse"]}
            top=line_value(uh,last); bottom=line_value(lh,last); bull=close>top+tol; bear=close<bottom-tol
            pid=None; direction="neutral"
            if converging and uh["slope"]<0<lh["slope"]: pid="symmetrical_triangle"
            elif converging and uflat and lh["slope"]>0: pid="ascending_triangle"; direction="bullish"
            elif converging and lflat and uh["slope"]<0: pid="descending_triangle"; direction="bearish"
            elif converging and uh["slope"]>0 and lh["slope"]>0 and lh["slope"]>uh["slope"]: pid="rising_wedge"; direction="bearish"
            elif converging and uh["slope"]<0 and lh["slope"]<0 and uh["slope"]>lh["slope"]: pid="falling_wedge"; direction="bullish"
            elif diverging: pid="broadening_wedge"
            elif parallel and uh["slope"]>av*.04: pid="ascending_channel"; direction="bullish"
            elif parallel and uh["slope"]< -av*.04: pid="descending_channel"; direction="bearish"
            elif parallel: pid="horizontal_channel"; direction="neutral"
            elif uflat and lflat: pid="rectangle"; direction="neutral"
            if pid:
                status="confirmed" if ((direction=="bullish" and bull) or (direction=="bearish" and bear)) else "forming"
                if pid in {"symmetrical_triangle","rectangle","broadening_wedge"}: direction="bullish" if bull else "bearish" if bear else "neutral"; status="confirmed" if bull or bear else "forming"
                trigger=top if direction=="bullish" else bottom if direction=="bearish" else None
                confirm=last if status=="confirmed" else None
                out.append(_record(df,pid,start,last,direction,status,trigger,bottom if direction=="bullish" else top,points,lines,{**common,"breakout_close":close if confirm is not None else None,"tolerance":tol},.78 if confirm is not None else .62,confirm,cfg))
    # Counter-trend impulse/correction with boundaries fitted to correction highs/lows.
    # Pattern span = pole start → end of flag/pennant body (or breakout candle if confirmed).
    if n>=24:
        z=df.close.to_numpy(float); best=None
        for width in (24,30,40,50,60):
            if width>n: continue
            a=n-width; split=a+int(width*.65); pole=z[split]-z[a]; corr=z[split:]; xx=np.arange(len(corr)); slope=np.polyfit(xx,corr,1)[0]; prange=max(df.high.iloc[a:split])-min(df.low.iloc[a:split]); crange=max(df.high.iloc[split:])-min(df.low.iloc[split:]); direction="bullish" if pole>0 else "bearish"
            if abs(pole)<1.5*av or crange>.8*abs(pole): continue
            countertrend_limit=abs(pole)*.03/len(corr)
            if (direction=="bullish" and slope>countertrend_limit) or (direction=="bearish" and slope< -countertrend_limit): continue
            best=(a,split,direction,pole,slope,crange,prange,width); break
        if best:
            a,split,direction,pole,slope,crange,prange,width=best
            # End of the correction body (flag/pennant) — not forced to last candle
            corr_end = last
            # Prefer the last swing inside the correction as the structural end
            corr_swings = [i for i in (hi + lo) if split <= i <= last]
            if corr_swings:
                corr_end = max(corr_swings)
            corr_idx=np.arange(split,corr_end+1)
            corr_high=df.high.iloc[split:corr_end+1].to_numpy(float)
            corr_low=df.low.iloc[split:corr_end+1].to_numpy(float)
            us,ui=np.polyfit(corr_idx,corr_high,1); ls,li=np.polyfit(corr_idx,corr_low,1)
            upper_start=float(us*split+ui); upper_end=float(us*corr_end+ui); lower_start=float(ls*split+li); lower_end=float(ls*corr_end+li)
            width_start=max(upper_start-lower_start,1e-12); width_end=max(upper_end-lower_end,1e-12)
            fh=[i for i in hi if split<=i<=corr_end][-3:]; fl=[i for i in lo if split<=i<=corr_end][-3:]
            pivot_convergent=(len(fh)>=2 and len(fl)>=2 and line_fit(fh,df.high.iloc[fh])["slope"]<0<line_fit(fl,df.low.iloc[fl])["slope"])
            pennant_geometry=pivot_convergent and width_end<width_start*.80
            pid=("bullish_pennant" if direction=="bullish" else "bearish_pennant") if pennant_geometry else ("bull_flag" if direction=="bullish" else "bear_flag")
            upper=upper_end; lower=lower_end
            # Breakout confirmation only on the candle that actually closes beyond the rail
            broken = False
            pattern_end = corr_end
            confirm_idx = None
            for bi in range(corr_end, min(last + 1, corr_end + 4)):
                cbi = float(df.close.iloc[bi])
                if (direction == "bullish" and cbi > upper + tol) or (direction == "bearish" and cbi < lower - tol):
                    broken = True
                    pattern_end = bi
                    confirm_idx = bi
                    break
            points=[("pole_start",a,z[a]),("pole_end",split,z[split]),("flag_high",int(df.high.iloc[split:corr_end+1].idxmax()),float(df.high.iloc[split:corr_end+1].max())),("flag_low",int(df.low.iloc[split:corr_end+1].idxmin()),float(df.low.iloc[split:corr_end+1].min()))]
            lines=[{"type":"upper","start_index":split,"end_index":corr_end,"start_price":upper_start,"end_price":upper_end},{"type":"lower","start_index":split,"end_index":corr_end,"start_price":lower_start,"end_price":lower_end}]
            evidence={"pole_atr":abs(pole)/av,"correction_to_pole":crange/max(abs(pole),1e-12),"correction_slope":float(slope),"upper_slope":float(us),"lower_slope":float(ls),"width_start":width_start,"width_end":width_end,"convergent_correction":bool(pennant_geometry),"breakout_close":float(df.close.iloc[confirm_idx]) if confirm_idx is not None else None}
            out.append(_record(df,pid,a,pattern_end,direction,"confirmed" if broken else "forming",upper if direction=="bullish" else lower,lower if direction=="bullish" else upper,points,lines,evidence,.8 if broken else .72 if pennant_geometry else .65,confirm_idx,cfg))
    # Cup/handle is reportable only after the cup, handle, and breakout candle
    # are all complete. A bowl by itself is never classified as a cup-and-handle.
    # Span = left lip → breakout candle (exact candle count of the formation).
    if n >= 40:
        z = df.close.to_numpy(float)
        # Search recent windows so the completed cup stays inside the action window
        for w in (min(80, n), min(60, n), min(50, n)):
            start = n - w
            found = False
            for handle_len in range(3, min(12, n - 30) + 1):
                # Prefer a breakout that is still recent (last few closed candles)
                for offset in range(0, 4):
                    breakout_idx = n - 1 - offset
                    if breakout_idx < 30:
                        continue
                    handle_start = breakout_idx - handle_len
                    cup_start, cup_end = start, handle_start - 1
                    if cup_end - cup_start < 24:
                        continue
                    cup = df.iloc[cup_start:cup_end + 1]
                    handle = df.iloc[handle_start:breakout_idx]
                    if len(handle) < 3:
                        continue
                    cup_close = cup.close.to_numpy(float)
                    xcup = np.linspace(-1.0, 1.0, len(cup_close))
                    try:
                        q = np.polyfit(xcup, np.log(np.clip(cup_close, 1e-12, None)), 2)
                    except Exception:
                        continue
                    fit = 1.0 - np.std(np.log(np.clip(cup_close, 1e-12, None)) - np.polyval(q, xcup)) / max(np.std(np.log(np.clip(cup_close, 1e-12, None))), 1e-12)
                    left_lip = float(cup.close.iloc[0])
                    right_lip = float(cup.close.iloc[-1])
                    lip_level = (left_lip + right_lip) / 2.0
                    lip_asymmetry = abs(right_lip - left_lip) / max(abs(lip_level - float(cup.low.min())), 1e-12)
                    bottom_pos = int(np.argmin(cup.low.to_numpy(float))) / max(len(cup) - 1, 1)
                    cup_depth = lip_level - float(cup.low.min())
                    if q[0] <= 0 or cup_depth <= tol * 3 or fit < .60 or lip_asymmetry > .20 or not .30 <= bottom_pos <= .70:
                        continue
                    handle_low = float(handle.low.min())
                    handle_high = float(handle.high.max())
                    handle_depth = max(0.0, right_lip - handle_low)
                    handle_ratio = handle_depth / max(cup_depth, 1e-12)
                    breakout_close = float(df.close.iloc[breakout_idx])
                    # Trigger = the resistance (rim) established at the start of the formation
                    trigger = max(left_lip, right_lip)
                    if not (.03 <= handle_ratio <= .50 and handle_low > float(cup.low.min()) + cup_depth * .45):
                        continue
                    if handle_high < right_lip - tol or breakout_close <= trigger + tol:
                        continue
                    out.append(_record(df, "cup_and_handle", cup_start, breakout_idx, "bullish", "confirmed", trigger,
                                       float(cup.low.min()) - tol,
                                       [("left_lip", cup_start, left_lip),
                                        ("cup_bottom", cup_start + int(np.argmin(cup.low.to_numpy(float))), float(cup.low.min())),
                                        ("right_lip", cup_end, right_lip),
                                        ("handle_low", handle_start + int(np.argmin(handle.low.to_numpy(float))), handle_low),
                                        ("breakout_close", breakout_idx, breakout_close)], [],
                                       {"quadratic_curvature": float(q[0]), "fit_quality": float(fit),
                                        "handle_depth_ratio": float(handle_ratio), "handle_candles": len(handle),
                                        "all_components_complete": True, "breakout_close_confirmed": True,
                                        "bottom_position_ratio": float(bottom_pos),
                                        "formation_candles": breakout_idx - cup_start + 1}, min(1.0, fit), breakout_idx, cfg))
                    found = True
                    break
                if found:
                    break
            if found:
                break

        # Inverse cup-and-handle mirrors the same complete-formation requirements.
        for handle_len in range(3, min(12, n - 30) + 1):
            breakout_idx = n - 1
            handle_start = breakout_idx - handle_len
            cup_start, cup_end = start, handle_start - 1
            if cup_end - cup_start < 24:
                continue
            cup = df.iloc[cup_start:cup_end + 1]
            handle = df.iloc[handle_start:breakout_idx]
            cup_close = cup.close.to_numpy(float)
            xcup = np.linspace(-1.0, 1.0, len(cup_close))
            q = np.polyfit(xcup, np.log(cup_close), 2)
            fit = 1.0 - np.std(np.log(cup_close) - np.polyval(q, xcup)) / max(np.std(np.log(cup_close)), 1e-12)
            left_lip = float(cup.close.iloc[0])
            right_lip = float(cup.close.iloc[-1])
            lip_level = (left_lip + right_lip) / 2.0
            cup_top = float(cup.high.max())
            cup_depth = cup_top - lip_level
            lip_asymmetry = abs(right_lip - left_lip) / max(abs(cup_depth), 1e-12)
            top_pos = int(np.argmax(cup.high.to_numpy(float))) / max(len(cup) - 1, 1)
            handle_high = float(handle.high.max())
            handle_depth = max(0.0, handle_high - right_lip)
            handle_ratio = handle_depth / max(cup_depth, 1e-12)
            breakout_close = float(df.close.iloc[breakout_idx])
            trigger = min(left_lip, right_lip)
            if q[0] >= 0 or cup_depth <= tol * 3 or fit < .60 or lip_asymmetry > .20 or not .30 <= top_pos <= .70:
                continue
            if not (.03 <= handle_ratio <= .50 and handle_high < cup_top - cup_depth * .45):
                continue
            if float(handle.low.min()) > right_lip + tol or breakout_close >= trigger - tol:
                continue
            out.append(_record(df, "inverse_cup_and_handle", cup_start, breakout_idx, "bearish", "confirmed", trigger,
                               cup_top + tol,
                               [("left_lip", cup_start, left_lip),
                                ("cup_top", cup_start + int(np.argmax(cup.high.to_numpy(float))), cup_top),
                                ("right_lip", cup_end, right_lip),
                                ("handle_high", handle_start + int(np.argmax(handle.high.to_numpy(float))), handle_high),
                                ("breakout_close", breakout_idx, breakout_close)], [],
                               {"quadratic_curvature": float(q[0]), "fit_quality": float(fit),
                                "handle_depth_ratio": float(handle_ratio), "handle_candles": len(handle),
                                "all_components_complete": True, "breakout_close_confirmed": True,
                                "top_position_ratio": float(top_pos)}, min(1.0, fit), breakout_idx, cfg))
            break
    # Two measured legs separated by a retracement.
    if len(hi)>=3 and len(lo)>=3:
        i0,i1,i2=lo[-3],hi[-2],lo[-1]; leg1=float(df.high.iloc[i1]-df.low.iloc[i0]); leg2=float(df.close.iloc[-1]-df.low.iloc[i2]);
        if i0<i1<i2 and leg1>2*av and abs(leg2)>av and np.sign(leg2)==np.sign(float(df.close.iloc[i1]-df.close.iloc[i0])):
            out.append(_record(df,"measured_move",i0,last,"bullish" if leg2>0 else "bearish","forming",None,None,[("first_leg_start",i0,df.low.iloc[i0]),("first_leg_end",i1,df.high.iloc[i1]),("second_leg_start",i2,df.low.iloc[i2]),("current",last,close)],[],{"first_leg_size":leg1,"second_leg_size":abs(leg2),"size_ratio":abs(leg2)/leg1,"target_is_geometric_estimate_only":True},min(1,abs(leg2)/leg1),None,cfg))
    return out
