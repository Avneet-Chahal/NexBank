import assert from "node:assert/strict";
import express from "express";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "isolated-auth-flow-test-secret";

const { default: authRoutes } = await import("../src/routes/authRoutes.js");

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear()
};

const { getAuthToken, getCurrentUser, loginUser, logoutUser } = await import("../../src/services/authService.js");
const { API_BASE_URL } = await import("../../src/services/apiConfig.js");
const { STORAGE_KEYS } = await import("../../src/data/mockUsers.js");

const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);

const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`;

async function postJson(path, body, token) {
  const headers = {
    "Content-Type": "application/json",
    "x-bypass-ratelimit": "true"
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });
  return { response, data: await response.json() };
}

async function run() {
  const uniqueEmail = `isolated-auth-${Date.now()}@example.test`;
  const password = "NexbankTest123!";

  const registration = await postJson("/register", {
    fullName: "Isolated Auth Test",
    email: uniqueEmail,
    password
  });
  assert.equal(registration.response.status, 201, "isolated registration succeeds");
  assert.equal(registration.data.success, true);
  assert.equal("password" in registration.data.user, false);
  assert.equal("passwordHash" in registration.data.user, false);

  const validLogin = await postJson("/login", {
    email: `  ${uniqueEmail.toUpperCase()} `,
    password
  });
  assert.equal(validLogin.response.status, 200, "normalized email and correct password succeed");
  assert.equal(validLogin.data.success, true);
  assert.ok(validLogin.data.token, "successful login issues a JWT");
  assert.equal(validLogin.data.user.email, uniqueEmail);

  const wrongPassword = await postJson("/login", {
    email: uniqueEmail,
    password: "NexbankWrong123!"
  });
  assert.equal(wrongPassword.response.status, 401, "wrong password is unauthorized");

  const unknownEmail = await postJson("/login", {
    email: "not-a-registered-user@example.test",
    password
  });
  assert.equal(unknownEmail.response.status, 401, "unknown email is unauthorized");

  const emptyCredentials = await postJson("/login", { email: "", password: "" });
  assert.equal(emptyCredentials.response.status, 400, "empty credentials are validation errors");

  const protectedResponse = await fetch(`${baseUrl}/me`, {
    headers: { Authorization: `Bearer ${validLogin.data.token}` }
  });
  const protectedData = await protectedResponse.json();
  assert.equal(protectedResponse.status, 200, "issued JWT authorizes a protected API request");
  assert.equal(protectedData.data.email, uniqueEmail);

  const logoutResponse = await fetch(`${baseUrl}/logout`, {
    method: "POST",
    headers: { Authorization: `Bearer ${validLogin.data.token}` }
  });
  assert.equal(logoutResponse.status, 200, "backend logout endpoint succeeds");

  const repeatLogin = await postJson("/login", { email: uniqueEmail, password });
  assert.equal(repeatLogin.response.status, 200, "login works again after logout");

  const nativeFetch = globalThis.fetch;
  try {
    logoutUser();
    globalThis.fetch = async () => new Response(
      JSON.stringify({ success: false, error: { message: "Backend credentials rejected." } }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
    const bodyFailure = await loginUser("diagnostic@example.test", "NotARealPassword123!");
    assert.equal(bodyFailure.success, false, "HTTP 200 failure payload is not treated as a successful login");
    assert.equal(bodyFailure.message, "Backend credentials rejected.");
    assert.equal(getAuthToken(), null, "failed response does not save a token");
    assert.equal(getCurrentUser(), null, "failed response does not create an authenticated profile");

    globalThis.fetch = async () => new Response(
      JSON.stringify({ success: false, error: { message: "Invalid email or password." } }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
    const httpFailure = await loginUser("diagnostic@example.test", "NotARealPassword123!");
    assert.equal(httpFailure.success, false, "HTTP 401 remains a failed login");
    assert.equal(httpFailure.message, "Invalid email or password.", "backend auth error is displayed");
    assert.equal(getAuthToken(), null, "HTTP 401 does not save a token");

    let clientRequest;
    globalThis.fetch = async (url, options) => {
      clientRequest = {
        url,
        method: options.method,
        payloadKeys: Object.keys(JSON.parse(options.body)).sort()
      };
      return new Response(
        JSON.stringify({
          success: true,
          message: "Signed in.",
          token: "isolated-test-token",
          user: { id: "isolated-test-user", name: "Isolated Test", email: uniqueEmail }
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const clientLogin = await loginUser(uniqueEmail, password, true);
    assert.equal(clientLogin.success, true, "frontend accepts a valid login response");
    assert.equal(clientRequest.url, `${API_BASE_URL}/auth/login`, "frontend uses the configured auth endpoint");
    assert.equal(clientRequest.method, "POST");
    assert.deepEqual(clientRequest.payloadKeys, ["email", "password"], "frontend sends expected payload keys");
    assert.equal(getAuthToken(), "isolated-test-token", "frontend stores the issued token");
    assert.equal(getCurrentUser().email, uniqueEmail, "frontend stores the sanitized user profile");

    logoutUser();
    assert.equal(getAuthToken(), null, "frontend logout clears the token");
    assert.equal(getCurrentUser(), null, "frontend logout clears the active profile");

    const loginAfterLogout = await loginUser(uniqueEmail, password);
    assert.equal(loginAfterLogout.success, true, "frontend login works again after logout");

    storage.set(STORAGE_KEYS.USERS, JSON.stringify([{
      id: "offline-only-user",
      email: "offline-user@example.test",
      password: "OfflineOnlyTest123!",
      name: "Offline Test"
    }]));
    globalThis.fetch = async () => {
      throw new TypeError("simulated network failure");
    };
    const networkFailure = await loginUser("offline-user@example.test", "OfflineOnlyTest123!");
    assert.equal(networkFailure.success, false, "network failure cannot authenticate from local demo data");
    assert.match(networkFailure.message, /Unable to reach the NexBank login API/);
  } finally {
    globalThis.fetch = nativeFetch;
  }

  console.log("Authentication flow checks passed (isolated test account; no MongoDB records changed).");
}

try {
  await run();
} finally {
  server.closeAllConnections();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
