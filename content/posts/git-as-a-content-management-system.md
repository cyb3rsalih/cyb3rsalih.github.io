---
title: "Git as a content management system."
slug: git-as-a-content-management-system
description: "How plain files, a staged diff, and a static build fit together."
date: "2026-11-28"
category: Tooling
tags: [git, publishing]
draft: false
featured: false
language: en
---

*Demo article.*

A publishing change can be represented by one Markdown file and the images it references. A Git diff gives the editor a chance to read that change before it leaves the machine.

## Inspect a candidate

```sh
git status --short
git diff --cached -- content/posts/git-as-a-content-management-system.md
```

## Follow the state

1. A local draft is editable.
2. A validated candidate has a build and a diff.
3. A commit gives the edit a permanent identifier.
4. A successful push requests a Pages build. The deployment has its own result.

Keep private drafts in the ignored local storage directory and review the committed paths before pushing.
