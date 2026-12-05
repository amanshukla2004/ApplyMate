/*
 * Purpose: Pure client-side PDF text and hyperlink extractor powered by pdfjs-dist with a local MV3 worker and (x, y) 2-column layout reconstruction.
 * Main exports/functions: TextItemBox, reconstructPageText(items, pageWidth), PDFParserService class (extractTextFromFile, extractText).
 * Connections: Imports pdfjs-dist and pdfjs-dist/build/pdf.worker.mjs?url; imported by Options.tsx, OnboardingWizard.tsx, ResumeVaultView.tsx, and ResumeParser.test.ts.
 * Assumptions/risks: No network calls; falls back to raw stream/operator decoding when pdfjs-dist worker fails (e.g. restricted environments).
 */
/**
 * PDFParserService — Pure client-side PDF text & hyperlink extractor powered by
 * Mozilla PDF.js (`pdfjs-dist`) with a local MV3 worker and (x, y) column-aware
 * reading-order reconstruction.
 * Connects with: `ResumeVaultView.tsx`, `OnboardingWizard.tsx`, `Options.tsx`,
 * and `resumeParserService.ts`.
 */
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof Worker !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TextRow {
  y: number;
  minX: number;
  maxX: number;
  items: PositionedTextItem[];
}

/**
 * Pure client-side PDF text extractor powered by Mozilla PDF.js (pdfjs-dist).
 * Decodes compressed object streams, /ToUnicode CMaps, CID fonts, and
 * reconstructs reading order for single- and two-column resume layouts
 * using exact (x, y) coordinates — 100% offline with a local extension worker.
 */
export class PDFParserService {
  static async extractText(fileOrBuffer: File | ArrayBuffer | Uint8Array): Promise<string> {
    let buffer: ArrayBuffer;
    let fileName = '';
    let mimeType = '';

    if (fileOrBuffer instanceof File) {
      fileName = fileOrBuffer.name || '';
      mimeType = fileOrBuffer.type || '';
      buffer = await fileOrBuffer.arrayBuffer();
    } else if (fileOrBuffer instanceof Uint8Array) {
      buffer = fileOrBuffer.buffer.slice(
        fileOrBuffer.byteOffset,
        fileOrBuffer.byteOffset + fileOrBuffer.byteLength
      ) as ArrayBuffer;
    } else {
      buffer = fileOrBuffer;
    }

    const bytes = new Uint8Array(buffer);
    if (bytes.length === 0) {
      throw new Error('The uploaded file is empty (0 bytes). Please select a valid PDF file.');
    }

    this.rejectKnownBinaryFormats(bytes);

    const binaryString = new TextDecoder('latin1').decode(bytes);
    const hasPdfHeader = binaryString.slice(0, 1024).includes('%PDF-');

    if (!hasPdfHeader) {
      if (fileName && !/\.pdf$/i.test(fileName) && mimeType !== 'application/pdf' && mimeType !== 'text/plain') {
        throw new Error('Unsupported file format. Please upload a valid text-based PDF (.pdf) resume.');
      }
      return new TextDecoder('utf-8').decode(bytes);
    }

    if (binaryString.includes('/Encrypt')) {
      throw new Error('This PDF is encrypted or password-protected. Please upload an unlocked, text-based PDF.');
    }

    try {
      return await this.extractWithPdfJs(bytes);
    } catch (err) {
      if (this.isPasswordError(err)) {
        throw new Error('This PDF is encrypted or password-protected. Please upload an unlocked, text-based PDF.');
      }
      // Fallback only for minimal/xref-less synthetic PDF streams (e.g. unit test fixtures)
      const fallback = this.extractMinimalPdfFallback(binaryString);
      if (fallback.trim()) {
        return fallback;
      }
      throw err;
    }
  }

  private static rejectKnownBinaryFormats(bytes: Uint8Array): void {
    const isZipOrDocx = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
    const isOleDoc = bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
    const isPng = bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isGif = bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
    if (isZipOrDocx || isOleDoc || isPng || isJpeg || isGif) {
      throw new Error('Unsupported file format. Please upload a text-based PDF (.pdf) rather than a Word document or image.');
    }
  }

