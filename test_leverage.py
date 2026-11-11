import os
from main2 import run_prediction
from leverage import LeverageModel

base=os.path.dirname(__file__); out=os.path.join(base,'leverage_smoke')
r=run_prediction(raw_csv=os.path.join(base,'crypto_data.csv'),output_dir=out,candles=300,analysis='technical,indicator',method='ml,dl',futures=True)
assert 'leverage_analysis' in r
assert r['leverage_analysis']['recommended_leverage'] >= 1
assert r['risk']['leverage'] == r['leverage_analysis']['applied_leverage']
assert os.path.exists(os.path.join(base,'leverage_dataset.csv'))
print('LEVERAGE_INTEGRATION_OK',r['leverage_analysis']['recommended_leverage'],r['risk']['leverage'])
