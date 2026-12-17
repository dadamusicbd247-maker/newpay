import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SorolPay v2 — Automated Payment Gateway',
  description: 'Next-generation automated MFS, Bank & Crypto payment gateway powered by NestJS, PostgreSQL & Redis BullMQ.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
