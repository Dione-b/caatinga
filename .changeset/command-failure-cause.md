---
"@caatinga/core": patch
"@caatinga/cli": patch
---

When a Stellar CLI or other subprocess call fails, the error message now names the real cause: `Command failed: <command>` is followed by a `Cause:` line taken from the captured output (the last error line that is not just a summary such as `could not compile`, or the last meaningful line, with ANSI colors and stack frames stripped). The hint still carries the full output, so retry and recovery checks see the same text, and the cause survives callers that replace the hint with next steps (for example `ctg invoke` and `ctg upgrade`). `printError` shows the cause on its own line and indents every line of a multi-line hint. Error codes are unchanged.
