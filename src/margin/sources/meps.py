"""AHRQ Medical Expenditure Panel Survey - who actually takes a drug.

Margin first used Medicare Part D for this. Part D is Medicare, so its users
are mostly 65 or over whatever the drug, which put drugs of middle age at the
top of the list. MEPS samples the whole US
civilian non-institutionalised population across all payers, so the share of
users aged 65+ is a fair counterpart to the share of trial participants 65+.

Its limits: nursing-home residents are not sampled, so the oldest users are
under-counted; and less common drugs have few respondents, so Margin withholds
an estimate below ``MIN_PEOPLE``.

Build-time only: needs pandas, and the public-use files unzipped by hand or by
``scripts/build_evidence.py``. The running service never imports this module.
"""
from __future__ import annotations

import io
import math
import re
import urllib.request
import zipfile
from pathlib import Path

from ..naming import normalise

BASE = "https://meps.ahrq.gov/mepsweb/data_files/pufs"
YEARS = {2021: ("h229a", "h233"), 2022: ("h239a", "h243"), 2023: ("h248a", "h251")}
MIN_PEOPLE = 60          # AHRQ's own floor for publishing an estimate

_ROUTE = re.compile(r"\b(?:topical|ophthalmic|nasal|otic|vaginal|rectal|transdermal|"
                    r"inhalation|inhaled|systemic|oral|injectable)\b", re.I)


def _table(folder: Path, name: str, columns: list[str]):
    import pandas as pd
    path = folder / f"{name}dta.zip"
    if not path.exists():
        folder.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(f"{BASE}/{name}/{name}dta.zip", path)
    archive = zipfile.ZipFile(path)
    member = next(n for n in archive.namelist() if n.lower().endswith(".dta"))
    return pd.read_stata(io.BytesIO(archive.read(member)), columns=columns,
                         convert_categoricals=False)


def ingredient_key(rxdrgnam: str) -> str:
    """MEPS's Multum name as a Margin key: route words and salts dropped."""
    return normalise(_ROUTE.sub(" ", rxdrgnam or ""))


def users_by_drug(folder: Path) -> dict[str, dict]:
    """Per ingredient: share of users aged 65+, with a 95% design-based interval."""
    import pandas as pd
    frames = []
    for year, (rx_file, person_file) in YEARS.items():
        yy = str(year)[2:]
        rx = _table(folder, rx_file, ["DUPERSID", "RXDRGNAM"]).drop_duplicates()
        rx["key"] = rx.RXDRGNAM.map(ingredient_key)
        people = _table(folder, person_file,
                        ["DUPERSID", "AGELAST", f"PERWT{yy}F", "VARSTR", "VARPSU"])
        people = people.rename(columns={f"PERWT{yy}F": "w"})
        rx["local"] = rx.RXDRGNAM.str.contains(_ROUTE).astype(float)
        rx = rx.groupby(["DUPERSID", "key"], as_index=False).local.mean()
        rows = rx.merge(people, on="DUPERSID")
        frames.append(rows[(rows.w > 0) & (rows.AGELAST >= 18) & (rows.key != "")])
    users = pd.concat(frames, ignore_index=True)
    users["old"] = (users.AGELAST >= 65).astype(float)

    out = {}
    for key, g in users.groupby("key"):
        people = int(g.DUPERSID.nunique())
        if people < MIN_PEOPLE:
            continue
        total = g.w.sum()
        share = (g.w * g.old).sum() / total
        # Taylor-linearised variance of a weighted ratio, over survey clusters.
        z = (g.w * (g.old - share) / total).groupby([g.VARSTR, g.VARPSU]).sum()
        var = 0.0
        for _, cluster in z.groupby(level=0):
            n = len(cluster)
            if n > 1:
                var += n / (n - 1) * ((cluster - cluster.mean()) ** 2).sum()
            else:
                var += float(cluster.iloc[0]) ** 2
        half = 1.96 * math.sqrt(var)
        out[key] = {"people": people, "users": round(total / len(YEARS)),
                    "share65": 100 * share,
                    "local": 100 * (g.w * g.local).sum() / total,
                    "lo": 100 * max(0.0, share - half), "hi": 100 * min(1.0, share + half)}
    return out