  private static isPasswordError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const name = (err as { name?: string }).name || '';
    const msg = (err as { message?: string }).message || '';
    return name === 'PasswordException' || /password|encrypted/i.test(msg);
  }

  private static async extractWithPdfJs(bytes: Uint8Array): Promise<string> {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes.slice(),
      verbosity: 0,
    });

    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];
    const extractedUrls = new Set<string>();

    try {
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();

        const items: PositionedTextItem[] = [];
        for (const rawItem of textContent.items) {
          if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
          const str = this.normalizePdfText(rawItem.str);
          if (!str) continue;

          const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
          const x = Number(transform[4]) || 0;
          const y = Number(transform[5]) || 0;
          const width = Math.max(0, Number(rawItem.width) || 0);
          const height = Math.max(8, Number(rawItem.height) || Math.abs(Number(transform[3])) || 10);

          items.push({ str, x, y, width, height });
        }

        const pageText = reconstructPageText(items, viewport.width || 612);
        if (pageText.trim()) {
          pageTexts.push(pageText);
        }

        try {
          const annotations = await page.getAnnotations();
          for (const annot of annotations) {
            if (annot?.subtype === 'Link' && typeof annot.url === 'string' && /^https?:\/\//i.test(annot.url)) {
              extractedUrls.add(annot.url);
            }
          }
        } catch {
          // Ignore annotation read errors on malformed pages
        }
      }
    } finally {
      await loadingTask.destroy();
    }

    let combined = pageTexts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
    if (extractedUrls.size > 0) {
      const missingUrls = Array.from(extractedUrls).filter((u) => !combined.includes(u));
      if (missingUrls.length > 0) {
        combined = combined ? `${combined}\n${missingUrls.join('\n')}` : missingUrls.join('\n');
      }
    }

    return combined;
  }

  private static normalizePdfText(text: string): string {
    return text
      .replace(/\uFB00/g, 'ff')
      .replace(/\uFB01/g, 'fi')
      .replace(/\uFB02/g, 'fl')
      .replace(/\uFB03/g, 'ffi')
      .replace(/\uFB04/g, 'ffl')
      .replace(/\u00A0/g, ' ')
      .replace(/[\u2022\u25CF\u25AA\u25E6\u2219\uF0B7]/g, '•');
  }

  private static extractMinimalPdfFallback(binaryString: string): string {
    const btEtRegex = /BT([\s\S]*?)ET/g;
    const chunks: string[] = [];
    let match: RegExpExecArray | null;

    while ((match = btEtRegex.exec(binaryString)) !== null) {
      const block = match[1];
      const strRegex = /\(((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*)\)\s*(?:Tj|'|")/g;
      let strMatch: RegExpExecArray | null;
      while ((strMatch = strRegex.exec(block)) !== null) {
        const decoded = strMatch[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/\\\\/g, '\\');
        if (decoded.trim()) chunks.push(decoded);
      }
    }

    return chunks.join('\n').trim();
  }
}

/**
 * Reconstructs reading order from positioned PDF.js text runs on a single page.
 * Groups runs into horizontal rows, detects two-column body layouts via vertical
 * gutter analysis, and reads left column top-to-bottom before right column.
 */
export function reconstructPageText(items: PositionedTextItem[], pageWidth = 612): string {
  const nonEmpty = items.filter((item) => item.str.trim().length > 0);
  if (nonEmpty.length === 0) return '';

  const rows = groupIntoRows(nonEmpty);
  const splitX = detectColumnSplitX(rows, pageWidth);

  if (splitX === null) {
    return rows.map((row) => joinRowItems(row.items)).join('\n');
  }

  // Keep full-width header rows above and footer rows below the two-column region in normal order
  const firstSplitIdx = rows.findIndex((row) => !rowCrossesSplit(row, splitX));
  let lastSplitIdx = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (!rowCrossesSplit(rows[i], splitX)) {
      lastSplitIdx = i;
      break;
    }
  }

  const headerRows: TextRow[] = [];
  const footerRows: TextRow[] = [];
  const bodyItems: PositionedTextItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (firstSplitIdx !== -1 && i < firstSplitIdx && rowCrossesSplit(row, splitX)) {
      headerRows.push(row);
    } else if (lastSplitIdx !== -1 && i > lastSplitIdx && rowCrossesSplit(row, splitX)) {
      footerRows.push(row);
    } else {
      bodyItems.push(...row.items);
    }
  }

  const leftItems: PositionedTextItem[] = [];
  const rightItems: PositionedTextItem[] = [];

  for (const item of bodyItems) {
    if (item.x + Math.min(item.width * 0.25, 10) < splitX) {
      leftItems.push(item);
    } else {
      rightItems.push(item);
    }
  }

  const sections: string[] = [];
  if (headerRows.length > 0) {
    sections.push(headerRows.map((r) => joinRowItems(r.items)).join('\n'));
  }
  if (leftItems.length > 0) {
    sections.push(groupIntoRows(leftItems).map((r) => joinRowItems(r.items)).join('\n'));
  }
  if (rightItems.length > 0) {
    sections.push(groupIntoRows(rightItems).map((r) => joinRowItems(r.items)).join('\n'));
  }
  if (footerRows.length > 0) {
    sections.push(footerRows.map((r) => joinRowItems(r.items)).join('\n'));
  }

  return sections.join('\n');
}

