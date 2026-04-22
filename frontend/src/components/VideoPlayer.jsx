import React, { useEffect, useMemo, useRef, useState } from "react";
import { getVideo } from "../services/api.js";

function guessCodec(mimeType) {
  // Backend stores content_type per chunk; keep a conservative default.
  // Most Chrome MediaRecorder outputs vp8/opus for webm.
  if (mimeType?.includes("codecs=")) return mimeType;
  return "video/webm;codecs=vp8,opus";
}

export default function VideoPlayer({ videoId }) {
  const videoRef = useRef(null);
  const mediaSourceRef = useRef(null);
  const sourceBufferRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [chunkCount, setChunkCount] = useState(0);
  const [appended, setAppended] = useState(0);
  const [error, setError] = useState("");

  const pct = useMemo(
    () => (chunkCount > 0 ? Math.round((appended / chunkCount) * 100) : 0),
    [chunkCount, appended]
  );

  async function loadAndPlay() {
    setError("");
    setLoading(true);
    setAppended(0);
    try {
      const data = await getVideo(videoId);
      const chunks = data?.chunks || [];
      setChunkCount(chunks.length);
      if (chunks.length === 0) {
        throw new Error("No chunks found for this video_id");
      }

      const firstMime = chunks[0]?.content_type || "video/webm";
      const mime = guessCodec(firstMime);
      if (!MediaSource.isTypeSupported(mime)) {
        throw new Error(`MediaSource does not support: ${mime}`);
      }

      // Reset element + MediaSource
      const ms = new MediaSource();
      mediaSourceRef.current = ms;

      const url = URL.createObjectURL(ms);
      if (videoRef.current) {
        videoRef.current.src = url;
      }

      await new Promise((resolve, reject) => {
        ms.addEventListener(
          "sourceopen",
          () => {
            try {
              const sb = ms.addSourceBuffer(mime);
              sb.mode = "sequence";
              sourceBufferRef.current = sb;
              resolve();
            } catch (e) {
              reject(e);
            }
          },
          { once: true }
        );
      });

      const sb = sourceBufferRef.current;
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i];
        const res = await fetch(c.url);
        if (!res.ok) throw new Error(`Failed fetching chunk ${i} (${res.status})`);
        const buf = await res.arrayBuffer();

        await new Promise((resolve, reject) => {
          const onEnd = () => {
            sb.removeEventListener("updateend", onEnd);
            resolve();
          };
          const onErr = () => {
            sb.removeEventListener("error", onErr);
            reject(new Error("SourceBuffer error while appending"));
          };
          sb.addEventListener("updateend", onEnd);
          sb.addEventListener("error", onErr, { once: true });
          try {
            sb.appendBuffer(buf);
          } catch (e) {
            sb.removeEventListener("updateend", onEnd);
            reject(e);
          }
        });

        setAppended((x) => x + 1);
      }

      mediaSourceRef.current?.endOfStream();
      await videoRef.current?.play();
    } catch (e) {
      setError(e?.message || "Playback failed");
    } finally {
      setLoading(false);
    }
  }

  // Cleanup object URL if needed.
  useEffect(() => {
    return () => {
      try {
        if (videoRef.current?.src?.startsWith("blob:")) {
          URL.revokeObjectURL(videoRef.current.src);
        }
      } catch {
        // ignore
      }
    };
  }, []);

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>Player</div>
          <div className="muted">
            Fetches ordered chunks from backend and appends via MediaSource.
          </div>
        </div>
        <div className="badge">
          <span>video_id</span>
          <b style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>
            {videoId || "-"}
          </b>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <video ref={videoRef} controls playsInline />
      </div>

      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button type="button" disabled={!videoId || loading} onClick={loadAndPlay}>
          Load & play
        </button>
        <div className="badge">
          <span>Appended</span>
          <b>
            {appended}/{chunkCount}
          </b>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="muted" style={{ marginBottom: 6 }}>
          Append progress ({pct}%)
        </div>
        <div className="progress">
          <div style={{ width: `${pct}%` }} />
        </div>
      </div>

      {error ? (
        <div
          className="card"
          style={{
            marginTop: 12,
            background: "rgba(239, 68, 68, 0.12)",
            borderColor: "rgba(239, 68, 68, 0.35)",
            padding: 12,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Playback error</div>
          <div className="muted">{error}</div>
        </div>
      ) : null}
    </div>
  );
}

