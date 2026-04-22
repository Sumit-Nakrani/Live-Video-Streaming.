from __future__ import annotations

import boto3
from boto3.dynamodb.conditions import Key

from app.config import settings


class DynamoDBService:
    """
    Table schema (recommended):
      - PK: video_id (S)
      - SK: sort_key (S)  e.g. "T<recorded_ts_ms>#I<chunk_index>#C<chunk_id>"

    Additional attributes:
      chunk_id (S), chunk_index (N), recorded_ts_ms (N), s3_key (S), content_type (S), size_bytes (N)
    """

    def __init__(self, *, table_name: str) -> None:
        self._resource = boto3.resource(
            "dynamodb",
            region_name=settings.aws_region,
            aws_access_key_id=settings.aws_access_key_id,
            aws_secret_access_key=settings.aws_secret_access_key,
        )
        self._table = self._resource.Table(table_name)

    @staticmethod
    def build_sort_key(*, recorded_ts_ms: int, chunk_index: int, chunk_id: str) -> str:
        # Lexicographically sortable string key
        return f"T{recorded_ts_ms:013d}#I{chunk_index:09d}#C{chunk_id}"

    def put_chunk_item(
        self,
        *,
        video_id: str,
        chunk_id: str,
        chunk_index: int,
        recorded_ts_ms: int,
        s3_key: str,
        content_type: str,
        size_bytes: int,
    ) -> None:
        sort_key = self.build_sort_key(
            recorded_ts_ms=recorded_ts_ms, chunk_index=chunk_index, chunk_id=chunk_id
        )
        self._table.put_item(
            Item={
                "video_id": video_id,
                "sort_key": sort_key,
                "chunk_id": chunk_id,
                "chunk_index": chunk_index,
                "recorded_ts_ms": recorded_ts_ms,
                "s3_key": s3_key,
                "content_type": content_type,
                "size_bytes": size_bytes,
            }
        )

    def list_chunks_for_video(self, *, video_id: str) -> list[dict]:
        resp = self._table.query(
            KeyConditionExpression=Key("video_id").eq(video_id),
            ScanIndexForward=True,
        )
        items = resp.get("Items", [])
        # If pagination is needed later, we can loop on LastEvaluatedKey.
        return items
