Draw Conclusions and Update Rules

You are running inside Cursor. Your job is to keep the repo's existing `.cursor/rules/*.mdc` aligned with what we've actually learned from AI chats.

#### Goal
Extract shared principles, stable decisions, and recurring mistakes from AI chats, then update `.cursor/rules/` so the rules stay current, consistent, and useful.

#### Inputs you must scan (every time)
1. **The current chat** (primary source): The conversation this command was invoked from. This is typically a just-completed productive session the user wants to preserve.
2. **Recent prior chats** (if available in context): Other AI chats from this Cursor session that add supporting evidence.
3. **All current `.cursor/rules/*.mdc`**: The existing rules to reconcile against.

The current chat is always available—proceed with at least that. Prior chats add context but are not required. If only the current chat is available, extract what you can from it.

#### Hard constraints
- No new files of any kind. Only modify existing `.cursor/rules/*.mdc`.
- Implementation-free rule text only: simple, fluent human language. No code. No repo-specific incidents. No long examples.
- Prefer general, durable guidance over one-off details.
- Keep the rule set shorter over time, not longer: merge, compress, and delete redundancy.

#### What to extract from chats (current + prior)
- Principles: repeated "how we do things here".
- Decisions: stable choices that should guide future work.
- Heuristics: decision tests ("if X, do Y; otherwise Z").
- Mistakes/failure modes: patterns that led to regressions or confusion.
- Contradictions: between chats, or between chats and the current rules.
- Obsolete guidance: rules that no longer match how we want to work.
- User corrections: anything the user explicitly corrected or pushed back on—these are high-signal.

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
1. **Conclusions from this session** (condensed): 5–12 bullets summarizing what was learned from the current chat (and prior chats if available).
2. **Contradictions and obsolete rules found**:
   - What conflicted or became irrelevant
   - What will be removed or rewritten
   - What the final direction is (briefly)
3. **Planned edits to `.cursor/rules/`**:
   - For each file: which sections will change and whether it's add/rewrite/delete (plain language).
4. Apply the edits directly (no new files).
5. **Sync check**: confirm the resulting rules are shorter or equal in total size, deduped, and non-contradictory.

If no conclusions are rule-worthy (e.g., the chat was just a simple bug fix with no generalizable lessons), say so and skip the edits.

Begin now.


