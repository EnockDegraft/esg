import { describe, expect, it } from 'vitest';
import {
  DOC_TYPE_CODES,
  MAX_FILE_BYTES,
  cleanFileName,
  detectKind,
  formatSize,
  missingRegulatoryAttachments,
  precheckFile,
} from './attachments';

const bytes = (...b: number[]) => new Uint8Array([...b, 0, 0, 0, 0, 0, 0, 0, 0]);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const JPG = bytes(0xff, 0xd8, 0xff, 0xe0);
const ZIP = bytes(0x50, 0x4b, 0x03, 0x04);
const HTML = new TextEncoder().encode('<html><script>alert(1)</script>');

describe('DOC_TYPE_CODES', () => {
  it('has every section 4 item plus the exclusion screening form', () => {
    for (const code of ['EPA', 'ESIA', 'FACTORY_SAFETY', 'OTHER_4', 'EXCLUSION_SCREENING']) expect(DOC_TYPE_CODES.has(code)).toBe(true);
    expect(DOC_TYPE_CODES.has('category')).toBe(false);
  });
});

describe('missingRegulatoryAttachments', () => {
  const attachment = (docType: string) => ({
    id: 1,
    docType,
    name: 'copy.pdf',
    sizeBytes: 100,
    uploadedAt: '2026-12-08T10:00:00.000Z',
    uploadedBy: 'RM',
  });

  it('requires a copy for each selected regulatory item and ignores unselected items', () => {
    expect(missingRegulatoryAttachments(['EPA', 'GSA'], [attachment('EPA')])).toEqual([
      expect.objectContaining({ code: 'GSA' }),
    ]);
  });

  it('does not require uploads when no regulatory item is selected', () => {
    expect(missingRegulatoryAttachments([], [])).toEqual([]);
  });
});

describe('detectKind', () => {
  it.each([
    ['permit.pdf', PDF, 'application/pdf'],
    ['Permit.PDF', PDF, 'application/pdf'],
    ['scan.png', PNG, 'image/png'],
    ['photo.jpeg', JPG, 'image/jpeg'],
    ['photo.jpg', JPG, 'image/jpeg'],
    ['form.docx', ZIP, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['data.xlsx', ZIP, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ])('accepts %s when its content matches', (name, head, mime) => {
    expect(detectKind(name, head)?.mime).toBe(mime);
  });

  it.each([
    ['page.pdf', HTML],
    ['image.png', PDF],
    ['run.exe', ZIP],
    ['old.doc', ZIP],
    ['noextension', PDF],
    ['file.svg', HTML],
  ])('refuses %s whose type or content does not match', (name, head) => {
    expect(detectKind(name, head)).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('keeps the base name only and removes control and reserved characters', () => {
    expect(cleanFileName('C:\\Users\\rm\\EPA permit.pdf')).toBe('EPA permit.pdf');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd');
    expect(cleanFileName('a"b<c>\n.pdf')).toBe('a_b_c__.pdf');
    expect(cleanFileName('..')).toBe('document');
  });

  it('shortens long names but keeps the extension', () => {
    const name = cleanFileName(`${'x'.repeat(300)}.pdf`);
    expect(name.length).toBeLessThanOrEqual(200);
    expect(name.endsWith('.pdf')).toBe(true);
  });
});

describe('precheckFile', () => {
  it('refuses wrong types, empty files and files over the limit', () => {
    expect(precheckFile({ name: 'a.pdf', size: 100 })).toBeNull();
    expect(precheckFile({ name: 'a.exe', size: 100 })).toMatch(/Only/);
    expect(precheckFile({ name: 'a.pdf', size: 0 })).toMatch(/empty/);
    expect(precheckFile({ name: 'a.pdf', size: MAX_FILE_BYTES + 1 })).toMatch(/larger/);
  });

  it('formatSize is readable', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
