Always refer to CLAUDE.md as your main source of knowledge.

## Branching & Release Workflow

1. **BRF / BPP**: Start from a BRF/BPP (or Epic for large changes).
2. **Development Branch**: Branch based on the BPP or Epic.
3. **MR to `deploy`**: Open an MR from each completed branch to the `deploy` branch.
4. **AR & Tag**: When ready for deployment, create an AR with a code tag from `deploy` + the image ID from the deployed pipeline.
5. **Merge to `prod`**: After production deployment completes, merge `deploy` into `prod`.
