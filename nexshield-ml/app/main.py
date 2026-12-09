import hmac
import os
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)

from app.analyzer import MIN_HISTORY_TRANSACTIONS, analyze_user_history

app = FastAPI(
    title="NexShield ML Service",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


class TransactionInput(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(min_length=1)
    amount: float = Field(gt=0, allow_inf_nan=False)
    date: str = Field(min_length=1)
    created_at: str | None = Field(default=None, alias="createdAt")
    type: str = Field(min_length=1)
    category: str = Field(min_length=1)
    transaction_class: str = Field(default="other", alias="transactionClass")
    status: str = "Completed"
    is_reversed: bool = Field(default=False, alias="isReversed")


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    user_id: str = Field(min_length=1, alias="userId")
    minimum_history: int = Field(default=MIN_HISTORY_TRANSACTIONS, ge=10, alias="minimumHistory")
    transactions: list[TransactionInput]


async def require_internal_token(
    token: Annotated[str | None, Header(alias="X-NexShield-Service-Token")] = None,
) -> None:
    expected = os.getenv("NEXSHIELD_SERVICE_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=503, detail="NexShield service authentication is not configured.")
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid service credentials.")


@app.post("/v1/analyze", dependencies=[Depends(require_internal_token)])
def analyze(payload: AnalyzeRequest) -> dict:
    return analyze_user_history(
        user_id=payload.user_id,
        transactions=[item.model_dump(by_alias=True) for item in payload.transactions],
        minimum_history=payload.minimum_history,
    )
