const http = require("node:http");
const { getAuth } = require("firebase-admin/auth");
const { HttpsError } = require("firebase-functions/v2/https");
const { handleRequest, cleanupAccount } = require("./backend");

const maxBodyBytes = 1024 * 1024;

async function readData(request) {
  if (Number(request.headers["content-length"]) > maxBodyBytes) {
    throw new HttpsError("invalid-argument", "Request is too large.");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) throw new HttpsError("invalid-argument", "Request is too large.");
    chunks.push(chunk);
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpsError("invalid-argument", "Invalid JSON request.");
  }
  if (!payload?.data || typeof payload.data !== "object" || Array.isArray(payload.data)) {
    throw new HttpsError("invalid-argument", "Missing request data.");
  }
  return payload.data;
}

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

const server = http.createServer(async (request, response) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");

  if (request.url === "/health" && request.method === "GET") {
    return json(response, 200, { status: "ok" });
  }
  if (request.url !== "/codeClinic") {
    return json(response, 404, { error: { message: "Endpoint not found." } });
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204);
    return response.end();
  }
  if (request.method !== "POST") {
    return json(response, 405, { error: { message: "Use POST." } });
  }

  try {
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1];
    if (!token) throw new HttpsError("unauthenticated", "Please sign in.");
    const auth = getAuth();
    let claims;
    try {
      claims = await auth.verifyIdToken(token, true);
    } catch (error) {
      if (![
        "auth/argument-error", "auth/invalid-id-token", "auth/id-token-expired",
        "auth/id-token-revoked", "auth/user-disabled", "auth/user-not-found",
      ].includes(error.code)) throw error;
      throw new HttpsError("unauthenticated", "Please sign in again.");
    }
    const data = await readData(request);
    const call = { auth: { uid: claims.uid, token: claims }, data };
    if (data.action === "deleteAccount") {
      await handleRequest({ ...call, data: { action: "prepareAccountDeletion" } });
      await cleanupAccount(claims.uid);
      await auth.deleteUser(claims.uid);
      return json(response, 200, { result: {} });
    }
    return json(response, 200, { result: await handleRequest(call) });
  } catch (error) {
    if (error instanceof HttpsError) {
      const httpError = error.toJSON();
      return json(response, error.httpErrorCode.status, { error: httpError });
    }
    console.error("CodeClinic backend error:", error.code ?? error.name);
    return json(response, 500, { error: { message: "Firebase could not complete the request. Try again." } });
  }
});

server.listen(Number(process.env.PORT || 10000), "0.0.0.0");
