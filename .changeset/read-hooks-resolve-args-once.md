---
"@caatinga/core": patch
"@caatinga/cli": patch
---

`postDeployRead` and `smoke.reads` now resolve method args once, like `postDeploy`. They used to run alias resolution twice: the first pass stripped a backslash escape and the second looked the bare value up as an identity alias, so a value that worked as `"\\XLM"` in `postDeploy` failed with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED` in a read unless it was written with two backslashes. One backslash now works in every section. Configs that already use two backslashes in a read keep working (#438).
