"""Collects which requirement each test verifies and writes docs/verification.json."""
import json
import pathlib

import pytest

ROOT = pathlib.Path(__file__).parents[1]
RESULTS, EVIDENCE = {}, {}


def pytest_configure(config):
    config.addinivalue_line("markers", "req(id): requirement verified by this test")


@pytest.fixture
def evidence(request):
    """Call with a short sentence stating the measured margin."""
    ids = [m.args[0] for m in request.node.iter_markers("req")]
    return lambda text: [EVIDENCE.setdefault(i, []).append(text) for i in ids]


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    rep = (yield).get_result()
    if rep.when == "call" and not rep.skipped:
        for m in item.iter_markers("req"):
            RESULTS.setdefault(m.args[0], []).append((item.name.split("[")[0], rep.passed))


def pytest_sessionfinish(session):
    spec = json.loads((ROOT / "docs/requirements.json").read_text(encoding="utf-8"))
    ids = {r["id"] for r in spec["requirements"]}
    if set(RESULTS) != ids:
        return  # partial run: keep the last full record
    rows = [dict(r, cases=len(RESULTS[r["id"]]), passed=all(ok for _, ok in RESULTS[r["id"]]),
                 tests=sorted({n for n, _ in RESULTS[r["id"]]}),
                 evidence=EVIDENCE.get(r["id"], [])) for r in spec["requirements"]]
    (ROOT / "docs/verification.json").write_text(json.dumps(rows, indent=1), encoding="utf-8")
