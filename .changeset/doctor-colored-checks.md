---
"@caatinga/cli": patch
---

`ctg doctor` prints its checks as a colored checklist: green `✓` for a passing check, yellow `!` for a check that passed with advisory warnings (and for each warning under it), red `✗` for a failing one, yellow `!` for advisory post-deploy argument rows, without the blue `ℹ` prefix every row had before. The final `Status: ready` / `Status: blocked` line gets the same marker and stays on stdout. Text, exit codes and streams are otherwise unchanged.
