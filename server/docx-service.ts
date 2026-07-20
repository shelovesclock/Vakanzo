import mammoth from "mammoth";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const MAX_ZIP_ENTRIES = 500;
const MAX_UNCOMPRESSED_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_UNCOMPRESSED_TOTAL_BYTES = 25 * 1024 * 1024;

export function validateDocxArchive(buffer: Buffer): void {
  if (buffer.length < 22) throw new Error("Invalid DOCX archive");

  const searchStart = Math.max(0, buffer.length - 65_557);
  let endOffset = -1;
  for (let offset = buffer.length - 22; offset >= searchStart; offset--) {
    if (buffer.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) throw new Error("Invalid DOCX archive");

  const entryCount = buffer.readUInt16LE(endOffset + 10);
  const centralDirectorySize = buffer.readUInt32LE(endOffset + 12);
  const centralDirectoryOffset = buffer.readUInt32LE(endOffset + 16);
  if (
    entryCount === 0 ||
    entryCount > MAX_ZIP_ENTRIES ||
    centralDirectoryOffset + centralDirectorySize > buffer.length
  ) {
    throw new Error("Unsafe DOCX archive");
  }

  let offset = centralDirectoryOffset;
  let totalUncompressed = 0;
  let hasContentTypes = false;
  let hasDocumentXml = false;

  for (let index = 0; index < entryCount; index++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new Error("Invalid DOCX archive");
    }

    const flags = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraFieldLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const entryEnd = offset + 46 + fileNameLength + extraFieldLength + commentLength;

    if (
      entryEnd > buffer.length ||
      (flags & 0x1) !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      uncompressedSize > MAX_UNCOMPRESSED_ENTRY_BYTES
    ) {
      throw new Error("Unsafe DOCX archive");
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_UNCOMPRESSED_TOTAL_BYTES) {
      throw new Error("Unsafe DOCX archive");
    }

    const fileName = buffer.toString("utf8", offset + 46, offset + 46 + fileNameLength);
    if (fileName === "[Content_Types].xml") hasContentTypes = true;
    if (fileName === "word/document.xml") hasDocumentXml = true;
    offset = entryEnd;
  }

  if (!hasContentTypes || !hasDocumentXml) throw new Error("Invalid DOCX archive");
}

export async function extractTextFromDocx(buffer: Buffer): Promise<string> {
  validateDocxArchive(buffer);
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

export async function generateDocx(text: string, title?: string): Promise<Buffer> {
  const lines = text.split("\n");
  const children: Paragraph[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      children.push(new Paragraph({ spacing: { after: 100 } }));
      continue;
    }

    const isHeading = /^[A-Z][A-Z\s&/,.-]{3,}$/.test(trimmed) ||
      trimmed.endsWith(":") && trimmed.length < 60 && !trimmed.includes(".");

    if (isHeading) {
      children.push(new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 100 },
        children: [
          new TextRun({
            text: trimmed.replace(/:$/, ""),
            bold: true,
            size: 24,
            font: "Calibri",
          }),
        ],
      }));
      continue;
    }

    const isBullet = trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("*");

    children.push(new Paragraph({
      bullet: isBullet ? { level: 0 } : undefined,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: isBullet ? trimmed.slice(1).trim() : trimmed,
          size: 22,
          font: "Calibri",
        }),
      ],
    }));
  }

  const doc = new Document({
    sections: [{
      properties: {
        page: {
          margin: {
            top: 720,
            bottom: 720,
            left: 720,
            right: 720,
          },
        },
      },
      children,
    }],
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}
