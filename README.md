## Live Video Streaming (Chunk Upload) — React + FastAPI + AWS (S3/DynamoDB/CloudWatch)

This project implements a **chunk-based “live upload” video recorder** in the browser:

- **Frontend (React)** records using `MediaRecorder`, splits into **2–5s chunks**, and uploads each chunk **asynchronously** with **retry**.
- **Backend (FastAPI)** receives chunks via REST, uploads each chunk to **S3**, stores metadata in **DynamoDB**, and exposes an API to fetch chunks **in correct order** for playback.
- **Playback** uses **MediaSource** to append ordered chunks in sequence.

> Note: This is chunk-upload “streaming”. It’s not HLS packaging; HLS can be added later (optional enhancement).

---

## Project structure

### Backend

`backend/app/`

- `main.py`
- `routes/`
  - `upload.py` (`POST /upload-chunk`)
  - `stream.py` (`GET /get-video/{video_id}`)
- `services/`
  - `s3_service.py`
  - `dynamodb_service.py`
  - `ordering_service.py`
- `models/video.py`
- `utils/logger.py`
- `config.py`

### Frontend

`frontend/src/`

- `components/`
  - `Recorder.jsx`
  - `VideoPlayer.jsx`
- `pages/Home.jsx`
- `services/api.js`

---

## AWS prerequisites

### 1) S3 bucket

Create an S3 bucket (any name), and ensure your AWS credentials allow:

- `s3:PutObject` on `videos/*`
- `s3:GetObject` for presigned downloads

### 2) DynamoDB table

Create a table (default name used by `.env.example`: `VideoChunks`) with:

- **Partition key**: `video_id` (String)
- **Sort key**: `sort_key` (String)

Each uploaded chunk inserts an item like:

- `video_id`: session id (string)
- `sort_key`: `T<recorded_ts_ms>#I<chunk_index>#C<chunk_id>` (lexicographically sortable)
- `chunk_id`, `chunk_index`, `recorded_ts_ms`, `s3_key`, `content_type`, `size_bytes`

This supports **out-of-order uploads** because ordering is derived from `recorded_ts_ms` then `chunk_index`.

### 3) CloudWatch (optional)

If you set `CLOUDWATCH_LOG_GROUP`, logs are shipped to CloudWatch via `watchtower`.

---

## Backend setup (FastAPI)

### 1) Create env file

Copy:

- `backend/.env.example` → `backend/.env`

Fill in:

- `S3_BUCKET_NAME`
- `DYNAMODB_TABLE`
- AWS credentials (or rely on standard AWS env/credentials chain)

### 2) Install and run

From `backend/`:

```bash
python -m venv .venv
./.venv/Scripts/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Health check:

- `GET http://localhost:8000/health`

---

## Frontend setup (React)

### 1) Create env file

Copy:

- `frontend/.env.example` → `frontend/.env`

Set:

- `VITE_API_BASE_URL=http://localhost:8000`

### 2) Install and run

From `frontend/`:

```bash
npm install
npm start
```

Open:

- `http://localhost:5173`

---

## API usage

### Upload chunk

`POST /upload-chunk` as `multipart/form-data`:

- `file`: blob (webm)
- `video_id`: string
- `chunk_id`: string (client-generated UUID; optional)
- `chunk_index`: int (0..n)
- `recorded_ts_ms`: int (client timestamp)
- `content_type`: optional

### Get ordered chunks for playback

`GET /get-video/{video_id}` returns:

- `chunks[]` ordered by `recorded_ts_ms` then `chunk_index`
- each chunk includes a **presigned S3 URL**

---

## Testing instructions (step-by-step)

### 1) Start backend

From `backend/`:

```bash
python -m venv .venv
./.venv/Scripts/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Confirm it’s up:

- `GET http://localhost:8000/health`

### 2) Start frontend

From `frontend/`:

```bash
npm install
npm start
```

Open:

- `http://localhost:5173`

### 3) Test record → chunk upload

- Click **Start recording**
- Wait ~10–15 seconds so multiple chunks are produced
- Click **Stop**
- Ensure the Recorder shows **Uploaded** increasing and **Failed = 0**

### 4) Verify S3

In your bucket, look for:

- `videos/<video_id>/000000000_<chunk_id>.webm`
- `videos/<video_id>/000000001_<chunk_id>.webm`
- ...

### 5) Verify DynamoDB

In the DynamoDB table:

- Partition key `video_id` = the session id shown in the UI
- Items have a `sort_key` like `T0000000000000#I000000000#C...`

### 6) Test playback

- Click **Load & play**
- The player will fetch `/get-video/<video_id>` and append chunks in order

---

## Debugging tips

- **CORS errors**: ensure `backend/.env` has `CORS_ORIGINS=http://localhost:5173` and restart backend.
- **AWS config missing**: if you hit upload/playback without AWS vars set, you’ll see:
  - `S3_BUCKET_NAME_not_configured` or `DYNAMODB_TABLE_not_configured`
- **AccessDenied on S3/DynamoDB**: your IAM user/role needs permissions for `s3:PutObject`, `s3:GetObject`, and DynamoDB `PutItem`/`Query`.
- **Playback fails with codec error**: MediaSource support depends on browser/codec. Use Chrome and keep `video/webm` output.
- **Presigned URL 403**: check system clock skew + bucket policy + correct region.

---

## Notes / best practices

- **Retries**: frontend uses exponential backoff on failed uploads (configurable).
- **Out-of-order**: safe by design; chunk ordering is metadata-driven.
- **Security**: for production, add JWT auth + tighten CORS + S3 bucket policies.
- **Scale**: you can add pagination in DynamoDB query if videos are very long.

