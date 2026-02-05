import Link from "next/link";

export const metadata = {
  title: "Privacy Policy",
  description: "Privacy policy",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-zinc-50 p-8 dark:bg-zinc-950">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/"
          className="mb-6 inline-block text-sm text-blue-600 hover:underline dark:text-blue-400"
        >
          ← Back to home
        </Link>
        <h1 className="mb-6 text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
          Privacy Policy
        </h1>
        <div className="space-y-4 text-zinc-600 dark:text-zinc-400">
          <p>Last updated: {new Date().toLocaleDateString()}</p>
          <p>
            This demo application retrieves account and transaction information
            via HSBC UK Open Banking (sandbox). We do not store your banking
            credentials. Access tokens are used only to fetch data and are kept
            in a short-lived cookie for the session.
          </p>
          <p>
            For questions about how your data is handled, please contact the
            application owner.
          </p>
        </div>
      </div>
    </div>
  );
}
