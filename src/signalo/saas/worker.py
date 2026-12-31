"""State-free Redis Streams worker for forecast jobs."""

from __future__ import annotations

import json
import logging
import math
import signal
import sys
import threading
import time
from datetime import datetime, timezone
from typing import Any, Mapping

import requests
from pydantic import ValidationError
from redis.exceptions import RedisError

from signalo.core.data_pipeline import MarketDataUnavailable
from signalo.core.strategy_catalog import get_strategy
from signalo.forecast_core import (
    ForecastParams,
    compute_forecast,
    load_candles,
)
from signalo.strategy_core import run_strategy
from signalo.strategy_result_builder import build_strategy_result
from signalo.saas.chart_image import render_chart_image
from signalo.saas.contracts import (
    ContractError,
    DlqEntry,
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
    SignalFinderItem,
    SignalFinderResult,
    ResultEnvelope,
    ResultError,
    parse_job,
    to_payload,
)
from signalo.saas.logging import configure_logging
from signalo.saas.result_builder import (
    ResultTooLargeError,
    build_forecast_result,
)
from signalo.saas.settings import Settings
from signalo.saas.streams import StreamMessage, StreamTrimmer, StreamsClient

LOGGER = logging.getLogger("signalo.saas.worker")

MAX_ERROR_MESSAGE = 500


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _elapsed_ms(started: float) -> int:
    return max(0, int((time.monotonic() - started) * 1000))


def _finite_positive(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) and number > 0 else None


def _finder_readiness(built: Any, run: Any) -> str:
    strategy = getattr(built, "strategy", None)
    actionability = str(getattr(strategy, "actionability", "") or "")
    if not actionability:
        report = getattr(run, "report", None)
        if isinstance(report, Mapping):
            actionability = str(report.get("actionability") or "")
            if not actionability:
                manual = report.get("manual_signal")
                if isinstance(manual, Mapping):
                    actionability = str(manual.get("classification") or "")
    if actionability.strip().upper() in {"ACTIONABLE", "READY"}:
        return "ACTIONABLE"
    return "OBSERVATION"


def _extract_finder_fields(built: Any, run: Any) -> tuple[str, str | None, float | None, float | None]:
    """Extract (readiness, direction, entryPrice, stopLoss) from a built result."""
    readiness = _finder_readiness(built, run)
    strategy = getattr(built, "strategy", None)
    signal = getattr(built, "signal", None)
    direction_raw = getattr(strategy, "direction", None)
    if not direction_raw:
        report = getattr(run, "report", None)
        if isinstance(report, Mapping):
            direction_raw = report.get("direction") or report.get("signal")
            if isinstance(direction_raw, Mapping):
                direction_raw = direction_raw.get("direction")
    if not direction_raw:
        operation = getattr(signal, "operation", None)
        direction_raw = getattr(operation, "value", operation)
    normalized = str(direction_raw or "").strip().upper()
    direction = {
        "LONG": "long",
        "SHORT": "short",
        "NO TRADE": "stayout",
        "NO_TRADE": "stayout",
        "STAYOUT": "stayout",
    }.get(normalized)

    entry: float | None = None
    for order in getattr(strategy, "entryOrders", []) or []:
        entry = _finite_positive(getattr(order, "price", None))
        if entry is not None:
            break
    report = getattr(run, "report", None)
    if entry is None and isinstance(report, Mapping):
        for key in ("entry", "entry_price", "entry_reference", "signal_price"):
            entry = _finite_positive(report.get(key))
            if entry is not None:
                break
    if entry is None:
        entry = _finite_positive(getattr(signal, "entry", None))

    stop: float | None = None
    if isinstance(report, Mapping):
        for key in ("stop_loss", "stopLoss", "sl"):
            stop = _finite_positive(report.get(key))
            if stop is not None:
                break
    if stop is None:
        stop = _finite_positive(getattr(signal, "stopLoss", None))
    return readiness, direction, entry, stop


