# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. Count failures that went away on a rerun too: a flaky test or check is something that went wrong.
2. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead. To tell whether a mistake has happened before, read the earlier sections of docs/STATUS.md and `git log`, not the other folders in `docs/changes/`. A mistake seen only once goes in the report to the person, not in a rule.
3. Remove anything out of date. Check each item docs/STATUS.md calls open or still to do against the code, and take off those that are done. The decisions in docs/spec.md are the project owner's: if one is out of date, tell the person rather than changing it.
4. Tell the person what you changed, what you suggest for docs/STANDARDS.md, and what you saw only once.
5. Improve this file, so that the next round makes a better change. Keep this as the last step.
