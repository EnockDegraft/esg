import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ESRM Application',
  description: 'Environmental and Social Risk Management screening and categorization (ADB)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
