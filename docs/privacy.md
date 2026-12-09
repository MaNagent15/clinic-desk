# Privacy and health data

This is a demo with fictional data. Before any real patient data:

1. Legal review for Ontario PHIPA and federal PIPEDA; HIPAA if any US patients or US clinic.
2. A data processing agreement with every service that sees messages or voice: phone platform, Zernio, the LLM provider, hosting.
3. Check where each service stores data (country) and for how long.
4. Consent wording at the start of calls ("This call is answered by an automated assistant and recorded…") and in DMs.
5. Retention: decide and automate deletion (messages, transcripts, recordings).
6. Access: panel behind login; staff actions logged in `staff_actions`.

## What goes where (demo)

| Data | Stored in | Sent to |
|---|---|---|
| Call audio and transcript | phone platform, `calls` | LLM provider |
| Instagram DMs | Zernio, `messages` | LLM provider |
| Patient details | `patients` | nobody else |
| Staff alerts | `notifications` | Telegram (summary only, no full medical text) |

Never put real health data in git, logs, screenshots or the portfolio export.
