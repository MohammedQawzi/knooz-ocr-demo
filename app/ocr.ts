import type { Worker } from "tesseract.js";
import { publicAssetUrl } from "./publicAsset";

export type SemanticKey = "name" | "nameAr" | "iqama" | "passport" | "nationality" | "profession" | "dob" | "expiry" | "insuranceExpiry" | "medicalExpiry" | "employeeNo" | "photo";
export type FieldKey = string;

export type DetectedField = {
  key: FieldKey;
  labelAr: string;
  labelEn: string;
  x: number;
  y: number;
  confidence: number;
  semanticKey?: SemanticKey;
  originalLabel?: string;
  page?: number;
};

export type ExtractedValue = {
  key: FieldKey;
  value: string;
  source: string;
  confidence: number;
  status: "confirmed" | "review" | "missing";
};

export type OcrProgress = { status: string; progress: number; file?: string };

const FIELD_DEFINITIONS: Array<{ key: SemanticKey; labelAr: string; labelEn: string; keywords: string[] }> = [
  { key: "nameAr", labelAr: "اسم العامل بالعربية", labelEn: "Worker name in Arabic", keywords: ["name in arabic", "الاسم بالعربية", "الاسم باللغة العربية"] },
  { key: "name", labelAr: "اسم العامل", labelEn: "Worker name", keywords: ["اسم العامل", "اسم الموظف", "worker name", "employee name", "applicant name", "applicact name", "full name", "name in english"] },
  { key: "iqama", labelAr: "رقم الإقامة", labelEn: "Iqama number", keywords: ["رقم الإقامة", "الاقامة", "iqama", "residence number"] },
  { key: "passport", labelAr: "رقم الجواز", labelEn: "Passport number", keywords: ["رقم الجواز", "passport no", "passport number"] },
  { key: "nationality", labelAr: "الجنسية", labelEn: "Nationality", keywords: ["الجنسية", "nationality"] },
  { key: "profession", labelAr: "المهنة", labelEn: "Profession", keywords: ["المهنة", "profession", "occupation"] },
  { key: "dob", labelAr: "تاريخ الميلاد", labelEn: "Date of birth", keywords: ["تاريخ الميلاد", "date of birth", "birth date"] },
  { key: "expiry", labelAr: "تاريخ الانتهاء", labelEn: "Expiry date", keywords: ["تاريخ الانتهاء", "expiry date", "expiration date"] },
  { key: "insuranceExpiry", labelAr: "انتهاء التأمين", labelEn: "Insurance expiry", keywords: ["انتهاء التأمين", "insurance expiry", "insurance expiration"] },
  { key: "medicalExpiry", labelAr: "انتهاء الفحص الطبي", labelEn: "Medical expiry", keywords: ["انتهاء الفحص", "medical expiry", "medical expiration"] },
  { key: "employeeNo", labelAr: "رقم الموظف", labelEn: "Employee number", keywords: ["رقم الموظف", "رقم العامل", "employee number", "worker number"] },
  { key: "photo", labelAr: "الصورة الشخصية", labelEn: "Personal photo", keywords: ["الصورة الشخصية", "personal photo", "photograph", "photo"] },
];

export const SAMPLE_TEMPLATE_FIELDS: DetectedField[] = [
  { key: "sample-name", semanticKey: "name", labelAr: "اسم العامل", labelEn: "Worker name", x: 55, y: 24, confidence: 99 },
  { key: "sample-iqama", semanticKey: "iqama", labelAr: "رقم الإقامة", labelEn: "Iqama number", x: 55, y: 35, confidence: 99 },
  { key: "sample-passport", semanticKey: "passport", labelAr: "رقم الجواز", labelEn: "Passport number", x: 55, y: 46, confidence: 99 },
  { key: "sample-nationality", semanticKey: "nationality", labelAr: "الجنسية", labelEn: "Nationality", x: 55, y: 57, confidence: 99 },
  { key: "sample-profession", semanticKey: "profession", labelAr: "المهنة", labelEn: "Profession", x: 55, y: 68, confidence: 99 },
  { key: "sample-expiry", semanticKey: "expiry", labelAr: "تاريخ الانتهاء", labelEn: "Expiry date", x: 55, y: 79, confidence: 99 },
];

