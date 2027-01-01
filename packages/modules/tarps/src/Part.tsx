import { useId, type ReactNode } from 'react';

/** One part of a tarp's page, under its heading. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-line pt-4">
      <h3 id={id} className="m-0 text-sm font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}
