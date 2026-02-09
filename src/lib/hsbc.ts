import * as fs from "node:fs";
import * as path from "node:path";
import * as https from "node:https";
import * as crypto from "node:crypto";
import { SignJWT, importPKCS8 } from "jose";

// HSBC UK Open Banking Sandbox (HSBCnet) - from docs
const BASE = "https://secure.sandbox.ob.hsbcnet.com";
export const TOKEN_ENDPOINT = `${BASE}/obie/open-banking/v1.1/oauth2/token`;
export const AUTHORIZATION_ENDPOINT = `${BASE}/obie/open-banking/v1.1/oauth2/authorize`;
export const AISP_BASE = `${BASE}/obie/open-banking/v4.0/aisp`;
export const ACCOUNT_ACCESS_CONSENTS_URL = `${AISP_BASE}/account-access-consents`;
export const ACCOUNTS_URL = `${AISP_BASE}/accounts`;

const CERTS_DIR = path.join(process.cwd(), "cers");

function getCertPaths() {
  const certPath = path.join(CERTS_DIR, "Transport.crt");
  const keyPath = path.join(CERTS_DIR, "private.key");
  if (!fs.existsSync(keyPath)) throw new Error("cers/private.key not found");
  if (!fs.existsSync(certPath)) throw new Error("cers/Transport.crt not found");
  return { certPath, keyPath };
}

export function getHttpsAgent(): https.Agent {
  const { certPath, keyPath } = getCertPaths();
  return new https.Agent({
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath),
    rejectUnauthorized: true,
  });
}

async function getPrivateKeyForJose() {
  const keyPath = path.join(CERTS_DIR, "private.key");
  const pem = fs.readFileSync(keyPath, "utf8");
  return importPKCS8(pem, "PS256");
}

export async function createClientAssertion(
  clientId: string,
  kid: string,
  aud: string
): Promise<string> {
  const privateKey = await getPrivateKeyForJose();
  const now = Math.floor(Date.now() / 1000);
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "PS256", kid })
    .setIssuer(clientId)
    .setAudience(aud)
    .setSubject(clientId)
    .setExpirationTime(now + 300)
    .setJti(crypto.randomUUID())
    .sign(privateKey);
  return jwt;
}

export async function createRequestObject(
  clientId: string,
  kid: string,
  consentId: string,
  redirectUri: string,
  state: string,
  nonce: string
): Promise<string> {
  const privateKey = await getPrivateKeyForJose();
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    claims: {
      userinfo: {
        openbanking_intent_id: { value: consentId, essential: true },
      },
      id_token: {
        openbanking_intent_id: { value: consentId, essential: true },
        acr: {
          essential: false,
          values: ["urn:openbanking:psd2:sca", "urn:openbanking:psd2:ca"],
        },
      },
    },
    iss: clientId,
    aud: BASE,
    response_type: "code id_token",
    client_id: clientId,
    state,
    exp: now + 300,
    redirect_uri: redirectUri,
    nonce,
    scope: "openid accounts",
    nbf: now,
  };
  const jwt = await new SignJWT(payload)
    .setProtectedHeader({ alg: "PS256", kid })
    .setIssuer(clientId)
    .setAudience(BASE)
    .setExpirationTime(now + 300)
    .setIssuedAt(now)
    .sign(privateKey);
  return jwt;
}

async function tlsFetch(
  url: string,
  options: RequestInit & { body?: string } = {}
): Promise<Response> {
  const agent = getHttpsAgent();
  const body = options.body;
  const headers = options.headers as Record<string, string> || {};
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: options.method || "GET",
        headers: { "Content-Type": "application/json", ...headers },
        agent,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (ch) => chunks.push(ch));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve(
            new Response(text, {
              status: res.statusCode || 200,
              headers: new Headers(),
            })
          );
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

/**
 * GET the authorize URL with TLS client cert; returns the redirect Location
 * so the browser can be sent to the login page (which does not require cert).
 */
export function getAuthorizeRedirectLocation(authorizeUrl: string): Promise<string | null> {
  const agent = getHttpsAgent();
  return new Promise((resolve, reject) => {
    const req = https.request(
      authorizeUrl,
      {
        method: "GET",
        headers: { "Accept": "text/html" },
        agent,
      },
      (res) => {
        const location = res.headers.location;
        const code = res.statusCode ?? 0;
        if ((code === 302 || code === 303 || code === 307) && typeof location === "string") {
          const url = location.startsWith("http") ? location : new URL(location, BASE).href;
          resolve(url);
        } else {
          resolve(null);
        }
        res.resume();
      }
    );
    req.on("error", reject);
    req.end();
  });
}