async function createLocalWorker(onProgress: (progress: OcrProgress) => void, file?: string): Promise<Worker> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng+ara", OEM.LSTM_ONLY, {
    workerPath: publicAssetUrl("ocr/worker.min.js"),
    langPath: publicAssetUrl("ocr/tessdata"),
    corePath: publicAssetUrl("ocr/core"),
    gzip: false,
    logger: (message) => onProgress({ status: message.status, progress: message.progress ?? 0, file }),
  });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: "1" });
  return worker;
}

async function normalizeImage(file: File, passportHeuristic = false): Promise<{ ocr: Blob; preview: Blob }> {
  let imageSource: Blob = file;
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = publicAssetUrl("pdf.worker.min.js");
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const pdfCanvas = document.createElement("canvas");
    pdfCanvas.width = Math.ceil(viewport.width);
    pdfCanvas.height = Math.ceil(viewport.height);
    const pdfContext = pdfCanvas.getContext("2d");
    if (!pdfContext) throw new Error("PDF_CANVAS_UNAVAILABLE");
    await page.render({ canvas: pdfCanvas, canvasContext: pdfContext, viewport }).promise;
    imageSource = await new Promise<Blob>((resolve, reject) => pdfCanvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PDF_RENDER_FAILED")), "image/png", .98));
    if (typeof pdf.destroy === "function") await pdf.destroy();
  } else if (!file.type.startsWith("image/")) throw new Error("UNSUPPORTED_FILE");
  const bitmap = await createImageBitmap(imageSource);
  const rotate = passportHeuristic && bitmap.height > bitmap.width * 1.25;
  const canvas = document.createElement("canvas");
  canvas.width = rotate ? bitmap.height : bitmap.width;
  canvas.height = rotate ? bitmap.width : bitmap.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("CANVAS_UNAVAILABLE");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (rotate) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const preview = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("IMAGE_PREVIEW_FAILED")), "image/png", .98));
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const gray = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    const enhanced = Math.max(0, Math.min(255, (gray - 128) * 1.18 + 128));
    data[i] = data[i + 1] = data[i + 2] = enhanced;
  }
  ctx.putImageData(image, 0, 0);
  const ocr = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("IMAGE_PROCESSING_FAILED")), "image/png", .96));
  return { ocr, preview };
}

async function extractPassportPhoto(image: Blob, source: string): Promise<ExtractedValue> {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement("canvas");
  const sourceX = Math.round(bitmap.width * .222);
  const sourceY = Math.round(bitmap.height * .325);
  const sourceWidth = Math.round(bitmap.width * .14);
  const sourceHeight = Math.round(bitmap.height * .34);
  canvas.width = 420; canvas.height = 520;
  const ctx = canvas.getContext("2d");
  if (!ctx) { bitmap.close(); throw new Error("PHOTO_CANVAS_UNAVAILABLE"); }
  ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { key: "photo", value: canvas.toDataURL("image/jpeg", .92), source, confidence: 76, status: "review" };
}

type OcrLine = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number }; page?: number; pageWidth?: number; pageHeight?: number };

function flattenLines(blocks: unknown): OcrLine[] {
  const output: OcrLine[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const value = node as Record<string, unknown>;
    if (typeof value.text === "string" && value.bbox && Array.isArray(value.words)) {
      output.push({ text: value.text.trim(), confidence: Number(value.confidence ?? 75), bbox: value.bbox as OcrLine["bbox"] });
      return;
    }
    for (const key of ["blocks", "paragraphs", "lines"]) if (Array.isArray(value[key])) (value[key] as unknown[]).forEach(visit);
  };
  visit({ blocks });
  return output;
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").replace(/\s+/g, " ").trim();
}

