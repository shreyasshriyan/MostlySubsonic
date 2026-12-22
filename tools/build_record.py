"""Turn docs/verification.json into the web record and the V&V matrix. Run after pytest."""
import json
import pathlib

root = pathlib.Path(__file__).parents[1]
rows = json.loads((root / "docs/verification.json").read_text(encoding="utf-8"))
keep = [{k: r[k] for k in ("id", "text", "passed", "evidence")} for r in rows]
(root / "js/record.js").write_text("// Written by tools/build_record.py. Do not edit.\nconst RECORD = "
                                   + json.dumps(keep, indent=1) + ";\n", encoding="utf-8")
md = ["# Verification matrix", "", "Written by `tools/build_record.py` from the last full test run.", "",
      "| ID | Requirement | Method | Test | Result | Evidence |", "|---|---|---|---|---|---|"]
for r in rows:
    md.append(f"| {r['id']} | {r['text']} | {r['method']} | {'<br>'.join('`'+t+'`' for t in r['tests'])} "
              f"| {'Pass' if r['passed'] else 'FAIL'} | {'<br>'.join(r['evidence'])} |")
(root / "docs/verification.md").write_text("\n".join(md) + "\n", encoding="utf-8")
