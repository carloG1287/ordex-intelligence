import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import './styles.css';
import './showcase.css';
import './dashboard/dashboard.css';

export const metadata: Metadata = {
  title: 'Ordex Intelligence · Kavod Tech Solutions',
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className={GeistSans.className}>{children}</body>
    </html>
  );
}
