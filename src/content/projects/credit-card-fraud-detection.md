---
title: "Credit Card Fraud Detection"
subtitle: "Leakage-safe imbalanced classification pipeline and cost-aware evaluation on 284,807 ULB transactions"
summary: "Own Python machine learning study comparing Logistic Regression, Random Forest, and XGBoost under 0.173% class imbalance, focusing on PR-AUC evaluation, leakage-free SMOTE pipelines, and analyst-workload cost simulation."
rank: 6
category: "Data Science & ML"
ownership: "own"
ownershipLabel: "Own repository"
repoUrl: "https://github.com/Razor573/Credit-Card-Fraud-Detection"
status: "Complete baseline study · open extensions"
timeframe: "Mar 2026 – Jun 2026"
stack: ["Python", "scikit-learn", "XGBoost", "imbalanced-learn", "pandas", "NumPy", "matplotlib", "seaborn"]
highlights:
  - "Framed fraud detection around PR-AUC (Average Precision) rather than misleading 99.83% majority-class accuracy."
  - "Isolated SMOTE strictly inside imblearn.Pipeline so zero synthetic fraud samples leak into the 20% stratified hold-out test set."
  - "Translated XGBoost test-set predictions (~0.868 PR-AUC) into a concrete recovery and analyst-workload simulation (100 alerts per 56,962 transactions)."
diagramId: "fraud"
featured: true
---

## The problem

Most beginner tutorials on the Kaggle ULB Credit Card Fraud dataset (284,807 European cardholder transactions containing 492 fraudulent rows, or 0.173%) treat the task as ordinary binary classification: load the CSV, apply oversampling across the full dataframe, fit a classifier, and celebrate 99.9% accuracy.

That framing fails in two concrete ways. First, a dummy model that predicts "legitimate" for every transaction scores 99.83% accuracy while catching zero fraud; accuracy hides complete failure on the minority class. Second, running SMOTE before splitting train and test sets leaks synthetic neighbours of test-set frauds into training, inflating recall artificially. I built this project to get the experimental framing, leakage isolation, and business-cost interpretation right on a heavily skewed binary problem.

## What I built

`Razor573/Credit-Card-Fraud-Detection` is an original, self-contained Python pipeline (`fraud_detection.py`, structured cleanly into modular functions) with six generated evaluation figures committed in `figures/`:

1. **Sanity checks and exploratory analysis (`load_data`, `run_eda`, `plot_correlation_heatmap`).** Verifies row counts, missing values, and whether PCA features `V1`–`V28` remain near zero-mean as documented. Visualises the extreme class skew, compares transaction amount distributions (highlighting that fraudulent transactions skew smaller rather than larger, invalidating naive high-value rules), plots transactions over time, and ranks linear Pearson correlations with the fraud label.
2. **Stratified splitting and leakage-safe `imblearn.Pipeline` (`preprocess`, `build_pipelines`).** Applies a deterministic stratified 80/20 split (`SEED = 42`, `stratify = y`) so both partitions preserve the exact 0.173% fraud ratio. Places `SMOTE(random_state=42)` strictly inside an `imblearn.Pipeline` step for every model so synthetic oversampling touches training data only.
3. **Three-model comparison (`train_and_evaluate`).** Benchmarks increasing model capacity on identical splits: Logistic Regression (`class_weight="balanced"` + SMOTE), Random Forest (100 trees, giving mean-decrease-in-impurity feature importances across the top 20 features), and XGBoost (`n_estimators=100`, `learning_rate=0.1`, `scale_pos_weight=577` matching the negative-to-positive ratio, `eval_metric="aucpr"`).
4. **Minority-class visualisations and business impact simulation (`plot_confusion_matrices`, `plot_roc_pr_curves`, `plot_feature_importance`, `plot_model_comparison`, `business_impact`).** Generates side-by-side ROC and Precision-Recall curves against the 0.0017 no-skill baseline and translates the best PR-AUC model's confusion matrix into estimated recovery versus missed loss (using the dataset's average fraud amount of $122.21 as a proxy) alongside total analyst alert volume.

Reported test-set figures documented in the repository README on the full ULB dataset:

| Model | ROC-AUC | PR-AUC | Fraud Recall |
| --- | --- | --- | --- |
| Logistic Regression | ~0.978 | ~0.720 | ~0.91 |
| Random Forest | ~0.985 | ~0.854 | ~0.82 |
| XGBoost | ~0.983 | ~0.868 | ~0.84 |

In the documented business-impact run on the 56,962-transaction test split, XGBoost caught 82 of 98 frauds (83.7% recovery rate, ~$10,021 recovered vs ~$1,955 missed) while raising 18 false alerts (100 total flagged transactions for analyst review).

## Architecture

The pipeline diagram above emphasises the main methodological boundary: the untouched 20% hold-out test set bypasses SMOTE completely and meets each model only at evaluation time. Keeping the workflow as a single reproducible script with fixed seeds (`SEED = 42`) ensures anyone downloading `creditcard.csv` from Kaggle can regenerate all six figures deterministically.

## Hardest technical challenge

The most subtle challenge in imbalanced ML is spotting *quiet* evaluation bugs that still produce clean-looking plots. Beyond isolating SMOTE inside `imblearn.Pipeline`, reviewing my own script critically during this portfolio audit revealed two genuine imperfections worth stating openly rather than papering over:

1. **Pre-split scaling of `Amount` and `Time`.** In `preprocess()`, `StandardScaler().fit_transform()` currently runs on `Amount` and `Time` before `train_test_split()`. Although two scalar features have far less leakage impact than pre-split SMOTE, strict experimental hygiene requires putting `ColumnTransformer` + `StandardScaler` inside the `imblearn.Pipeline` alongside SMOTE so even mean and variance estimates come solely from training folds.
2. **Stacking SMOTE and `scale_pos_weight=577` on XGBoost.** Because SMOTE already balances the training fold to 1:1 before `XGBClassifier` fits, passing `scale_pos_weight=577` over-weights positive errors heavily and distorts raw predicted probabilities, even though rank-order metrics (PR-AUC and ROC-AUC) stay high. Comparing SMOTE-only against `scale_pos_weight`-only (without SMOTE) via stratified k-fold cross-validation would yield cleaner probability calibration.

Documenting these two flaws directly from reading `fraud_detection.py` is much more useful than pretending a March 2026 baseline script was flawless.

## Key decisions and trade-offs

- **PR-AUC over ROC-AUC as primary selection criterion.** Look at the results table: Logistic Regression achieves ~0.978 ROC-AUC (within 0.005 of XGBoost) despite having far worse precision (~0.720 PR-AUC vs ~0.868). ROC curves reward true negatives heavily when 99.83% of rows are negative; PR-AUC focuses directly on minority precision across recall thresholds.
- **Business-impact translation over abstract F1.** Reporting "100 flagged transactions per 56,962 processed" connects model behaviour to real review capacity. The trade-off is that using mean fraud amount ($122.21) is an approximation; real cost-sensitive evaluation should weight each row by its actual `Amount` column.
- **Repository honesty on SHAP.** While an earlier commit message experimented with SHAP plots, the final refactored `fraud_detection.py` on `main` does not include SHAP computation (and the README explicitly lists "No SHAP values" under Limitations). I keep that limitation visible rather than claiming explainability code that is not on `main`.

## Current status

Complete baseline pipeline and visual report (`fraud_detection.py`, `requirements.txt`, and six figures in `figures/`). A small CSV slice is committed locally for smoke checks, while full reproduction uses the public Kaggle ULB `creditcard.csv`.

## What I would do next

1. Move `StandardScaler` inside the `imblearn.Pipeline` via `ColumnTransformer` to eliminate pre-split scaling leakage completely.
2. Run a controlled ablation comparing `XGBoost` with `scale_pos_weight` alone versus SMOTE alone, using stratified 5-fold cross-validation and out-of-fold threshold tuning weighted by exact transaction `Amount` rather than average fraud value.
3. Add `TreeExplainer` SHAP summary and force plots cleanly back into the pipeline so individual flagged alerts carry per-feature explanations, plus a probability calibration check (Brier score / reliability curve).

## Repository

Pipeline script, requirements, and generated evaluation plots are public at [github.com/Razor573/Credit-Card-Fraud-Detection](https://github.com/Razor573/Credit-Card-Fraud-Detection).
