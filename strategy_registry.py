import json
from pathlib import Path
def load_registry(path="strategy_registry.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))
