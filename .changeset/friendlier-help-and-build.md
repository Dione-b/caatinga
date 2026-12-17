---
"@caatinga/cli": patch
---

`ctg --help` is easier to scan for a first-time user: bold section headings, yellow domain names, cyan command names, and a numbered Quick start (`init` → `doctor` → `build` → `deploy`) at the end. `ctg build` now prints what it is building before Cargo starts (`› Building counter…`, numbered when building several contracts), says when a first build can take a few minutes, and ends each success line with the time taken (`✔ Contract built: counter (12.3s)`). Command names, exit codes and streams are unchanged.
