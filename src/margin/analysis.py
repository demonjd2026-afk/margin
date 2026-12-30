"""The two Margin measures, and the test that keeps us honest.

1. ``evidence_gap`` - how far the tested population sits from the treated one.
   Descriptive, computed from public records, not in dispute.

2. ``harm_enrichment`` - whether reported harm concentrates in the age band
   the trials declined to test. This is a hypothesis. Older patients die more
   whatever drug they take, so the raw comparison is confounded; the model
   below controls for how elderly the drug's real use is before attributing
   anything to the trial design.
"""
from __future__ import annotations

import math
from dataclasses import dataclass


def admits_age(min_age: int | None, max_age: int | None, age: int) -> bool:
    """Would a protocol with this declared age window enrol someone of ``age``?"""
    if min_age is not None and age < min_age:
        return False
    if max_age is not None and age > max_age:
        return False
    return True


def tested_share_admitting(trials, age: int) -> float:
    """Share of a drug's trials whose declared window admits a patient of ``age``."""
    if not trials:
        return float("nan")
    ok = sum(1 for t in trials if admits_age(t.min_age_years, t.max_age_years, age))
    return 100.0 * ok / len(trials)


@dataclass(frozen=True)
class EvidenceGap:
    """Percentage points between real use and tested allowance at a given age."""

    drug: str
    treated_pct: float      # share of Part D claims for patients 65+
    tested_pct: float       # share of trials admitting a patient of `age`
    age: int

    @property
    def gap(self) -> float:
        return self.treated_pct - self.tested_pct


# --- ordinary least squares, written out so the result is auditable ----------

def _ols(y: list[float], xs: list[list[float]]) -> tuple[list[float], list[float], int]:
    """Return (coefficients, standard errors, degrees of freedom).

    Design matrix gets an intercept column prepended. Solved by Gaussian
    elimination on the normal equations - the problem is small and this keeps
    the method inspectable rather than hidden inside a library call.
    """
    n = len(y)
    k = len(xs) + 1
    X = [[1.0] + [col[i] for col in xs] for i in range(n)]

    XtX = [[sum(X[i][a] * X[i][b] for i in range(n)) for b in range(k)] for a in range(k)]
    Xty = [sum(X[i][a] * y[i] for i in range(n)) for a in range(k)]

    # invert XtX by Gauss-Jordan
    aug = [XtX[r][:] + [1.0 if r == c else 0.0 for c in range(k)] for r in range(k)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(aug[r][col]))
        if abs(aug[piv][col]) < 1e-12:
            raise ValueError("design matrix is singular")
        aug[col], aug[piv] = aug[piv], aug[col]
        d = aug[col][col]
        aug[col] = [v / d for v in aug[col]]
        for r in range(k):
            if r != col and aug[r][col]:
                f = aug[r][col]
                aug[r] = [v - f * w for v, w in zip(aug[r], aug[col])]
    inv = [row[k:] for row in aug]

    beta = [sum(inv[a][b] * Xty[b] for b in range(k)) for a in range(k)]
    resid = [y[i] - sum(beta[a] * X[i][a] for a in range(k)) for i in range(n)]
    df = n - k
    s2 = sum(r * r for r in resid) / df
    se = [math.sqrt(s2 * inv[a][a]) for a in range(k)]
    return beta, se, df


def _t_to_p(t: float, df: int) -> float:
    """Two-sided p-value for a t statistic, via the incomplete beta function."""
    x = df / (df + t * t)
    return _betainc(df / 2.0, 0.5, x)


def _betainc(a: float, b: float, x: float) -> float:
    if x <= 0:
        return 0.0
    if x >= 1:
        return 1.0
    lbeta = math.lgamma(a) + math.lgamma(b) - math.lgamma(a + b)
    front = math.exp(math.log(x) * a + math.log(1 - x) * b - lbeta) / a
    f, c, d = 1.0, 1.0, 0.0
    for i in range(200):
        m = i // 2
        if i == 0:
            num = 1.0
        elif i % 2 == 0:
            num = (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m))
        else:
            num = -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))
        d = 1.0 + num * d
        d = 1e-30 if abs(d) < 1e-30 else 1.0 / d
        c = 1.0 + num / (1e-30 if abs(c) < 1e-30 else c)
        f *= c * d
        if abs(1.0 - c * d) < 1e-10:
            break
    return front * (f - 1.0)


@dataclass(frozen=True)
class EnrichmentResult:
    n: int
    coefficient: float
    std_error: float
    p_value: float
    controlled_for: tuple[str, ...]

    @property
    def significant(self) -> bool:
        return self.p_value < 0.05


def harm_enrichment(rows: list[dict]) -> EnrichmentResult:
    """Does trial age-capping predict a larger elderly harm skew?

    Outcome: log ratio of the fatal-report rate in the 75+ band to the 18-64
    band. Predictor: the share of the drug's trials declaring an upper age
    limit. Control: the share of real Part D claims written for patients 65+,
    which is what makes the comparison fair - a drug used almost entirely in
    older people will show an elderly harm skew whatever its trials did.
    """
    y, x_cap, x_treated = [], [], []
    for r in rows:
        young, old = r.get("fatal_pct_18_64"), r.get("fatal_pct_75plus")
        cap, treated = r.get("pct_trials_age_capped"), r.get("treated_pct_65plus")
        if not all(isinstance(v, (int, float)) for v in (young, old, cap, treated)):
            continue
        if young <= 0 or old <= 0 or any(math.isnan(v) for v in (young, old, cap, treated)):
            continue
        y.append(math.log(old / young))
        x_cap.append(cap)
        x_treated.append(treated)

    beta, se, df = _ols(y, [x_cap, x_treated])
    return EnrichmentResult(
        n=len(y),
        coefficient=beta[1],
        std_error=se[1],
        p_value=_t_to_p(beta[1] / se[1], df),
        controlled_for=("treated_pct_65plus",),
    )
