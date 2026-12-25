---
paths:
  - 'supabase/**'
---

# The old server: a frozen folder

Nothing is added to `supabase/` and nothing in it is extended: the phone keeps the user's data and
computes the statistics (CLAUDE.md, "Who owns what"). Step 2a moves the exercise catalog and its
checks to `packages/shared`; step 2b removes the folder, its generators, tests and scripts, and this
rule with them. The later server of step 19 starts anew from
`docs/knowledge-map/decisions/account.md`; nothing here is its base.
