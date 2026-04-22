from __future__ import annotations

from fastapi import APIRouter, HTTPException
from starlette.concurrency import run_in_threadpool

from app.config import settings
from app.services.dynamodb_service import DynamoDBService
from app.services.ordering_service import OrderingService
from app.services.s3_service import S3Service

router = APIRouter()
ordering = OrderingService()


@router.get("/get-video/{video_id}")
async def get_video(video_id: str):
    if not video_id:
        raise HTTPException(status_code=400, detail="video_id_required")

    if not settings.s3_bucket_name:
        raise HTTPException(status_code=500, detail="S3_BUCKET_NAME_not_configured")
    if not settings.dynamodb_table:
        raise HTTPException(status_code=500, detail="DYNAMODB_TABLE_not_configured")

    s3 = S3Service()
    ddb = DynamoDBService(table_name=settings.dynamodb_table)

    items = await run_in_threadpool(ddb.list_chunks_for_video, video_id=video_id)
    ordered = ordering.order_chunk_items(items)

    chunks = []
    for item in ordered:
        url = await run_in_threadpool(
            s3.presign_get_url,
            bucket=settings.s3_bucket_name,
            key=item["s3_key"],
            expires_seconds=settings.presign_expires_seconds,
        )
        chunks.append(
            {
                "chunk_id": item["chunk_id"],
                "chunk_index": int(item["chunk_index"]),
                "recorded_ts_ms": int(item["recorded_ts_ms"]),
                "content_type": item.get("content_type") or "video/webm",
                "size_bytes": int(item.get("size_bytes") or 0),
                "s3_key": item["s3_key"],
                "url": url,
            }
        )

    return {"video_id": video_id, "chunk_count": len(chunks), "chunks": chunks}
