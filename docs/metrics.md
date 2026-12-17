# Metrics and unit economics

All monetary numerators and outputs are integer paise. Ratios are unrounded floating point values for charts; format percentages only at the display edge. Empty denominators return zero and should be displayed as “—” where a zero would imply observed performance.

| Metric | Formula | Data window |
| --- | --- | --- |
| Average student cost, solo/shared | arithmetic mean of each student's payable total | delivered orders |
| Delivery cost per order | rider/delivery cost paise ÷ delivered orders | same reporting window |
| Orders per rider trip | delivered orders ÷ rider trips | same reporting window |
| AOV | sum of order value paise ÷ delivered orders | delivered orders |
| Orders per active student per week | delivered orders ÷ distinct active students ÷ weeks | full weeks in window |
| Cart completion rate | carts placed ÷ carts opened | carts opened in window |
| Abandonment rate | carts abandoned or expired ÷ carts opened | carts opened in window |
| Pre-prep hit rate | recommendations whose quantity was within configured tolerance ÷ recommendations with actuals | matured signals only |
| Kitchen peak-to-average ratio | peak orders in a slot ÷ mean orders per slot | same restaurant and week |
| Contribution margin per order | sum of configurable contribution paise ÷ delivered orders | delivered orders |
| Reward cost as % of GOV | reward redemption cost paise ÷ gross order value paise × 100 | same reporting window |
| CAC-neutral incremental frequency | acquisition cost per active student ÷ contribution margin per order | modeled payback orders per student |

The core helper calculates metrics from supplied aggregates and does not fabricate unavailable source values. CAC-neutral frequency is a payback requirement in incremental orders, not a claim of observed incrementality. Cost and margin inputs are controlled by Ops configuration.
