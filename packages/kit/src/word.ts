import type { Company } from '@keystone/core';
import type { Files } from './context';

// A paper as a Word document (.docx), for a paper someone changes after it leaves Keystone: a school that asks for a
// Word file, a turnover a supervisor edits (docs/adr/0068). A screen describes the document as blocks (a title, its
// facts, a table, paragraphs, the signature lines) and the kit writes the file, under the company's name and address,
// in the house's Word look: Calibri, a gold title, ruled tables with a pale gold heading band. The Word writer is loaded
// only when a document is written, so the app opens without it.

/** Words of one style: bold or not. */
export type WordRun = { text: string; bold?: boolean };

/** A cell's words, each run with its own style. A line break in the text starts a new line. */
export type WordCell = WordRun[];

/** Plain words, as a cell or a paragraph. */
export const plain = (text: string): WordRun[] => [{ text }];

export type WordBlock =
  /** The document's title, centred, in gold capitals. */
  | { kind: 'title'; text: string }
  /** A heading over the part of the document under it: a day of a report. */
  | { kind: 'heading'; text: string }
  /** A line centred under the title: a name (bold), a role. */
  | { kind: 'centred'; text: string; bold?: boolean }
  /** The document's facts, two to a row, as on the paper: [label, value]. */
  | { kind: 'facts'; rows: [label: string, value: string][] }
  /** A ruled table: its headings, its rows, each column's share of the width, and the columns centred. */
  | { kind: 'table'; head: string[]; rows: WordCell[][]; widths?: number[]; centre?: number[] }
  /** A paragraph of text. */
  | { kind: 'paragraph'; runs: WordRun[] }
  /** The signature lines side by side: the name over what the signer is. */
  | { kind: 'signatures'; names: [who: string, role: string][] };

export interface WordDocument {
  /** The company whose name and address head the page. */
  company: Pick<Company, 'name' | 'address'>;
  blocks: WordBlock[];
}

export const WORD_FILES = [{ name: 'Word document', extensions: ['docx'] }];

const FONT = 'Calibri';
const GOLD = '8A650C';
const INK = '18181B';
const MUTED = '5A5A63';
const BAND = 'F6F0DE';
const RULE = 'BFBFBF';

/** Half-points, as Word measures a font: 10.5 pt is 21. */
const pt = (size: number) => Math.round(size * 2);

/** A table's width in fiftieths of a percent, as Word counts a percentage. */
const WHOLE = 5000;

/** Runs split at their line breaks: one list of runs per line. */
export function splitLines(runs: WordRun[]): WordRun[][] {
  const out: WordRun[][] = [[]];

  for (const r of runs) {
    r.text.split('\n').forEach((part, i) => {
      if (i) out.push([]);

      if (part) out[out.length - 1].push({ ...r, text: part });
    });
  }

  return out;
}

/** Text with **double asterisks** around its bold parts, as runs. */
export function boldRuns(text: string): WordRun[] {
  return text.split(/(\*\*[^*]+\*\*)/g).flatMap((part): WordRun[] => {
    if (!part) return [];

    return /^\*\*[^*]+\*\*$/.test(part) ? [{ text: part.slice(2, -2), bold: true }] : [{ text: part }];
  });
}

