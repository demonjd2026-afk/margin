# Margin

**Who gets left out of drug trials, and which criteria could keep them out.**

[Live product](https://margin-ffjs.onrender.com/) | [Presentation](https://demonjd2026-afk.github.io/margin/) | [Presentation as PDF](docs/margin-deck.pdf)

Older people take most medicines. Trials often test those medicines on younger
people. Margin does two things about it:

1. **Shows the difference, drug by drug.** The share of a drug's US users who are
   65 or over, against the share of its trial participants who were.
2. **Checks a protocol.** Paste draft eligibility criteria, or enter a trial
   number, and Margin marks the lines that would turn older adults away, says
   why, and asks the question the study team should answer.

It is built for people who write and review trial protocols. The FDA's December
2025 guidance, [Enhancing Participation in Clinical Trials][fda], asks sponsors
to do this work.

[fda]: https://www.fda.gov/regulatory-information/search-fda-guidance-documents/enhancing-participation-clinical-trials-eligibility-criteria-enrollment-practices-and-trial-designs

## What it finds

- Across 111 drugs, the median drug has **46%** of its US users aged 65 or over, but
  **17%** of its trial participants.
- 82 of those drugs show a clear shortfall of older people. None show a clear excess.
- In 7,416 trials whose criteria were read, about half set an upper age limit and
  65% restrict other medicines (model estimates).

## Run it

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python3 -m uvicorn margin.api:app --app-dir src --port 8000
```

Open http://localhost:8000. The first start downloads a 34 MB open language model.

## How it works

| Step | Source or method |
|---|---|
| Who takes a drug | Medical Expenditure Panel Survey 2021-2023, all ages and insurers, survey-weighted |
| Who was in its trials | Participant ages posted on ClinicalTrials.gov, pooled, with a bootstrap over trials |
| When a gap is claimed | Only if the two 95% intervals do not touch |
| Reading criteria | BGE-small embeddings and logistic heads: F1 0.76, keywords 0.65 ([model card](docs/model-card.md)) |
| Brand names | openFDA labels, then RxNorm |

No API keys, no paid services. Draft protocols are read in memory and not stored.

## Limits

- The survey covers US households, not nursing homes. Trials are worldwide.
- Most trials do not post participant ages, and those that do may differ.
- Labels for the model came from one AI-assisted annotator, with no clinician review.
- A gap shows who was missing, not that a drug is unsafe.

## Rebuild the data

```bash
pip install pandas scikit-learn
python scripts/fetch_trials.py       # every trial for the cohort, about 2 minutes
python scripts/train_barriers.py     # fit and score the classifier
python scripts/build_evidence.py     # the snapshot the service loads
python scripts/build_ready.py        # results prepared for common lookups
```

Tests: `pip install pytest httpx && python -m pytest`
