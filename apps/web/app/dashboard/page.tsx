import { privateMode } from '../service';
export const metadata = { title: 'Panel de control · Ordex Intelligence' };
import Dashboard from './dashboard';
import { validDay } from './format';

export const dynamic = 'force-dynamic';
export default function Home() {
  const cutoff = process.env.DEMO_DATE ?? '';
  return (
    <Dashboard diagnostics={privateMode()} defaultDate={validDay(cutoff) ? cutoff : '2026-12-22'} />
  );
}
