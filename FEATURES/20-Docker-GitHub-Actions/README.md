# 20. Docker and GitHub Actions

## Included implementation
- `source/Dockerfile`: Node.js 22 backend image with persistent SQLite data volume and health check.
- `source/docker-compose.yml`: local backend service and named database volume.
- `source/ci.yml`: CI workflow for backend syntax/feature tests, Flutter analyze/test, and Docker build.
- `source/.dockerignore`: excludes local secrets, caches, and databases.

## Use
From the repository root: `docker compose up --build`. Configure `backend/.env` from `backend/.env.example` before using authenticated or external-provider features.

## Status
Docker and CI configuration files are included in the project root and mirrored here for review. CI has not been run on GitHub from this environment.
