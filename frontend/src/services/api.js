import axios from "axios";

const baseURL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL,
  timeout: 60_000,
});

export async function uploadChunk({
  videoId,
  chunkId,
  chunkIndex,
  recordedTsMs,
  blob,
  contentType,
}) {
  const form = new FormData();
  form.append("video_id", videoId);
  form.append("chunk_id", chunkId);
  form.append("chunk_index", String(chunkIndex));
  form.append("recorded_ts_ms", String(recordedTsMs));
  if (contentType) form.append("content_type", contentType);
  form.append("file", blob, `${chunkIndex}.webm`);

  const res = await api.post("/upload-chunk", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export async function getVideo(videoId) {
  const res = await api.get(`/get-video/${encodeURIComponent(videoId)}`);
  return res.data;
}

