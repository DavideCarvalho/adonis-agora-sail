---
'@adonis-agora/sail': patch
---

Performance: deduplicate comment stripping in the app scan, parallelize independent filesystem reads in `scanAppConfig`, `detectVarlock`, context resolution and local env sync, share a single `package.json` read across context/scan/varlock, and lazily import `DockerCompose` in `SailBaseCommand`. No behavior changes.
