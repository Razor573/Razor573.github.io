---
title: "Credit Card Fraud Detection"
subtitle: "Getting evaluation framing and leakage isolation right on 284,807 heavily imbalanced transactions"
summary: "Solo Python ML pipeline comparing Logistic Regression, Random Forest, and XGBoost on the Kaggle ULB fraud dataset (0.173% positive rate) using PR-AUC, leakage-safe SMOTE inside imblearn.Pipeline, and a dollar recovery simulation."
rank: 5
category: "Data Science & ML"
ownership: "own"
ownershipLabel: "Own repo"
repoUrl: "https://github.com/Razor573/Credit-Card-Fraud-Detection"
status: "Complete baseline · clear next improvements"
timeframe: "Mar – Jun 2026"
stack: ["Python", "scikit-learn", "XGBoost", "imbalanced-learn", "pandas", "NumPy", "matplotlib", "seaborn"]
highlights:
  - "Focused on PR-AUC (Average Precision) instead of accuracy, where a dummy all-legitimate classifier already scores 99.83%."
  - "Put SMOTE strictly inside imblearn.Pipeline so zero synthetic fraud samples leak into the 20% stratified test split."
  - "Translated XGBoost test-set predictions (~0.868 PR-AUC) into dollar recovery vs analyst workload (100 alerts per 56,962 transactions)."
diagramId: "fraud"
featured: true
---

## Why I built this

Most fraud-detection tutorials I read when learning scikit-learn followed the exact same script: load the Kaggle ULB credit card dataset (284,807 transactions, 492 frauds, or 0.173%), run SMOTE across the whole dataframe, fit a classifier, print 99.9% accuracy, and call it done.

That framing is wrong in two ways that actually matter. First, predicting "legitimate" for every single row gives you 99.83% accuracy while catching zero fraud, so accuracy isn't just weak here, it's actively misleading. Second, running SMOTE before splitting train and test sets lets synthetic neighbours of test-set frauds leak into training, making recall look far better than it really is. I started this repo to understand rare-event classification properly, and because the same failure pattern (catching rare, high-stakes events without drowning humans in false alarms) shows up in AI safety and anomaly detection too.

## What the pipeline does

`Razor573/Credit-Card-Fraud-Detection` is a clean, self-contained Python script (`fraud_detection.py`) plus six saved plots in `figures/`:

1. **Sanity checks and EDA (`load_data`, `run_eda`, `plot_correlation_heatmap`).** Checks missing values and confirms the PCA features `V1`–`V28` remain near zero-mean. Plots the class imbalance, transaction amounts by class, transaction timing, and Pearson correlations with the fraud label. The amount plot was the biggest surprise to me at the time: fraudulent transactions skewed *smaller* on average than legitimate ones, so a naive "flag big payments" rule misses most of them.
2. **Stratified split and `imblearn.Pipeline` (`preprocess`, `build_pipelines`).** Uses a stratified 80/20 split (`SEED = 42`, `stratify = y`) so the 0.173% fraud rate holds on both sides, and keeps `SMOTE(random_state=42)` strictly inside an `imblearn.Pipeline` so oversampling only ever touches training folds.
3. **Model comparison (`train_and_evaluate`).** Compares three models on the same split: Logistic Regression (`class_weight="balanced"` + SMOTE), Random Forest (100 trees, plus top-20 impurity feature importances), and XGBoost (`n_estimators=100`, `learning_rate=0.1`, `scale_pos_weight=577`, `eval_metric="aucpr"`).
4. **Evaluation curves and cost simulation (`plot_roc_pr_curves`, `business_impact`).** Plots ROC and Precision-Recall curves side by side against the 0.0017 no-skill baseline, then turns the top PR-AUC model's confusion matrix into estimated dollars recovered versus lost (using the dataset's $122.21 mean fraud amount as a rough proxy) and analyst alert volume.

Results documented in the repo README on the full ULB dataset:

| Model | ROC-AUC | PR-AUC | Fraud Recall |
| --- | --- | --- | --- |
| Logistic Regression | ~0.978 | ~0.720 | ~0.91 |
| Random Forest | ~0.985 | ~0.854 | ~0.82 |
| XGBoost | ~0.983 | ~0.868 | ~0.84 |

In the documented test run (56,962 transactions, 98 frauds), XGBoost caught 82 frauds (83.7% recovery, ~$10,021 recovered vs ~$1,955 missed) and raised 18 false alerts (100 flagged transactions total).

## How the pipeline is structured

The diagram above highlights the main boundary I cared about: the 20% hold-out test set bypasses SMOTE completely and only meets the fitted models at evaluation time. Keeping everything in one deterministic script (`SEED = 42`) means anyone downloading `creditcard.csv` from Kaggle can regenerate all six figures with one command.

## Two flaws I caught reading my own code back

Going back through `fraud_detection.py` carefully while putting this portfolio together, I spotted two genuine methodological flaws that are worth owning up to rather than hiding:

First, `preprocess()` currently calls `StandardScaler().fit_transform()` on `Amount` and `Time` *before* `train_test_split()`. Scaling two scalar columns pre-split leaks vastly less than pre-split SMOTE, but proper experimental hygiene puts `ColumnTransformer` + `StandardScaler` inside the `imblearn.Pipeline` so not even mean and standard deviation come from test rows.

Second, my XGBoost pipeline combines `SMOTE` (which already rebalances the training fold to 1:1) with `scale_pos_weight=577`. Stacking both over-penalises missed positives heavily and distorts raw predicted probabilities, even though ranking metrics like PR-AUC stay strong. An honest ablation should test `scale_pos_weight` *without* SMOTE against SMOTE *without* `scale_pos_weight` under stratified k-fold cross-validation.

## Decisions and trade-offs

Choosing PR-AUC over ROC-AUC as the headline metric paid off immediately in the results table. Logistic Regression sits at ~0.978 ROC-AUC, barely 0.005 behind XGBoost, yet its PR-AUC is ~0.720 vs ~0.868 because it floods analysts with false positives. When 99.83% of rows are negative, ROC curves make noisy classifiers look much better than they are.

Translating the confusion matrix into "100 flagged transactions per 56,962 processed" makes the precision/recall trade-off concrete. The approximation is that I used the average fraud amount ($122.21) instead of weighting each false negative by its actual `Amount` column.

Also worth being upfront about SHAP: an earlier commit message mentioned experimenting with SHAP plots, but the refactored `fraud_detection.py` on `main` doesn't compute SHAP values (and the README explicitly lists "No SHAP values" under Limitations). I'm keeping that honest here rather than pretending SHAP is on `main`.

## Status and what I'd improve next

The baseline script and all six generated figures are committed and runnable (with a small CSV slice in the repo for quick local checks and instructions for the full Kaggle CSV).

Next pass I'd make three targeted fixes: move `StandardScaler` inside the `imblearn.Pipeline`, run a stratified 5-fold ablation comparing SMOTE-only vs `scale_pos_weight`-only with threshold tuning weighted by actual row-level transaction amounts, and add `TreeExplainer` SHAP values plus a reliability/calibration curve cleanly back into the script.

## Repo

Full pipeline and figures are at [github.com/Razor573/Credit-Card-Fraud-Detection](https://github.com/Razor573/Credit-Card-Fraud-Detection).
