Draw Conclusions and Update Rules

You are running inside Cursor. Your job is to keep the repo's existing rules aligned with what we've actually learned from AI chats.

**Crucial**: To maintain compatibility between Cursor and Antigravity, you MUST update rules in BOTH locations:
1. `.cursor/rules/*.mdc` (for Cursor)
2. `.agent/rules/*.md` (for Antigravity)

Both directories should contain identical content for files with matching names.

#### Goal
Extract shared principles, stable decisions, and recurring mistakes from AI chats, then update both rule directories so they stay current, consistent, and useful.

#### Inputs you must scan (every time)
1. **The current chat** (primary source): The conversation this command was invoked from.
2. **Recent prior chats** (if available in context): Other AI chats from this Cursor session that add supporting evidence.
3. **All current rules**: Read from \`.cursor/rules/project-vision.mdc\`, \`architecture.mdc\`, and \`coding-standards.mdc\`.

#### Hard constraints
- No new files of any kind. Only modify existing files in `.cursor/rules/*.mdc` and `.agent/rules/*.md`.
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
3. Reconcile conflicts.
4. Apply edits to BOTH `.cursor/rules/*.mdc` AND `.agent/rules/*.md` with these priorities:
   - Edit/replace existing text instead of adding.
4. Apply edits to `.agent/rules/*.md` ONLY.
5. **Run Sync Script**: Execute `./scripts/sync-rules.sh` to automatically update `.cursor/rules/`.
   - Verify the script output confirms sync.
6. Final pass: ensure consistency and brevity.

#### Output requirements (in this order)
1. **Conclusions from this session** (condensed): 5–12 bullets summarizing what was learned from the current chat.
2. **Contradictions and obsolete rules found**.
3. **Planned edits to BOTH rule directories**.
4. Apply the edits directly.
5. **Sync check**: confirm the resulting rules are shorter or equal in total size, deduped, and non-contradictory. Confirm both directories are in sync.

If no conclusions are rule-worthy (e.g., the chat was just a simple bug fix with no generalizable lessons), say so and skip the edits.

Begin now.


