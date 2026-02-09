import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  exchangeCodeForToken,
  getAccounts,
  getTransactions,
  type TransactionItem,
} from "@/lib/hsbc";

export async function POST(request: NextRequest) {
  const clientId = process.env.HSBC_CLIENT_ID;
  const kid = process.env.HSBC_KID;
  const redirectUri = process.env.HSBC_REDIRECT_URI;
  const fapiFinancialId = process.env.HSBC_FAPI_FINANCIAL_ID;

  if (!clientId || !kid || !redirectUri || !fapiFinancialId) {
    return NextResponse.json(
      { error: "Missing HSBC env configuration" },
      { status: 500 }
    );
  }

  let body: { code: string; state: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { code, state } = body;
  if (!code || !state) {
    return NextResponse.json(
      { error: "Missing code or state in body" },
      { status: 400 }
    );
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get("ob_state")?.value;
  if (!savedState || savedState !== state) {
    return NextResponse.json({ error: "Invalid state (CSRF)" }, { status: 400 });
  }
  // clear cookie after use
  cookieStore.delete("ob_state");

  try {
    const { access_token, refresh_token, expires_in } = await exchangeCodeForToken(
      code,
      redirectUri,
      clientId,
      kid
    );
    // expires_in = số giây đến khi access_token hết hạn (OAuth2)
    const expires_at = typeof expires_in === "number" ? Date.now() + expires_in * 1000 : null;
    console.log("access_token: ", access_token, "expires_in:", expires_in, "expires_at:", expires_at ? new Date(expires_at).toISOString() : "unknown");
    const accounts = await getAccounts(access_token, fapiFinancialId);
    const allTransactions: { accountId: string; transactions: TransactionItem[] }[] = [];

    for (const acc of accounts) {
      const transactions = await getTransactions(
        access_token,
        acc.AccountId,
        fapiFinancialId
      );
      allTransactions.push({ accountId: acc.AccountId, transactions });
    }

    return NextResponse.json({
      accounts,
      transactionsByAccount: allTransactions,
      // Thời gian hết hạn access_token (client có thể dùng để refresh hoặc re-consent)
      expires_in: expires_in ?? null,
      expires_at: expires_at ?? null,
      // Refresh token (nếu HSBC trả về) — dùng để lấy access_token mới khi hết hạn
      refresh_token: refresh_token ?? null,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
