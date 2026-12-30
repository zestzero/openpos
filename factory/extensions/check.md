---
name: The check
does: says whether the project works, and is the only way into the main branch
kind: check
---
# The check

The command the project's instructions name for checking your work runs it here, and CI runs it again from a fresh copy. Red means no merge, whoever asks. A test
that fails now and then is a bug of its own: write it down, never run it again until it passes.

Run `mise run check` or `./scripts/check.sh` from the repo root. CI runs the same checks in `.github/workflows/ci.yml` and the OpenFactory standard in `.github/workflows/openfactory.yml`.

Tests run somewhere else, or changes wait in a queue? Say here how to start one and where to read the result.
