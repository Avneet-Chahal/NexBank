# NexShield ML Service

The NexShield service analyzes one authenticated user's eligible transaction history per request. It does not persist transaction data or change ledger records.

## Requirements

- Python 3.10+
- The same private `NEXSHIELD_SERVICE_TOKEN` in `server/.env` and `nexshield-ml/.env`
- Keep both `.env` files local; the repository Git ignore rules exclude them.

Install dependencies:

```powershell
Set-Location .\nexshield-ml
python -m pip install -r requirements.txt
```

Run the service on loopback by default:

```powershell
Set-Location .\nexshield-ml
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

The API documentation and OpenAPI endpoints are disabled. `POST /v1/analyze` requires the `X-NexShield-Service-Token` header.

The current model is `nexshield-isolation-forest-v2`. It fits a separate Isolation Forest for each transaction class (consumer expenses, income, transfers, and savings-goal allocations) when that class has at least five eligible records. Sparse classes are returned as unscored with an explicit explanation; insufficient class history is not treated as suspicious. Imported records remain eligible unless an explicit trusted test marker is added to the data contract.

V2 uses amount, same-class rolling frequency, and timing features. Category, transaction-type, and transaction-class rarity are not anomaly features. Its 0–100 anomaly score is derived from the Isolation Forest decision-function margin relative to the class score distribution; it is not a fraud probability. The configured medium/high thresholds remain 70/90. V2 assessments use a new model-version key, leaving V1 records intact and out of V2 summaries.

The Node.js backend loads `server/.env`; the Python service loads `nexshield-ml/.env` on startup. The Node service URL defaults to loopback, or may be overridden with:

```text
NEXSHIELD_ML_SERVICE_URL=http://127.0.0.1:8001
```

In a second terminal, start the existing backend:

```powershell
Set-Location .\server
$env:NEXSHIELD_ML_SERVICE_URL = "http://127.0.0.1:8001"
npm start
```

The ML service accepts only transaction data provided by the authenticated Node.js backend. The backend sends its configured `minimumHistory` with each analysis request, so the summary and model use the same threshold. `NEXSHIELD_MIN_HISTORY` (10 by default) is the Python service's fallback for direct internal requests. The service fits an Isolation Forest per user and returns an explicit `insufficient_history` result below the effective minimum.

Run focused tests:

```powershell
python -m unittest discover -s tests -v
```
