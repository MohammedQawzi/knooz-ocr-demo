import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("renders the form-first Knooz OCR demo shell", async () => {
  const html = await readFile(new URL("../dist/client/index.html", import.meta.url), "utf8");
  assert.match(html, /منصة ذكية لقراءة المستندات/);
  assert.match(html, /نسخة تجريبية/);
  assert.match(html, /يجب مراجعة البيانات المستخرجة/);
  assert.match(html, /مسح الجلسة/);
  assert.doesNotMatch(html, /class="language-button"|class="hero"|hero-metrics|استخدام نموذج تجريبي|الملف يبقى على جهازك/);
  assert.doesNotMatch(html, /OCR فعلي|تتم القراءة على جهازك|شركة كنوز/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton|Your site is taking shape/);
});

test("contains real local OCR, multiple attachments, and the final output workflow", async () => {
  const [page, batch, rendering, ocr, css, layout, pkg] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/BatchAssistant.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/formRendering.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/ocr.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.match(page, /runTemplateAnalysis/);
  assert.match(page, /runDocumentAnalysis/);
  assert.match(page, /type="file" multiple/);
  assert.match(page, /downloadForm/);
  assert.match(page, /printForm/);
  assert.match(page, /contentWindow\?\.print/);
  assert.match(page, /saveApprovedTemplate/);
  assert.match(page, /loadApprovedTemplate/);
  assert.match(page, /localStorage\.removeItem\("knooz-approved-templates"\)/);
  assert.doesNotMatch(page, /localStorage\.setItem/);
  assert.match(page, /designer-field/);
  assert.match(page, /templatePages/);
  assert.match(page, /Source attachment/);
  assert.match(page, /English/);
  assert.match(page, /BatchAssistant/);
  assert.doesNotMatch(page, /\{t\.sampleTemplate\}|\{t\.sampleDocs\}|\{t\.imageOnly\}|className="language-button"|className="hero"/);
  assert.match(batch, /new JSZip/);
  assert.match(batch, /new jsPDF/);
  assert.match(batch, /runBatch/);
  assert.match(batch, /extractedWorkerName/);
  assert.match(batch, /reviewValues/);
  assert.match(batch, /approveWorker/);
  assert.match(batch, /مراجعة الحقول/);
  assert.match(batch, /webkitdirectory/);
  assert.match(batch, /المرفقات/);
  assert.match(batch, /refreshBatchZip/);
  assert.match(page, /drawMappedValues/);
  assert.match(batch, /drawMappedValues/);
  assert.match(batch, /drawMappedPhotos/);
  assert.match(rendering, /field\.x \/ 100 \* canvas\.width/);
  assert.match(rendering, /field\.y \/ 100 \* canvas\.height/);
  assert.match(rendering, /semanticKey === "photo"/);
  assert.match(ocr, /extractPassportPhoto/);
  assert.match(ocr, /"photo"/);
  assert.match(ocr, /createWorker/);
  assert.match(ocr, /analyzeTemplate/);
  assert.match(ocr, /analyzeDocuments/);
  assert.match(ocr, /pdfjs-dist/);
  assert.match(ocr, /extractPdfLines/);
  assert.match(ocr, /renderTemplatePages/);
  assert.match(ocr, /semanticKey/);
  assert.match(ocr, /files: File\[\]/);
  assert.match(ocr, /publicAssetUrl\("ocr\/tessdata"\)/);
  assert.match(ocr, /publicAssetUrl\("pdf\.worker\.min\.js"\)/);
  assert.match(css, /\[dir="rtl"\]/);
  assert.match(css, /@media \(max-width: 720px\)/);
  assert.match(css, /@media print/);
  assert.match(layout, /lang="ar" dir="rtl"/);
  assert.match(pkg, /tesseract\.js/);
  assert.match(pkg, /"jszip"/);
  assert.match(pkg, /"jspdf"/);
  assert.doesNotMatch(pkg, /react-loading-skeleton/);
});
