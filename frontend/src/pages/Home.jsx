import React, { useState } from "react";
import Recorder from "../components/Recorder.jsx";
import VideoPlayer from "../components/VideoPlayer.jsx";

export default function Home() {
  const [videoId, setVideoId] = useState("");

  return (
    <div className="container">
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>
          Live Video Streaming (Chunk Upload)
        </div>
        <div className="muted">
          Record in the browser, upload 2–5s chunks to FastAPI, store in S3 + DynamoDB,
          then play back by fetching ordered chunks.
        </div>
      </div>

      <div className="row">
        <Recorder onVideoId={setVideoId} />
        <VideoPlayer videoId={videoId} />
      </div>

      <div style={{ marginTop: 16 }} className="card">
        <div style={{ fontWeight: 800, marginBottom: 8 }}>Tip</div>
        <div className="muted">
          Keep this page open while recording so the browser can upload chunks in the
          background. The backend supports out-of-order uploads; ordering is based on{" "}
          <code>recorded_ts_ms</code> then <code>chunk_index</code>.
        </div>
      </div>
    </div>
  );
}

