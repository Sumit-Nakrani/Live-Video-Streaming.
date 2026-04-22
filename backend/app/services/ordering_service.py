from __future__ import annotations


class OrderingService:
    @staticmethod
    def order_chunk_items(items: list[dict]) -> list[dict]:
        """
        DynamoDB returns already ordered by sort_key (SK) if queried with ScanIndexForward=True,
        but we still defensively sort in-process in case a different query path is used.
        """

        def key_fn(x: dict) -> tuple[int, int, str]:
            return (
                int(x.get("recorded_ts_ms", 0)),
                int(x.get("chunk_index", 0)),
                str(x.get("chunk_id", "")),
            )

        return sorted(items, key=key_fn)
