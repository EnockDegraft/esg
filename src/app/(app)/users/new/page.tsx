import type { Metadata } from 'next';
import Link from 'next/link';
import { requireUser } from '@/server/auth/current-user';
import { AddAdminForm } from './AddAdminForm';

export const metadata: Metadata = { title: 'Add admin · ESRM' };

export default async function AddAdminPage() {
  await requireUser(['ADMIN']);

  return (
    <main className="mx-auto max-w-xl px-4 py-6">
      <Link href="/users" className="text-sm text-green-800 hover:underline">
        ← Users
      </Link>
      <h1 className="mt-2 text-2xl font-bold">Add an admin</h1>
      <p className="mt-1 text-sm text-slate-600">
        Admins cannot choose admin for themselves. Enter their AD username. They fill in their name and email when they first
        sign in, and pick their branch and role then.
      </p>
      <AddAdminForm />
    </main>
  );
}
