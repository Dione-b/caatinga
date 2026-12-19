---
"@caatinga/cli": patch
---

`ctg ci run --source <identity>` now passes `--source` to its doctor step as well as to smoke. Doctor used to print `source identity (skipped — no --source provided)` although the flag was given, so a missing identity was not caught there, and with `--skip-smoke` no step checked it at all. A `ci run` with a `--source` that does not resolve now fails at doctor (#453).
