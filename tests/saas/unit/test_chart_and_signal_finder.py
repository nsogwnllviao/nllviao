"""Unit tests for the worker chart PNG renderer and Signal Finder pass."""

from __future__ import annotations

import base64
import json
import struct
import time
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pandas as pd
import pytest

from signalo.paths import SAMPLE_CRYPTO_CSV
from signalo.saas import worker as worker_module
from signalo.saas.chart_image import PNG_MAGIC, _horizontal_lines, render_chart_image
from signalo.saas.contracts import (
    ChartImage,
    ChartOverlay,
    ChartPriceLine,
    ForecastMeta,
    ForecastResult,
    ForecastSeries,
    IndicatorsLatest,
    Levels,
    Models,
    PriceInfo,
    QualityGate,
    Risk,
    SeriesIndicators,
    Signal,
    StrategyEntryOrder,
    StrategyInfo,
    parse_result,
    to_payload,
)
from signalo.saas.settings import Settings
from signalo.saas.streams import StreamMessage
from signalo.saas.worker import Worker

FIXTURES = Path(__file__).resolve().parents[3] / "contracts" / "v1" / "fixtures"
JOB_PAYLOAD = (FIXTURES / "job-message.valid.json").read_text(encoding="utf-8")


class FakeStreams:
    def __init__(self) -> None:
        self.added: list[tuple[str, str]] = []
        self.dlq: list[str] = []
        self.ack_calls: list[tuple[str, str, str]] = []
        self.pending = 1
        self.last_delivered_id: str | None = "1-0"
        self.closed = False

    def add(self, stream: str, payload: str) -> str:
        self.added.append((stream, payload))
        return f"{len(self.added)}-0"

    def add_dlq(self, payload: str, *, maxlen: int | None = None) -> str:
        self.dlq.append(payload)
        return f"{len(self.dlq)}-0"

    def ack(self, stream: str, group: str, message_id: str) -> int:
        self.ack_calls.append((stream, group, message_id))
        return 1

    def pending_count(self, stream: str, group: str) -> int | None:
        return self.pending

    def group_last_delivered_id(self, stream: str, group: str) -> str | None:
        return self.last_delivered_id

    def trim_before(self, stream: str, min_id: str) -> int:
        return 1

    def stream_length(self, stream: str) -> int:
        return 0

    def heartbeat(self, key: str, ttl_seconds: int) -> None:
        pass

    def ensure_group(self, stream: str, group: str) -> None:
        pass

    def claim(self, *args: Any, **kwargs: Any) -> list[StreamMessage]:
        return []

    def read_group(self, *args: Any, **kwargs: Any) -> list[StreamMessage]:
        return []

    def close(self) -> None:
        self.closed = True


def _settings(**overrides: Any) -> Settings:
    values: dict[str, Any] = {
        "redis_url": "redis://localhost:6379/0",
        "data_mode": "fixture",
        "fixture_csv": SAMPLE_CRYPTO_CSV,
        "news_mode": "off",
        "heartbeat_interval_seconds": 10,
    }
    values.update(overrides)
    return Settings(**values)


def _message(payload: str, message_id: str = "1-0") -> StreamMessage:
    return StreamMessage(id=message_id, payload=payload, fields={"payload": payload})


