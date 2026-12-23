// Adapted from shadcn/ui, new-york-v4. See LICENSE.shadcn.
import type { ComponentProps } from 'react';

export function Skeleton({ className = '', ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={'animate-pulse rounded-md bg-[var(--track)] ' + className}
      {...props}
    />
  );
}
