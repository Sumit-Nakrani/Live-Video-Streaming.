from __future__ import annotations

import uuid

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.models.video import UploadChunkResponse
from app.services.dynamodb_service import DynamoDBService
from app.services.s3_service import S3Service
from app.utils.logger import log

router = APIRouter()


def _require_aws_config() -> tuple[str, str]:
    if not settings.s3_bucket_name:
        raise HTTPException(status_code=500, detail="S3_BUCKET_NAME_not_configured")
    if not settings.dynamodb_table:
        raise HTTPException(status_code=500, detail="DYNAMODB_TABLE_not_configured")
    return settings.s3_bucket_name, settings.dynamodb_table


@router.post("/upload-chunk", response_model=UploadChunkResponse)
async def upload_chunk(
    file: UploadFile = File(...),
    video_id: str = Form(...),
    chunk_id: str | None = Form(None),
    chunk_index: int = Form(...),
    recorded_ts_ms: int = Form(...),
    content_type: str | None = Form(None),
):
    """
    Receives a small media chunk (2-5s), stores it in S3, and stores metadata in DynamoDB.
    Out-of-order uploads are safe because ordering uses recorded_ts_ms + chunk_index.
    """
    if not video_id:
        raise HTTPException(status_code=400, detail="video_id_required")

    resolved_chunk_id = chunk_id or str(uuid.uuid4())
    resolved_content_type = content_type or (file.content_type or "video/webm")

    body = await file.read()
    if not body:
        raise HTTPException(status_code=400, detail="empty_chunk")

    bucket, table = _require_aws_config()
    s3 = S3Service()
    ddb = DynamoDBService(table_name=table)

    s3_key = f"videos/{video_id}/{chunk_index:09d}_{resolved_chunk_id}.webm"

    log.info(
        "upload_chunk_received",
        extra={
            "video_id": video_id,
            "chunk_id": resolved_chunk_id,
            "chunk_index": chunk_index,
            "recorded_ts_ms": recorded_ts_ms,
            "size_bytes": len(body),
            "content_type": resolved_content_type,
        },
    )

    await run_in_threadpool(
        s3.put_object,
        bucket=bucket,
        key=s3_key,
        body=body,
        content_type=resolved_content_type,
        metadata={
            "video_id": video_id,
            "chunk_id": resolved_chunk_id,
            "chunk_index": str(chunk_index),
            "recorded_ts_ms": str(recorded_ts_ms),
        },
    )

    await run_in_threadpool(
        ddb.put_chunk_item,
        video_id=video_id,
        chunk_id=resolved_chunk_id,
        chunk_index=chunk_index,
        recorded_ts_ms=recorded_ts_ms,
        s3_key=s3_key,
        content_type=resolved_content_type,
        size_bytes=len(body),
    )

    return UploadChunkResponse(video_id=video_id, chunk_id=resolved_chunk_id, s3_key=s3_key)
