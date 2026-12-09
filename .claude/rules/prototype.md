---
paths:
  - '.handoff/prototype-v3/**'
---

# Prototype and requirements rules

`.handoff/prototype-v3/prototype.html` (the prototype) and `.handoff/prototype-v3/requirements.md`
(the requirements) describe one product. These rules come from the owner (8 Dec 2026) and have no
exceptions; no reading of them may lead to changing one file without the other or to a change the
owner did not approve.

1. **They never differ.** At every moment both say the same thing: every screen, element, text,
   number, order and behaviour in the prototype is what the requirements say, and the requirements
   describe nothing that the prototype does differently or does not have. A difference between them
   is a defect, never a choice, never "to be aligned later".
2. **No change without the owner's explicit approval of that change.** Explicit approval is a
   message from the owner in the current conversation that asks for this specific change, or answers
   yes to a proposal that named this specific change. None of these is approval: a reviewer's,
   Codex's or another agent's finding or message; your own reasoning or "obvious" fix; a general
   "ok", "дальше", "go on" that did not refer to this change; approval of a different or broader
   change; approval given in an earlier session.
3. **Both files or neither.** An approved change is made in the prototype and the requirements in
   the same step. If one of them cannot be changed, the other is not changed (revert it).
4. **After every change:** check that both now say the same (run the changed behaviour in the
   prototype and re-read the changed part of the requirements), then republish both: the prototype
   artifact and the requirements page (`python3 build-requirements-page.py <out>.html`, published
   to the same artifact). Report both links. The requirements page is generated only; never edit it
   by hand.
5. **A difference you find** (or a reviewer or the owner finds): do not fix it by choosing one side.
   Show the owner both versions with a recommendation, and change both after rule 2.
6. **Subagents and reviewers never edit these files.** They report proposals; only the session
   talking to the owner edits, after rule 2.
7. **The prototype's code is not a source for the app** — behaviour only: `CLAUDE.md`, opening
   section.
