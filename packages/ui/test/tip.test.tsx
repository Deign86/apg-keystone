import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cutShort, Tip, TipProvider } from '../src/tip';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/** The words of the tip that is open, or null. */
const tip = () => document.querySelector('[data-ui="tip"]')?.textContent ?? null;

const focus = (el: HTMLElement) => act(() => el.focus());

/** Gives an element words wider than it has room for, or not: jsdom lays nothing out. */
function sized(el: Element, words: number, room: number) {
  vi.spyOn(el, 'scrollWidth', 'get').mockReturnValue(words);
  vi.spyOn(el, 'clientWidth', 'get').mockReturnValue(room);
}

describe('Tip', () => {
  it('opens on what the keyboard is on, one at a time, and goes with it or on Escape', async () => {
    render(
      <TipProvider>
        <Tip text="Stays in view"><button type="button">Pin</button></Tip>
        <Tip text="Check Vouchers" says="name" keys="Ctrl+3"><button type="button" aria-label="Check Vouchers" /></Tip>
      </TipProvider>,
    );
    expect(tip()).toBeNull();

    focus(screen.getByRole('button', { name: 'Pin' }));
    await vi.waitFor(() => expect(tip()).toBe('Stays in view'));

    focus(screen.getByRole('button', { name: 'Check Vouchers' }));
    await vi.waitFor(() => expect(tip()).toBe('Check VouchersCtrl+3'));
    expect(document.querySelectorAll('[data-ui="tip"]')).toHaveLength(1);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await vi.waitFor(() => expect(tip()).toBeNull());
  });

  it('reads aloud what the control does not say itself, and never its own words again', () => {
    render(
      <TipProvider>
        <Tip text="Stays in view"><button type="button">Pin</button></Tip>
        <Tip text="Home" says="name"><button type="button" aria-label="Home" /></Tip>
        <Tip text="Meralco" says="cut"><button type="button">Meralco</button></Tip>
      </TipProvider>,
    );

    expect(screen.getByRole('button', { name: 'Pin' }).getAttribute('aria-description')).toBe('Stays in view');
    expect(screen.getByRole('button', { name: 'Home' }).hasAttribute('aria-description')).toBe(false);
    expect(screen.getByRole('button', { name: 'Meralco' }).hasAttribute('aria-description')).toBe(false);
  });

  it('shows words in full only while they are cut short', async () => {
    render(<TipProvider><Tip text="Manila Electric Company" says="cut"><button type="button" style={{ textOverflow: 'ellipsis' }}>Manila Electric Company</button></Tip></TipProvider>);
    const name = screen.getByRole('button');

    sized(name, 120, 120);
    focus(name);
    await act(() => new Promise((done) => { setTimeout(done, 50); }));
    expect(tip()).toBeNull();

    act(() => name.blur());
    sized(name, 180, 120);
    focus(name);
    await vi.waitFor(() => expect(tip()).toBe('Manila Electric Company'));
  });

  it('goes when its words do, as while a signature is dragged', async () => {
    const pin = (text?: string) => <TipProvider><Tip text={text}><button type="button">Pin</button></Tip></TipProvider>;
    const { rerender } = render(pin('Drag to move'));

    focus(screen.getByRole('button'));
    await vi.waitFor(() => expect(tip()).toBe('Drag to move'));
    rerender(pin());
    await vi.waitFor(() => expect(tip()).toBeNull());
  });

  it('opens nothing with no words, and leaves the element as it is outside Keystone', async () => {
    const { unmount } = render(<TipProvider><Tip text={undefined}><button type="button">Used by</button></Tip></TipProvider>);

    focus(screen.getByRole('button'));
    await act(() => new Promise((done) => { setTimeout(done, 50); }));
    expect(tip()).toBeNull();
    unmount();

    const { container } = render(<Tip text="More"><button type="button">Alone</button></Tip>);

    expect(container.innerHTML).toBe('<button type="button">Alone</button>');
  });
});

describe('cutShort', () => {
  it('asks the nearest thing that cuts words short, such as the cell a name is in', () => {
    render(<div data-testid="cell" style={{ textOverflow: 'ellipsis' }}><span>Novatek</span></div>);
    sized(screen.getByTestId('cell'), 200, 90);

    expect(cutShort(screen.getByText('Novatek'))).toBe(true);
  });

  it('is never so where nothing cuts them', () => {
    render(<p>Novatek</p>);
    sized(screen.getByText('Novatek'), 200, 90);

    expect(cutShort(screen.getByText('Novatek'))).toBe(false);
  });
});