def _minimal_finder_result(request: Any, duration_ms: int, *, series_limit: int = 30) -> ForecastResult:
    """Schema-valid scaffold ForecastResult when every finder symbol failed."""
    try:
        import signalo

        engine_version = str(getattr(signalo, "__version__", "") or "")[:32] or "unknown"
    except Exception:
        engine_version = "unknown"
    limit = max(1, min(300, int(series_limit) if series_limit else 30))
    return ForecastResult(
        schemaVersion="forecast.v1",
        meta=ForecastMeta(
            engineVersion=engine_version,
            createdAt=_utc_now(),
            market=request.market,
            symbol=request.symbol,
            timeframe=request.timeframe,
            session=request.session,
            analysis=list(request.analysis),
            methods=list(request.method),
            dataSource="unknown",
            candlesRequested=request.candles,
            candlesUsed=0,
            durationMs=max(0, int(duration_ms)),
        ),
        price=PriceInfo(current=0.0, target=0.0, changePct=0.0),
        series=ForecastSeries(
            limit=limit,
            totalCandles=0,
            truncated=False,
            candles=[],
            indicators=SeriesIndicators(ema12=[], ema26=[], bbUpper=[], bbLower=[]),
        ),
        indicatorsLatest=IndicatorsLatest(
            ema12=None, ema26=None, macd=None, rsi14=None,
            atr14=None, bbWidth=None, channelPos=None,
        ),
        levels=Levels(support=[], resistance=[], pivot=0.0),
        signal=Signal(
            operation="stayout", confidencePct=0.0, riskReward=0.0,
            entry=0.0, stopLoss=0.0, takeProfits=[],
            suggestedLeverage=1.0, appliedLeverage=1.0,
        ),
        risk=Risk(level="medium", riskPerUnit=0.0, notes=[]),
        models=Models(accepted=[], rejected=[], items=[]),
        qualityGate=QualityGate(
            usedModels=0, totalModels=0, allPassed=False,
            policy="signal finder; no single-symbol ensemble",
        ),
        warnings=[],
    )


def _classify_error(exc: BaseException) -> tuple[str, str, bool]:
    """Map an exception to a safe error code, message, and retry flag."""

    if isinstance(exc, ResultTooLargeError):
        return (
            "RESULT_TOO_LARGE",
            "forecast result exceeds the maximum allowed size",
            False,
        )
    if isinstance(exc, MarketDataUnavailable):
        return (
            "DATA_UNAVAILABLE",
            "market data source is unavailable",
            True,
        )
    if isinstance(exc, requests.exceptions.Timeout):
        return (
            "UPSTREAM_TIMEOUT",
            "market data request timed out",
            True,
        )
    if isinstance(exc, requests.exceptions.ConnectionError):
        return (
            "DATA_UNAVAILABLE",
            "market data source is unavailable",
            True,
        )
    if isinstance(exc, (ContractError, ValidationError)):
        return (
            "CONTRACT_ERROR",
            "result payload failed contract validation",
            False,
        )
    if isinstance(exc, ValueError):
        text = str(exc)
        if "INSUFFICIENT_DATA" in text or "INVALID_NEWS_MODE" in text:
            return (
                "INVALID_DATA",
                "insufficient or invalid input data for forecast",
                False,
            )
        if "UNKNOWN_STRATEGY" in text or "INVALID_STRATEGY" in text:
            return ("INVALID_STRATEGY", "unknown or disabled strategy", False)
        if "STRATEGY_TIMEFRAME_UNSUPPORTED" in text:
            return (
                "STRATEGY_TIMEFRAME_UNSUPPORTED",
                "strategy does not support the requested timeframe",
                False,
            )
        if "RESULT_TOO_LARGE" in text:
            return ("RESULT_TOO_LARGE", "strategy result exceeds the maximum allowed size", False)
        return ("COMPUTE_ERROR", "forecast computation failed", True)
    return ("COMPUTE_ERROR", "forecast computation failed", True)


class Heartbeat:
    """Background heartbeat writer that survives transient Redis errors."""

    def __init__(
        self,
        streams: StreamsClient,
        key: str,
        ttl_seconds: int,
        interval_seconds: int,
        *,
        logger: logging.Logger | None = None,
    ) -> None:
        self.streams = streams
        self.key = key
        self.ttl_seconds = ttl_seconds
        self.interval_seconds = interval_seconds
        self.logger = logger or LOGGER
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def beat_once(self) -> None:
        try:
            self.streams.heartbeat(self.key, self.ttl_seconds)
        except Exception as exc:  # The heartbeat must never kill the worker.
            self.logger.warning(
                "heartbeat_failed",
                extra={"errorCode": "HEARTBEAT_ERROR"},
                exc_info=False,
            )
            del exc

    def _loop(self) -> None:
        while not self._stop.wait(self.interval_seconds):
            self.beat_once()

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop.clear()
        self.beat_once()
        self._thread = threading.Thread(
            target=self._loop,
            name="signalo-heartbeat",
            daemon=True,
        )
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        thread = self._thread
        if thread is not None and thread.is_alive():
            thread.join(timeout=max(1.0, float(self.interval_seconds) + 1.0))
        self._thread = None


