import zlib from "node:zlib";
import { computeDeterministicEmbedding } from "./embeddings";
import type { KnowledgeChunkRecord } from "./types";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&sect;/gi, "Section ")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    });
}

/**
 * Extracts structured plain text from HTML (e.g., India Code bare acts, eCourts / SCI judgment HTML)
 * preserving block paragraph breaks, section headings, and numbered clauses.
 */
export function extractTextFromHtml(html: string): string {
  const withoutScripts = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "\n")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "\n")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, "\n")
    .replace(/<!--[\s\S]*?-->/g, "\n");

  const withBreaks = withoutScripts
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|h1|h2|h3|h4|h5|h6|li|tr|blockquote|header)>/gi, "\n")
    .replace(/<(h1|h2|h3|h4|h5|h6|p|section|article|li|tr)[^>]*>/gi, "\n");

  const stripped = decodeHtmlEntities(withBreaks.replace(/<[^>]+>/g, " "));

  return stripped
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

function decodePdfLiteralString(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === "n") {
        out += "\n";
        i += 1;
      } else if (next === "r") {
        out += "\n";
        i += 1;
      } else if (next === "t") {
        out += " ";
        i += 1;
      } else if (next === "(" || next === ")" || next === "\\") {
        out += next;
        i += 1;
      } else if (/[0-7]/.test(next)) {
        const octMatch = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/);
        if (octMatch) {
          out += String.fromCharCode(parseInt(octMatch[0], 8));
          i += octMatch[0].length;
        }
      } else {
        out += next;
        i += 1;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodePdfHexString(hexRaw: string): string {
  const clean = hexRaw.replace(/[^0-9a-fA-F]/g, "");
  if (!clean) return "";
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  // Detect UTF-16BE BOM FEFF
  if (padded.toLowerCase().startsWith("feff")) {
    let out = "";
    for (let i = 4; i + 3 < padded.length; i += 4) {
      const code = parseInt(padded.slice(i, i + 4), 16);
      if (code >= 32 || code === 10) out += String.fromCharCode(code);
    }
    return out;
  }
  let out = "";
  for (let i = 0; i + 1 < padded.length; i += 2) {
    const code = parseInt(padded.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) {
      out += String.fromCharCode(code);
    }
  }
  return out;
}

function parsePdfContentStreamOps(content: string): string {
  const pieces: string[] = [];
  const btBlocks = content.match(/BT[\s\S]*?ET/g) || [content];

  for (const block of btBlocks) {
    // Process line by line / operator sequences preserving line positioning (Td, TD, T*, Tm, ')
    const tokens = block.match(/(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>|\[(?:\\.|[^\]])*\]\s*TJ|Tj|Td|TD|T\*|Tm|')/g);
    if (!tokens) continue;

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i].trim();
      if (tok.startsWith("(") && tok.endsWith(")")) {
        pieces.push(decodePdfLiteralString(tok.slice(1, -1)));
      } else if (tok.startsWith("<") && tok.endsWith(">")) {
        pieces.push(decodePdfHexString(tok.slice(1, -1)));
      } else if (tok.startsWith("[") && tok.endsWith("TJ")) {
        const innerMatches = tok.match(/(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F\s]+>)/g) || [];
        for (const inner of innerMatches) {
          if (inner.startsWith("(")) {
            pieces.push(decodePdfLiteralString(inner.slice(1, -1)));
          } else {
            pieces.push(decodePdfHexString(inner.slice(1, -1)));
          }
        }
        pieces.push(" ");
      } else if (tok === "Td" || tok === "TD" || tok === "T*" || tok === "Tm" || tok === "'") {
        pieces.push("\n");
      }
    }
    pieces.push("\n");
  }

  return pieces.join("");
}

/**
 * Extracts readable text from digital PDF buffers (handles uncompressed and /FlateDecode
 * content streams cleanly inside Node.js without native browser canvas workers).
 */
