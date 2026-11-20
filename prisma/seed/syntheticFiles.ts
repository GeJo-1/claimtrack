/**
 * ============================================================
 * FILE: prisma/seed/syntheticFiles.ts
 * PURPOSE: Makes small, valid, clearly fake documents (PDF and PNG) for the demo claims.
 * USED BY: prisma/seed/claimBuilder.ts
 * HOW IT WORKS (plain English): builds a one-page PDF that says "SYNTHETIC DEMO DOCUMENT", or a
 *   small striped PNG picture, entirely in code (no downloads, no real people). The stored file
 *   name is taken from the file's own contents, so the same demo document always gets the same
 *   name: re-seeding rewrites the same files instead of piling up copies.
 * RELATED REQUIREMENT: Section 10 (synthetic data only); Section 5.3 (documents)
 * ============================================================
 */

import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';

// ------------------------------------------------------------
// SECTION 1: Types
// ------------------------------------------------------------
export type SeedFile = { storedName: string; buffer: Buffer };

export type SyntheticFile = SeedFile & {
  originalName: string;
  mimeType: string;
  checksumSha256: string;
};

type FileInput = { title: string; claimLabel: string; sequence: number };

// ------------------------------------------------------------
// SECTION 2: Make one file
// ------------------------------------------------------------
const PHOTO_WORDS = /photo|picture|image|damage/i;

/** Takes the document's title, the claim's label and a running number; returns a fake file and its details. */
export function makeSyntheticFile(input: FileInput): SyntheticFile {
  const isPhoto = PHOTO_WORDS.test(input.title);
  const buffer = isPhoto ? buildPng(input) : buildPdf(input);
  const extension = isPhoto ? 'png' : 'pdf';
  const checksumSha256 = createHash('sha256').update(buffer).digest('hex');
  const slug =
    input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'document';

  return {
    storedName: `${checksumSha256.slice(0, 32)}.${extension}`,
    originalName: `${slug}.${extension}`,
    mimeType: isPhoto ? 'image/png' : 'application/pdf',
    checksumSha256,
    buffer,
  };
}

// ------------------------------------------------------------
// SECTION 3: A one-page PDF
// What it does: writes the few parts a PDF needs (catalog, page list, page, text, font) and
//   a table of where each part starts, so any PDF viewer can open it.
// ------------------------------------------------------------
const asciiOnly = (text: string): string => text.replace(/[^\x20-\x7e]/g, '?');
const escapePdfText = (text: string): string => asciiOnly(text).replace(/[\\()]/g, '\\$&');

function buildPdf({ title, claimLabel, sequence }: FileInput): Buffer {
  const lines = [
    'SYNTHETIC DEMO DOCUMENT',
    'Not a real record. Created for the ClaimTrack demonstration.',
    '',
    `Document: ${title}`,
    `Claim: ${claimLabel}`,
    `Item: ${sequence}`,
  ];
  const stream = [
    'BT',
    '/F1 14 Tf',
    '72 760 Td',
    '20 TL',
    ...lines.map((line) => `(${escapePdfText(line)}) Tj T*`),
    'ET',
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((content, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${content}\nendobj\n`;
  });
  const tableAt = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) body += `${String(offset).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${tableAt}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}

// ------------------------------------------------------------
// SECTION 4: A small striped PNG
// What it does: draws diagonal colour bands (the colour comes from the claim label) and adds
//   a text note saying it is synthetic.
// ------------------------------------------------------------
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function buildPng({ claimLabel, sequence }: FileInput): Buffer {
  const width = 240;
  const height = 150;
  const colour = createHash('sha256').update(`${claimLabel}:${sequence}`).digest();
  const r = 60 + ((colour[0] ?? 0) % 120);
  const g = 60 + ((colour[1] ?? 0) % 120);
  const b = 60 + ((colour[2] ?? 0) % 120);

  const rowLength = width * 3 + 1; // one filter byte, then red/green/blue for every pixel
  const raw = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowLength; // the filter byte stays 0 ("no filter")
    for (let x = 0; x < width; x++) {
      const shade = (Math.floor((x + y) / 28) % 4) * 28;
      const at = rowStart + 1 + x * 3;
      raw[at] = Math.min(255, r + shade);
      raw[at + 1] = Math.min(255, g + shade);
      raw[at + 2] = Math.min(255, b + shade);
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bits per colour
  header[9] = 2; // red/green/blue

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('tEXt', Buffer.from('Comment\0SYNTHETIC DEMO IMAGE, not a real record', 'latin1')),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
