import { kept, type Kept } from '@keystone/ui';

// Who signed in last on this device and asked it to remember them (docs/adr/0086), so they type only their password. Their
// name and email, never the password, kept on the device and nowhere else.

export interface LastPerson {
  name: string;
  email: string;
}

export const lastPersonHere = kept('keystone.last-person');

/** The person kept, or null when there is none or what is kept cannot be read. */
export function lastPersonIn(text: string | null): LastPerson | null {
  try {
    // SAFETY: only `rememberPerson` writes it; each field is checked before it is used.
    const { name, email } = JSON.parse(text ?? '{}') as Partial<LastPerson>;

    return name && email ? { name: String(name), email: String(email) } : null;
  } catch {
    return null;
  }
}

export const rememberPerson = ({ name, email }: LastPerson, here: Kept = lastPersonHere) => here.set(JSON.stringify({ name, email }));

export const forgetPerson = (here: Kept = lastPersonHere) => here.set('');

/** What to call them: "Lord Bartolome" and "Bartolome, Lord" are Lord, and "Ma. Teresa Cruz" is Ma. Teresa. */
export function calledName(name: string): string {
  const [last = '', given] = name.split(',');
  const words = (given?.trim() || last).trim().split(/\s+/);
  const whole = words.findIndex((w) => !w.endsWith('.'));

  return whole < 0 ? name.trim() : words.slice(0, whole + 1).join(' ');
}