async function extractPdfLines(file: File, width: number): Promise<OcrLine[]> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return [];
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = publicAssetUrl("pdf.worker.min.js");
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const lines: OcrLine[] = [];
  for (let pageIndex = 0; pageIndex < pdf.numPages; pageIndex += 1) {
    const page = await pdf.getPage(pageIndex + 1); const viewport = page.getViewport({ scale: 1 }); const content = await page.getTextContent();
    const pageWidth = width; const pageHeight = Math.round((viewport.height / viewport.width) * width); const scaleX = pageWidth / viewport.width; const scaleY = pageHeight / viewport.height;
    lines.push(...content.items.flatMap((item) => {
      if (!("str" in item) || !("transform" in item)) return [];
      const text = item.str.trim(); if (!text) return [];
      const x0 = item.transform[4] * scaleX; const y1 = pageHeight - item.transform[5] * scaleY;
      const itemWidth = "width" in item ? item.width * scaleX : pageWidth * .1; const itemHeight = "height" in item ? Math.max(item.height * scaleY, 12) : 16;
      return [{ text, confidence: 99, page: pageIndex, pageWidth, pageHeight, bbox: { x0, x1: x0 + itemWidth, y0: y1 - itemHeight, y1 } }];
    }));
  }
  if (typeof pdf.destroy === "function") await pdf.destroy();
  return lines;
}

async function renderTemplatePages(file: File): Promise<Array<{ preview: string; width: number; height: number }>> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return [];
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = publicAssetUrl("pdf.worker.min.js");
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: Array<{ preview: string; width: number; height: number }> = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber); const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas"); canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d"); if (!context) throw new Error("PDF_CANVAS_UNAVAILABLE");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PDF_RENDER_FAILED")), "image/png", .98));
    pages.push({ preview: URL.createObjectURL(blob), width: canvas.width, height: canvas.height });
  }
  if (typeof pdf.destroy === "function") await pdf.destroy();
  return pages;
}

export async function analyzeTemplate(file: File, onProgress: (progress: OcrProgress) => void): Promise<{ fields: DetectedField[]; preview: string; previews: string[]; rawText: string; width: number; height: number; pageSizes: Array<{ width: number; height: number }> }> {
  const normalizedImage = await normalizeImage(file, false);
  const processed = normalizedImage.ocr;
  const preview = URL.createObjectURL(normalizedImage.preview);
  const bitmap = await createImageBitmap(normalizedImage.preview);
  const width = bitmap.width;
  const height = bitmap.height;
  bitmap.close();
  const worker = await createLocalWorker(onProgress, file.name);
  try {
    const result = await worker.recognize(processed, {}, { blocks: true, text: true });
    const pdfLines = await extractPdfLines(file, width);
    const detectedLines = pdfLines.length ? pdfLines : flattenLines(result.data.blocks);
    const lines: OcrLine[] = detectedLines.length ? detectedLines : result.data.text.split(/\r?\n/).map((text, index, all) => ({
      text: text.trim(), confidence: 70,
      bbox: { x0: width * .05, x1: width * .55, y0: height * ((index + 1) / (all.length + 1)), y1: height * ((index + 1.5) / (all.length + 1)) },
    })).filter((line) => line.text);
    const fields: DetectedField[] = [];
    const candidates = lines.filter((line) => {
      const text = normalize(line.text);
      if (text.length < 3 || text.length > 95) return false;
      if (/^(contractor i d request form|qualification verification|concern dept approval|safety health section use|id office use)$/i.test(text)) return false;
      const known = FIELD_DEFINITIONS.some((definition) => definition.keywords.some((keyword) => text.includes(normalize(keyword))));
      const looksLikeLabel = /[:：_]$/.test(line.text.trim()) || /\b(no|name|date|type|title|nationality|religion|telephone|mobile|fax|duration|signature|issue|expire|birth|blood|contractor|contract|applicant|iqama|place|employee)\b/i.test(line.text);
      return known || looksLikeLabel;
    });
    for (const line of candidates) {
      const normalizedLine = normalize(line.text);
      const definition = FIELD_DEFINITIONS.find((item) => item.keywords.some((keyword) => normalizedLine.includes(normalize(keyword))));
      const originalLabel = line.text.replace(/[_:：]+\s*$/g, "").trim();
      const semanticKey = definition?.key;
      const duplicate = fields.some((field) => (field.page || 0) === (line.page || 0) && normalize(field.originalLabel || "") === normalize(originalLabel));
      if (duplicate) continue;
      const isArabic = (originalLabel.match(/[\u0600-\u06ff]/g)?.length || 0) > (originalLabel.match(/[A-Za-z]/g)?.length || 0);
      const lineWidth = line.pageWidth || width; const lineHeight = line.pageHeight || height;
      const labelStart = (line.bbox.x0 / lineWidth) * 100;
      const labelEnd = (line.bbox.x1 / lineWidth) * 100;
      const x = isArabic ? Math.max(7, labelStart - Math.max(7, labelStart * .18)) : Math.min(92, labelEnd + Math.max(7, (100 - labelEnd) * .15));
      const y = Math.min(95, Math.max(5, (((line.bbox.y0 + line.bbox.y1) / 2) / lineHeight) * 100 + 1.1));
      fields.push({ key: `field-${fields.length + 1}`, semanticKey, originalLabel, labelAr: definition?.labelAr || originalLabel, labelEn: definition?.labelEn || originalLabel, x, y, page: line.page || 0, confidence: Math.max(55, Math.round(line.confidence)) });
    }
    if (!fields.length) throw new Error("NO_TEMPLATE_FIELDS");
    const pdfPages = await renderTemplatePages(file);
    const previews = pdfPages.length ? pdfPages.map((page) => page.preview) : [preview];
    if (pdfPages.length) URL.revokeObjectURL(preview);
    return { fields, preview: previews[0], previews, rawText: result.data.text, width: pdfPages[0]?.width || width, height: pdfPages[0]?.height || height, pageSizes: pdfPages.length ? pdfPages.map(({ width: pageWidth, height: pageHeight }) => ({ width: pageWidth, height: pageHeight })) : [{ width, height }] };
  } finally {
    await worker.terminate();
  }
}

