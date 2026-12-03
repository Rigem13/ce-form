# ce-form

QualityFirst pre-pour inspection form with a Node.js backend.

## Run locally

```sh
cd backend
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). The backend serves the
frontend and saves submissions to `backend/data/inspections.json`; uploaded
photos are kept in `backend/uploads/`.

See [backend/README.md](backend/README.md) for API and storage details.

## Deploy to Render

The repository includes a Render Blueprint in `render.yaml`. In Render, choose
**New → Blueprint**, connect this GitHub repository, and deploy the `ce-form`
service. The Blueprint builds and runs the backend and attaches a persistent
disk for inspection records and photos. The configured Starter plan and disk
may incur hosting charges.
