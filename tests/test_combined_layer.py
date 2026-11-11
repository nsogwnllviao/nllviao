import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
from fastapi.testclient import TestClient
from fastapi_managment import app as management_app
from fastapi_combined import app as combined_app


def test_management_health_and_sources():
    client = TestClient(management_app)
    assert client.get('/health').json()['status'] == 'ok'
    assert client.get('/management/sources').status_code == 200


def test_combined_health():
    client = TestClient(combined_app)
    assert client.get('/health').json()['status'] == 'ok'
