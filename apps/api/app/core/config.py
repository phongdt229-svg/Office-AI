from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[4]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    database_url: str = "postgresql+psycopg://office:office_dev@127.0.0.1:5432/office_ai"
    jwt_secret: str = Field(min_length=32)
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    cookie_secure: bool = False
    # false: không cho tự đăng ký, quản trị viên thêm người ở tab Tài khoản
    allow_registration: bool = True
    # Trần số lượt đăng ký mỗi giờ khi không biết IP của người gọi
    register_hourly_limit: int = 30
    # true: có reverse proxy ghi đè X-Forwarded-For, giới hạn thử mật khẩu theo IP
    trust_proxy_ip: bool = False
    # true: mở /api/docs và /api/openapi.json
    api_docs: bool = False
    # true: API từ chối mọi request, web hiện trang bảo trì, lịch tự động tạm dừng
    maintenance_mode: bool = False
    maintenance_message: str = "Hệ thống đang bảo trì, vui lòng quay lại sau."
    # Để trống: dùng bộ giả lập, không gọi Gemini
    gemini_api_key: str = ""
    # true: luôn dùng bộ giả lập, kể cả khi đã có key
    ai_simulate: bool = False
    text_model: str = "gemini-3.5-flash-lite"
    deep_model: str = "gemini-3.8-flash"
    tts_model: str = "gemini-3.8-flash-lite-tts"
    tts_voice: str = "Kore"
    image_model: str = "gemini-nano-banana-3"
    embed_model: str = "gemini-embedding-2"
    storage_dir: Path = ROOT / "storage"
    redis_url: str = "redis://127.0.0.1:6380/0"
    # true: chạy tác vụ ngay trong tiến trình API, không cần worker
    tasks_eager: bool = False
    # Khoá mã hoá token mạng xã hội; để trống thì suy ra từ JWT_SECRET
    token_encryption_key: str = ""
    facebook_api_version: str = "v25.0"
    # Chỉ đăng thật khi bật; mặc định mọi lần đăng đều là giả lập
    publish_live: bool = False

    @property
    def use_gemini(self) -> bool:
        return bool(self.gemini_api_key) and not self.ai_simulate


settings = Settings()
