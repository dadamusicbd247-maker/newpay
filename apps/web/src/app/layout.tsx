import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'BijliPay — Automated Payment Gateway',
  description: 'Secure automated MFS & Bank payment gateway with mandatory VPS IP whitelist, Secret Key auth, and Redis BullMQ webhooks.',
  icons: {
    icon: '/bijlipay-logo.svg',
    apple: '/bijlipay-logo.svg',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