class Worker:
    """Consume jobs, compute in memory, publish results, and ACK."""

    def __init__(
        self,
        settings: Settings,
        streams: StreamsClient | None = None,
    ) -> None:
        self.settings = settings
        # A blocking XREADGROUP must outlive the client socket timeout. Redis
        # 8.1 defaults the socket timeout to five seconds, which races the
        # default five-second block and produces spurious RedisError logs.
        self.streams = streams or StreamsClient.from_url(
            settings.redis_url,
            dlq_stream=settings.dlq_stream,
            socket_timeout=max(10.0, settings.block_ms / 1000 + 5),
        )
        self.heartbeat = Heartbeat(
            self.streams,
            settings.heartbeat_key,
            settings.heartbeat_ttl_seconds,
            settings.heartbeat_interval_seconds,
            logger=LOGGER,
        )
        # The worker owns the forecast:jobs consumer group, so it also owns
        # pending-safe trimming of that stream (the API owns forecast:results).
        self.trimmer = StreamTrimmer(
            self.streams,
            stream=settings.jobs_stream,
            group=settings.consumer_group,
            enabled=settings.jobs_trim_enabled,
            every=settings.jobs_trim_every,
            logger=LOGGER,
        )
        self.logger = LOGGER
        self._closed = False

    # -- message handling -------------------------------------------------

    def _dead_letter(self, message: StreamMessage, reason: str) -> None:
        entry = DlqEntry(
            schemaVersion="dlq.v1",
            sourceStream=self.settings.jobs_stream,
            sourceId=message.id,
            reason=reason[:MAX_ERROR_MESSAGE] or "invalid message",
            originalPayload=(
                message.payload if message.payload is not None else ""
            ),
            failedAt=_utc_now(),
        )
        self.streams.add_dlq(
            to_payload(entry),
            maxlen=self.settings.dlq_maxlen,
        )
        self._alert_dlq_capacity()

    def _alert_dlq_capacity(self) -> None:
        """Log near/full DLQ once per write; never fail the DLQ path."""
        try:
            length = self.streams.stream_length(self.settings.dlq_stream)
        except Exception:
            self.logger.warning(
                "dlq_length_check_failed",
                extra={"errorCode": "DLQ_LENGTH_CHECK_FAILED"},
                exc_info=False,
            )
            return
        if length >= self.settings.dlq_maxlen:
            self.logger.error(
                "dlq_capacity_reached",
                extra={
                    "dlqLength": length,
                    "dlqMaxlen": self.settings.dlq_maxlen,
                    "errorCode": "DLQ_CAPACITY_REACHED",
                },
                exc_info=False,
            )
        elif length >= int(self.settings.dlq_alert_at or 0):
            self.logger.warning(
                "dlq_near_capacity",
                extra={
                    "dlqLength": length,
                    "dlqMaxlen": self.settings.dlq_maxlen,
                    "errorCode": "DLQ_NEAR_CAPACITY",
                },
                exc_info=False,
            )

    def _ack(self, message: StreamMessage) -> None:
        try:
            self.streams.ack(
                self.settings.jobs_stream,
                self.settings.consumer_group,
                message.id,
            )
        except Exception:
            self.logger.error(
                "ack_failed",
                extra={
                    "messageId": message.id,
                    "stream": self.settings.jobs_stream,
                    "errorCode": "ACK_FAILED",
                },
                exc_info=False,
            )
            raise
        # Trim errors are swallowed by the trimmer: the ACK already happened.
        self.trimmer.record_ack(message.id)

    def _publish(self, envelope: ResultEnvelope) -> None:
        self.streams.add(self.settings.results_stream, to_payload(envelope))

    def _running_envelope(
        self,
        job_id: str,
        attempt: int,
    ) -> ResultEnvelope:
        return ResultEnvelope(
            schemaVersion="result.v1",
            jobId=job_id,
            status="RUNNING",
            attempt=attempt,
            producedAt=_utc_now(),
            durationMs=0,
        )

    def _error_envelope(
        self,
        job_id: str,
        attempt: int,
        duration_ms: int,
        exc: BaseException,
    ) -> ResultEnvelope:
        code, message, retryable = _classify_error(exc)
        return ResultEnvelope(
            schemaVersion="result.v1",
            jobId=job_id,
            status="ERROR",
            attempt=attempt,
            producedAt=_utc_now(),
            durationMs=duration_ms,
            error=ResultError(
                code=code,
                message=message[:MAX_ERROR_MESSAGE],
                retryable=retryable,
            ),
        )

    def _attach_strategy_llm(self, result, run, request):
        """Attach the advisory LLM block to a strategy result (never fails the job)."""
        try:
            from signalo.core.llm.analyst import analyze_llm
            from signalo.forecast_core import _indicator_snapshot
            from signalo.saas.contracts import LlmAnalysis, WarningCode, WarningItem

            current = None
            try:
                current = float(run.report.get("current_price") or run.df["close"].iloc[-1])
            except Exception:
                current = None
            if current is None:
                return result
            block = analyze_llm(
                run.df,
                market=request.market.value,
                symbol=request.symbol,
                timeframe=request.timeframe.value,
                current_price=current,
                news={"asset_score": 0.0, "market_score": 0.0, "confidence": 0.0, "overall": "neutral", "total_news": 0},
                model_results={},
                accepted_names=[],
                indicator_snapshot=_indicator_snapshot(run.df),
                config=self.settings.llm_config(),
            )
            try:
                result.llm = LlmAnalysis(
                    status=block["status"],
                    direction=block["direction"],
                    confidencePct=max(0.0, min(100.0, float(block.get("confidence_pct", 0.0)))),
                    summaryFa=str(block.get("summary_fa") or "")[:800],
                    reasons=list(block.get("reasons") or [])[:5],
                    risks=list(block.get("risks") or [])[:5],
                    model=str(block.get("model") or "unknown")[:64],
                    promptVersion=str(block.get("prompt_version") or "llm-prompt-v1")[:32],
                    inputHash=block.get("input_hash"),
                    latencyMs=max(0, int(block.get("latency_ms") or 0)),
                )
                if result.llm.status != "ok":
                    result.warnings = list(result.warnings or []) + [
                        WarningItem(
                            code=WarningCode.LLM_UNAVAILABLE,
                            message=f"advisory LLM {result.llm.status}; numeric result unchanged",
                        )
                    ]
                # Size guard: llm must never push the result over the wire limit.
                from signalo.saas.contracts import to_payload as _to_payload

                if len(_to_payload(result).encode("utf-8")) > int(self.settings.max_result_bytes):
                    result.llm = None
            except Exception:
                try:
                    result.llm = None
                except Exception:
                    pass
        except Exception:
            pass
        return result

    def _attach_chart_image(self, result):
        """Attach a rendered chart PNG; rendering/duration never fail the job.

        Callers measure ``duration_ms`` before this runs, so billing time
        excludes rendering.  An image that would push the payload over the
        configured size cap is dropped again.
        """
        try:
            image = render_chart_image(result)
            result.chartImage = image
            if image is not None:
                try:
                    if len(to_payload(result).encode("utf-8")) > int(self.settings.max_result_bytes):
                        result.chartImage = None
                except Exception:
                    try:
                        result.chartImage = None
                    except Exception:
                        pass
        except Exception:
            try:
                result.chartImage = None
            except Exception:
                pass
        return result

    def _run_strategy_for(self, *, strategy_id, request_like, df, data_source, fixture_csv):
        strategy = get_strategy(strategy_id)
        if request_like.timeframe.value not in strategy["timeframes"]:
            raise ValueError("STRATEGY_TIMEFRAME_UNSUPPORTED")
        htf_df = None
        if strategy["family"] == "alirezastrategy" and fixture_csv is None:
            try:
                htf_name = (
                    "12h" if request_like.timeframe.value == "4h"
                    else "1d" if request_like.timeframe.value == "12h"
                    else "1w"
                )
                htf_params = ForecastParams(
                    market=request_like.market.value,
                    symbol=request_like.symbol,
                    timeframe=htf_name,
                    candles=min(1000, max(300, request_like.candles // 2)),
                    session=request_like.session.value,
                    news_mode="off",
                )
                htf_df, _ = load_candles(htf_params)
            except Exception:
                htf_df = None
        return run_strategy(
            strategy_id,
            df,
            timeframe=request_like.timeframe.value,
            market=request_like.market.value,
            symbol=request_like.symbol,
            data_source=data_source,
            htf_df=htf_df,
            news_mode=self.settings.news_mode,
        )

    def _signal_finder(self, request, *, fixture_csv, started):
        """Run the Signal Finder model per symbol; never fails per symbol."""
        finder = request.signalFinder
        model = str(finder.model)
        symbols = list(dict.fromkeys(str(symbol) for symbol in finder.symbols))
        small_limit = max(1, min(30, int(self.settings.result_series_limit)))
        raw_items: list[dict[str, Any]] = []
        for symbol in symbols:
            symbol_started = time.monotonic()
            try:
                symbol_request = request.model_copy(
                    update={"symbol": symbol, "strategy": model}
                )
                params = ForecastParams(
                    market=request.market.value,
                    symbol=symbol,
                    timeframe=request.timeframe.value,
                    analysis=tuple(item.value for item in request.analysis),
                    method=tuple(item.value for item in request.method),
                    candles=request.candles,
                    session=request.session.value,
                    futures=False,
                    leverage=1.0,
                    news_mode=self.settings.news_mode,
                    news_timeout=self.settings.news_timeout_seconds,
                    include_llm=False,
                )
                df, data_source = load_candles(params, fixture_csv=fixture_csv)
                run = self._run_strategy_for(
                    strategy_id=model,
                    request_like=symbol_request,
                    df=df,
                    data_source=data_source,
                    fixture_csv=fixture_csv,
                )
                built = build_strategy_result(
                    run,
                    symbol_request,
                    duration_ms=_elapsed_ms(symbol_started),
                    series_limit=small_limit,
                    max_bytes=self.settings.max_result_bytes,
                )
                readiness, direction, entry, stop = _extract_finder_fields(built, run)
                raw_items.append(
                    {
                        "symbol": symbol,
                        "readiness": readiness,
                        "direction": direction,
                        "entryPrice": entry,
                        "stopLoss": stop,
                        "durationMs": _elapsed_ms(symbol_started),
                        "_built": built,
                        "_index": len(raw_items),
                    }
                )
            except Exception:
                raw_items.append(
                    {
                        "symbol": symbol,
                        "readiness": "ERROR",
                        "direction": None,
                        "entryPrice": None,
                        "stopLoss": None,
                        "durationMs": _elapsed_ms(symbol_started),
                        "_built": None,
                        "_index": len(raw_items),
                    }
                )

        tier = {"ACTIONABLE": 0, "OBSERVATION": 1, "ERROR": 2}
        ranked = sorted(raw_items, key=lambda item: (tier.get(item["readiness"], 1), item["_index"]))
        # maxSignals is accepted for compatibility but intentionally not used
        # to truncate: billing/display use the full ranked list (symbols <= 12).
        duration_ms = _elapsed_ms(started)
        items = [
            SignalFinderItem(
                symbol=item["symbol"],
                rank=rank,
                readiness=item["readiness"],  # type: ignore[arg-type]
                direction=item["direction"],  # type: ignore[arg-type]
                entryPrice=item["entryPrice"],
                stopLoss=item["stopLoss"],
                durationMs=int(item["durationMs"]),
            )
            for rank, item in enumerate(ranked, start=1)
        ]
        block = SignalFinderResult(
            model=model, timeframe=request.timeframe, items=items
        )

        base = None
        for item in ranked:
            if item.get("_built") is not None:
                base = item["_built"]
                break
        if base is None:
            for item in raw_items:
                if item.get("_built") is not None:
                    base = item["_built"]
                    break
        if base is None:
            result = _minimal_finder_result(request, duration_ms, series_limit=small_limit)
        else:
            result = base
            try:
                result.meta.durationMs = duration_ms
            except Exception:
                pass
        result.signalFinder = block
        return result, duration_ms

    def process_message(self, message: StreamMessage) -> bool:
        payload = message.payload
        if payload is None or not payload.strip():
            self._dead_letter(message, "empty payload")
            self._ack(message)
            self.logger.warning(
                "job_dead_lettered",
                extra={
                    "messageId": message.id,
                    "stream": self.settings.jobs_stream,
                    "errorCode": "CONTRACT_ERROR",
                },
            )
            return True

        try:
            json.loads(payload)
        except (TypeError, ValueError):
            self._dead_letter(message, "malformed JSON payload")
            self._ack(message)
            self.logger.warning(
                "job_dead_lettered",
                extra={
                    "messageId": message.id,
                    "stream": self.settings.jobs_stream,
                    "errorCode": "CONTRACT_ERROR",
                },
            )
            return True

        try:
            job = parse_job(payload)
        except ContractError:
            self._dead_letter(message, "contract validation failed")
            self._ack(message)
            self.logger.warning(
                "job_dead_lettered",
                extra={
                    "messageId": message.id,
                    "stream": self.settings.jobs_stream,
                    "errorCode": "CONTRACT_ERROR",
                },
            )
            return True

        started = time.monotonic()
        running = self._running_envelope(job.jobId, job.attempt)
        # A failure to publish RUNNING must leave the job pending for retry.
        self._publish(running)
        self.logger.info(
            "job_running",
            extra={
                "jobId": job.jobId,
                "attempt": job.attempt,
                "stream": self.settings.results_stream,
            },
        )

        try:
            request = job.request
            include_llm = bool(getattr(request, "includeLlm", False))
            fixture_csv = (
                self.settings.fixture_csv
                if self.settings.data_mode == "fixture"
                else None
            )
            if getattr(request, "signalFinder", None) is not None:
                # duration_ms is measured inside _signal_finder, before any
                # chart rendering below (billing excludes render time).
                result, duration_ms = self._signal_finder(
                    request, fixture_csv=fixture_csv, started=started
                )
                result = self._attach_chart_image(result)
            else:
                params = ForecastParams(
                    market=request.market.value,
                    symbol=request.symbol,
                    timeframe=request.timeframe.value,
                    analysis=tuple(item.value for item in request.analysis),
                    method=tuple(item.value for item in request.method),
                    candles=request.candles,
                    session=request.session.value,
                    futures=False,
                    leverage=1.0,
                    news_mode=self.settings.news_mode,
                    news_timeout=self.settings.news_timeout_seconds,
                    include_llm=include_llm,
                )
                df, data_source = load_candles(params, fixture_csv=fixture_csv)
                if request.strategy:
                    run = self._run_strategy_for(
                        strategy_id=request.strategy,
                        request_like=request,
                        df=df,
                        data_source=data_source,
                        fixture_csv=fixture_csv,
                    )
                    duration_ms = _elapsed_ms(started)
                    result = build_strategy_result(
                        run,
                        request,
                        duration_ms=duration_ms,
                        series_limit=self.settings.result_series_limit,
                        max_bytes=self.settings.max_result_bytes,
                    )
                    if include_llm:
                        result = self._attach_strategy_llm(result, run, request)
                    # Rendered after duration_ms was measured above.
                    result = self._attach_chart_image(result)
                else:
                    legacy = compute_forecast(
                        df,
                        params,
                        data_source=data_source,
                        run_id=job.jobId,
                        llm_config=self.settings.llm_config(),
                    )
                    duration_ms = _elapsed_ms(started)
                    result = build_forecast_result(
                        legacy,
                        df,
                        request,
                        duration_ms=duration_ms,
                        series_limit=self.settings.result_series_limit,
                        max_bytes=self.settings.max_result_bytes,
                    )
                    # Rendered after duration_ms was measured above.
                    result = self._attach_chart_image(result)
            envelope = ResultEnvelope(
                schemaVersion="result.v1",
                jobId=job.jobId,
                status="OK",
                attempt=job.attempt,
                producedAt=_utc_now(),
                durationMs=duration_ms,
                result=result,
            )
        except Exception as exc:
            failure = self._error_envelope(
                job.jobId,
                job.attempt,
                _elapsed_ms(started),
                exc,
            )
            # If this write fails the exception propagates and the message is
            # deliberately left pending.
            self._publish(failure)
            self._ack(message)
            error_code = failure.error.code if failure.error else "COMPUTE_ERROR"
            self.logger.error(
                "job_failed",
                extra={
                    "jobId": job.jobId,
                    "attempt": job.attempt,
                    "durationMs": failure.durationMs,
                    "errorCode": error_code,
                    "errorType": type(exc).__name__,
                    "stream": self.settings.results_stream,
                },
                exc_info=False,
            )
            return True

        # A failed result write must not be converted into an ERROR envelope
        # and must never be ACKed; let the caller retry the whole message.
        self._publish(envelope)
        self._ack(message)
        self.logger.info(
            "job_completed",
            extra={
                "jobId": job.jobId,
                "attempt": job.attempt,
                "durationMs": envelope.durationMs,
                "stream": self.settings.results_stream,
            },
        )
        return True

    # -- loops ------------------------------------------------------------

    def _claim_pending(self) -> list[StreamMessage]:
        return self.streams.claim(
            self.settings.jobs_stream,
            self.settings.consumer_group,
            self.settings.consumer_name,
            self.settings.claim_idle_ms,
            count=10,
            start_id="0-0",
        )

    def run_once(self, *, block_ms: int | None = 1) -> int:
        """Run one claim/read iteration and return the processed count."""

        self.streams.ensure_group(
            self.settings.jobs_stream,
            self.settings.consumer_group,
        )
        self.heartbeat.start()
        processed = 0
        try:
            messages = self._claim_pending()
            if not messages:
                messages = self.streams.read_group(
                    self.settings.jobs_stream,
                    self.settings.consumer_group,
                    self.settings.consumer_name,
                    count=1,
                    block_ms=block_ms,
                )
            for message in messages:
                self.process_message(message)
                processed += 1
        finally:
            self.heartbeat.stop()
        return processed

    def run_forever(
        self,
        stop_event: threading.Event | None = None,
    ) -> None:
        """Consume until the stop event is set, backing off on Redis errors."""

        stop = stop_event or threading.Event()
        delay = 1.0
        next_claim = 0.0
        group_ready = False
        self.heartbeat.start()
        self.logger.info(
            "worker_started",
            extra={"stream": self.settings.jobs_stream},
        )
        try:
            while not stop.is_set():
                try:
                    if not group_ready:
                        self.streams.ensure_group(
                            self.settings.jobs_stream,
                            self.settings.consumer_group,
                        )
                        group_ready = True

                    now = time.monotonic()
                    if now >= next_claim:
                        next_claim = (
                            now + self.settings.claim_interval_seconds
                        )
                        for message in self._claim_pending():
                            self.process_message(message)

                    messages = self.streams.read_group(
                        self.settings.jobs_stream,
                        self.settings.consumer_group,
                        self.settings.consumer_name,
                        count=1,
                        block_ms=self.settings.block_ms,
                    )
                    for message in messages:
                        self.process_message(message)
                    delay = 1.0
                except RedisError:
                    group_ready = False
                    self.logger.warning(
                        "redis_error",
                        extra={"errorCode": "REDIS_ERROR"},
                        exc_info=False,
                    )
                    if stop.wait(delay):
                        break
                    delay = min(30.0, delay * 2)
                except Exception:
                    self.logger.error(
                        "worker_loop_error",
                        extra={"errorCode": "INTERNAL"},
                        exc_info=True,
                    )
                    if stop.wait(1.0):
                        break
        finally:
            self.logger.info("worker_stopped")
            self.close()

    def close(self) -> None:
        self.heartbeat.stop()
        if not self._closed:
            self._closed = True
            self.streams.close()


def main(env: Mapping[str, str] | None = None) -> int:
    try:
        settings = Settings.from_env(env)
    except ValueError:
        print(
            json.dumps(
                {"event": "config_error", "message": "invalid configuration"},
                separators=(",", ":"),
            ),
            file=sys.stderr,
        )
        return 2

    configure_logging(settings.log_level)
    worker = Worker(settings)
    stop_event = threading.Event()

    def _handle_signal(_signum: int, _frame: Any) -> None:
        stop_event.set()

    previous: dict[int, Any] = {}
    for signum in (signal.SIGTERM, signal.SIGINT):
        try:
            previous[signum] = signal.getsignal(signum)
            signal.signal(signum, _handle_signal)
        except (OSError, ValueError):
            pass

    try:
        worker.run_forever(stop_event)
    finally:
        for signum, handler in previous.items():
            try:
                signal.signal(signum, handler)
            except (OSError, ValueError):
                pass
        worker.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
