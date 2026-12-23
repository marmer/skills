---
name: worktree-only
description: Make changes in isolation in a dedicated worktree and leave the integration branch there.
disable-model-invocation: true
---

# Worktree-only

Carry out the requested work exclusively in a dedicated git worktree. The user's active working directory stays free for them and other sessions in the meantime. Talk to the user in their language.

## Steps

1. **Check the starting point.** Read the project instructions and check git status, branch and existing worktrees. Treat uncommitted changes and unknown files as someone else's work: ask whether to bring them into the worktree or clean them up.
2. **Set up the worktree and its integration branch.** Create a dedicated worktree named after the task. Before the first change, create its own integration branch there; do not work detached, and do not use a branch that is checked out in another worktree. With parallel subtasks, their changes also stay in separate worktrees and are merged only into this task's integration branch.
3. **Work in isolation.** Edit files and run commands, tests and reviews in the task's worktree. Check the working directory before every command that writes. The original working directory and other worktrees stay untouched.
4. **Check the result.** Make sure all changes are on the worktree's integration branch and the relevant checks have run. If a worktree or branch cannot be set up safely, change no files and ask the user how to proceed.
5. **Hand over, do not clean up.** Report completion with worktree path, branch, changes and check results. Leave worktree and branch in place so the user can review and reuse them. Commit, push, merge, cherry-pick, and switching or removing worktrees happen only when explicitly requested.

## Done

The work is done only when the changes are exclusively in the task's worktree, the integration branch still exists there, the checks have run or are named specifically as not runnable, and the user knows the path and the branch.
