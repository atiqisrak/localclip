# Security Policy

## Supported versions

Only the latest release on `main` receives fixes.

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub's private reporting:
**Security tab → Report a vulnerability** on https://github.com/atiqisrak/localclip.

Include steps to reproduce, affected browser/OS, and impact. You can expect an acknowledgement within a week.

## Scope

localclip runs entirely in the browser. Of particular interest:

- Anything that causes user media or transcripts to leave the device
- XSS or injection through filenames, captions, or transcript text
- Tampering with model or WASM downloads
