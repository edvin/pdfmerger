# Test fixtures

Small PDFs used by the tests (`src/lib/inspect.test.ts` and `cargo test`).

| File | What it is |
|---|---|
| `valid.pdf` | A normal 6-page PDF |
| `empty.pdf` | 0 bytes |
| `text.pdf` | A plain text file named `.pdf` |
| `random.pdf` | Random bytes |
| `truncated.pdf` | `valid.pdf` cut in half |
| `no-trailer.pdf` | `valid.pdf` with its last 300 bytes removed |
| `garbled.pdf` | `valid.pdf` with 400 bytes zeroed in the middle (recoverable) |
| `encrypted-user.pdf` | AES-256, user password `secret` |
| `encrypted-owner.pdf` | AES-256, owner password only (opens without a password) |
