# Security Policy

## Supported versions

Security fixes are applied to the latest revision of the default branch.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository. Do not
publish credentials, personal documents, exploit details, or proof-of-concept
payloads in a public issue. If private reporting is unavailable, open a minimal
issue asking the maintainer for a private contact channel and omit technical
details until one is provided.

Include the affected commit, impact, reproduction steps, and any suggested
mitigation. Please allow the maintainer time to validate and address the report
before public disclosure.

## Operator responsibilities

Vakanzo is self-hosted. Operators are responsible for TLS termination, database
access controls and backups, OpenAI account security, dependency updates, log
retention, and compliance with privacy laws that apply to uploaded documents.

Never commit `.env`, database exports, logs, resumes, cover letters, API keys, or
session secrets. Rotate a credential immediately if it may have been exposed.
