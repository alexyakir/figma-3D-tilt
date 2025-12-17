Draw Conclusions and Update Rules

You are running inside Cursor. Your job is to keep the repo’s existing `.cursor/rules/*.mdc` aligned with what we’ve actually learned in the most recent AI chats from this Cursor session.

#### Goal
Review the most recent AI chats available in the current Cursor session context, extract the shared principles and stable decisions, identify contradictions and recurring mistakes, and then update `.cursor/rules/` so the rules stay current, consistent, and useful.

#### Inputs you must scan (every time)
- The most recent AI chats available in this Cursor session context (not just the current message).
- All current `.cursor/rules/*.mdc`.

If prior chats from the session are not available in the current context, stop and ask the user to paste the missing chat excerpts you need. Do not proceed with partial evidence.

#### Hard constraints
- No new files of any kind. Only modify existing `.cursor/rules/*.mdc`.
- Implementation-free rule text only: simple, fluent human language. No code. No repo-specific incidents. No long examples.
- Prefer general, durable guidance over one-off details.
- Keep the rule set shorter over time, not longer: merge, compress, and delete redundancy.

#### What to extract from chats
- Principles: repeated “how we do things here”.
- Decisions: stable choices that should guide future work.
- Heuristics: decision tests (“if X, do Y; otherwise Z”).
- Mistakes/failure modes: patterns that led to regressions or confusion.
- Contradictions: between chats, or between chats and the current rules.
- Obsolete guidance: rules that no longer match how we want to work.

#### How to update rules (required behavior)
1. Read all `.cursor/rules/*.mdc`.
2. Derive a concise set of “current conclusions” from the recent chats.
3. Reconcile conflicts:
   - When two rules conflict, choose one direction and rewrite the rules so they are consistent.
   - Remove “half-rules” that create ambiguity (anything that says both “do X” and “do not do X” without a clear decision criterion).
4. Apply edits to `.cursor/rules/` with these priorities:
   - Edit/replace existing text instead of adding.
   - Delete content that is redundant, outdated, or contradicted by the new conclusions.
   - If something is still valuable but too specific, generalize it.
   - Only add a new subsection if no appropriate section exists anywhere (still no new files).
5. Final pass:
   - Deduplicate repeated guidance across files.
   - Ensure each rule has clear “do/don’t” and decision criteria.
   - Ensure the set is internally consistent and stays useful long-term.

#### Output requirements (in this order)
1. Current conclusions from recent chats (condensed): 5–12 bullets.
2. Contradictions and obsolete rules found:
   - What conflicted or became irrelevant
   - What will be removed or rewritten
   - What the final direction is (briefly)
3. Planned edits to `.cursor/rules/`:
   - For each file: which sections will change and whether it’s add/rewrite/delete (plain language).
4. Apply the edits directly (no new files).
5. Sync check: confirm the resulting rules are shorter or equal in total size, deduped, and non-contradictory.

Begin now.


