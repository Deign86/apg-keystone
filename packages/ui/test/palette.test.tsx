import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Palette, paletteMatches, type PaletteItem } from '../src/overlays';

const items: PaletteItem[] = [
  { id: 'vouchers', label: 'Check Vouchers', also: 'Finance', hint: 'Ctrl+3' },
  { id: 'receipts', label: 'Acknowledgement Receipts', also: 'Finance Receipts' },
  { id: 'payroll', label: 'Payroll', also: 'People' },
];

afterEach(cleanup);

describe('paletteMatches', () => {
  it('keeps what has every word typed, in its name or what else it goes by, in any case and order', () => {
    const ids = (q: string) => paletteMatches(items, q).map((i) => i.id);

    expect(ids('')).toEqual(['vouchers', 'receipts', 'payroll']);
    expect(ids('  ')).toEqual(['vouchers', 'receipts', 'payroll']);
    expect(ids('FIN')).toEqual(['vouchers', 'receipts']);
    expect(ids('vouch fin')).toEqual(['vouchers']);
    expect(ids('fin vouch')).toEqual(['vouchers']);
    expect(ids('people vouchers')).toEqual([]);
  });
});

describe('Palette', () => {
  function open() {
    const onPick = vi.fn();
    const onOpenChange = vi.fn();

    render(<Palette open onOpenChange={onOpenChange} title="Go to a screen" placeholder="Type" items={items} onPick={onPick} empty="Nothing by that name." />);

    return { onPick, onOpenChange, box: screen.getByRole('combobox', { name: 'Go to a screen' }) };
  }

  const selected = () => screen.getAllByRole('option').filter((o) => o.getAttribute('aria-selected') === 'true').map((o) => o.textContent);

  it('starts on the first, moves with the arrow keys within the list, and picks with Enter', async () => {
    const { onPick, onOpenChange, box } = open();

    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(selected()).toEqual(['Check VouchersCtrl+3']);
    expect(box.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[0].id);

    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(selected()).toEqual(['Check VouchersCtrl+3']);
    fireEvent.keyDown(box, { key: 'End' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(selected()).toEqual(['Payroll']);
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    fireEvent.keyDown(box, { key: 'Enter' });

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onPick).toHaveBeenCalledWith('receipts');
  });

  it('narrows as you type, back to the first, picks by a click, and says so when nothing matches', () => {
    const { onPick, box } = open();

    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.change(box, { target: { value: 'fin' } });
    expect(selected()).toEqual(['Check VouchersCtrl+3']);
    fireEvent.click(screen.getByRole('option', { name: 'Acknowledgement Receipts' }));
    expect(onPick).toHaveBeenCalledWith('receipts');

    fireEvent.change(box, { target: { value: 'zzz' } });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box.getAttribute('aria-controls')).toBeNull();
    expect(box.getAttribute('aria-activedescendant')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Nothing by that name.');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledTimes(1);
  });
});