function groupIntoRows(items: PositionedTextItem[]): TextRow[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: TextRow[] = [];
  for (const item of sorted) {
    const yTol = Math.max(3, Math.min(6, item.height * 0.45));
    const existing = rows.find((r) => Math.abs(r.y - item.y) <= yTol);
    if (existing) {
      existing.items.push(item);
      existing.minX = Math.min(existing.minX, item.x);
      existing.maxX = Math.max(existing.maxX, item.x + item.width);
    } else {
      rows.push({
        y: item.y,
        minX: item.x,
        maxX: item.x + item.width,
        items: [item],
      });
    }
  }

  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
  }
  rows.sort((a, b) => b.y - a.y);
  return rows;
}

function mergeRowSpans(items: PositionedTextItem[], maxWordGap = 22): Array<{ startX: number; endX: number }> {
  if (items.length === 0) return [];
  const spans: Array<{ startX: number; endX: number }> = [
    { startX: items[0].x, endX: items[0].x + items[0].width },
  ];
  for (let i = 1; i < items.length; i++) {
    const prev = spans[spans.length - 1];
    const currStart = items[i].x;
    const currEnd = items[i].x + items[i].width;
    if (currStart - prev.endX <= maxWordGap) {
      prev.endX = Math.max(prev.endX, currEnd);
    } else {
      spans.push({ startX: currStart, endX: currEnd });
    }
  }
  return spans;
}

function rowCrossesSplit(row: TextRow, splitX: number): boolean {
  const spans = mergeRowSpans(row.items);
  return spans.some((span) => span.startX < splitX - 6 && span.endX > splitX + 6);
}

function detectColumnSplitX(rows: TextRow[], pageWidth: number): number | null {
  if (rows.length < 8) return null;

  const minCandidate = pageWidth * 0.26;
  const maxCandidate = pageWidth * 0.74;
  let bestSplit: number | null = null;
  let bestScore = -1;

  for (let x = minCandidate; x <= maxCandidate; x += 6) {
    let leftOnlyRows = 0;
    let rightOnlyRows = 0;
    let dualColumnRows = 0;
    let crossingItems = 0;

    for (const row of rows) {
      const hasCrossing = rowCrossesSplit(row, x);
      if (hasCrossing) {
        crossingItems++;
        continue;
      }
      const hasLeft = row.items.some((it) => it.x + it.width <= x + 2);
      const hasRight = row.items.some((it) => it.x >= x - 2);
      if (hasLeft && hasRight) {
        // Ensure there is a genuine vertical column gutter (>= 26 pt) around splitX
        const leftMax = Math.max(...row.items.filter((it) => it.x + it.width <= x + 2).map((it) => it.x + it.width));
        const rightMin = Math.min(...row.items.filter((it) => it.x >= x - 2).map((it) => it.x));
        if (rightMin - leftMax >= 26) {
          dualColumnRows++;
        }
      } else if (hasLeft) {
        leftOnlyRows++;
      } else if (hasRight) {
        rightOnlyRows++;
      }
    }

    const totalLeft = leftOnlyRows + dualColumnRows;
    const totalRight = rightOnlyRows + dualColumnRows;
    if (
      dualColumnRows >= 3 &&
      (rightOnlyRows >= 1 || dualColumnRows >= 6) &&
      totalLeft >= 4 &&
      totalRight >= 4 &&
      crossingItems <= Math.max(3, Math.floor(rows.length * 0.15))
    ) {
      const score = dualColumnRows * 3 + Math.min(totalLeft, totalRight) - crossingItems * 4;
      if (score > bestScore) {
        bestScore = score;
        bestSplit = x;
      }
    }
  }

  return bestSplit;
}

function joinRowItems(items: PositionedTextItem[]): string {
  if (items.length === 0) return '';
  let result = items[0].str.trimEnd();
  let prevEnd = items[0].x + items[0].width;

  for (let i = 1; i < items.length; i++) {
    const item = items[i];
    const text = item.str;
    if (!text) continue;

    const gap = item.x - prevEnd;
    const avgCharWidth = item.width > 0 && text.length > 0 ? item.width / text.length : 4;
    const needsSpace =
      gap > Math.max(1.5, avgCharWidth * 0.25) &&
      !result.endsWith(' ') &&
      !text.startsWith(' ');

    result += (needsSpace ? ' ' : '') + text;
    prevEnd = Math.max(prevEnd, item.x + item.width);
  }

  return result.replace(/\s{2,}/g, ' ').trim();
}
