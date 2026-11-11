import os
from models import accepted_predictions
from main2 import run_prediction

sample={"good":{"prediction":10.0,"passed":True},"bad":{"prediction":20.0,"passed":False},"missing":{"prediction":30.0},"nan":{"prediction":float('nan'),"passed":True}}
accepted=accepted_predictions(sample)
assert list(accepted)==["good"], accepted
base=os.path.dirname(__file__); out=os.path.join(base,"quality_smoke")
r=run_prediction(raw_csv=os.path.join(base,"crypto_data.csv"),output_dir=out,candles=300,analysis="technical,indicator",method="ml,dl")
assert set(r["accepted_models"]).issubset(set(r["models"]))
assert not any(k in r["accepted_models"] and r["models"][k].get("passed") is not True for k in r["accepted_models"])
print("QUALITY_GATE_OK",r["quality_gate"],"accepted",r["accepted_models"])
