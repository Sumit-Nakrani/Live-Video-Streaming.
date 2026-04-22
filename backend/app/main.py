from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes.stream import router as stream_router
from app.routes.upload import router as upload_router
from app.utils.logger import log


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name)

    origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health")
    async def health():
        return {"ok": True, "app": settings.app_name, "env": settings.env}

    app.include_router(upload_router, tags=["upload"])
    app.include_router(stream_router, tags=["stream"])

    log.info("app_started", extra={"env": settings.env})
    return app


app = create_app()
