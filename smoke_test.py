import os
from fastapi.testclient import TestClient
from main2 import run_prediction
from fast import app

base=os.path.dirname(__file__); out=os.path.join(base,'smoke_output')
r=run_prediction(raw_csv=os.path.join(base,'crypto_data.csv'),output_dir=out,candles=500,analysis='technical,indicator',method='ml',session='tokyo')
assert len(r['models'])==2
for name in ('output_technical.csv','output_fundamental.csv','output_candle_patterns.csv'): assert os.path.exists(os.path.join(out,name)),name
client=TestClient(app); response=client.post('/predict',json={'raw_csv':os.path.join(base,'crypto_data.csv'),'output_dir':out,'candles':500,'analysis':'candle','method':'dl'})
assert response.status_code==200,response.text
print('SMOKE_OK',len(r['models']),response.status_code)
