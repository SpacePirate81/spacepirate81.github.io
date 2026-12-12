## Standing Rule: Multi-Pass Review & Verification (Pre- and Post-Deployment)
Before and after deploying any change, run multiple independent fresh-context review and verification passes with the full project context - never rely on a single build pass:
1. Pre-deployment: run separate review and test passes checking code correctness, edge cases, integrations, and automated tests before merging or deploying.
2. Post-deployment: verify the live deployed app directly (responses, rendering, runtime errors, and end-to-end behavior) before calling the job done.
3. Never mark work done until both pre- and post-deployment checks pass; report any remaining issues plainly.
