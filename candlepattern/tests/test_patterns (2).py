import unittest
import numpy as np
import pandas as pd
from candlepattern.data_validation import validate_candles
from candlepattern.candlestick_patterns import detect_candlesticks
from candlepattern.geometry import confirmed_swings
from candlepattern.pattern_registry import PATTERN_CATALOG
from candlepattern.pattern_validator import select_patterns
from candlepattern.continuation_patterns import detect_continuations

class CandlePatternUnitTests(unittest.TestCase):
    @staticmethod
    def frame(o,h,l,c):
        n=len(c); return pd.DataFrame({"open_time":pd.date_range("2026-01-01",periods=n,freq="h",tz="UTC"),"close_time":pd.date_range("2026-01-01 01:00",periods=n,freq="h",tz="UTC"),"open":o,"high":h,"low":l,"close":c,"volume":np.ones(n)})
    def test_registry_is_complete_and_ids_unique(self):
        ids=[x[0] for x in PATTERN_CATALOG]
        self.assertEqual(len(ids),59); self.assertEqual(len(set(ids)),len(ids))
    def test_invalid_ohlc_rejected(self):
        df=self.frame([10]*30,[11]*30,[9]*30,[10]*30); df.loc[4,"high"]=8
        with self.assertRaisesRegex(ValueError,"OHLC relationships"): validate_candles(df)
    def test_duplicate_timestamp_rejected_after_normalization(self):
        df=self.frame([10]*30,[11]*30,[9]*30,[10]*30); df.loc[1,"open_time"]=df.loc[0,"open_time"]
        with self.assertRaisesRegex(ValueError,"unique and chronological"): validate_candles(df)
    def test_hammer_detected_after_downtrend_with_closed_bar_time(self):
        o=[100,99,98,97,96,95,94,93,92,91,90.3,90.3]; c=[99.5,98.5,97.5,96.5,95.5,94.5,93.5,92.5,91.5,90.5,90.1,90.6]; h=[x+.3 for x in o]; l=[min(a,b)-(.2 if i<11 else 2.0) for i,(a,b) in enumerate(zip(o,c))]
        df=self.frame(o,h,l,c); found=detect_candlesticks(df)
        self.assertTrue(any(p["pattern_id"]=="hammer" and p["status"]=="confirmed" and p["confirmation_time"]==str(df.close_time.iloc[-1]) for p in found))
    def test_future_append_does_not_change_past_candle_detections(self):
        o=[10,9,8,7,6,5,4,3,2,1,1.1]; c=[9.5,8.5,7.5,6.5,5.5,4.5,3.5,2.5,1.5,.9,1.2]; h=[x+.2 for x in o]; l=[min(a,b)-(.1 if i<10 else .8) for i,(a,b) in enumerate(zip(o,c))]
        df=self.frame(o,h,l,c); base=detect_candlesticks(df); extra=self.frame([1.2,1.3],[1.4,1.5],[1.1,1.2],[1.35,1.25]); extended=pd.concat([df,extra],ignore_index=True); later=detect_candlesticks(extended)
        signature=lambda rows:{(p["pattern_id"],p["end_index"]) for p in rows if p["end_index"]<len(df)}
        self.assertEqual(signature(base),signature(later))
    def test_swings_only_return_pivots_with_right_confirmation_bars(self):
        df=self.frame([1]*8,[2,3,5,4,3,2,3,2],[0,1,2,1,0,-1,1,0],[1]*8)
        hs,_=confirmed_swings(df,2,2); self.assertNotIn(6,hs); self.assertIn(2,hs)
    def test_overlapping_candle_signals_keep_only_the_more_specific_pattern(self):
        base={"pattern_category":"candlestick","status":"confirmed","start_index":5,"end_index":6,"confidence_score":.86}
        rows=[{**base,"pattern_id":"doji"},{**base,"pattern_id":"bullish_engulfing"}]
        selected=select_patterns(rows)
        self.assertEqual([p["pattern_id"] for p in selected],["bullish_engulfing"])
    def test_low_quality_bump_candidate_is_not_reported(self):
        row={"pattern_id":"bump_and_run_reversal","pattern_category":"reversal","status":"confirmed","start_index":0,"end_index":50,"direction":"bearish","confidence_score":.72,"evidence":{}}
        self.assertEqual(select_patterns([row]),[])
    def test_forming_structures_inside_action_window_are_kept(self):
        # Forming patterns that have not yet expired remain usable for prediction.
        row={"pattern_id":"bull_flag","pattern_category":"continuation","status":"forming","start_index":10,"end_index":29,"direction":"bullish","confidence_score":.9,"evidence":{"pole_atr":2,"correction_to_pole":.4}}
        selected=select_patterns([row])
        self.assertEqual(len(selected),1)
        self.assertEqual(selected[0]["status"],"forming")
    def test_complete_cup_handle_requires_closed_breakout(self):
        n_cup=42
        x=np.linspace(-1,1,n_cup)
        cup=100-10*(1-x*x)
        handle=np.array([99.0,98.5,98.0,98.6,99.1])
        z=np.r_[cup,handle,103.5]
        o=np.r_[z[0],z[:-1]]
        h=np.maximum(o,z)+.25
        l=np.minimum(o,z)-.25
        l[-6:-1]=np.minimum(l[-6:-1],handle-.5)
        df=self.frame(o,h,l,z)
        found=select_patterns(detect_continuations(df))
        cup_pattern=next(p for p in found if p["pattern_id"]=="cup_and_handle")
        self.assertTrue(cup_pattern["evidence"]["all_components_complete"])
        self.assertTrue(cup_pattern["evidence"]["breakout_close_confirmed"])
        self.assertEqual(cup_pattern["end_index"],len(df)-1)
        self.assertLessEqual(cup_pattern["evidence"]["handle_depth_ratio"],.50)
    def test_cup_without_handle_or_breakout_is_not_detected(self):
        x=np.linspace(-1,1,55); bowl=100*np.exp(-.10*(1-x*x)); z=np.r_[bowl,np.linspace(bowl[-1],98.5,5)]
        df=self.frame(z,z+.25,z-.25,z)
        selected=select_patterns(detect_continuations(df))
        self.assertFalse(any(p["pattern_id"] in {"cup_and_handle","inverse_cup_and_handle"} for p in selected))

if __name__=="__main__": unittest.main()
