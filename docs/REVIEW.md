# Review policy

Every change is reviewed against this policy before it merges. The reviewer reports its findings and doesn't change any code.

## Passes

Make a separate pass over every change for each of these:

- **Bugs:** the code does what it's meant to, including when something goes wrong.
- **Security:** no secrets or personal data are exposed, and nobody can do what they shouldn't.
- **Matches spec.md and plan.md:** the change does what `docs/spec.md` and its own `docs/changes/<branch name>/plan.md` say, with nothing missing and nothing extra.
- **Follows STANDARDS.md:** the change's code and tests follow `docs/STANDARDS.md`.
- **Tests check what they claim:** each new or changed test asserts what its name, `docs/spec.md` and `docs/STATUS.md` say it checks, and would fail if that broke.
- **Described by spec.md:** flag any code that `docs/spec.md` doesn't describe, so the spec stays a full description of the product.

## Important

An Important finding must be fixed before the change merges. A finding is Important if the change breaks behavior that should work, leaks data or breaks a rule in AGENTS.md.

## Nits

A nit is a small point, such as style or naming, that doesn't block the merge. Report at most five per review.
