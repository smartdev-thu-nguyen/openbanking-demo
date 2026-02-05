import { NextResponse } from "next/server";
import * as crypto from "node:crypto";
import {
  createConsent,
  createRequestObject,
  buildAuthorizeUrl,
  getAuthorizeRedirectLocation,
} from "@/lib/hsbc";

export async function GET() {
  const clientId = process.env.HSBC_CLIENT_ID;
  const kid = process.env.HSBC_KID;
  const redirectUri = process.env.HSBC_REDIRECT_URI;
  const fapiFinancialId = process.env.HSBC_FAPI_FINANCIAL_ID;

  if (!clientId || !kid || !redirectUri || !fapiFinancialId) {
    return NextResponse.json(
      {
        error: "Missing env: HSBC_CLIENT_ID, HSBC_KID, HSBC_REDIRECT_URI, HSBC_FAPI_FINANCIAL_ID",
      },
      { status: 500 }
    );
  }

  try {
    const consentId = await createConsent(clientId, kid, fapiFinancialId);
    const state = crypto.randomBytes(16).toString("hex");
    const nonce = crypto.randomBytes(16).toString("hex");
    const requestJwt = await createRequestObject(
      clientId,
      kid,
      consentId,
      redirectUri,
      state,
      nonce
    );
    const authorizeUrl = buildAuthorizeUrl(
      requestJwt,
      clientId,
      state,
      nonce,
      redirectUri
    );

    // HSBC /authorize requires TLS client cert; browser doesn't have it.
    // Server does GET with cert, gets 302 to login page, we send user there.
    const redirectUrl = await getAuthorizeRedirectLocation(authorizeUrl);
    const targetUrl = redirectUrl ?? authorizeUrl;

    const res = NextResponse.json({ authorizeUrl: targetUrl, state });
    res.cookies.set("ob_state", state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