function isoDateFromMrz(value: string, kind: "birth" | "expiry") {
  if (!/^\d{6}$/.test(value)) return "";
  const yy = Number(value.slice(0, 2));
  const year = kind === "expiry" ? 2000 + yy : yy > 30 ? 1900 + yy : 2000 + yy;
  return `${year}-${value.slice(2, 4)}-${value.slice(4, 6)}`;
}

function cleanMrzLine(value: string) {
  return value.toUpperCase().replace(/\s/g, "").replace(/[«‹]/g, "<").replace(/[^A-Z0-9<]/g, "");
}

function parsePassport(text: string, source: string): ExtractedValue[] {
  const rawLines = text.split(/\r?\n/).map(cleanMrzLine).filter(Boolean);
  const line1 = rawLines.find((line) => line.includes("P<SAU"));
  const line1Index = line1 ? rawLines.indexOf(line1) : -1;
  const line2 = line1Index >= 0 ? rawLines.slice(line1Index + 1).find((line) => line.includes("SAU") && /\d{6}/.test(line)) : undefined;
  const output: ExtractedValue[] = [];
  if (line1) {
    const names = line1.slice(line1.indexOf("P<SAU") + 5).split("<<");
    const surname = (names[0] || "").replace(/<+/g, " ").trim();
    const given = (names[1] || "").replace(/<+/g, " ").trim();
    const name = `${given} ${surname}`.replace(/\s+/g, " ").trim().split(" ")
      .filter((part, index, all) => !/^[KL]{2,}$/.test(part) && !(index === all.length - 1 && /^[KL]$/.test(part)))
      .join(" ");
    if (name) output.push({ key: "name", value: name, source, confidence: 96, status: "confirmed" });
  }
  if (line2) {
    const sauIndex = line2.indexOf("SAU");
    const beforeSau = line2.slice(0, sauIndex);
    const passportRaw = beforeSau.slice(0, Math.max(0, beforeSau.length - 1)).replace(/</g, "").replace(/^2/, "Z");
    if (passportRaw) output.push({ key: "passport", value: passportRaw, source, confidence: 92, status: "confirmed" });
    const rest = line2.slice(sauIndex + 3).replace(/^8B/, "86");
    const birth = rest.match(/(\d{6})\d?[MF]/)?.[1];
    const sexMatch = rest.match(/\d{6}\d?([MF])/);
    const expiry = rest.match(/[MF](\d{6})/)?.[1];
    if (birth) output.push({ key: "dob", value: isoDateFromMrz(birth, "birth"), source, confidence: 94, status: "confirmed" });
    if (expiry) output.push({ key: "expiry", value: isoDateFromMrz(expiry, "expiry"), source, confidence: 94, status: "confirmed" });
    if (sexMatch) { /* Sex is parsed for validation even when the current form does not request it. */ }
    output.push({ key: "nationality", value: "SAU", source, confidence: 99, status: "confirmed" });
  }
  const labelPassport = text.match(/(?:Passport\s*No\.?|رقم\s*الجواز)[^A-Z0-9]{0,20}([A-Z]\d{6,8})/i)?.[1];
  if (labelPassport && !output.some((item) => item.key === "passport")) output.push({ key: "passport", value: labelPassport.toUpperCase(), source, confidence: 85, status: "review" });
  const nameLabel = text.match(/(?:Name\/?|الاسم)[^A-Z\n]{0,15}([A-Z][A-Z ,]{8,})/i)?.[1]?.trim();
  if (nameLabel && !output.some((item) => item.key === "name")) output.push({ key: "name", value: nameLabel, source, confidence: 84, status: "review" });
  const arabicName = text.match(/(?:الاسم)[^\u0600-\u06ff\n]{0,18}([\u0600-\u06ff][\u0600-\u06ff ]{7,})/)?.[1]?.replace(/\s+/g, " ").trim();
  if (arabicName) output.push({ key: "nameAr", value: arabicName, source, confidence: 78, status: "review" });
  return output;
}

