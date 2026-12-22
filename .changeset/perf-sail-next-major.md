---
'@adonis-agora/sail': major
---

Performance: `resolveSailContext` detects linked git worktrees from the filesystem (`.git` file plus `gitdir`/`commondir` metadata) instead of spawning `git worktree list`, making context resolution and commands that use it substantially faster and independent of the `git` binary. Worktree name, hash, path and slug match the previous behavior.
