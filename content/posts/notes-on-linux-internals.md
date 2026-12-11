---
title: "Notes on Linux internals."
slug: notes-on-linux-internals
description: "A short demonstration of the process view Linux exposes through procfs."
date: "2026-12-10"
category: Linux
tags: [kernel, systems]
draft: false
featured: true
language: en
---

*Demo article.*

Process information is part of the interface between userspace and the Linux kernel. On a Linux system, procfs provides a convenient view of that information in a file-shaped form.

## A process in two views

`ps` formats an inventory for a human reader. The process status file contains individual fields in a form that also works for small scripts.

```bash
ps -p "$$" -o pid,ppid,comm
sed -n '1,8p' "/proc/$$/status"
```

### Why read both?

Start with a field that you can identify in each view, such as the parent process ID. Inspect one running shell at a time so both commands observe the same process.

## Record the surroundings

In a technical note, record the platform and kernel release alongside the output. That gives the next reader the context they need to compare results across systems.
