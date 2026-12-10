import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { boldRuns, plain, saveWord, splitLines, WORD_FILES, wordBytes, type WordDocument } from '../src/word';

// A paper as a Word document (docs/adr/0068): the file is a real .docx, its words in order, bold where asked, under the
// company's name and address.

const company = { name: 'Alpha Premier Group of Companies', address: 'Suite 1, Sample Tower, Pasig City' };

const doc: WordDocument = {
  company,
  blocks: [
    { kind: 'title', text: 'Intern Turnover Document' },
    { kind: 'centred', text: 'Bea Santos', bold: true },
    { kind: 'facts', rows: [['Intern', 'Bea Santos'], ['Period covered', 'November 2, 2026']] },
    { kind: 'table', head: ['Job tasks', 'Turnover'], rows: [[boldRuns('Keeping the **listings folder** in order.'), plain('Gio Sy')], [plain('Line one\nLine two'), plain('')]], widths: [1, 1], centre: [1] },
    { kind: 'heading', text: 'Monday, Nov 2, 2026' },
    { kind: 'paragraph', runs: plain('A good week.') },
    { kind: 'signatures', names: [['Bea Santos', 'Prepared by'], ['', 'Immediate supervisor']] },
  ],
};

/** The document's main text part, as Word keeps it. */
async function documentXml(d: WordDocument) {
  return strFromU8(unzipSync(await wordBytes(d))['word/document.xml']);
}

describe('a paper as a Word document', () => {
  it('is a .docx whose words come in order, under the company', async () => {
    const xml = await documentXml(doc);
    const words = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].flatMap((m) => (m[1] ? [m[1]] : [])).join('|');

    expect(words).toBe([
      'ALPHA PREMIER GROUP OF COMPANIES', 'Suite 1, Sample Tower, Pasig City', 'INTERN TURNOVER DOCUMENT', 'Bea Santos',
      'INTERN', 'Bea Santos', 'PERIOD COVERED', 'November 2, 2026',
      'JOB TASKS', 'TURNOVER', 'Keeping the ', 'listings folder', ' in order.', 'Gio Sy', 'Line one', 'Line two',
      'MONDAY, NOV 2, 2026', 'A good week.', 'BEA SANTOS', 'PREPARED BY', 'IMMEDIATE SUPERVISOR',
    ].join('|'));
  });

  it('prints the words between double asterisks in bold, and nothing else', async () => {
    const xml = await documentXml({ company, blocks: [{ kind: 'paragraph', runs: boldRuns('Keeping the **listings folder** in order.') }] });
    const bold = [...xml.matchAll(/<w:r>(.*?)<\/w:r>/g)].flatMap((m) => (m[1].includes('<w:b/>') ? [/<w:t[^>]*>([^<]*)</.exec(m[1])?.[1]] : []));

    expect(bold).toEqual(['ALPHA PREMIER GROUP OF COMPANIES', 'listings folder']);
  });

  it('keeps each typed line its own line, and asks where to save it as a Word document', async () => {
    expect(splitLines(plain('One\n\nTwo'))).toEqual([[{ text: 'One' }], [], [{ text: 'Two' }]]);

    const saved: { name: string; bytes: Uint8Array; filters: typeof WORD_FILES }[] = [];

    const save = async (n: string, bytes: Uint8Array, filters: typeof WORD_FILES) => {
      saved.push({ name: n, bytes, filters });

      return n;
    };

    const name = await saveWord(doc, 'Bea Santos turnover.docx', { save });

    expect(name).toBe('Bea Santos turnover.docx');
    expect(saved[0].filters).toEqual([{ name: 'Word document', extensions: ['docx'] }]);
    expect(strFromU8(saved[0].bytes.subarray(0, 2))).toBe('PK');
  });
});
