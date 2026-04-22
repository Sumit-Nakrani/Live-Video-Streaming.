from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "live-video-backend"
    env: str = "dev"
    cors_origins: str = "http://localhost:5173"

    aws_region: str = Field(default="ap-south-1", validation_alias=AliasChoices("AWS_REGION"))
    aws_access_key_id: str | None = Field(
        default=None, validation_alias=AliasChoices("AWS_ACCESS_KEY_ID")
    )
    aws_secret_access_key: str | None = Field(
        default=None, validation_alias=AliasChoices("AWS_SECRET_ACCESS_KEY")
    )

    # Accept the names requested by the user, plus backward-compatible aliases.
    s3_bucket_name: str | None = Field(
        default=None, validation_alias=AliasChoices("S3_BUCKET_NAME", "S3_BUCKET")
    )
    dynamodb_table: str | None = Field(
        default=None, validation_alias=AliasChoices("DYNAMODB_TABLE", "DDB_TABLE")
    )

    cloudwatch_log_group: str | None = None
    cloudwatch_log_stream: str | None = None

    presign_expires_seconds: int = 3600


settings = Settings()
