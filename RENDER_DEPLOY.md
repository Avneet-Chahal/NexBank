# Deploy NexBank on Render Free

The root `render.yaml` defines one free Node web service. Its build installs the server's development dependencies, runs the Jest suite in `server/tests/jest/`, removes development-only server packages, and builds the Vite client. The service serves the client from Express and routes `/api` requests through the same service, so the browser does not need a separately configured API URL.

## Required setup

1. Create a MongoDB Atlas database and allow network access from Render. Copy its application connection string.
2. In Brevo, create an API key and verify the sender email address you plan to use.
3. In Render, choose **New → Blueprint**, connect `Avneet-Chahal/NexBank`, and select branch `main`.
4. During Blueprint setup, provide `MONGO_URI`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `INITIAL_ADMIN_EMAIL`, and a strong unique `ADMIN_SEED_PASSWORD`. Render generates `JWT_SECRET` and `OTP_HASH_SECRET`.
5. Wait for the deploy and check `/api/health`. It should report the database connected and email configuration present.
6. Register a customer, then verify login by receiving an OTP at the registered email. The admin account is seeded once; changing its seed password later does not change the existing account password.

Email uses Brevo's HTTPS API. Do not switch this service to SMTP on Render Free. Render Free web services cannot send outbound SMTP on ports 25, 465, or 587. They also spin down after 15 minutes without inbound traffic, so the first request after idle can take about a minute. The service filesystem is ephemeral; persistent app data belongs in MongoDB, not local files.

Never put API keys, database credentials, or generated secrets in this file or in the frontend environment.
