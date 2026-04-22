import React, { useEffect, useMemo, useRef, useState } from "react";
import { uploadChunk } from "../services/api.js";

function uuid() {
  // Good enough for client chunk IDs; server accepts any string.
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function withRetry(fn, { retries = 4, baseDelayMs = 500 } = {}) {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn(attempt);
    } catch (e) {
      attempt += 1;
      if (attempt > retries) throw e;
      const jitter = Math.floor(Math.random() * 150);
      const delay = baseDelayMs * 2 ** (attempt - 1) + jitter;
      await sleep(delay);
    }
  }
}

function pickMimeType() {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

export default function Recorder({ onVideoId }) {
  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  const [videoId, setVideoId] = useState(() => uuid());
  const [status, setStatus] = useState("idle"); // idle | recording | stopping
  const [chunkMs, setChunkMs] = useState(3000);

  const [chunkIndex, setChunkIndex] = useState(0);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [inFlight, setInFlight] = useState(0);
  const [lastError, setLastError] = useState("");

  const mimeType = useMemo(() => pickMimeType(), []);

  useEffect(() => {
    onVideoId?.(videoId);
  }, [videoId, onVideoId]);

  async function start() {
    setLastError("");
    setFailedCount(0);
    setUploadedCount(0);
    setChunkIndex(0);

    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    streamRef.current = stream;

    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
    }

    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = async (ev) => {
      const blob = ev.data;
      if (!blob || blob.size === 0) return;

      // Capture values at the time the chunk was produced.
      const thisIndex = chunkIndexRef.current;
      const thisVideoId = videoIdRef.current;
      const recordedTsMs = Date.now();
      const chunkId = uuid();

      chunkIndexRef.current += 1;
      setChunkIndex(chunkIndexRef.current);

      setInFlight((x) => x + 1);
      try {
        await withRetry(
          () =>
            uploadChunk({
              videoId: thisVideoId,
              chunkId,
              chunkIndex: thisIndex,
              recordedTsMs,
              blob,
              contentType: blob.type || mimeType || "video/webm",
            }),
          { retries: 4, baseDelayMs: 600 }
        );
        setUploadedCount((x) => x + 1);
      } catch (e) {
        setFailedCount((x) => x + 1);
        setLastError(
          e?.response?.data?.detail ||
            e?.message ||
            "Chunk upload failed (after retries)"
        );
      } finally {
        setInFlight((x) => x - 1);
      }
    };

    recorder.onerror = (e) => {
      setLastError(e?.error?.message || "Recorder error");
    };

    recorder.start(chunkMs);
    setStatus("recording");
  }

  async function stop() {
    setStatus("stopping");
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      // ignore
    }
    try {
      streamRef.current?.getTracks()?.forEach((t) => t.stop());
    } finally {
      streamRef.current = null;
      mediaRecorderRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setStatus("idle");
    }
  }

  // Refs to avoid stale closure for chunkIndex/videoId in ondataavailable.
  const chunkIndexRef = useRef(chunkIndex);
  const videoIdRef = useRef(videoId);
  useEffect(() => {
    chunkIndexRef.current = chunkIndex;
  }, [chunkIndex]);
  useEffect(() => {
    videoIdRef.current = videoId;
  }, [videoId]);

  const totalProduced = chunkIndex;
  const uploadPct =
    totalProduced > 0 ? Math.round((uploadedCount / totalProduced) * 100) : 0;

  const canStart = status === "idle";
  const canStop = status === "recording";

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>Recorder</div>
          <div className="muted">
            MediaRecorder chunks are uploaded to the backend (out-of-order safe).
          </div>
        </div>
        <div className="badge">
          <span>Status</span>
          <b>{status}</b>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <label className="muted">Video session ID</label>
        <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
          <input value={videoId} readOnly />
          <button
            type="button"
            disabled={status !== "idle"}
            onClick={() => {
              const next = uuid();
              setVideoId(next);
              onVideoId?.(next);
            }}
          >
            New
          </button>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <label className="muted">Chunk duration (ms)</label>
        <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
          <input
            type="number"
            min={1000}
            max={10000}
            step={500}
            value={chunkMs}
            disabled={status !== "idle"}
            onChange={(e) => setChunkMs(Number(e.target.value))}
          />
          <div className="badge">
            <span>MIME</span>
            <b style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }}>
              {mimeType || "auto"}
            </b>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <video ref={videoRef} playsInline muted />
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button type="button" disabled={!canStart} onClick={start}>
          Start recording
        </button>
        <button type="button" disabled={!canStop} onClick={stop}>
          Stop
        </button>
      </div>

      <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
        <div className="row" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          <div className="badge">
            <span>Produced</span>
            <b>{totalProduced}</b>
          </div>
          <div className="badge">
            <span>Uploaded</span>
            <b>{uploadedCount}</b>
          </div>
          <div className="badge">
            <span>In-flight</span>
            <b>{inFlight}</b>
          </div>
          <div className="badge">
            <span>Failed</span>
            <b>{failedCount}</b>
          </div>
        </div>

        <div>
          <div className="muted" style={{ marginBottom: 6 }}>
            Upload completion ({uploadPct}%)
          </div>
          <div className="progress">
            <div style={{ width: `${uploadPct}%` }} />
          </div>
        </div>

        {lastError ? (
          <div
            className="card"
            style={{
              background: "rgba(239, 68, 68, 0.12)",
              borderColor: "rgba(239, 68, 68, 0.35)",
              padding: 12,
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Last error</div>
            <div className="muted">{lastError}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

