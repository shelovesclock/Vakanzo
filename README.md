# Vakanzo

Vakanzo is a self-hosted job application assistant. It compares a resume with a
vacancy, explains strengths and gaps, and uses an LLM to tailor the resume and a
cover letter without intentionally inventing experience.

Users can review a before/after diff, inspect ATS keywords, accept individual
results, and download the tailored documents as DOCX files. The interface is
available in English, Spanish, Russian, Portuguese, and Belarusian.

> AI output can be inaccurate. Review every claim, date, metric, company name,
> and skill before sending an application.

## What it can do

- Upload a DOCX resume and an optional DOCX cover letter template.
- Accept a pasted job description or, when explicitly enabled, fetch one from a URL.
- Produce a conservative resume-to-vacancy fit score with strengths, gaps, and suggestions.
- Tailor resume wording and generate or adapt a cover letter.
- Show word-level changes and ATS keywords before anything is accepted.
- Download accepted results as clean DOCX documents.
- Work anonymously for a short session or save documents in an account.
- Run entirely on infrastructure controlled by the operator, apart from the configured OpenAI API.

## How it works

The React frontend sends documents to an Express API. The API extracts text from
DOCX files, stores document state in PostgreSQL, and sends the resume, cover
letter, and job description to OpenAI. Drizzle ORM manages the database schema.

```text
Browser -> Express API -> PostgreSQL
                    `-> OpenAI API
```

Main technologies: React, TypeScript, Vite, Express, PostgreSQL, Drizzle ORM,
OpenAI, Tailwind CSS, Mammoth, and `docx`.

## Privacy model

Resumes and cover letters contain personal data. A self-hosted deployment does
not mean that documents stay on the user's device:

- Document text and the job description are sent to the configured OpenAI API for analysis.
- Anonymous documents are stored in PostgreSQL for one hour and deleted by a cleanup task that runs every 15 minutes.
- Documents belonging to registered users remain in PostgreSQL until the operator or user deletes them.
- `DELETE /api/documents/me` deletes the authenticated user's saved documents.
- API response bodies are not written to application logs.
- The application does not persist LLM analysis results or job descriptions after returning the response.

Review the policies of your AI provider and hosting environment before processing
real applicant data. Do not use production resumes in a development environment
you do not control.

## Requirements

- Node.js 20.19 or newer
- npm
- PostgreSQL 14 or newer (PostgreSQL 16 is provided in `compose.yaml`)
- An OpenAI API key with billing configured
- Docker with Compose, optional but convenient for local PostgreSQL

## Run locally

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/shelovesclock/Vakanzo.git
   cd Vakanzo
   npm install
   ```

2. Start PostgreSQL. With Docker:

   ```bash
   docker compose up -d postgres
   ```

   You can instead use an existing PostgreSQL server and change `DATABASE_URL`.

3. Create the environment file:

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

   Put the generated value in `SESSION_SECRET`, add your `OPENAI_API_KEY`, and
   adjust `DATABASE_URL` if needed. Never commit `.env`.

4. Create or update the database schema:

   ```bash
   npm run db:push
   ```

5. Start the development server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:5000](http://localhost:5000).

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string. |
| `OPENAI_API_KEY` | Yes | — | Server-side OpenAI API key. Never expose it to the client. |
| `SESSION_SECRET` | Yes | — | At least 32 characters; generate a random value. |
| `PORT` | No | `5000` | HTTP server port. |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production`. |
| `TRUST_PROXY` | No | `false` | Set to `true` behind exactly one trusted reverse proxy. |
| `ALLOW_JOB_URL_FETCHING` | No | `false` | Enables server-side job page fetching. Pasting remains available. |
| `JOB_FETCH_ALLOWED_HOSTS` | No | empty | Optional comma-separated hostname allowlist for URL fetching. |

## Job URL fetching

Fetching arbitrary URLs from a server is an SSRF risk, so it is disabled by
default. When enabled, Vakanzo accepts only HTTP(S), blocks credentials,
non-standard ports, local/private/link-local addresses and unsafe redirects,
limits response size and time, and accepts only HTML or text.

For an internet-facing deployment, also set `JOB_FETCH_ALLOWED_HOSTS` to the job
sites you intend to support. DNS rebinding and third-party page behavior can
never be eliminated completely; leaving URL fetching disabled and asking users
to paste the description is the safest mode.

## Production deployment

Install production and build dependencies, apply the schema, build, and start:

```bash
npm ci
npm run db:push
npm run build
npm start
```

Place the app behind an HTTPS reverse proxy. In production the session cookie is
`Secure`, so plain HTTP should only be used for local development. If a single
trusted proxy terminates TLS, set `TRUST_PROXY=true`. Restrict PostgreSQL to the
application network and keep `.env` readable only by the service account.

Rate limits are stored in process memory. Multi-instance deployments should
replace the default limiter store with a shared store such as Redis.

## Useful commands

```bash
npm run dev       # development server with Vite
npm run check     # TypeScript checks
npm test          # security-focused unit tests
npm run build     # production client and server build
npm start         # run the production build
npm run db:push   # apply the Drizzle schema
```

## Known limitations

- Input documents must be DOCX and no larger than 5 MB.
- Password reset and email verification are not implemented.
- Some job sites block automated requests; paste the description when fetching fails.
- LLM output and fit scores are advisory, not hiring or career guarantees.
- In-memory rate limiting is intended for a single application process.

## Security

The public release includes input size limits, rate limiting, secure production
cookies, session regeneration, same-origin checks, response security headers,
SSRF controls, short anonymous-data retention, and secret-safe configuration.
See [SECURITY.md](SECURITY.md) for reporting guidance.

## License

Vakanzo is available under the [MIT License](LICENSE). You may use, copy,
modify, merge, publish, distribute, sublicense, and sell copies subject to the
license notice and disclaimer.
