# Independent human review requirements

GitHub listed only `velouraa12-design` as collaborator, and that account authored PRs 1–3. Comments requesting an independent reviewer were posted to each PR. No eligible independent reviewer has been identified or formally assigned; no human review completion was reported. Owner must invite a separate qualified reviewer with minimal necessary private-repository access and then request review on PRs 1, 2, 3 and the new RLS experiment.

Reviewer must not have implemented the changes. Review auth, session threat model, rate limits, tenant-role binding and role escalation, RLS policies and ownership/bypass, security-definer functions, pooling, files and direct storage access, secrets, CI coverage, branch protection and production boundaries. Record findings, re-test fixes, and provide a human decision; no agent should approve its own work. Do not merge any PR while requirements are unmet.
