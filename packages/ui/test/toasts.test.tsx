import { describe, expect, it } from 'vitest';
import { boxOf, toastEdge, toastLift, type ScreenBox } from '../src/overlays';

// A 1280×720 window with the rail: three toasts take 150px, 20px off the bottom, centred beside it.
const HEIGHT = 720;
const atBottom: ScreenBox = { top: 550, bottom: 700, left: 498, right: 1018 };
const atTop: ScreenBox = { top: 20, bottom: 170, left: 498, right: 1018 };

const box = (top: number, bottom: number, left = 629, right = 733): ScreenBox => ({ top, bottom, left, right });

describe('toastEdge', () => {
  it('stays at the bottom while nothing being worked on is under the toasts', () => {
    expect(toastEdge('bottom', atBottom, HEIGHT, box(300, 336), box(250, 400))).toBe('bottom');
  });

  it('moves to the top when the bottom would cover the control in use', () => {
    // Interns › Update hours: Save hours at the foot of its form, under three toasts.
    expect(toastEdge('bottom', atBottom, HEIGHT, box(582, 618), box(460, 618, 287, 733))).toBe('top');
  });

  it('moves to the top when the bottom would cover the rest of the form, though not the field in use', () => {
    expect(toastEdge('bottom', atBottom, HEIGHT, box(480, 516, 287, 427), box(460, 618, 287, 733))).toBe('top');
  });

  it('keeps clear of the control itself when its form fills the window', () => {
    const tall = box(-200, 1400, 268, 1248);

    expect(toastEdge('bottom', atBottom, HEIGHT, box(600, 636), tall)).toBe('top');
    expect(toastEdge('bottom', atBottom, HEIGHT, box(300, 336), tall)).toBe('bottom');
    expect(toastEdge('top', atTop, HEIGHT, box(60, 96), tall)).toBe('bottom');
  });

  it('stays where it is on a tie, and when the other edge would cover as much', () => {
    expect(toastEdge('top', atTop, HEIGHT, box(300, 336), box(250, 400))).toBe('top');
    // A long note field that reaches under both.
    expect(toastEdge('bottom', atBottom, HEIGHT, box(120, 640), box(100, 660))).toBe('bottom');
  });

  it('goes back to the bottom when the work moves under the toasts at the top', () => {
    expect(toastEdge('top', atTop, HEIGHT, box(100, 136), box(80, 300))).toBe('bottom');
  });

  it('counts only what is under the toasts across, not beside them', () => {
    // A form's buttons to the right of the toasts' column, as on a wide window.
    expect(toastEdge('bottom', atBottom, HEIGHT, box(600, 636, 1100, 1200), box(560, 640, 1040, 1248))).toBe('bottom');
  });

  it('weighs the other edge at the same distance from it', () => {
    // On a phone with a home bar: 34px off the bottom, so 34px off the top.
    const phone: ScreenBox = { top: 700, bottom: 810, left: 16, right: 374 };

    expect(toastEdge('bottom', phone, 844, box(760, 804, 16, 374), null)).toBe('top');
    // From 140px down it reaches under the top too (34 to 144px), so it stays: 20px off the top would have cleared it.
    expect(toastEdge('bottom', phone, 844, box(140, 760, 16, 374), null)).toBe('bottom');
  });
});

describe('boxOf', () => {
  it('keeps every side when the box is copied, as a DOMRect does not', () => {
    // SAFETY: only the one method is called; the getters on the prototype are what a browser's DOMRect has.
    const el = { getBoundingClientRect: () => Object.create({ get top() { return 1; }, get right() { return 2; }, get bottom() { return 3; }, get left() { return 4; } }) } as Element;

    expect({ ...boxOf(el) }).toEqual({ top: 1, right: 2, bottom: 3, left: 4 });
  });
});

describe('toastLift', () => {
  it('clears a save row pinned to the foot of the window, and one a little above it', () => {
    expect(toastLift(atBottom, HEIGHT, [box(650, 720)])).toBe(70);
    // A long form scrolled to its end: its save row stops 56px off the foot, and three toasts reach over it.
    expect(toastLift(atBottom, HEIGHT, [box(560, 664)])).toBe(160);
  });

  it('is measured from where the toasts rest, so being lifted already changes nothing', () => {
    const lifted = { ...atBottom, top: atBottom.top - 160, bottom: atBottom.bottom - 160 };

    expect(toastLift(lifted, HEIGHT, [box(560, 664)])).toBe(160);
  });

  it('stays down for a bar out of reach, beside the toasts, or not shown', () => {
    expect(toastLift(atBottom, HEIGHT, [])).toBe(0);
    expect(toastLift(atBottom, HEIGHT, [box(300, 400), box(650, 720, 20, 400), box(0, 0)])).toBe(0);
  });
});
