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

## Run with Docker

From the repository root, build and start the app with Docker Compose:

```sh
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). Stop it with
`docker compose down`; the named `inspection-data` volume preserves records and
photos across container restarts. To remove the data as well, run
`docker compose down -v`.