/** The .docx file's bytes for a document. */
export async function wordBytes(doc: WordDocument): Promise<Uint8Array> {
  const d = await import('docx');
  const text = (r: WordRun, size = 10.5, color = INK) => new d.TextRun({ text: r.text, bold: r.bold, font: FONT, size: pt(size), color });
  const line = { style: d.BorderStyle.SINGLE, size: 6, color: RULE };
  const none = { style: d.BorderStyle.NONE, size: 0, color: 'auto' };
  const ruled = { top: line, bottom: line, left: line, right: line };
  const margins = { top: 80, bottom: 80, left: 110, right: 110 };
  const gap = () => new d.Paragraph({ spacing: { after: 120 }, children: [] });

  /** A cell's lines as paragraphs, at least one. */
  const paragraphs = (cell: WordCell, centred: boolean, size?: number) => splitLines(cell).map((ln) => new d.Paragraph({
    alignment: centred ? d.AlignmentType.CENTER : d.AlignmentType.LEFT, spacing: { after: 40 }, children: ln.map((r) => text(r, size)),
  }));

  function table(head: string[], rows: WordCell[][], widths: number[] = head.map(() => 1), centre: number[] = []) {
    const total = widths.reduce((a, b) => a + b, 0);
    const width = (i: number) => ({ size: Math.round((widths[i] / total) * WHOLE), type: d.WidthType.PERCENTAGE });

    return new d.Table({
      width: { size: WHOLE, type: d.WidthType.PERCENTAGE },
      rows: [
        new d.TableRow({
          tableHeader: true,
          children: head.map((h, i) => new d.TableCell({
            width: width(i), borders: ruled, margins, shading: { type: d.ShadingType.CLEAR, color: 'auto', fill: BAND },
            children: [new d.Paragraph({ alignment: centre.includes(i) ? d.AlignmentType.CENTER : d.AlignmentType.LEFT, children: [text({ text: h.toUpperCase(), bold: true }, 9, GOLD)] })],
          })),
        }),
        ...rows.map((row) => new d.TableRow({
          cantSplit: true,
          children: row.map((cell, i) => new d.TableCell({
            width: width(i), borders: ruled, margins, verticalAlign: centre.includes(i) ? d.VerticalAlign.CENTER : d.VerticalAlign.TOP,
            children: paragraphs(cell, centre.includes(i)),
          })),
        })),
      ],
    });
  }

  /** The facts in a ruled box, two pairs to a row: the labels small, the values bold. */
  function facts(rows: [string, string][]) {
    const lines: [string, string][][] = [];

    for (let i = 0; i < rows.length; i += 2) lines.push(rows.slice(i, i + 2));

    return new d.Table({
      width: { size: WHOLE, type: d.WidthType.PERCENTAGE },
      rows: lines.map((pairs) => new d.TableRow({
        children: [0, 1].flatMap((j) => {
          const [label, value] = pairs[j] ?? ['', ''];

          return [
            new d.TableCell({ width: { size: 900, type: d.WidthType.PERCENTAGE }, borders: { ...ruled, right: none }, margins, verticalAlign: d.VerticalAlign.CENTER, children: [new d.Paragraph({ children: [text({ text: label.toUpperCase(), bold: true }, 8.5, MUTED)] })] }),
            new d.TableCell({ width: { size: 1600, type: d.WidthType.PERCENTAGE }, borders: { ...ruled, left: none }, margins, verticalAlign: d.VerticalAlign.CENTER, children: [new d.Paragraph({ children: [text({ text: value, bold: true })] })] }),
          ];
        }),
      })),
    });
  }

  /** The signature lines side by side, a gap between them. */
  function signatures(names: [string, string][]) {
    const share = Math.round((WHOLE - 400 * (names.length - 1)) / names.length);

    return new d.Table({
      width: { size: WHOLE, type: d.WidthType.PERCENTAGE },
      rows: [new d.TableRow({
        children: names.flatMap(([who, role], i) => [
          ...(i ? [new d.TableCell({ width: { size: 400, type: d.WidthType.PERCENTAGE }, borders: { top: none, bottom: none, left: none, right: none }, children: [new d.Paragraph('')] })] : []),
          new d.TableCell({
            width: { size: share, type: d.WidthType.PERCENTAGE },
            borders: { top: { style: d.BorderStyle.SINGLE, size: 8, color: INK }, bottom: none, left: none, right: none },
            children: [
              new d.Paragraph({ children: [text({ text: who.toUpperCase(), bold: true }, 10)] }),
              new d.Paragraph({ children: [text({ text: role.toUpperCase() }, 8, MUTED)] }),
            ],
          }),
        ]),
      })],
    });
  }

  const blocks = doc.blocks.flatMap((b) => {
    switch (b.kind) {
      case 'title':
        return [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { before: 120, after: 200 }, children: [text({ text: b.text.toUpperCase(), bold: true }, 14, GOLD)] })];
      case 'heading':
        return [new d.Paragraph({ keepNext: true, spacing: { before: 200, after: 80 }, children: [text({ text: b.text.toUpperCase(), bold: true }, 9, MUTED)] })];
      case 'centred':
        return [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 60 }, children: [text({ text: b.text, bold: b.bold }, b.bold ? 12 : 10.5)] })];
      case 'facts':
        return [facts(b.rows), gap()];
      case 'table':
        return [table(b.head, b.rows, b.widths, b.centre), gap()];
      case 'paragraph':
        return [new d.Paragraph({ alignment: d.AlignmentType.JUSTIFIED, spacing: { after: 120 }, children: b.runs.map((r) => text(r)) })];
      case 'signatures':
        return [new d.Paragraph({ spacing: { before: 720 }, children: [] }), signatures(b.names)];
    }
  });

  const letterhead = [
    new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: [text({ text: doc.company.name.toUpperCase(), bold: true }, 10, GOLD)] }),
    ...(doc.company.address ? [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 160 }, children: [text({ text: doc.company.address }, 8.5, MUTED)] })] : []),
  ];

  const file = new d.Document({
    creator: doc.company.name,
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children: [...letterhead, ...blocks] }],
  });

  return new Uint8Array(await d.Packer.toArrayBuffer(file));
}

/** Writes the document and asks where to save it. Returns the file's name, or null if cancelled. */
export async function saveWord(doc: WordDocument, name: string, files: Pick<Files, 'save'>): Promise<string | null> {
  return files.save(name, await wordBytes(doc), WORD_FILES);
}
