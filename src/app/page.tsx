"use client";

import { useState } from "react";

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGetTransactions() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/authorize-url");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to get authorize URL");
      const { authorizeUrl } = json;
      globalThis.window.location.href = authorizeUrl;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start consent");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-zinc-950">
      <main className="w-full max-w-md flex flex-col items-center justify-center py-16 px-6">
        <h1 className="text-xl font-semibold text-zinc-900 dark:text-white mb-2">
          Demo Open Banking
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-8 text-center">
          Connect to HSBC UK Sandbox to view transactions. You will be redirected to HSBC to sign in and consent to data sharing.
        </p>
        <button
          type="button"
          onClick={handleGetTransactions}
          disabled={loading}
          className="w-full py-3 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white font-medium transition-colors"
        >
          {loading ? "Redirecting to HSBC..." : "Get transactions (HSBC consent)"}
        </button>
        {error && (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400 text-center">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
