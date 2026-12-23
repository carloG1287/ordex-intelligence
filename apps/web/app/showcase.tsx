import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Brand } from './brand';

export function Header({ technical = false }: { technical?: boolean }) {
  return (
    <header className="show-head">
      <div className="frame">
        <a className="home-brand" href="/" aria-label="Ordex Intelligence, inicio">
          <Brand />
        </a>
        <nav aria-label="Presentación">
          <a href={technical ? '/' : '/architecture'}>{technical ? 'Inicio' : 'Arquitectura'}</a>
          <a className="enter" href="/dashboard">
            Dashboard <ArrowUpRight size={17} />
          </a>
        </nav>
      </div>
    </header>
  );
}
export function Explore() {
  return (
    <a href="/dashboard" className="show-primary">
      Explorar demostración <ArrowRight size={19} />
    </a>
  );
}
export function Footer() {
  return (
    <footer className="frame show-foot">
      <div>
        <strong>Carlos Eduardo Delgado González</strong>
        <span>Full Stack Software Engineer</span>
      </div>
      <span>Kavod Tech Solutions</span>
    </footer>
  );
}
