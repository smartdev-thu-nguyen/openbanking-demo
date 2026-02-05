"use client";

import { useEffect, useState } from "react";

interface TransactionItem {
  TransactionId?: string;
  Amount?: { Amount: string; Currency: string };
  CreditDebitIndicator?: "Credit" | "Debit";
  Status?: string;
  BookingDateTime?: string;
  TransactionInformation?: string;
}

interface Account {
  AccountId: string;
  Nickname?: string;
  Currency?: string;
}

export default function CallbackPage() {
  const [status, setStatus] = useState<"loading" | "error" | "success">("loading");
  const [error, setError] = useState<string>("");
  const [data, setData] = useState<{
    accounts: Account[];
    transactionsByAccount: { accountId: string; transactions: TransactionItem[] }[];
  } | null>(null);

  useEffect(() => {
    // HSBC redirect may use hash (#) or query (?)
    const hash =
      typeof globalThis.window === "undefined"
        ? ""
        : globalThis.window.location.hash.slice(1);
    const search =
      typeof globalThis.window === "undefined"
        ? ""
        : globalThis.window.location.search.slice(1);
    const params = new URLSearchParams(hash || search);
    const code = params.get("code");
    const state = params.get("state");

    if (!code || !state) {
      setStatus("error");
      setError("Missing code or state from HSBC. You may not have consented to sharing data.");
      return;
    }

    fetch("/api/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, state }),
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Exchange failed");
        setData(json);
        setStatus("success");
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Error getting data");
        setStatus("error");
      });
  }, []);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-4">
        <p className="text-zinc-600 dark:text-zinc-400">Processing consent and getting transactions...</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-zinc-900 rounded-lg shadow p-6">
          <h1 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-2">Error</h1>
          <p className="text-zinc-700 dark:text-zinc-300">{error}</p>
          <a
            href="/"
            className="mt-4 inline-block text-sm text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← Back to home
          </a>
        </div>
      </div>
    );
  }

  const flatTransactions = data?.transactionsByAccount?.flatMap((t) =>
    t.transactions.map((tr) => ({ ...tr, accountId: t.accountId }))
  ) ?? [];
  const byAccount = data?.transactionsByAccount ?? [];
  const accounts = data?.accounts ?? [];

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 py-8 px-4">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-white mb-2">
          Transactions
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
          {accounts.length} accounts, total {flatTransactions.length} transactions
        </p>

        {byAccount.map(({ accountId, transactions }) => {
          const acc = accounts.find((a) => a.AccountId === accountId);
          return (
            <section
              key={accountId}
              className="bg-white dark:bg-zinc-900 rounded-lg shadow border border-zinc-200 dark:border-zinc-800 overflow-hidden mb-6"
            >
              <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50">
                <span className="font-medium text-zinc-900 dark:text-white">
                  {acc?.Nickname || "Account"} ({acc?.Currency || ""})
                </span>
                <span className="text-zinc-500 dark:text-zinc-400 text-sm ml-2">
                  ID: {accountId}
                </span>
              </div>
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {transactions.length === 0 ? (
                  <li className="px-4 py-6 text-zinc-500 dark:text-zinc-400 text-sm">
                    No transactions
                  </li>
                ) : (
                  transactions.map((t, i) => (
                    <li key={t.TransactionId || i} className="px-4 py-3 flex justify-between items-start gap-4">
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-900 dark:text-white truncate">
                          {t.TransactionInformation || t.TransactionId || "—"}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {t.BookingDateTime
                            ? new Date(t.BookingDateTime).toLocaleString("en-GB")
                            : ""}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {t.Amount && (
                          <span
                            className={
                              t.CreditDebitIndicator === "Credit"
                                ? "text-green-600 dark:text-green-400"
                                : "text-red-600 dark:text-red-400"
                            }
                          >
                            {t.CreditDebitIndicator === "Credit" ? "+" : "-"}
                            {t.Amount.Amount} {t.Amount.Currency}
                          </span>
                        )}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </section>
          );
        })}

        <a
          href="/"
          className="inline-block mt-4 text-sm text-blue-600 dark:text-blue-400 hover:underline"
        >
          ← Back to home
        </a>
      </div>
    </div>
  );
}
