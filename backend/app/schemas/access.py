from datetime import date

from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class SessionOut(BaseModel):
    auth_required: bool
    authenticated: bool
    username: str | None = None


class CallUsageOut(BaseModel):
    source: str
    day: date
    used: int
    limit: int  # 0 = sin tope
