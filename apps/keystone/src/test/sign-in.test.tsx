import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { kept } from '@keystone/ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignIn } from '../Gate';
import { calledName, forgetPerson, lastPersonIn, rememberPerson } from '../last-person';
import { SKYLINE, skyline } from '../skyline';

// The sign-in screen (docs/adr/0086): remembering who signed in last on this device, and the picture under it. What it does with
// an email and a password is in cloud.test.tsx.

const ana = { name: 'Ana Cruz', email: 'ana.cruz@keystone.test' };

describe('who signed in last on this device', () => {
  beforeEach(() => localStorage.clear());

  it('is kept by name and email, and forgotten when asked', () => {
    const here = kept('test.last-person');

    expect(lastPersonIn(here.get())).toBeNull();
    // Whatever else is known of them stays out of it.
    rememberPerson(Object.assign({ password: 'not-to-be-kept' }, ana), here);
    expect(lastPersonIn(here.get())).toEqual(ana);
    expect(here.get()).not.toContain('not-to-be-kept');

    forgetPerson(here);
    expect(lastPersonIn(here.get())).toBeNull();
  });

  it('is nobody when what is kept cannot be read', () => {
    for (const text of [null, '', 'null', '{', '[]', '"Ana"', '{"name":"Ana Cruz"}', '{"email":"ana.cruz@keystone.test"}']) expect(lastPersonIn(text)).toBeNull();
  });

  it('is called by their given name, however the name is written', () => {
    expect(calledName('Ana Cruz')).toBe('Ana');
    expect(calledName('Cruz, Ana')).toBe('Ana');
    expect(calledName('Cruz, A.')).toBe('Cruz, A.');
    expect(calledName('Ma. Teresa Cruz')).toBe('Ma. Teresa');
    expect(calledName('Ana')).toBe('Ana');
    expect(calledName('J.R.')).toBe('J.R.');
  });
});

describe('the sign-in screen', () => {
  it('welcomes back the person it remembers, and asks only for their password', async () => {
    const signIn = vi.fn(async () => {});

    render(<SignIn signIn={signIn} last={ana} />);
    expect(screen.getByRole('heading', { name: 'Welcome back, Ana', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(ana.email)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Email' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(signIn).toHaveBeenLastCalledWith(ana.email, 'right', true));
  });

  it('starts blank for someone else after Change, with nothing of the first person left', () => {
    render(<SignIn signIn={vi.fn()} last={ana} />);
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'half-typed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Change to another account' }));

    expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.queryByText(ana.email)).toBeNull();
  });

  it('says not to remember them when the box is unticked', async () => {
    const signIn = vi.fn(async () => {});

    render(<SignIn signIn={signIn} />);
    expect(screen.getByRole('checkbox', { name: 'Remember me on this device' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Remember me on this device' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: ana.email } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(signIn).toHaveBeenLastCalledWith(ana.email, 'right', false));
  });

  it('sends the remembered person their link without typing the email, and drops them when it goes to another', async () => {
    const sendReset = vi.fn(async () => {});

    render(<SignIn signIn={vi.fn()} sendReset={sendReset} last={ana} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByLabelText('Email')).toHaveValue(ana.email);
    fireEvent.click(screen.getByRole('button', { name: 'Send link' }));
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByRole('heading', { name: 'Welcome back, Ana', level: 1 })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ben@keystone.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send link' }));
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByRole('heading', { name: 'Sign in to Keystone', level: 1 })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('ben@keystone.test');
  });
});

describe('the skyline', () => {
  it('is the same picture every time, inside its own frame, and hidden from screen readers', () => {
    const picture = skyline();
    const kinds = new Set(picture.map((l) => l.kind));

    expect(skyline()).toEqual(picture);

    for (const kind of ['far', 'nearer', 'wall-left-near', 'wall-right-away', 'glass', 'window', 'lit', 'lamp', 'trees']) expect(kinds).toContain(kind);

    for (const { d } of picture) expect(d).not.toMatch(/NaN|Infinity|undefined/);
    // The towers stand in the middle, and nothing of them is cut off at the top.
    const corners = picture.filter((l) => l.kind.startsWith('wall-')).flatMap((l) => [...l.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)]);

    for (const [, x, y] of corners) {
      expect(Math.abs(Number(x) - SKYLINE.width / 2)).toBeLessThan(200);
      expect(Number(y)).toBeGreaterThan(0);
    }

    const { container } = render(<SignIn signIn={vi.fn()} />);
    expect(container.querySelector('.skyline')).toHaveAttribute('aria-hidden', 'true');
  });
});