def _result(
    *,
    symbol: str = "BTCUSDT",
    actionability: str | None = None,
    direction: str = "NO TRADE",
    entry: float = 100.0,
    stop: float = 95.0,
    candles: int = 3,
) -> ForecastResult:
    candle_rows = [
        {
            "time": 1730000000 + index * 3600,
            "open": 100.0 + index,
            "high": 102.0 + index,
            "low": 99.0 + index,
            "close": 101.0 + index,
            "volume": 10.0,
        }
        for index in range(candles)
    ]
    strategy = None
    if actionability is not None:
        strategy = StrategyInfo(
            id="technicalview_no_ai",
            name="Technical View (No AI)",
            family="technicalview",
            status="READY",
            actionability=actionability,
            direction=direction,
            setupState="VALIDATED",
            entryOrders=[StrategyEntryOrder(price=entry)],
        )
    return ForecastResult(
        schemaVersion="forecast.v1",
        meta=ForecastMeta(
            engineVersion="2.0.0",
            createdAt="2026-11-12T12:00:00Z",
            market="crypto",
            symbol=symbol,
            timeframe="4h",
            session="utc",
            analysis=["technical"],
            methods=["ml"],
            dataSource="fixture",
            candlesRequested=500,
            candlesUsed=candles,
            durationMs=10,
        ),
        price=PriceInfo(current=101.0, target=101.0, changePct=0.0),
        series=ForecastSeries(
            limit=300,
            totalCandles=candles,
            truncated=False,
            candles=candle_rows,  # type: ignore[arg-type]
            indicators=SeriesIndicators(ema12=[], ema26=[], bbUpper=[], bbLower=[]),
        ),
        indicatorsLatest=IndicatorsLatest(
            ema12=None, ema26=None, macd=None, rsi14=None,
            atr14=None, bbWidth=None, channelPos=None,
        ),
        levels=Levels(support=[99.0], resistance=[102.0], pivot=100.0),
        signal=Signal(
            operation="stayout",
            confidencePct=0.0,
            riskReward=0.0,
            entry=entry,
            stopLoss=stop,
            takeProfits=[],
            suggestedLeverage=1.0,
            appliedLeverage=1.0,
        ),
        risk=Risk(level="medium", riskPerUnit=5.0, notes=[]),
        models=Models(accepted=[], rejected=[], items=[]),
        qualityGate=QualityGate(
            usedModels=0, totalModels=0, allPassed=False, policy="test policy"
        ),
        warnings=[],
        strategy=strategy,
        chart=ChartOverlay(
            priceLines=[
                ChartPriceLine(price=entry, title="entry", tone="entry", style="dashed")
            ]
        ),
    )


def test_render_chart_image_returns_png_magic_and_dimensions() -> None:
    image = render_chart_image(_result())

    assert image is not None
    assert image.mimeType == "image/png"
    decoded = base64.b64decode(image.imageBase64)
    assert decoded.startswith(PNG_MAGIC)
    width, height = struct.unpack(">II", decoded[16:24])
    assert (image.width, image.height) == (width, height)
    assert image.width > 0 and image.height > 0

    # Wire-dict input renders the same real data.
    from signalo.saas.contracts import parse_forecast_result

    reparsed = parse_forecast_result(to_payload(_result()))
    assert render_chart_image(json.loads(to_payload(reparsed))) is not None


@pytest.mark.parametrize(
    "garbage",
    [None, "garbage", 42, object(), {"bad": 1}, ["not-a-candle"]],
    ids=["none", "str", "int", "object", "dict", "bad-candles"],
)
def test_render_chart_image_returns_none_on_garbage(garbage: Any) -> None:
    assert render_chart_image(garbage) is None


def test_render_chart_image_returns_none_without_candles() -> None:
    assert render_chart_image(_result(candles=0)) is None


def test_horizontal_lines_skip_nonpositive_or_missing_prices() -> None:
    source = {
        "chart": {
            "priceLines": [
                {"price": 0.0, "tone": "entry"},
                {"price": -5.0, "tone": "level"},
                {"price": 101.0, "tone": "entry"},
            ],
            "levels": [
                {"price": 0.0, "kind": "support"},
                {"price": 102.0, "kind": "resistance"},
            ],
            "fibonacci": {"levels": [{"price": 0.0}, {"price": 103.0}]},
            "prediction": {"price": 104.0},
        },
        "levels": {
            "support": [0.0, 99.0],
            "resistance": [-1.0, 105.0],
            "pivot": 0.0,
        },
        "signal": {
            "entry": 100.0,
            "stopLoss": 95.0,
            "takeProfits": [0.0, 110.0, None],
        },
        "strategy": {"entryOrders": [{"price": 0.0}, {"price": 98.0}]},
    }

    prices = [price for price, _tone, _style in _horizontal_lines(source)]

    assert all(price > 0 for price in prices)
    assert set(prices) == {95.0, 98.0, 99.0, 100.0, 101.0, 102.0, 103.0, 104.0, 105.0, 110.0}
    # Zero entry/stop/target and a missing pivot also produce no lines.
    assert _horizontal_lines(
        {
            "levels": {"pivot": None},
            "signal": {"entry": 0.0, "stopLoss": 0.0, "takeProfits": [0.0]},
        }
    ) == []
    # Candle rendering is unchanged and still succeeds with zero-price lines.
    with_candles = {
        **source,
        "series": {
            "candles": [
                {"open": 100.0, "high": 102.0, "low": 99.0, "close": 101.0},
                {"open": 101.0, "high": 103.0, "low": 100.0, "close": 102.0},
            ]
        },
    }
    assert render_chart_image(with_candles) is not None