export async function requestClientCredentialsToken(
  clientId: string,
  kid: string,
  fapiFinancialId: string
): Promise<{ access_token: string }> {
  const clientAssertion = await createClientAssertion(
    clientId,
    kid,
    TOKEN_ENDPOINT
  );
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "accounts",
    client_assertion_type:
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: clientAssertion,
  }).toString();

  const res = await tlsFetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "x-fapi-financial-id": fapiFinancialId,
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token error ${res.status}: ${text}`);
  }
  return (await res.json()) as { access_token: string };
}

function getConsentBody() {
  const now = new Date();
  const oneYearLater = new Date(now);
  oneYearLater.setFullYear(now.getFullYear() + 1);
  return {
    Data: {
      Permissions: [
        "ReadAccountsBasic",
        "ReadAccountsDetail",
        "ReadBalances",
        "ReadBeneficiariesBasic",
        "ReadBeneficiariesDetail",
        "ReadDirectDebits",
        "ReadPAN",
        "ReadParty",
        "ReadProducts",
        "ReadScheduledPaymentsBasic",
        "ReadScheduledPaymentsDetail",
        "ReadStandingOrdersBasic",
        "ReadStandingOrdersDetail",
        "ReadTransactionsBasic",
        "ReadTransactionsCredits",
        "ReadTransactionsDebits",
        "ReadTransactionsDetail",
      ],
      ExpirationDateTime: oneYearLater.toISOString(),
      TransactionFromDateTime: "2010-01-01T00:00:00.000Z",
      TransactionToDateTime: oneYearLater.toISOString(),
    },
    Risk: {},
  };
}

export async function createConsent(
  clientId: string,
  kid: string,
  fapiFinancialId: string
): Promise<string> {
  const { access_token } = await requestClientCredentialsToken(
    clientId,
    kid,
    fapiFinancialId
  );
  const res = await tlsFetch(ACCOUNT_ACCESS_CONSENTS_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${access_token}`,
      "x-fapi-financial-id": fapiFinancialId,
    },
    body: JSON.stringify(getConsentBody()),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Create consent error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as {
    Data?: { ConsentId?: string; Status?: string };
  };
  const consentId = data?.Data?.ConsentId;
  if (!consentId) throw new Error("No ConsentId in response");
  return consentId;
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
  clientId: string,
  kid: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  /** Seconds until access_token expires (OAuth2 standard) */
  expires_in?: number;
}> {
  const clientAssertion = await createClientAssertion(
    clientId,
    kid,
    TOKEN_ENDPOINT
  );
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_assertion_type:
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: clientAssertion,
  }).toString();

  const res = await tlsFetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Exchange token error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (typeof data.expires_in === "string") data.expires_in = Number.parseInt(data.expires_in, 10);
  return data;
}

/** Đổi refresh_token lấy access_token mới (grant_type=refresh_token). */
export async function refreshAccessToken(
  refreshToken: string,
  clientId: string,
  kid: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
}> {
  const clientAssertion = await createClientAssertion(
    clientId,
    kid,
    TOKEN_ENDPOINT
  );
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_assertion_type:
      "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion: clientAssertion,
  }).toString();

  const res = await tlsFetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Refresh token error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    refresh_token_expires_in?: number;
    refresh_expires_in?: number;
  };
  if (typeof data.expires_in === "string") {
    data.expires_in = Number.parseInt(data.expires_in, 10);
  }
  const refreshExpIn = data.refresh_token_expires_in ?? data.refresh_expires_in;
  if (typeof refreshExpIn === "string") {
    (data as { refresh_token_expires_in?: number }).refresh_token_expires_in =
      Number.parseInt(refreshExpIn, 10);
  }
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
    refresh_token_expires_in: (data as { refresh_token_expires_in?: number })
      .refresh_token_expires_in,
  };
}

/**
 * Nếu refresh_token là JWT, decode payload và trả về thời điểm hết hạn (ms, Unix timestamp).
 * Nếu không phải JWT hoặc không có claim exp thì trả về null.
 */
export function getRefreshTokenExpiryFromJwt(refreshToken: string): number | null {
  try {
    const parts = refreshToken.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as { exp?: number };
    if (typeof payload.exp === "number") return payload.exp * 1000;
    return null;
  } catch {
    return null;
  }
}

export async function getAccounts(
  accessToken: string,
  fapiFinancialId: string
): Promise<{ AccountId: string; Nickname?: string; Currency?: string }[]> {
  const res = await tlsFetch(ACCOUNTS_URL, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "x-fapi-financial-id": fapiFinancialId,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Accounts error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as {
    Data?: { Account?: { AccountId: string; Nickname?: string; Currency?: string }[] };
  };
  return data?.Data?.Account ?? [];
}

export function getTransactionsUrl(accountId: string): string {
  return `${AISP_BASE}/accounts/${accountId}/transactions`;
}

export async function getTransactions(
  accessToken: string,
  accountId: string,
  fapiFinancialId: string
): Promise<TransactionItem[]> {
  const url = getTransactionsUrl(accountId);
  const res = await tlsFetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "x-fapi-financial-id": fapiFinancialId,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Transactions error ${res.status}: ${text}`);
  }
  const data = (await res.json()) as TransactionsResponse;
  const list = data?.Data?.Transaction ?? [];
  return list;
}

export interface TransactionItem {
  TransactionId?: string;
  TransactionReference?: string;
  Amount?: { Amount: string; Currency: string };
  CreditDebitIndicator?: "Credit" | "Debit";
  Status?: string;
  BookingDateTime?: string;
  ValueDateTime?: string;
  TransactionInformation?: string;
  ProprietaryBankTransactionCode?: { Code?: string };
}

interface TransactionsResponse {
  Data?: { Transaction?: TransactionItem[] };
}

export function buildAuthorizeUrl(
  requestJwt: string,
  clientId: string,
  state: string,
  nonce: string,
  redirectUri: string
): string {
  const params = new URLSearchParams({
    response_type: "code id_token",
    client_id: clientId,
    state,
    scope: "openid accounts",
    nonce,
    redirect_uri: redirectUri,
    request: requestJwt,
  });
  return `${AUTHORIZATION_ENDPOINT}?${params.toString()}`;
}
