# Deploying the API to Google Cloud Run

Frontend on Vercel, API on Cloud Run, PostgreSQL on Supabase, MongoDB on Atlas. One command deploys the API:

```bash
npm run deploy:api
```

It uploads `backend/`, builds its `Dockerfile` in Cloud Build (no Docker needed on your computer) and starts a new
revision with the variables of `backend/cloudrun.env.yaml`. Pending Prisma migrations run when the container starts; if one
fails, the revision does not start and the previous one keeps serving.

## Before the first deploy

1. **Supabase**: Connect > *Session pooler* gives the `DATABASE_URL` (port 5432). The direct connection is IPv6 only, which Cloud
   Run cannot reach. Add `?schema=public&sslmode=no-verify`: the traffic is encrypted, but the certificate is not checked,
   because Supabase signs it with its own authority and the driver rejects it with `sslmode=require`. The app does not use the
   Supabase Data API: keep it off, or at least never expose these tables to it (they include password hashes).
2. **MongoDB Atlas**: Supabase has no MongoDB, and the API does not start without it (card catalog, matches). Create a cluster,
   a database user with a long random password, and allow access from `0.0.0.0/0` (Cloud Run has no fixed IP address), so that
   password is the only barrier.
3. **SMTP** (password recovery only): any provider, port 587 or 465. Without it everything else works, and the failed
   mails show up in the logs.
4. **Google Cloud**: a project with billing enabled and the [gcloud CLI](https://cloud.google.com/sdk/docs/install).

   ```bash
   gcloud auth login
   gcloud config set project YOUR_PROJECT_ID
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
   ```

   New projects also need the build role on the default service account, or the build stops with `PERMISSION_DENIED`. The project
   number comes from `gcloud projects describe YOUR_PROJECT_ID --format="value(projectNumber)"`; the role takes a couple of minutes to apply.

   ```bash
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID --member=serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com --role=roles/run.builder
   ```

5. **Variables**: copy `backend/cloudrun.env.example.yaml` to `backend/cloudrun.env.yaml` and fill it in. That file is
   ignored by git and is not uploaded with the source code. Each deploy replaces all the variables of the service with the file.

Pick the same area for the three services. The command uses `us-east1`; to change it, edit `--region` in `deploy:api` of the root
`package.json`.

## After the first deploy

1. gcloud prints the service URL. `https://<service-url>/api/cards` must return the cards.
2. In Vercel, set `VITE_API_URL` to that URL and redeploy the frontend from a commit that has `frontend/src/shared/api/baseUrl.ts`
   (Vite reads the variable at build time).
3. **Register the `ADMIN_EMAILS` account at once.** Emails are not verified: whoever registers that address first gets the admin panel.

## If it fails

| Symptom | Cause |
| --- | --- |
| `PERMISSION_DENIED: Build failed because the default service account is missing required IAM permissions` | Grant `roles/run.builder` (step 4 above), wait a couple of minutes and deploy again |
| "Container failed to start" | Read the revision's logs: wrong `DATABASE_URL` or `MONGO_URI`, Atlas not allowing the connection, or a `JWT_SECRET` under 32 characters |
| `self-signed certificate in certificate chain` | `DATABASE_URL` lacks `sslmode=no-verify` |
| CORS errors in the browser | `CORS_ORIGIN` is not exactly the address of the frontend (one origin, no trailing slash) |

## Why these settings

- `--max-instances 1`: live games are in memory. **Do not raise it** without the Redis step of `PROGRESS.md`: two players of
  a room could land on different instances.
- `--timeout 3600`: Cloud Run closes a WebSocket after this long, 60 minutes at most. The client reconnects and gets the current state.
- `--min-instances 0`: nothing runs, or costs, while nobody is connected; the first visit then waits a few seconds. Unfinished
  games come back from MongoDB; waiting rooms do not.
- Avoid deploying during a match: the old revision keeps its open sockets for a while, so both copies would run the same game.

## Cost

Cloud Run bills while a request or a socket is open, and a tab left in the lobby keeps a socket open. The free tier covers 180,000
vCPU-seconds a month, about 50 hours with someone connected; after that it is about USD 0.09 per hour in `us-east1`, however many
players there are. `--min-instances 1` avoids the cold start for roughly USD 10 a month. The images of old deploys add up in Artifact Registry: delete them now and then.
Prices from [Cloud Run pricing](https://cloud.google.com/run/pricing), December 2026.

The variables, passwords included, are readable by whoever can view the service in the Google Cloud project. If more
people join it, move them to Secret Manager (`--set-secrets`).
