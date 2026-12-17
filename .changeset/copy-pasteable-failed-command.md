---
"@caatinga/core": patch
---

The command printed in `Command failed: ...` and `Command timed out: ...` is now shell-quoted, so it can be pasted into a terminal and re-run as the docs suggest. Before, arguments with spaces or shell metacharacters were printed bare: the testnet passphrase `Test SDF Network ; September 2015` split into several arguments and the `;` ended the command. Display only; the subprocess still receives the same argument array, and error codes are unchanged.
