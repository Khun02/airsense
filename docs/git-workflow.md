# Git and GitHub workflow (Chapter 6)

```bash
git init -b main
git add .
git commit -m "Chapter 1: project plan"
# create an empty repo on github.com (no README), then:
git remote add origin https://github.com/<username>/airsense.git
git push -u origin main
```

Team rules
- One commit per chapter, message format `Chapter N: what changed`.
- Work on a branch (`git switch -c feature/alerts`), push it, open a pull request, and have a teammate review before merging to `main`.
- Pull before you start (`git pull`) so you don't edit stale code.
- Never commit `server/.env` (passwords, Gemini key) or `node_modules`. The `.gitignore` already blocks them. If a key is ever pushed, revoke it and create a new one.
