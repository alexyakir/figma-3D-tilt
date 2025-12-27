---
description: Refine project rules with diamond-grade quality - consolidate, compress, and crystallize learnings
---

# Refine Rules: Coal to Diamond

> **Rules are scarce and precious.** Every word must earn its place.
> Adding is easy. Consolidating is hard. **Prefer consolidation.**

## Anti-Bloat Guardrails

| Trigger | Action |
|---------|--------|
| Fits existing rule | **Sharpen**, don't add |
| Two rules overlap | **Merge** into one |
| Rule no longer applies | **Delete** |
| Too specific | **Generalize** or delete |
| File exceeds ~40 lines | **Compress** |
| Any dev/AI would already know this | **Skip** |

## Workflow

1. **Read** all `.agent/rules/*.md`
2. **Extract** durable, generalizable learnings from chat
3. **Classify** each:
   - Already covered? → Sharpen
   - Contradiction? → Replace
   - One-time fix? → Skip
   - Obvious to any dev/AI? → Skip
   - About WHERE something lives (location)? → Skip (locations change)
   - About HOW something behaves (principle)? → Add (justify)
4. **Apply** (delete → merge → sharpen → add)
5. **Sync** to both `.agent/rules/` AND `.cursor/rules/`
   ```bash
   cp .cursor/rules/project-rules.mdc .agent/rules/project-rules.md
   ```
6. **Audit**: No contradictions, no redundancy, <40 lines/file
