import { Button } from '@keystone/ui';
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';

// A box to sign in with the mouse, a pen or a finger: Company Details keeps the signature drawn in it (docs/adr/0038),
// and an excuse letter is signed in it (docs/adr/0084).

/** The most room a signature takes, in its own pixels. */
export const SIGNATURE_PIXELS = { width: 480, height: 160 } as const;

const { width: WIDTH, height: HEIGHT } = SIGNATURE_PIXELS;

/**
 * The box, with Clear under it. `onSign` is given the signature as a PNG data URL after each stroke, and '' once
 * cleared. `start` is a signature already drawn, shown to be kept, added to or cleared. `children` are buttons beside
 * Clear.
 */
export function SignaturePad({ onSign, start, children }: { onSign: (image: string) => void; start?: string; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Whether this stroke has drawn anything yet.
  const inked = useRef(false);
  const first = useRef(start);

  useEffect(() => {
    if (!first.current) return;
    const image = new Image();

    image.onload = () => canvas.current?.getContext('2d')?.drawImage(image, 0, 0);
    image.src = first.current;
  }, []);

  /** Where the pointer is, in the canvas's own pixels, however wide the box is drawn. */
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();

    return [(e.clientX - box.left) * (WIDTH / box.width), (e.clientY - box.top) * (HEIGHT / box.height)] as const;
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = e.currentTarget.getContext('2d');

    if (!g) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#111111';
    g.beginPath();
    g.moveTo(...at(e));
    inked.current = false;
  };

  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const g = e.currentTarget.getContext('2d');

    if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    g.lineTo(...at(e));
    g.stroke();
    inked.current = true;
  };

  /** The stroke is done: a tap that drew nothing is no signature. */
  const up = () => {
    if (inked.current && canvas.current) onSign(canvas.current.toDataURL('image/png'));
    inked.current = false;
  };

  const clear = () => {
    canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT);
    onSign('');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* White, as the paper it prints on. */}
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label="Sign here"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="aspect-[3/1] w-full touch-none rounded-control border border-line-bright bg-white"
      />
      <div className="flex items-center justify-end gap-2">
        <Button kind="quiet" className="mr-auto" onClick={clear}>Clear</Button>
        {children}
      </div>
    </div>
  );
}
