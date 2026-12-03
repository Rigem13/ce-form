# Backend

The backend serves the frontend and accepts inspection submissions:

- `GET /api/health` reports whether the server is running.
- `POST /api/inspections` accepts `multipart/form-data` using the form field names.

Run it from this directory with `npm install` followed by `npm start`. The server
listens on port `3000` by default; set `PORT` to use another port.

Submissions are stored in `data/inspections.json`. Uploaded photos are stored
separately in `uploads/` using generated filenames and are not exposed as static
files. Photos are limited to 10 MB and checked for supported image signatures.

For deployment, the repository's `render.yaml` configures a Render web service
with a persistent disk. `DATA_DIRECTORY` and `UPLOADS_DIRECTORY` override the
local storage locations; leave them unset for local development. The JSON store
is intended for a single server process, not a multi-instance service.
