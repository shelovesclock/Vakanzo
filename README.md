# Vakanzo

**A self-hosted AI workspace for tailoring resumes and cover letters to a specific vacancy — with transparent edits, privacy controls, and human approval before export.**

Vakanzo compares a resume with a job description, explains strengths and gaps, surfaces relevant ATS keywords, and proposes grounded improvements to the resume and cover letter.

It is deliberately designed as a review workflow, not an auto-apply system: users inspect and accept AI-generated changes before downloading the final DOCX documents.

<img src="./screenshots/vakanzo.jpg" alt="Vakanzo resume tailoring interface" width="100%">

> AI output can be inaccurate. Review every claim, date, metric, company name, and skill before sending an application.

## Product workflow

1. **Upload documents** — add a DOCX resume and, optionally, a cover letter template.
2. **Add a vacancy** — paste the job description or fetch it from an explicitly allowed URL.
3. **Understand the fit** — review strengths, gaps, suggestions, and relevant ATS keywords.
4. **Review AI changes** — inspect the before/after diff and accept only appropriate edits.
5. **Export documents** — download the accepted resume and cover letter as DOCX files.

## Key capabilities

- Compares a resume with a specific vacancy and provides an advisory fit score.
- Explains matching experience, missing requirements, and possible improvements.
- Tailors resume wording without intentionally inventing experience.
- Generates or adapts a cover letter for the vacancy.
- Shows word-level before/after changes before anything is accepted.
- Highlights ATS keywords for human review.
- Generates downloadable DOCX documents.
- Supports English, Spanish, Russian, Portuguese, and Belarusian.
- Works anonymously for a short session or with saved documents in an account.
- Can be deployed on infrastructure controlled by the operator.

## Responsible AI by design

Vakanzo treats the LLM as a suggestion engine rather than an autonomous decision-maker.

- **Human in the loop:** proposed changes remain reviewable before export.
- **Conservative generation:** prompts instruct the model not to invent employers, achievements, dates, metrics, or skills.
- **Transparent edits:** users can compare original and suggested wording.
- **Advisory scoring:** fit scores and gap analysis are not presented as hiring guarantees.
- **Data minimization:** LLM analysis results and job descriptions are not persisted after the response is returned.
- **Private deployment:** application data stays within the configured infrastructure apart from requests sent to the selected AI provider.
- **Constrained URL fetching:** remote vacancy fetching is disabled by default and protected against common SSRF risks when enabled.

These controls reduce risk but cannot guarantee that every AI-generated statement is accurate.

## How it works

```text
React client
     |
     v
Express API
     |
     +--> PostgreSQL / Drizzle ORM
     |
     +--> DOCX processing
     |      |- Mammoth
     |      `- docx
     |
     `--> OpenAI API
```

The React frontend handles document upload, comparison, review, and export. The Express API extracts text from DOCX files, manages document state in PostgreSQL, constructs the LLM requests, and generates the accepted documents.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript
- **Database:** PostgreSQL, Drizzle ORM
- **AI:** OpenAI API
- **Documents:** Mammoth, `docx`
- **Testing:** Vitest

## Requirements

- Node.js 20.19 or newer
- npm
- PostgreSQL 14 or newer
- An OpenAI API key with billing configured
- Docker with Compose, optional but convenient for local PostgreSQL

PostgreSQL 16 is provided in `compose.yaml`.

## Run locally

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/shilovpm/Vakanzo.git
   cd Vakanzo
   npm install
   ```

2. Start PostgreSQL with Docker:

   ```bash
   docker compose up -d postgres
   ```

   You can also use an existing PostgreSQL server and provide its connection string through `DATABASE_URL`.

3. Create the environment file:

   ```bash
   cp .env.example .env
   ```

4. Generate a session secret:

   ```bash
   openssl rand -hex 32
   ```

   Add the generated value to `SESSION_SECRET`, provide your `OPENAI_API_KEY`, and adjust `DATABASE_URL` if necessary.

   Never commit `.env`.

5. Create or update the database schema:

   ```bash
   npm run db:push
   ```

6. Start the development server:

   ```bash
   npm run dev
   ```

Open [http://localhost:5000](http://localhost:5000).

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `OPENAI_API_KEY` | Yes | — | Server-side OpenAI API key |
| `SESSION_SECRET` | Yes | — | Session encryption secret of at least 32 characters |
| `PORT` | No | `5000` | Application server port |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `TRUST_PROXY` | No | `false` | Enable behind exactly one trusted reverse proxy |
| `ALLOW_JOB_URL_FETCHING` | No | `false` | Enable server-side vacancy page fetching |
| `JOB_FETCH_ALLOWED_HOSTS` | No | Empty | Comma-separated hostname allowlist for vacancy fetching |

## Privacy and data lifecycle

Resumes and cover letters contain personal information. Self-hosting does not mean that documents remain entirely on the user's device.

- Document text and the job description are sent to the configured OpenAI API for analysis.
- Anonymous documents are stored in PostgreSQL for one hour.
- A cleanup task runs every 15 minutes to delete expired anonymous documents.
- Documents belonging to registered users remain stored until the operator or user deletes them.
- `DELETE /api/documents/me` deletes the authenticated user's saved documents.
- API response bodies are not written to application logs.
- LLM analysis results and job descriptions are not persisted after the response is returned.

Review the policies of your AI provider and hosting environment before processing real applicant data. Do not use production resumes in a development environment you do not control.

## Job URL fetching

Fetching arbitrary URLs from a server introduces SSRF risk, so the feature is disabled by default.

When explicitly enabled, Vakanzo:

- accepts only HTTP and HTTPS;
- blocks URLs containing credentials;
- blocks non-standard ports;
- rejects local, private, and link-local addresses;
- validates redirects;
- limits response size and request duration;
- accepts only HTML or text responses;
- can restrict requests to an explicit hostname allowlist.

For an internet-facing deployment, configure `JOB_FETCH_ALLOWED_HOSTS` with the job sites you intend to support.

DNS rebinding and third-party page behavior cannot be eliminated completely. Asking users to paste the job description remains the safest option.

## Production deployment

Install dependencies, apply the database schema, build the application, and start the production server:

```bash
npm ci
npm run db:push
npm run build
npm start
```

Place the application behind an HTTPS reverse proxy.

In production, the session cookie is marked `Secure`, so plain HTTP should only be used for local development. If one trusted proxy terminates TLS, set `TRUST_PROXY=true`.

Restrict PostgreSQL to the application network and ensure that `.env` is readable only by the application service account.

Rate limits are currently stored in process memory. Multi-instance deployments should replace the default limiter store with a shared store such as Redis.

## Useful commands

```bash
npm run dev       # Start the development server
npm run check     # Run TypeScript checks
npm test          # Run security-focused unit tests
npm run build     # Build the client and server
npm start         # Run the production build
npm run db:push   # Apply the Drizzle database schema
```

## Known limitations

- Input documents must be DOCX and no larger than 5 MB.
- Password reset and email verification are not implemented.
- Some job sites block automated requests.
- Job descriptions may always be pasted when URL fetching is unavailable.
- LLM output and fit scores are advisory.
- In-memory rate limiting is intended for a single application process.

## Security

The public release includes:

- input size limits;
- rate limiting;
- secure production cookies;
- session regeneration;
- same-origin checks;
- response security headers;
- SSRF controls;
- short retention for anonymous documents;
- secret-safe configuration.

See [SECURITY.md](SECURITY.md) for vulnerability reporting guidance.

## License

Vakanzo is available under the [MIT License](LICENSE). You may use, copy, modify, merge, publish, distribute, sublicense, and sell copies subject to the license notice and disclaimer.
