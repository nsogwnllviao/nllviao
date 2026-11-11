import os, tempfile
from main2 import run_prediction
from data_pipeline import unique_path

base=os.path.dirname(__file__); out=tempfile.mkdtemp(prefix='artifact_test_')
r1=run_prediction(raw_csv=os.path.join(base,'crypto_data.csv'),output_dir=out,candles=300,analysis='technical',method='ml')
r2=run_prediction(raw_csv=os.path.join(base,'crypto_data.csv'),output_dir=out,candles=300,analysis='technical',method='ml')
assert r1['run_id'] != r2['run_id']
assert os.path.exists(r1['summary_txt']) and os.path.exists(r1['summary_json'])
assert len([x for x in os.listdir(out) if x.endswith('.csv')]) >= 6
assert len([x for x in os.listdir(out) if x.endswith('.txt')]) == 2
assert len([x for x in os.listdir(out) if x.endswith('.json')]) == 2
print('ARTIFACT_NAMING_OK',len(os.listdir(out)))
