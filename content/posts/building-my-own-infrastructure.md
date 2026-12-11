---
title: "Building my own infrastructure."
slug: building-my-own-infrastructure
description: "A sample infrastructure inventory for a small self-hosted archive."
date: "2026-12-05"
updatedAt: "2026-12-08"
category: Infrastructure
tags: [self-hosted, networking]
draft: false
featured: false
language: en
---

*Demo article. All hosts and data are illustrative.*

## Start with an inventory

A useful inventory fits on one screen and records how to recover each part. The example uses reserved documentation names.

| Name | Role | Recovery |
| --- | --- | --- |
| `archive.example` | Static files | Rebuild from Git |
| `backup.example` | Snapshot storage | Restore a tested copy |
| `status.example` | Status document | Regenerate from the runbook |

## Read the path

![Diagram showing Markdown files moving through a static build into a public file archive](/media/building-my-own-infrastructure/build-path.png)

Use `du` to keep track of the artifact size.

```sh
du -sh apps/site/dist
```

## Test the restore

A backup earns its place when you can restore it. Compare the recovered directory with a fresh build from the same commit and record the result.
