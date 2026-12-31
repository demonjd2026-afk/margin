# Model card: eligibility barrier classifier

**Task.** Given one eligibility criterion and its section, decide which of seven
barriers it raises for older adults: kidney function, memory or cognition,
heart or stroke history, cancer history, other medicines, frailty or life
expectancy, and open-ended illness clauses. Upper age limits are parsed by rule.

**Model.** Frozen `BAAI/bge-small-en-v1.5` sentence embeddings (MIT licence;
8-bit ONNX build), joined with section and keyword signals, then one logistic
regression per barrier.

**Labels.** 414 training and 417 test criteria from ClinicalTrials.gov. The test
set is a random draw of one criterion per trial, and shares no trial with
training. The training set over-samples rare barriers.

**Who labelled them.** A single AI-assisted annotator. No clinician has reviewed
the labels, and there is no inter-annotator agreement to report. This is the
model's main weakness; a clinician's review of the test set is the next step.

**Selection.** Encoder, features and regularisation were chosen by five-fold
cross-validation on the training set only. Compared: TF-IDF, MiniLM, BGE-small
and S-PubMedBERT, each with and without the keyword signals. The test set was
scored after that choice. It was scored again when the encoder moved to reading
one line at a time, so that a line always gets the same result; F1 went from
0.77 to 0.76, and nothing was chosen from it.

| Test set (417 criteria, 110 positive labels) | Precision | Recall | F1 |
|---|---|---|---|
| Keyword rules | 0.72 | 0.60 | 0.65 |
| **Margin** | **0.79** | **0.74** | **0.76** |

F1 gain: 0.05 to 0.17 (95% bootstrap interval). Per-barrier results are in
[`model-eval.json`](model-eval.json). Cognition has only 3 positive test
examples and frailty 7, so those two rows say little.

**Known errors.** It misses named drugs with no other cue ("Use of MAOI") and
terse discretion clauses ("in investigator's judgment"). It can flag a required
condition as if it were an exclusion; the rule below catches some of these.

**Use.** Prompts for a study team to reconsider wording. Not for deciding
whether a person is eligible, and not clinical advice.

## A rule after the model

An inclusion line that only names a disease the trial studies, such as "on
maintenance hemodialysis", is an entry requirement and not a barrier. Kidney and
heart flags on inclusion lines are kept only where the line also sets a limit.
This was added after the evaluation above, so the reported scores are for the
model alone. On the labelled lines it removed four wrong flags and no right ones.