export function extractTextFromPdfBuffer(buffer: Buffer): {
  text: string;
  pageOrStreamCount: number;
} {
  const header = buffer.subarray(0, 8).toString("latin1");
  if (!header.includes("%PDF-")) {
    throw new Error("Uploaded file does not have a valid %PDF header.");
  }

  const latin = buffer.toString("latin1");
  const streamRegex = /<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)endstream/g;
  const extractedSegments: string[] = [];
  let streamCount = 0;

  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin)) !== null) {
    streamCount += 1;
    const dict = match[1] || "";
    const rawStreamLatin = match[2] || "";
    const rawStart = match.index + match[0].indexOf(rawStreamLatin);
    const streamSlice = buffer.subarray(rawStart, rawStart + rawStreamLatin.length);

    let decodedContent = "";
    if (/\/FlateDecode/i.test(dict)) {
      try {
        decodedContent = zlib.inflateSync(streamSlice).toString("latin1");
      } catch {
        try {
          decodedContent = zlib.inflateRawSync(streamSlice).toString("latin1");
        } catch {
          continue;
        }
      }
    } else {
      decodedContent = streamSlice.toString("latin1");
    }

    if (/BT[\s\S]*?ET/.test(decodedContent) || /\)\s*Tj|\]\s*TJ/.test(decodedContent)) {
      const parsed = parsePdfContentStreamOps(decodedContent);
      if (parsed.trim()) {
        extractedSegments.push(parsed);
      }
    }
  }

  const combined = extractedSegments
    .join("\n")
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line) => line.length > 0 && !/^(%PDF|obj|endobj|xref|trailer)/i.test(line))
    .join("\n");

  if (!combined || combined.length < 15) {
    throw new Error(
      "No extractable digital text layer found in PDF. Scanned image PDFs require OCR before ingestion."
    );
  }

  return {
    text: combined,
    pageOrStreamCount: Math.max(1, streamCount),
  };
}

/**
 * Splits extracted legal text into chunks preserving section numbers (`Section 35`, `Article 21`)
 * and judgment paragraph markers (`[12]`, `Para 4`, `4.`).
 */
export function chunkLegalDocument(params: {
  documentId: string;
  documentTitle: string;
  issuingAuthority: string;
  rawText: string;
}): KnowledgeChunkRecord[] {
  const lines = params.rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const sectionPattern = /^(Section\s+\d+[A-Z]?(?:\(\d+\))?|Sec\.?\s+\d+[A-Z]?|Article\s+\d+[A-Z]?|Art\.?\s+\d+[A-Z]?|CHAPTER\s+[IVXLC]+)\b[\s.:—-]*(.*)$/i;
  const paraPattern = /^(?:\[(\d{1,4})\]|Para(?:graph)?\s+(\d{1,4})|(\d{1,3})\.)\s+(.+)$/i;

  const chunks: KnowledgeChunkRecord[] = [];
  let currentSection: string | null = null;
  let currentPara: string | null = null;
  let currentHeading: string | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join(" ").trim();
    if (content.length < 20) {
      buffer = [];
      return;
    }
    const idx = chunks.length + 1;
    const embeddingInput = [
      params.documentTitle,
      params.issuingAuthority,
      currentSection || "",
      currentPara || "",
      currentHeading || "",
      content,
    ]
      .filter(Boolean)
      .join(" ");

    chunks.push({
      id: `${params.documentId}-chunk-${idx}`,
      documentId: params.documentId,
      chunkIndex: idx,
      sectionNumber: currentSection,
      paragraphNumber: currentPara,
      heading: currentHeading,
      content,
      embedding: computeDeterministicEmbedding(embeddingInput),
    });
    buffer = [];
  };

  for (const line of lines) {
    const secMatch = line.match(sectionPattern);
    if (secMatch) {
      flush();
      currentSection = secMatch[1].replace(/^Sec\.?\s+/i, "Section ").replace(/^Art\.?\s+/i, "Article ").trim();
      currentPara = null;
      currentHeading = secMatch[2] ? secMatch[2].slice(0, 140).trim() : null;
      buffer.push(line);
      continue;
    }

    const pMatch = line.match(paraPattern);
    if (pMatch) {
      const pNum = pMatch[1] || pMatch[2] || pMatch[3];
      const body = pMatch[4] || line;
      if (buffer.join(" ").length > 180 || currentPara !== `Para ${pNum}`) {
        flush();
      }
      currentPara = `Para ${pNum}`;
      buffer.push(body);
      continue;
    }

    buffer.push(line);
    if (buffer.join(" ").length >= 900) {
      flush();
    }
  }
  flush();

  if (chunks.length === 0 && lines.length > 0) {
    const fullText = lines.join(" ").trim();
    chunks.push({
      id: `${params.documentId}-chunk-1`,
      documentId: params.documentId,
      chunkIndex: 1,
      sectionNumber: null,
      paragraphNumber: "Para 1",
      heading: params.documentTitle,
      content: fullText,
      embedding: computeDeterministicEmbedding(`${params.documentTitle} ${fullText}`),
    });
  }

  return chunks;
}
