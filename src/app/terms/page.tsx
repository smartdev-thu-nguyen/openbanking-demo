import Link from "next/link";

export const metadata = {
  title: "Terms of Service",
  description: "Terms of service",
};

export default function TermsPage() {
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
          Terms of Service
        </h1>
        <div className="space-y-4 text-zinc-600 dark:text-zinc-400">
          <p>Last updated: {new Date().toLocaleDateString()}</p>
          <p>
            By using this demo application you agree that it is for testing
            purposes only. This application uses HSBC UK Open Banking sandbox
            and is not intended for production use or real financial data.
          </p>
          <p>
            The application and its operators are not responsible for any
            misuse of the service. Use at your own risk.
          </p>
        </div>
      </div>
    </div>
  );
}
