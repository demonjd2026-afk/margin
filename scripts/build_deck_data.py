"""Write the figures the presentation draws, from the same evidence the site uses.

    python scripts/build_deck_data.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
evidence = json.loads((ROOT / "data/evidence.json").read_text())
rows = [[d["name"], d["users"]["share65"], d["enrolled"]["share65"], round(d["users"]["users"] / 1e6, 1),
         int(d["verdict"] == "under"), d["enrolled"]["trials"], d["enrolled"]["people"]]
        for d in evidence["drugs"] if d.get("verdict")]
rows.sort(key=lambda r: -r[3])
(ROOT / "docs/deck/data.js").write_text(
    "// name, % of users 65+, % of trial participants 65+, users (millions), clear shortfall, trials, participants\n"
    "window.DRUGS = " + json.dumps(rows, separators=(",", ":")) + ";\n")
print(len(rows), sum(r[4] for r in rows))
