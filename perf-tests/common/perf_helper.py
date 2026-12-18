#!/usr/bin/env python3
"""Helper utilities for k6 target resolution, warmup metadata, HTML/Markdown summaries, and GitHub annotations."""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ANSI_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]")
JS_TOKEN_RE = re.compile(
    r"""
    (?P<dq>"(?:\\.|[^"\\])*") |
    (?P<sq>'(?:\\.|[^'\\])*') |
    (?P<line_comment>//[^\n]*) |
    (?P<block_comment>/\*.*?\*/) |
    (?P<key>\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*:))
    """,
    re.DOTALL | re.VERBOSE,
)
STAT_TOKEN_RE = re.compile(r"(p\(\d+(?:\.\d+)?\)|avg|min|med|max|rate|count|value)")

BUILTIN_METRICS = {
    "checks",
    "data_received",
    "data_sent",
    "http_req_blocked",
    "http_req_connecting",
    "http_req_duration",
    "http_req_failed",
    "http_req_receiving",
    "http_req_sending",
    "http_req_tls_handshaking",
    "http_req_waiting",
    "http_reqs",
    "iteration_duration",
    "iterations",
    "vus",
    "vus_max",
}


@dataclass
class ThresholdResult:
    metric: str
    expr: str
    status: str  # BREACHED | PASSED | NO DATA
    observed: str


@dataclass
class CheckResult:
    name: str
    passes: int
    fails: int


@dataclass
class ServiceResult:
    service: str
    profile: str
    env: str
    base_url: str
    health_url: str
    exit_code: int
    warmup_ok: bool
    warmup_seconds: float
    warmup_attempts: int
    warmup_error: str
    html_report: str
    json_report: str
    log_file: str
    timestamp_utc: str
    iterations: int = 0
    http_reqs: int = 0
    error_rate_pct: str = "—"
    failed_reqs: int = 0
    p95_ms: str = "—"
    p99_ms: str = "—"
    avg_ms: str = "—"
    thresholds: list[ThresholdResult] = field(default_factory=list)
    checks: list[CheckResult] = field(default_factory=list)
    custom_metrics: list[tuple[str, str]] = field(default_factory=list)
    error_messages: list[str] = field(default_factory=list)
    log_tail: str = ""
    passed: bool = True
    headline_failure: str = ""


def extract_balanced_braces(text: str, start_idx: int) -> str:
    """Extracts a balanced `{...}` object literal starting at `start_idx`, ignoring quotes/comments."""
    depth = 0
    in_quote: str | None = None
    escaped = False
    i = start_idx
    while i < len(text):
        ch = text[i]
        if in_quote:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == in_quote:
                in_quote = None
        else:
            if ch in ("'", '"'):
                in_quote = ch
            elif text.startswith("//", i):
                nl = text.find("\n", i)
                i = len(text) if nl == -1 else nl
            elif text.startswith("/*", i):
                end = text.find("*/", i + 2)
                i = len(text) if end == -1 else end + 1
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return text[start_idx : i + 1]
        i += 1
    raise ValueError("Unbalanced braces while parsing SERVICE_REGISTRY")


def parse_service_registry(config_path: Path) -> dict[str, Any]:
    """Parses `SERVICE_REGISTRY` from `perf-tests/common/config.js` without requiring Node."""
    content = config_path.read_text(encoding="utf-8")
    match = re.search(r"export\s+const\s+SERVICE_REGISTRY\s*=\s*\{", content)
    if not match:
        raise ValueError(f"SERVICE_REGISTRY not found in {config_path}")

    raw_obj = extract_balanced_braces(content, match.end() - 1)

    def _replace(tok: re.Match[str]) -> str:
        if tok.group("dq"):
            return tok.group("dq")
        if tok.group("sq"):
            inner = tok.group("sq")[1:-1].replace("\\'", "'").replace('"', '\\"')
            return f'"{inner}"'
        if tok.group("line_comment") or tok.group("block_comment"):
            return ""
        if tok.group("key"):
            return f'"{tok.group("key")}"'
        return tok.group(0)

    json_like = JS_TOKEN_RE.sub(_replace, raw_obj)
    json_like = re.sub(r",(\s*[}\]])", r"\1", json_like)
    return json.loads(json_like)


