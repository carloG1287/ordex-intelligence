'use client';
import { useState } from 'react';
import Image from 'next/image';
import { Moon, Sun, PanelsTopLeft } from 'lucide-react';

export function Preview() {
  const [dark, setDark] = useState(false);
  return (
    <figure className="preview">
      <figcaption>
        <span>
          <PanelsTopLeft size={16} />
          Vista previa
        </span>
        <div role="group" aria-label="Tema de la vista previa">
          <button aria-label="Vista clara" aria-pressed={!dark} onClick={() => setDark(false)}>
            <Sun size={16} />
          </button>
          <button aria-label="Vista oscura" aria-pressed={dark} onClick={() => setDark(true)}>
            <Moon size={16} />
          </button>
        </div>
      </figcaption>
      <a href="/dashboard" aria-label="Abrir el resumen ejecutivo">
        <Image
          src={dark ? '/dashboard-dark.png' : '/dashboard.png'}
          width={1586}
          height={992}
          priority
          unoptimized
          alt="Resumen ejecutivo de Ordex con saldos, antigüedad y cumplimiento por sucursal"
        />
      </a>
    </figure>
  );
}
