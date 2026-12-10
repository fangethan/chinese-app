# How changes get into HoneyTalk

Every change, by a person or an AI, goes through a pull request. Nobody pushes to `master` directly; GitHub
blocks it, and so does the local pre-push hook.

## The flow

1. **Branch** from an up-to-date `master`: `git checkout master && git pull && git checkout -b <type>/<short-name>`
   (types: `feat/`, `fix/`, `content/`, `ci/`, `chore/`, `docs/`).
2. **Commit** small, focused commits. Stage files by name (`git add <paths>`), never `git add .` or `-A`,
   so nobody else's unfinished work is swept in.
3. **Push the branch** (`git push -u origin <branch>`); the pre-push hook runs `npm run verify` first.
4. **Open a PR** (`gh pr create --fill`), filling in the template.
5. **Checks run on the PR**, and all must pass before merging:
   - **CI**: typecheck, lint, content in sync, all tests.
   - **CodeQL**: security scan of the code.
   - **Dependency review**: no new dependency with a known high or critical vulnerability.
   - **Claude review** (advisory): security and privacy, CI status, correctness, code quality, ending in a verdict.
     Fix what it finds or reply to it. Copilot or any other reviewer can be requested on the PR too.
6. **Squash-merge** on GitHub (`gh pr merge --squash --delete-branch`). The PR becomes one commit on `master`.
7. **Ship to the phone**: `npm run release`. It builds from a clean copy of GitHub's `master`, so only merged code
   ships, whatever branch you're on. Native changes (`app.json`, `modules/`, new native packages) need
   `npm run install:phone` instead (also built from merged `master`).

## Quality bar

- Tests first: new behaviour comes with a test that failed before the change.
- Keep the codebase consistently clean: refine nearby code you touch, remove dead code, follow existing patterns.
- No secrets or personal details in the repo (emails, device names, Tailscale names/IPs, signing keys).
  GitHub secret scanning with push protection is on and will block a push that contains a known secret.

## One-time setup for the Claude review

The review runs on the repo owner's Claude subscription, so there's no extra cost or account:

1. Install the Claude GitHub App on this repository: https://github.com/apps/claude
2. In a terminal, run `claude setup-token` and copy the token it prints.
3. On GitHub: Settings → Secrets and variables → Actions → New repository secret,
   name `CLAUDE_CODE_OAUTH_TOKEN`, paste the token.

Until then, the Claude review job skips itself and the other checks still run.