def cmd_resolve_target(args: argparse.Namespace) -> int:
    """Resolves `base_url` and `health_url` for a service/env from `config.js` + optional override."""
    registry = parse_service_registry(Path(args.config))
    entry = registry.get(args.service, {})
    env_name = args.env.strip().lower()
    raw_base = (args.base_url or entry.get("urls", {}).get(env_name, "")).strip().rstrip("/")
    if not raw_base:
        print(
            f"Error: No BASE_URL configured for service={args.service} env={env_name}",
            file=sys.stderr,
        )
        return 1
    health_path = entry.get("healthPath", "/actuator/health")
    if not health_path.startswith("/"):
        health_path = f"/{health_path}"
    print(f"{raw_base}\t{raw_base}{health_path}")
    return 0


def cmd_write_meta(args: argparse.Namespace) -> int:
    """Writes per-run execution metadata next to k6 HTML/JSON outputs."""
    payload = {
        "service": args.service,
        "profile": args.profile,
        "env": args.env,
        "base_url": args.base_url,
        "health_url": args.health_url,
        "exit_code": args.exit_code,
        "warmup_ok": args.warmup_ok == "true",
        "warmup_seconds": round(float(args.warmup_seconds), 2),
        "warmup_attempts": int(args.warmup_attempts),
        "warmup_error": args.warmup_error,
        "html_report": args.html_report,
        "json_report": args.json_report,
        "log_file": args.log_file,
        "timestamp_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    meta_path = Path(args.meta_file)
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return 0


def clean_log_text(raw_log: str) -> list[str]:
    """Strips ANSI codes and intermediate `\r` spinner updates while keeping diagnostic lines."""
    lines: list[str] = []
    for raw_line in raw_log.splitlines():
        stripped_ansi = ANSI_RE.sub("", raw_line)
        segments = [seg.strip("\r") for seg in stripped_ansi.split("\r") if seg.strip("\r")]
        if not segments:
            continue
        # Only keep final carriage-return frame on progress lines.
        line = segments[-1].rstrip()
        if line:
            lines.append(line)
    return lines


def extract_error_messages(lines: list[str], warmup_error: str, include_check_lines: bool = False) -> list[str]:
    """Extracts human-readable error strings from warmup failures and k6 logs."""
    errors: list[str] = []
    if warmup_error:
        errors.append(warmup_error)

    for line in lines:
        if "level=error" in line:
            m = re.search(r'msg="((?:\\.|[^"\\])*)"', line)
            msg = m.group(1) if m else line
            msg = msg.replace("\\n", "\n").replace("\\t", "  ").replace('\\"', '"')
            errors.append(msg.strip())
        elif re.search(r"\bERRO\[", line):
            errors.append(line.strip())
        elif include_check_lines and line.lstrip().startswith("✗"):
            errors.append(line.strip())

    # Preserve order while removing exact duplicates.
    deduped: list[str] = []
    for err in errors:
        if err and err not in deduped:
            deduped.append(err)
    return deduped


def format_ms(value: Any) -> str:
    """Formats a millisecond float concisely."""
    if value is None:
        return "—"
    num = float(value)
    if num >= 1000:
        return f"{num:.0f} ms"
    return f"{num:.1f} ms"


def pick_metric(metrics: dict[str, Any], base_name: str) -> dict[str, Any]:
    """Prefers `{scenario:default}` metrics when present, falling back to the unscoped metric."""
    scoped = metrics.get(f"{base_name}{{scenario:default}}")
    if isinstance(scoped, dict):
        return scoped
    raw = metrics.get(base_name)
    return raw if isinstance(raw, dict) else {}


def metric_has_samples(metric_name: str, metric: dict[str, Any]) -> bool:
    """Determines whether k6 actually recorded any data points for a metric."""
    if "passes" in metric and "fails" in metric:
        return (int(metric.get("passes", 0)) + int(metric.get("fails", 0))) > 0
    if "count" in metric:
        return int(metric.get("count", 0)) > 0
    return not (float(metric.get("max", 0)) == 0 and float(metric.get("avg", 0)) == 0)


def format_threshold_observed(metric_name: str, expr: str, metric: dict[str, Any], has_data: bool) -> str:
    """Formats the observed value matching a k6 threshold expression."""
    if not has_data:
        return "no samples"
    if metric_name.startswith("http_req_failed"):
        total = int(metric.get("passes", 0)) + int(metric.get("fails", 0))
        failed = int(metric.get("passes", 0))
        return f"{float(metric.get('value', 0)) * 100:.2f}% ({failed}/{total} failed)"
    if metric_name.startswith("checks"):
        total = int(metric.get("passes", 0)) + int(metric.get("fails", 0))
        passed = int(metric.get("passes", 0))
        return f"{float(metric.get('value', 0)) * 100:.2f}% ({passed}/{total} passed)"

    stat_match = STAT_TOKEN_RE.search(expr)
    if stat_match:
        stat_key = stat_match.group(1)
        if stat_key in metric:
            return format_ms(metric[stat_key])
        if stat_key == "p(99)" and "max" in metric:
            return f"n/a (max {format_ms(metric['max'])})"
    if "value" in metric:
        return str(metric["value"])
    return "—"


def collect_checks(group: dict[str, Any], results: list[CheckResult]) -> None:
    """Recursively collects k6 check pass/fail counts from `root_group`."""
    checks = group.get("checks") or {}
    if isinstance(checks, dict):
        for chk in checks.values():
            if isinstance(chk, dict):
                results.append(
                    CheckResult(
                        name=str(chk.get("name", "unnamed")),
                        passes=int(chk.get("passes", 0)),
                        fails=int(chk.get("fails", 0)),
                    )
                )
    elif isinstance(checks, list):
        for chk in checks:
            if isinstance(chk, dict):
                results.append(
                    CheckResult(
                        name=str(chk.get("name", "unnamed")),
                        passes=int(chk.get("passes", 0)),
                        fails=int(chk.get("fails", 0)),
                    )
                )

    groups = group.get("groups") or {}
    subgroups = groups.values() if isinstance(groups, dict) else groups
    for sub in subgroups:
        if isinstance(sub, dict):
            collect_checks(sub, results)


def build_result(meta: dict[str, Any], reports_dir: Path) -> ServiceResult:
    """Combines metadata, `--summary-export` JSON, and log lines into one `ServiceResult`."""
    log_name = str(meta.get("log_file", ""))
    log_path = reports_dir / log_name if log_name else None
    raw_log = log_path.read_text(encoding="utf-8", errors="replace") if log_path and log_path.is_file() else ""
    log_lines = clean_log_text(raw_log)

    # Filter out verbose progress bars in the saved tail so real output remains visible.
    meaningful_lines = [ln for ln in log_lines if not re.match(r"^running \(\d", ln)]
    log_tail = "\n".join(meaningful_lines[-60:])

    res = ServiceResult(
        service=str(meta["service"]),
        profile=str(meta["profile"]),
        env=str(meta["env"]),
        base_url=str(meta.get("base_url", "")),
        health_url=str(meta.get("health_url", "")),
        exit_code=int(meta.get("exit_code", 1)),
        warmup_ok=bool(meta.get("warmup_ok", True)),
        warmup_seconds=float(meta.get("warmup_seconds", 0.0)),
        warmup_attempts=int(meta.get("warmup_attempts", 0)),
        warmup_error=str(meta.get("warmup_error", "")),
        html_report=str(meta.get("html_report", "")),
        json_report=str(meta.get("json_report", "")),
        log_file=log_name,
        timestamp_utc=str(meta.get("timestamp_utc", "")),
        log_tail=log_tail,
    )
    fatal_errors = extract_error_messages(log_lines, res.warmup_error, include_check_lines=False)

    json_path = reports_dir / res.json_report if res.json_report else None
    if json_path and json_path.is_file():
        try:
            summary = json.loads(json_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            summary = {}
        metrics = summary.get("metrics") or {}
        res.iterations = int(metrics.get("iterations", {}).get("count", 0))
        res.http_reqs = int(metrics.get("http_reqs", {}).get("count", 0))

        dur_metric = pick_metric(metrics, "http_req_duration")
        if dur_metric and metric_has_samples("http_req_duration", dur_metric):
            res.avg_ms = format_ms(dur_metric.get("avg"))
            res.p95_ms = format_ms(dur_metric.get("p(95)"))
            res.p99_ms = format_ms(dur_metric.get("p(99)"))

        fail_metric = pick_metric(metrics, "http_req_failed")
        if fail_metric and metric_has_samples("http_req_failed", fail_metric):
            res.failed_reqs = int(fail_metric.get("passes", 0))
            res.error_rate_pct = f"{float(fail_metric.get('value', 0)) * 100:.2f}%"

        for m_name in sorted(metrics.keys()):
            m_obj = metrics[m_name]
            if not isinstance(m_obj, dict):
                continue
            thresholds = m_obj.get("thresholds") or {}
            has_data = metric_has_samples(m_name, m_obj)
            for expr, failed_flag in thresholds.items():
                # In k6 `--summary-export`, `true` indicates the threshold was breached.
                breached = failed_flag is True
                status = "BREACHED" if breached else ("PASSED" if has_data else "NO DATA")
                res.thresholds.append(
                    ThresholdResult(
                        metric=m_name,
                        expr=str(expr),
                        status=status,
                        observed=format_threshold_observed(m_name, str(expr), m_obj, has_data),
                    )
                )

            base_key = m_name.split("{", 1)[0]
            if base_key not in BUILTIN_METRICS and has_data:
                if "p(95)" in m_obj:
                    res.custom_metrics.append((m_name, f"avg {format_ms(m_obj.get('avg'))}, p95 {format_ms(m_obj.get('p(95)'))}"))
                elif "count" in m_obj:
                    res.custom_metrics.append((m_name, f"count={int(m_obj['count'])}"))

        collect_checks(summary.get("root_group") or {}, res.checks)

    breached = [t for t in res.thresholds if t.status == "BREACHED"]
    res.passed = res.warmup_ok and res.exit_code == 0 and not breached and not fatal_errors
    res.error_messages = extract_error_messages(
        log_lines,
        res.warmup_error,
        include_check_lines=not res.passed,
    )

    if not res.passed:
        if not res.warmup_ok and res.warmup_error:
            res.headline_failure = res.warmup_error
        elif fatal_errors:
            res.headline_failure = fatal_errors[0].splitlines()[0]
        elif breached:
            res.headline_failure = "Thresholds breached: " + "; ".join(
                f"{t.metric} {t.expr} ({t.observed})" for t in breached
            )
        else:
            res.headline_failure = f"Exited with status {res.exit_code}"

    return res


def discover_results(reports_dir: Path, only_services: set[str] | None = None) -> list[ServiceResult]:
    """Loads all run results from `*.meta.json`, or falls back to standalone `*.json` files."""
    metas: list[dict[str, Any]] = []
    seen_bases: set[str] = set()

    for meta_path in sorted(reports_dir.glob("*.meta.json")):
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue
        base = meta_path.name[: -len(".meta.json")]
        seen_bases.add(base)
        metas.append(meta)

    # Support existing `.json` exports without `.meta.json` (e.g. direct k6 runs or CI artifacts).
    for json_path in sorted(reports_dir.glob("*.json")):
        if json_path.name.endswith(".meta.json"):
            continue
        base = json_path.stem
        if base in seen_bases:
            continue
        parts = base.rsplit("-", 2)
        if len(parts) == 3:
            svc, profile, env_name = parts
        else:
            svc, profile, env_name = base, "unknown", "unknown"
        data = json.loads(json_path.read_text(encoding="utf-8"))
        has_breach = any(
            flag is True
            for m in (data.get("metrics") or {}).values()
            if isinstance(m, dict)
            for flag in (m.get("thresholds") or {}).values()
        )
        metas.append(
            {
                "service": svc,
                "profile": profile,
                "env": env_name,
                "base_url": str((data.get("setup_data") or {}).get("baseUrl", "")),
                "health_url": "",
                "exit_code": 1 if has_breach else 0,
                "warmup_ok": True,
                "warmup_seconds": 0.0,
                "warmup_attempts": 0,
                "warmup_error": "",
                "html_report": f"{base}.html" if (reports_dir / f"{base}.html").is_file() else "",
                "json_report": json_path.name,
                "log_file": f"{base}.log" if (reports_dir / f"{base}.log").is_file() else "",
                "timestamp_utc": "",
            }
        )

    results = [build_result(m, reports_dir) for m in metas]
    if only_services:
        results = [r for r in results if r.service in only_services]
    # Show failing services first so problems jump out immediately.
    results.sort(key=lambda r: (r.passed, r.service, r.env, r.profile))
    return results


def render_html_report(results: list[ServiceResult], title: str) -> str:
    """Renders a self-contained HTML summary highlighting failures, breached thresholds, and errors."""
    total = len(results)
    failed = sum(1 for r in results if not r.passed)
    banner_class = "banner-pass" if failed == 0 else "banner-fail"
    banner_text = (
        f"ALL {total} PERFORMANCE SUITE(S) PASSED"
        if failed == 0
        else f"{failed} OF {total} PERFORMANCE SUITE(S) FAILED"
    )
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    overview_rows = []
    cards = []

    for r in results:
        status_pill = '<span class="pill pill-pass">PASS</span>' if r.passed else '<span class="pill pill-fail">FAIL</span>'
        row_cls = "" if r.passed else ' class="row-fail"'
        breached_list = [f"{t.metric} {t.expr} ({t.observed})" for t in r.thresholds if t.status == "BREACHED"]
        problem_text = "None"
        if not r.passed:
            problem_text = r.headline_failure or "; ".join(breached_list) or f"Exit code {r.exit_code}"

        links = []
        if r.html_report:
            links.append(f'<a href="{html.escape(r.html_report)}">k6 Dashboard</a>')
        if r.json_report:
            links.append(f'<a href="{html.escape(r.json_report)}">JSON</a>')
        if r.log_file:
            links.append(f'<a href="{html.escape(r.log_file)}">Log</a>')
        links_html = " · ".join(links) or "—"

        warmup_cell = (
            f"{r.warmup_seconds:.1f}s ({r.warmup_attempts}x)"
            if r.warmup_ok and r.warmup_attempts > 0
            else ("Failed" if not r.warmup_ok else "—")
        )

        overview_rows.append(
            f"<tr{row_cls}>"
            f"<td><strong>{html.escape(r.service)}</strong></td>"
            f"<td>{html.escape(r.env)} / {html.escape(r.profile)}</td>"
            f"<td>{status_pill}</td>"
            f"<td>{html.escape(warmup_cell)}</td>"
            f"<td class=\"num\">{r.iterations}</td>"
            f"<td class=\"num\">{r.http_reqs}</td>"
            f"<td class=\"num\">{html.escape(r.error_rate_pct)}</td>"
            f"<td class=\"num\">{html.escape(r.p95_ms)}</td>"
            f"<td class=\"num\">{html.escape(r.p99_ms)}</td>"
            f"<td>{html.escape(problem_text)}</td>"
            f"<td>{links_html}</td>"
            f"</tr>"
        )

        card_cls = "card card-pass" if r.passed else "card card-fail"
        error_block = ""
        if r.error_messages or not r.passed:
            msgs = r.error_messages or [r.headline_failure or f"k6 exited with code {r.exit_code}"]
            rendered_msgs = "\n\n".join(msgs)
            error_block = (
                '<div class="error-box">'
                '<div class="error-title">Failure / Error Details</div>'
                f"<pre>{html.escape(rendered_msgs)}</pre>"
                "</div>"
            )

        threshold_rows = []
        for t in r.thresholds:
            if t.status == "BREACHED":
                t_pill = '<span class="pill pill-fail">BREACHED</span>'
                tr_cls = ' class="row-fail"'
            elif t.status == "NO DATA":
                t_pill = '<span class="pill pill-warn">NO DATA</span>'
                tr_cls = ""
            else:
                t_pill = '<span class="pill pill-pass">PASSED</span>'
                tr_cls = ""
            threshold_rows.append(
                f"<tr{tr_cls}>"
                f"<td><code>{html.escape(t.metric)}</code></td>"
                f"<td><code>{html.escape(t.expr)}</code></td>"
                f"<td>{html.escape(t.observed)}</td>"
                f"<td>{t_pill}</td>"
                f"</tr>"
            )
        thresholds_html = (
            '<table><thead><tr><th>Metric</th><th>Rule</th><th>Observed</th><th>Result</th></tr></thead>'
            f'<tbody>{"".join(threshold_rows)}</tbody></table>'
            if threshold_rows
            else '<p class="muted">No k6 thresholds evaluated (execution aborted before k6 completed).</p>'
        )

        checks_rows = []
        for chk in r.checks:
            chk_cls = ' class="row-fail"' if chk.fails > 0 else ""
            checks_rows.append(
                f"<tr{chk_cls}><td>{html.escape(chk.name)}</td><td class=\"num\">{chk.passes}</td><td class=\"num\">{chk.fails}</td></tr>"
            )
        checks_html = (
            '<h4>Checks</h4><table><thead><tr><th>Check</th><th>Passes</th><th>Fails</th></tr></thead>'
            f'<tbody>{"".join(checks_rows)}</tbody></table>'
            if checks_rows
            else ""
        )

        custom_html = ""
        if r.custom_metrics:
            items = "".join(
                f"<li><code>{html.escape(name)}</code>: {html.escape(val)}</li>"
                for name, val in r.custom_metrics
            )
            custom_html = f"<h4>Domain Metrics</h4><ul>{items}</ul>"

        log_html = (
            f"<details{' open' if not r.passed else ''}><summary>Captured Output Tail</summary>"
            f"<pre>{html.escape(r.log_tail)}</pre></details>"
            if r.log_tail
            else ""
        )

        cards.append(
            f'<section class="{card_cls}">'
            f'<div class="card-header"><div><h3>{html.escape(r.service)} '
            f'<span class="muted">({html.escape(r.env)} / {html.escape(r.profile)})</span></h3>'
            f'<div class="muted small">Target: <code>{html.escape(r.base_url or "default")}</code> · Links: {links_html}</div></div>'
            f"<div>{status_pill}</div></div>"
            f"{error_block}"
            f"<h4>Thresholds</h4>{thresholds_html}"
            f"{checks_html}{custom_html}{log_html}"
            "</section>"
        )

    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{html.escape(title)} — k6 Verdict Summary</title>
<style>
  :root {{ color-scheme: dark; --bg: #0f141b; --card: #161d27; --border: #263242; --text: #e6edf3; --muted: #8b949e; --red: #f85149; --red-bg: rgba(248,81,73,0.14); --green: #3fb950; --green-bg: rgba(63,185,80,0.14); --amber: #d29922; --amber-bg: rgba(210,153,34,0.14); --link: #58a6ff; }}
  body {{ margin: 0; padding: 24px; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }}
  .wrap {{ max-width: 1200px; margin: 0 auto; }}
  .banner {{ padding: 16px 20px; border-radius: 10px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border: 1px solid var(--border); }}
  .banner-pass {{ background: var(--green-bg); border-color: var(--green); color: var(--green); }}
  .banner-fail {{ background: var(--red-bg); border-color: var(--red); color: var(--red); }}
  .small {{ font-size: 13px; font-weight: 400; }}
  .muted {{ color: var(--muted); }}
  table {{ width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 14px; }}
  th, td {{ padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; vertical-align: top; }}
  th {{ color: var(--muted); font-weight: 600; }}
  td.num, th.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
  tr.row-fail td {{ background: rgba(248,81,73,0.08); }}
  .card {{ background: var(--card); border: 1px solid var(--border); border-left-width: 5px; border-radius: 10px; padding: 18px 20px; margin-bottom: 18px; }}
  .card-pass {{ border-left-color: var(--green); }}
  .card-fail {{ border-left-color: var(--red); }}
  .card-header {{ display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 12px; }}
  .card h3 {{ margin: 0 0 4px; }}
  .card h4 {{ margin: 14px 0 6px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); }}
  .pill {{ display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 12px; font-weight: 700; }}
  .pill-pass {{ background: var(--green-bg); color: var(--green); border: 1px solid var(--green); }}
  .pill-fail {{ background: var(--red-bg); color: var(--red); border: 1px solid var(--red); }}
  .pill-warn {{ background: var(--amber-bg); color: var(--amber); border: 1px solid var(--amber); }}
  .error-box {{ background: var(--red-bg); border: 1px solid var(--red); border-radius: 8px; padding: 12px 14px; margin: 12px 0; }}
  .error-title {{ color: var(--red); font-weight: 700; margin-bottom: 6px; font-size: 14px; }}
  pre {{ margin: 0; white-space: pre-wrap; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }}
  code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }}
  a {{ color: var(--link); text-decoration: none; }}
  a:hover {{ text-decoration: underline; }}
  details {{ margin-top: 10px; }}
  summary {{ cursor: pointer; color: var(--muted); font-size: 13px; }}
</style>
</head>
<body>
<div class="wrap">
  <div class="banner {banner_class}">
    <div>{html.escape(title)} — {html.escape(banner_text)}</div>
    <div class="small muted">Generated {html.escape(generated_at)}</div>
  </div>
  <div class="card">
    <h3>Overview</h3>
    <table>
      <thead><tr><th>Service</th><th>Env / Profile</th><th>Status</th><th>Warmup</th><th class="num">Iters</th><th class="num">Reqs</th><th class="num">HTTP Err</th><th class="num">p95</th><th class="num">p99</th><th>Highlighted Problem</th><th>Artifacts</th></tr></thead>
      <tbody>{"".join(overview_rows)}</tbody>
    </table>
  </div>
  {"".join(cards)}
</div>
</body>
</html>
"""


def render_markdown_summary(results: list[ServiceResult], title: str) -> str:
    """Renders a GitHub Actions step summary table and explicit failure diagnostics."""
    failed_results = [r for r in results if not r.passed]
    lines = [
        f"## {title}",
        "",
        "| Service | Status | Warmup | Iters | HTTP Reqs | Error Rate | p95 | p99 | Problem / Breached Thresholds |",
        "|---|---|---|---:|---:|---:|---:|---:|---|",
    ]
    for r in results:
        status = "✅ PASS" if r.passed else "❌ FAIL"
        warmup = f"{r.warmup_seconds:.1f}s ({r.warmup_attempts}x)" if r.warmup_ok and r.warmup_attempts > 0 else ("Failed" if not r.warmup_ok else "—")
        problem = "None" if r.passed else (r.headline_failure or f"Exit {r.exit_code}").replace("|", "\\|").replace("`", "'")
        lines.append(
            f"| `{r.service}` (`{r.env}/{r.profile}`) | {status} | {warmup} | {r.iterations} | "
            f"{r.http_reqs} | {r.error_rate_pct} | {r.p95_ms} | {r.p99_ms} | `{problem}` |"
        )

    if failed_results:
        lines.extend(["", "### Failure Details", ""])
        for r in failed_results:
            lines.append(f"#### ❌ `{r.service}` (`{r.env}` / `{r.profile}`)")
            if r.base_url:
                lines.append(f"- **Target URL:** `{r.base_url}`")
            if r.error_messages:
                lines.append("- **Error / Exception:**")
                lines.append("```text")
                lines.append("\n".join(r.error_messages))
                lines.append("```")
            breached = [t for t in r.thresholds if t.status == "BREACHED"]
            if breached:
                lines.append("- **Breached Thresholds:**")
                for t in breached:
                    lines.append(f"  - `{t.metric}` (`{t.expr}`): observed `{t.observed}`")
            failed_checks = [c for c in r.checks if c.fails > 0]
            if failed_checks:
                lines.append("- **Failed Checks:**")
                for c in failed_checks:
                    lines.append(f"  - `{c.name}`: {c.fails} failed / {c.passes} passed")
            lines.append("")
    return "\n".join(lines) + "\n"


def escape_gh_command(value: str) -> str:
    """Escapes workflow command values so newlines do not truncate GitHub Actions annotations."""
    return value.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")


def cmd_summarize(args: argparse.Namespace) -> int:
    """Generates HTML/Markdown summaries and optional GitHub `::error::` workflow annotations."""
    reports_dir = Path(args.reports_dir)
    reports_dir.mkdir(parents=True, exist_ok=True)
    only = {s.strip() for s in args.only.split(",") if s.strip()} if args.only else None
    results = discover_results(reports_dir, only_services=only)

    if not results:
        print(f"No perf reports found in {reports_dir}", file=sys.stderr)
        return 0

    if args.html:
        Path(args.html).write_text(render_html_report(results, args.title), encoding="utf-8")

    if args.markdown:
        md_path = Path(args.markdown)
        with md_path.open("a", encoding="utf-8") as fh:
            fh.write(render_markdown_summary(results, args.title))

    failed = [r for r in results if not r.passed]
    if args.gh_annotations:
        print("\n=== Performance Suite Summary ===")
        for r in results:
            tag = "PASS" if r.passed else "FAIL"
            detail = "ok" if r.passed else (r.headline_failure or f"exit {r.exit_code}")
            print(f"  [{tag}] {r.service} ({r.env}/{r.profile}): {detail}")
        for r in failed:
            msg_parts = [r.headline_failure or f"k6 exited with code {r.exit_code}"]
            if r.base_url:
                msg_parts.append(f"Target: {r.base_url}")
            msg = escape_gh_command(" | ".join(msg_parts))
            title = escape_gh_command(f"{r.service} ({r.env}/{r.profile}) failed")
            print(f"::error title={title}::{msg}")

    return 1 if args.strict and failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="k6 target resolver and summary reporter")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_res = sub.add_parser("resolve-target")
    p_res.add_argument("--config", required=True)
    p_res.add_argument("--service", required=True)
    p_res.add_argument("--env", required=True)
    p_res.add_argument("--base-url", default="")

    p_meta = sub.add_parser("write-meta")
    p_meta.add_argument("--meta-file", required=True)
    p_meta.add_argument("--service", required=True)
    p_meta.add_argument("--profile", required=True)
    p_meta.add_argument("--env", required=True)
    p_meta.add_argument("--base-url", default="")
    p_meta.add_argument("--health-url", default="")
    p_meta.add_argument("--exit-code", type=int, required=True)
    p_meta.add_argument("--warmup-ok", choices=["true", "false"], required=True)
    p_meta.add_argument("--warmup-seconds", default="0")
    p_meta.add_argument("--warmup-attempts", default="0")
    p_meta.add_argument("--warmup-error", default="")
    p_meta.add_argument("--html-report", default="")
    p_meta.add_argument("--json-report", default="")
    p_meta.add_argument("--log-file", default="")

    p_sum = sub.add_parser("summarize")
    p_sum.add_argument("--reports-dir", required=True)
    p_sum.add_argument("--title", default="Performance Test Summary")
    p_sum.add_argument("--html", default="")
    p_sum.add_argument("--markdown", default="")
    p_sum.add_argument("--only", default="")
    p_sum.add_argument("--gh-annotations", action="store_true")
    p_sum.add_argument("--strict", action="store_true")

    args = parser.parse_args()
    if args.cmd == "resolve-target":
        return cmd_resolve_target(args)
    if args.cmd == "write-meta":
        return cmd_write_meta(args)
    if args.cmd == "summarize":
        return cmd_summarize(args)
    return 1


if __name__ == "__main__":
    sys.exit(main())
