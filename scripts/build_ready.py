"""Prepare what people are likely to open, so a small server needn't compute it.

    python scripts/build_ready.py

Writes data/ready.json.gz: drugs outside the comparison (common brands,
combinations and newer medicines), the review of every trial the site links to,
and the example draft. Same code as the live path, reading more trials.
"""
from __future__ import annotations

import base64
import gzip
import json
import logging
import re
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from fastapi import HTTPException                                          # noqa: E402

from margin import api, protocol                                          # noqa: E402

log = logging.getLogger("ready")
READ = 60
SHOWN = 4                   # examples a drug page lists
# In the news or in the clinic, but too new or too specialised for the survey.
ALSO = """lecanemab donanemab aducanumab tirzepatide pembrolizumab nivolumab trastuzumab bevacizumab
rituximab atezolizumab durvalumab ipilimumab osimertinib palbociclib enzalutamide abiraterone docetaxel paclitaxel
cisplatin carboplatin denosumab romosozumab zoledronic+acid alendronate dabigatran edoxaban ticagrelor prasugrel
heparin enoxaparin evolocumab alirocumab inclisiran finerenone vericiguat ivabradine digoxin amiodarone
infliximab etanercept ustekinumab secukinumab dupilumab tofacitinib baricitinib upadacitinib galantamine rivastigmine
levodopa pregabalin ketamine esketamine lithium clozapine haloperidol remdesivir molnupiravir baloxavir
dexamethasone hydrocortisone tacrolimus mycophenolate morphine oxycodone fentanyl buprenorphine naloxone naltrexone
methadone varenicline azathioprine cyclosporine interferon epoetin teriparatide raloxifene nintedanib pirfenidone
mirabegron solifenacin ranolazine nebivolol bisoprolol valsartan irbesartan telmisartan candesartan ramipril
saxagliptin linagliptin pioglitazone exenatide canagliflozin ertugliflozin bempedoic+acid""".split()
CLASS = re.compile(r"agents|combinations|inhibitors|analgesics|hormone|multivitamin|diuretic|relaxants|bronchodil"
                   r"|antago|stimulants|antipsych|antineopl|anticonv|antiemetic|antiarrh|anticoag|modifiers|disorder"
                   r"|benzodiaz|bisphos|salicylates|sedatives|antispasm|desiccated|electrolytes|lubricant|with |^\W|^oxide")


def pack(value: dict) -> str:
    return base64.b64encode(zlib.compress(json.dumps(value, separators=(",", ":")).encode(), 9)).decode()


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    api._ready = {"drugs": {}, "trials": {}, "drafts": {}}
    names = [" and ".join(sorted(re.split(r"[-/]", k))) for k in api._data["users"]
             if k not in api._drugs and not CLASS.search(k)]
    names = list(dict.fromkeys(names + [a.replace("+", " ") for a in ALSO if a.replace("+", " ") not in api._drugs]))
    new = {a.replace("+", " ") for a in ALSO}
    drugs = {}
    for i, key in enumerate(names):
        try:
            row = api._build(key, limit=None, take=READ)
        except HTTPException:
            continue
        if row["trials"] >= 5 or key in new:      # a new medicine has few trials, and people ask about it
            drugs[key] = {**row, "live": False}
        if i % 20 == 0:
            log.info("%d of %d drugs, %d kept", i, len(names), len(drugs))

    wanted = ["NCT00805311", "NCT00481364"]
    wanted += [t["id"] for d in [*api._drugs.values(), *drugs.values()] for t in d["examples"][:SHOWN]]
    trials = {}
    for nct in dict.fromkeys(wanted):
        try:
            trials[nct] = pack(api.review(nct))
        except HTTPException as exc:
            log.info("skipped %s: %s", nct, exc.detail)

    sample = re.search(r"const SAMPLE = `(.*?)`", (ROOT / "web/app.js").read_text(), re.S)[1]
    drafts = {api.digest(sample): pack(protocol.check(api.model(), sample))}
    out = ROOT / "data/ready.json.gz"
    with gzip.GzipFile(out, "wb", mtime=0) as f:
        f.write(json.dumps({"drugs": drugs, "trials": trials, "drafts": drafts}).encode())
    log.info("%d drugs, %d trials, %.1f MB", len(drugs), len(trials), out.stat().st_size / 1e6)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
