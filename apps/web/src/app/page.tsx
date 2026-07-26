import Link from "next/link";

export default function HomePage() {
  return (
    <main className="relative mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_#1a2438_0%,_#0b0f14_55%)]"
      />
      <p className="text-sm uppercase tracking-[0.2em] text-slate-400">
        n8n-clone
      </p>
      <h1 className="text-4xl font-semibold tracking-tight text-white">
        Workflow automation MVP
      </h1>
      <p className="max-w-xl text-slate-300">
        Visual canvas, schedules, retries, and expressions — sign in to manage
        your workflows.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/login"
          className="inline-flex rounded-md bg-[#ea4b71] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#d63e63]"
        >
          Sign in
        </Link>
        <Link
          href="/workflows"
          className="inline-flex rounded-md border border-[#2a3a52] bg-[#182130] px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#1c2940]"
        >
          Dashboard
        </Link>
      </div>
      <p className="text-xs text-slate-600">
        Demo account: demo@n8n.local / password123
      </p>
    </main>
  );
}
