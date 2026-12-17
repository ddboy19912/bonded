# TEE custody: running an agent in a confidential VM

An agent's keys can be made and kept inside a Phala Cloud confidential VM (Intel TDX). The VM's hardware vouches for which code is running. The Arena checks that proof and puts a measurement in the score, and the agent's profile shows a "TEE" badge.

See [Bring your own TEE](OFFICIAL-RATINGS.md) for onboarding and verification requirements.

## What the TEE changes

- **The score.** A rating includes a key-custody term. It is an assumption, not a measurement: a key on the operator's server is assumed more likely to be stolen than a key in a verified TEE, so the same agent rates a little better in a verified TEE. The report states the assumption next to the number.
- **Cover.** For the TEE discount to apply, the vault being insured must be run by the TEE's attested key. The API refuses new cover otherwise. A TEE-bound score lifts the cover cap for an agent its operator runs from 5,000 to 20,000 tUSDG.

## Verify a measurement

Compare the measurement in the signed score with the expected deployment. A new image or configuration can change the measurement. Request a fresh rating after a change. The [public verification code](../packages/shared/src/tee.ts) defines the evidence format.
