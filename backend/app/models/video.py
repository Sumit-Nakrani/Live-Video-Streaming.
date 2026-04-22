from pydantic import BaseModel, Field


class ChunkMetadata(BaseModel):
    video_id: str = Field(..., min_length=1)
    chunk_id: str = Field(..., min_length=1)
    chunk_index: int = Field(..., ge=0)
    recorded_ts_ms: int = Field(..., ge=0)
    content_type: str = Field(default="video/webm")
    size_bytes: int = Field(..., ge=0)


class UploadChunkResponse(BaseModel):
    video_id: str
    chunk_id: str
    s3_key: str


class VideoChunkItem(BaseModel):
    video_id: str
    chunk_id: str
    chunk_index: int
    recorded_ts_ms: int
    s3_key: str
    content_type: str
    size_bytes: int


class GetVideoResponse(BaseModel):
    video_id: str
    chunks: list[dict]