def _finder_payload(symbols: list[str], *, max_signals: int | None = None) -> str:
    payload = json.loads(JOB_PAYLOAD)
    finder: dict[str, Any] = {
        "model": "technicalview_no_ai",
        "symbols": symbols,
    }
    if max_signals is not None:
        finder["maxSignals"] = max_signals
    payload["request"]["signalFinder"] = finder
    return json.dumps(payload)


def test_signal_finder_ranking_and_error_items(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    frame = pd.DataFrame({"close": [100.0, 101.0, 102.0]})

    def fake_load(params, fixture_csv=None, **kwargs):
        return frame.copy(), "fixture"

    def fake_run(strategy_id, df, **kwargs):
        assert strategy_id == "technicalview_no_ai"
        if kwargs.get("symbol") == "BADUSDT":
            raise RuntimeError("boom for one symbol")
        return SimpleNamespace(report={"direction": "LONG"})

    def fake_build(run, request, *, duration_ms, series_limit, max_bytes):
        assert series_limit <= 30
        if request.symbol == "ETHUSDT":
            return _result(
                symbol="ETHUSDT", actionability="ACTIONABLE",
                direction="LONG", entry=200.0, stop=190.0,
            )
        return _result(
            symbol=request.symbol, actionability="OBSERVATION",
            direction="NO TRADE", entry=100.0, stop=95.0,
        )

    monkeypatch.setattr(worker_module, "load_candles", fake_load)
    monkeypatch.setattr(worker_module, "run_strategy", fake_run)
    monkeypatch.setattr(worker_module, "build_strategy_result", fake_build)

    streams = FakeStreams()
    worker = Worker(_settings(), streams=streams)
    assert worker.process_message(
        _message(_finder_payload(["BTCUSDT", "ETHUSDT", "BADUSDT"]))
    ) is True

    assert [parse_result(p).status for _, p in streams.added] == ["RUNNING", "OK"]
    envelope = parse_result(streams.added[1][1])
    assert envelope.result is not None
    finder = envelope.result.signalFinder
    assert finder is not None
    assert finder.model == "technicalview_no_ai"
    assert finder.timeframe.value == "4h"
    assert [item.symbol for item in finder.items] == ["ETHUSDT", "BTCUSDT", "BADUSDT"]
    assert [item.rank for item in finder.items] == [1, 2, 3]
    assert [item.readiness for item in finder.items] == [
        "ACTIONABLE", "OBSERVATION", "ERROR"
    ]
    assert finder.items[0].direction == "long"
    assert finder.items[0].entryPrice == 200.0
    assert finder.items[0].stopLoss == 190.0
    assert finder.items[2].direction is None
    assert finder.items[2].entryPrice is None
    assert finder.items[2].stopLoss is None
    assert all(isinstance(item.durationMs, int) and item.durationMs >= 0 for item in finder.items)


def test_signal_finder_max_signals_does_not_truncate(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    frame = pd.DataFrame({"close": [100.0, 101.0, 102.0]})
    monkeypatch.setattr(
        worker_module,
        "load_candles",
        lambda params, fixture_csv=None, **kwargs: (frame.copy(), "fixture"),
    )
    monkeypatch.setattr(
        worker_module,
        "run_strategy",
        lambda strategy_id, df, **kwargs: SimpleNamespace(report={"direction": "LONG"}),
    )
    monkeypatch.setattr(
        worker_module,
        "build_strategy_result",
        lambda run, request, **kwargs: _result(
            symbol=request.symbol, actionability="OBSERVATION", direction="NO TRADE"
        ),
    )

    streams = FakeStreams()
    worker = Worker(_settings(), streams=streams)
    assert worker.process_message(
        _message(_finder_payload(["BTCUSDT", "ETHUSDT"], max_signals=1))
    ) is True

    envelope = parse_result(streams.added[1][1])
    assert envelope.result is not None
    finder = envelope.result.signalFinder
    assert finder is not None
    assert len(finder.items) == 2
    assert {item.symbol for item in finder.items} == {"BTCUSDT", "ETHUSDT"}
    assert [item.rank for item in finder.items] == [1, 2]


def test_signal_finder_real_strategy_fixture_smoke(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import numpy as np

    index = pd.date_range("2024-01-01", periods=220, freq="h", tz="UTC")
    close = 100 * (1 + 0.0015 * np.arange(220) + 0.012 * np.sin(np.arange(220) / 7))
    frame = pd.DataFrame(
        {
            "open_time": index,
            "open": close * 0.999,
            "high": close * 1.008,
            "low": close * 0.992,
            "close": close,
            "volume": np.linspace(10, 30, 220),
        }
    )
    frame.attrs["data_source"] = "fixture"
    monkeypatch.setattr(
        worker_module,
        "load_candles",
        lambda params, fixture_csv=None, **kwargs: (frame.copy(), "fixture"),
    )

    streams = FakeStreams()
    worker = Worker(_settings(), streams=streams)
    assert worker.process_message(_message(_finder_payload(["BTCUSDT", "ETHUSDT"]))) is True

    envelope = parse_result(streams.added[1][1])
    assert envelope.status.value == "OK"
    assert envelope.result is not None
    finder = envelope.result.signalFinder
    assert finder is not None
    assert {item.symbol for item in finder.items} == {"BTCUSDT", "ETHUSDT"}
    assert [item.rank for item in finder.items] == [1, 2]
    assert all(item.readiness in {"ACTIONABLE", "OBSERVATION", "ERROR"} for item in finder.items)


def _install_legacy_fakes(monkeypatch: pytest.MonkeyPatch) -> None:
    df = pd.DataFrame({"close": [100.0]})
    monkeypatch.setattr(
        worker_module, "load_candles", lambda params, fixture_csv=None, **kw: (df, "fixture")
    )
    monkeypatch.setattr(
        worker_module,
        "compute_forecast",
        lambda *a, **kw: {"current_price": 100.0, "target_price": 101.0},
    )
    monkeypatch.setattr(
        worker_module,
        "build_forecast_result",
        lambda *a, **kw: _result(candles=0),
    )


def test_chart_duration_measured_before_render(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_legacy_fakes(monkeypatch)

    def slow_render(result):
        time.sleep(0.2)
        return ChartImage(
            mimeType="image/png",
            imageBase64="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
            width=1,
            height=1,
        )

    monkeypatch.setattr(worker_module, "render_chart_image", slow_render)
    streams = FakeStreams()
    worker = Worker(_settings(), streams=streams)

    assert worker.process_message(_message(JOB_PAYLOAD)) is True

    envelope = parse_result(streams.added[1][1])
    assert envelope.durationMs < 150  # 200ms render sleep excluded
    assert envelope.result is not None
    assert envelope.result.chartImage is not None


def test_chart_render_failure_does_not_fail_job(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_legacy_fakes(monkeypatch)

    def failing_render(result):
        raise RuntimeError("render boom")

    monkeypatch.setattr(worker_module, "render_chart_image", failing_render)
    streams = FakeStreams()
    worker = Worker(_settings(), streams=streams)

    assert worker.process_message(_message(JOB_PAYLOAD)) is True

    envelope = parse_result(streams.added[1][1])
    assert envelope.status.value == "OK"
    assert envelope.result is not None
    assert envelope.result.chartImage is None
    assert len(streams.ack_calls) == 1
