import os
from fastapi.testclient import TestClient
from fast import app

base=os.path.dirname(__file__); client=TestClient(app)
r=client.post('/predict',json={'market':'crypto','symbol':'BTCUSDT','timeframe':'4h','candles':300,'analysis':'technical,indicator','method':'ml','futures':True,'raw_csv':os.path.join(base,'crypto_data.csv'),'output_dir':os.path.join(base,'api_leverage_smoke')})
assert r.status_code==200, r.text
x=r.json(); assert 'leverage_analysis' in x; assert x['risk']['leverage']==x['leverage_analysis']['applied_leverage']; print('FASTAPI_AUTO_LEVERAGE_OK',x['risk']['leverage'])
