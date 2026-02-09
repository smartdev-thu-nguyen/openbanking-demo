import { NextRequest, NextResponse } from "next/server";
import { refreshAccessToken, getRefreshTokenExpiryFromJwt } from "@/lib/hsbc";

export async function POST(request: NextRequest) {
  const clientId = process.env.HSBC_CLIENT_ID;
  const kid = process.env.HSBC_KID;

  if (!clientId || !kid) {
    return NextResponse.json(
      { error: "Missing HSBC env configuration" },
      { status: 500 }
    );
  }

  let body: { refresh_token: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { refresh_token } = body;
  if (!refresh_token || typeof refresh_token !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid refresh_token in body" },
      { status: 400 }
    );
  }

  try {
    const result = await refreshAccessToken(refresh_token, clientId, kid);
    const expires_at =
      typeof result.expires_in === "number"
        ? Date.now() + result.expires_in * 1000
        : null;
    let refresh_expires_at: number | null = null;
    if (typeof result.refresh_token_expires_in === "number") {
      refresh_expires_at =
        Date.now() + result.refresh_token_expires_in * 1000;
    } else if (result.refresh_token) {
      refresh_expires_at = getRefreshTokenExpiryFromJwt(result.refresh_token);
    }

    return NextResponse.json({
      access_token: result.access_token,
      refresh_token: result.refresh_token ?? null,
      expires_in: result.expires_in ?? null,
      expires_at,
      refresh_token_expires_in: result.refresh_token_expires_in ?? null,
      refresh_expires_at,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
