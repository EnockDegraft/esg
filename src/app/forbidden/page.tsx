import Link from 'next/link';

export default function Forbidden() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-bold">No access</h1>
      <p className="mt-2 text-sm text-slate-600">
        Your role does not include this page. If you think it should, ask IT to check your ESRM AD group.
      </p>
      <Link href="/applications" className="mt-6 inline-block text-sm font-medium text-green-800 underline">
        Back to my applications
      </Link>
    </main>
  );
}