function parseGeneric(text: string, source: string): ExtractedValue[] {
  const output: ExtractedValue[] = [];
  const iqama = text.match(/(?:Iqama|Residence|الإقامة|الاقامة)[^0-9٠-٩]{0,25}([0-9٠-٩]{10})/i)?.[1];
  const employee = text.match(/(?:Employee|Worker|الموظف|العامل)[^0-9٠-٩]{0,25}([0-9٠-٩]{3,12})/i)?.[1];
  if (iqama) output.push({ key: "iqama", value: iqama, source, confidence: 88, status: "review" });
  if (employee) output.push({ key: "employeeNo", value: employee, source, confidence: 82, status: "review" });
  const dates = [...text.matchAll(/(?:20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]20\d{2})/g)].map((match) => match[0]);
  if (/insurance|تأمين|تامين/i.test(text) && dates.length) output.push({ key: "insuranceExpiry", value: dates.at(-1)!, source, confidence: 80, status: "review" });
  if (/medical|فحص طبي|طبي/i.test(text) && dates.length) output.push({ key: "medicalExpiry", value: dates.at(-1)!, source, confidence: 80, status: "review" });
  return output;
}

export async function analyzeDocuments(files: File[], requestedFields: DetectedField[], onProgress: (progress: OcrProgress) => void): Promise<{ values: ExtractedValue[]; previews: string[]; rawTexts: Array<{ file: string; text: string }> }> {
  if (!files.length) throw new Error("NO_DOCUMENTS");
  const worker = await createLocalWorker(onProgress, files[0]?.name);
  const candidates: ExtractedValue[] = [];
  const previews: string[] = [];
  const rawTexts: Array<{ file: string; text: string }> = [];
  try {
    for (const file of files) {
      onProgress({ status: "preparing image", progress: 0, file: file.name });
      const image = await normalizeImage(file, /passport|جواز/i.test(file.name) || files.length === 1);
      previews.push(URL.createObjectURL(image.preview));
      if (/passport|جواز/i.test(file.name) || files.length === 1) candidates.push(await extractPassportPhoto(image.preview, file.name));
      const result = await worker.recognize(image.ocr, {}, { text: true });
      rawTexts.push({ file: file.name, text: result.data.text });
      candidates.push(...parsePassport(result.data.text, file.name), ...parseGeneric(result.data.text, file.name));
    }
  } finally {
    await worker.terminate();
  }
  const values: ExtractedValue[] = [];
  for (const field of requestedFields) {
    const matches = field.semanticKey ? candidates.filter((item) => item.key === field.semanticKey).sort((a, b) => b.confidence - a.confidence) : [];
    if (!matches.length) {
      values.push({ key: field.key, value: "", source: "—", confidence: 0, status: "missing" });
      continue;
    }
    const distinct = new Set(matches.map((item) => normalize(item.value)));
    const best = { ...matches[0], key: field.key };
    if (distinct.size > 1) best.status = "review";
    values.push(best);
  }
  return { values, previews, rawTexts };
}

export function getFieldDefinition(key: SemanticKey) {
  return FIELD_DEFINITIONS.find((field) => field.key === key)!;
}
