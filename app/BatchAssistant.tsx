"use client";

import { useMemo, useState, type InputHTMLAttributes } from "react";
import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { analyzeDocuments, type DetectedField, type ExtractedValue, type OcrProgress } from "./ocr";
import { drawMappedPhotos, drawMappedValues } from "./formRendering";

type Language = "ar" | "en";
type SavedTemplate = { id: string; name: string; preview: string | null; previews?: string[]; fields: DetectedField[] };
type WorkerGroup = { id: string; name: string; files: File[]; status: "waiting" | "reading" | "ready" | "review" | "error"; note: string; reviewValues?: ExtractedValue[]; reviewKeys?: string[] };
type WorkerResult = { workerId: string; zip: Blob; files: string[] };

const copy = {
  ar: {
    title: "مساعد تجهيز دفعات العمال", subtitle: "اختر النماذج ومستندات العمال، ثم راجع الخطة قبل إنشاء الملفات.", back: "العودة للنظام الفردي",
    assistant: "المساعد الذكي", you: "أنت", intro: "اختر النماذج وارفع ملفات العمال، أو اكتب أمرك وسأجهز خطة التنفيذ قبل البدء.",
    command: "جهز ملفات العمال على جميع النماذج المعتمدة، وأرفق مستندات كل عامل بعد النموذج", understand: "إرسال",
    templates: "١. النماذج المعتمدة", workerFiles: "٢. ملفات العمال", pages: "صفحات", choose: "اختيار ملفات العمال",
    naming: "سمّ الملفات: اسم العامل_passport.jpg، أو اختر مجلدًا مستقلًا لكل عامل.", folder: "اختيار مجلد كامل",
    plan: "٣. خطة التنفيذ", worker: "العامل", attachments: "المرفقات", status: "الحالة", download: "التنزيل",
    start: "اعتماد وبدء التنفيذ", running: "جاري التنفيذ…", processing: "جاري المعالجة", workerZip: "حزمة العامل",
    batchZip: "تنزيل الدفعة كاملة ZIP", waiting: "بانتظار التنفيذ", reading: "جاري قراءة المرفقات", ready: "جاهز للتنزيل",
    failed: "تعذرت المعالجة", review: "حقول تحتاج مراجعة", reviewNow: "مراجعة الحقول", confirmReview: "اعتماد وإنشاء الملفات", source: "المصدر", emptyValue: "أدخل القيمة الصحيحة", empty: "لا توجد نماذج معتمدة. احفظ نموذجًا من شاشة إعداد النموذج أولًا.",
    summary: (workers: number, templates: number) => `${workers} عامل × ${templates} نموذج`,
    planned: (workers: number, templates: number) => `الخطة: معالجة ${workers || "جميع"} عامل على ${templates} نموذج، ثم إنشاء PDF لكل نموذج مع المرفقات، وحزمة مستقلة لكل عامل وحزمة شاملة للدفعة.`,
  },
  en: {
    title: "Worker batch assistant", subtitle: "Select templates and worker documents, then review the plan before generating files.", back: "Back to single processing",
    assistant: "Assistant", you: "You", intro: "Select templates and upload worker files, or enter a command and I will prepare the execution plan.",
    command: "Prepare all workers using every approved template and append each worker's source documents", understand: "Send",
    templates: "1. Approved templates", workerFiles: "2. Worker files", pages: "pages", choose: "Choose worker files",
    naming: "Name files WorkerName_passport.jpg, or choose one folder per worker.", folder: "Choose a complete folder",
    plan: "3. Execution plan", worker: "Worker", attachments: "Attachments", status: "Status", download: "Download",
    start: "Approve and start", running: "Processing…", processing: "Processing", workerZip: "Worker package",
    batchZip: "Download complete batch ZIP", waiting: "Waiting", reading: "Reading documents", ready: "Ready to download",
    failed: "Processing failed", review: "fields need review", reviewNow: "Review fields", confirmReview: "Approve and generate files", source: "Source", emptyValue: "Enter the correct value", empty: "No approved templates. Save a template in the form designer first.",
    summary: (workers: number, templates: number) => `${workers} workers × ${templates} templates`,
    planned: (workers: number, templates: number) => `Plan: process ${workers || "all"} workers using ${templates} templates, create a PDF with attachments for each template, an individual package per worker, and one complete batch package.`,
  },
};

function safeName(value: string) { return value.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim() || "عامل"; }
function workerNameFromFile(file: File) {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (relative?.includes("/")) return safeName(relative.split("/")[0]);
  const name = file.name.replace(/\.[^.]+$/, "");
  const marker = name.match(/^(.+?)(?:__|_(?:passport|iqama|insurance|medical|جواز|اقامة|إقامة)|-(?:passport|iqama|insurance|medical))/i);
  return safeName(marker?.[1] || name);
}
function loadImage(url: string) { return new Promise<HTMLImageElement>((resolve, reject) => { const image = new Image(); image.onload = () => resolve(image); image.onerror = () => reject(new Error("IMAGE_LOAD_FAILED")); image.src = url; }); }

export default function BatchAssistant({ language, templates, onClose, onClear }: { language: Language; templates: SavedTemplate[]; onClose: () => void; onClear: () => void }) {
  const t = copy[language];
  const [selectedIds, setSelectedIds] = useState<string[]>(() => templates.map((item) => item.id));
  const [workers, setWorkers] = useState<WorkerGroup[]>([]);
  const [command, setCommand] = useState(t.command);
  const [messages, setMessages] = useState([{ role: "assistant", text: t.intro }]);
  const [progress, setProgress] = useState<OcrProgress>({ status: "", progress: 0 });
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<WorkerResult[]>([]);
  const [batchZip, setBatchZip] = useState<Blob | null>(null);
  const [expandedReview, setExpandedReview] = useState<string | null>(null);

  const selectedTemplates = useMemo(() => templates.filter((template) => selectedIds.includes(template.id)), [templates, selectedIds]);

  function acceptFiles(list?: FileList | null) {
    if (!list) return;
    const grouped = new Map<string, File[]>();
    Array.from(list).forEach((file) => { const name = workerNameFromFile(file); grouped.set(name, [...(grouped.get(name) || []), file]); });
    setWorkers(Array.from(grouped, ([name, files], index) => ({ id: `${Date.now()}-${index}`, name, files, status: "waiting", note: t.waiting })));
    setResults([]); setBatchZip(null);
  }

  function interpretCommand() {
    const requestedCount = Number(command.match(/\d+/)?.[0] || 0);
    const named = templates.filter((template) => command.toLowerCase().includes(template.name.toLowerCase())).map((template) => template.id);
    if (named.length) setSelectedIds(named); else if (/كل|جميع|all|every/i.test(command)) setSelectedIds(templates.map((template) => template.id));
    if (requestedCount > 0) setWorkers((current) => current.slice(0, requestedCount));
    setMessages((current) => [...current, { role: "user", text: command }, { role: "assistant", text: t.planned(requestedCount || workers.length, named.length || selectedTemplates.length || templates.length) }]);
  }

  function namespaceFields(template: SavedTemplate) { return template.fields.map((field) => ({ ...field, key: `${template.id}::${field.key}` })); }
  function valuesForTemplate(template: SavedTemplate, values: ExtractedValue[]) { return values.filter((value) => value.key.startsWith(`${template.id}::`)).map((value) => ({ ...value, key: value.key.slice(template.id.length + 2) })); }
  function fieldForValue(key: string) { if (key === "__worker::name") return { key, labelAr: "اسم العامل", labelEn: "Worker name", x: 0, y: 0, confidence: 100, semanticKey: "name" } satisfies DetectedField; const [templateId, fieldKey] = key.split("::"); return templates.find((item) => item.id === templateId)?.fields.find((field) => field.key === fieldKey); }
  function needsReview(value: ExtractedValue) { return value.status !== "confirmed" && fieldForValue(value.key)?.semanticKey !== "photo"; }
  function extractedWorkerName(values: ExtractedValue[]) {
    for (const semanticKey of ["name", "nameAr"] as const) {
      const field = selectedTemplates.flatMap((template) => template.fields.map((item) => ({ template, item }))).find(({ item }) => item.semanticKey === semanticKey);
      if (field) { const value = values.find((item) => item.key === `${field.template.id}::${field.item.key}`)?.value.trim(); if (value) return safeName(value); }
    }
    const fallback = values.find((item) => item.key === "__worker::name")?.value.trim(); return fallback ? safeName(fallback) : "";
  }

  async function renderTemplatePdf(template: SavedTemplate, values: ExtractedValue[], attachments: File[]) {
    const pages = template.previews?.length ? template.previews : (template.preview ? [template.preview] : []);
    let pdf: jsPDF | undefined;
    const addPageImage = async (url: string, pageIndex: number, fill: boolean) => {
      const image = await loadImage(url); const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("CANVAS_UNAVAILABLE"); ctx.drawImage(image, 0, 0);
      if (fill) {
        drawMappedValues(ctx, canvas, template.fields, values, pageIndex, language === "ar" ? "rtl" : "ltr");
        await drawMappedPhotos(ctx, canvas, template.fields, values, pageIndex);
      }
      const orientation = canvas.width >= canvas.height ? "landscape" : "portrait";
      if (!pdf) pdf = new jsPDF({ orientation, unit: "pt", format: "a4" }); else pdf.addPage("a4", orientation);
      const pageWidth = pdf.internal.pageSize.getWidth(); const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 12;
      const scale = Math.min((pageWidth - margin * 2) / canvas.width, (pageHeight - margin * 2) / canvas.height);
      const imageWidth = canvas.width * scale; const imageHeight = canvas.height * scale;
      pdf.addImage(canvas.toDataURL("image/png", 1), "PNG", (pageWidth - imageWidth) / 2, (pageHeight - imageHeight) / 2, imageWidth, imageHeight);
    };
    for (let index = 0; index < pages.length; index += 1) await addPageImage(pages[index], index, true);
    for (const attachment of attachments) { const url = URL.createObjectURL(attachment); try { await addPageImage(url, 0, false); } finally { URL.revokeObjectURL(url); } }
    if (!pdf) throw new Error("TEMPLATE_HAS_NO_PAGES");
    return pdf.output("blob");
  }

  async function createWorkerResult(worker: WorkerGroup, values: ExtractedValue[]) {
    const workerZip = new JSZip(); const generated: string[] = [];
    for (const template of selectedTemplates) { const pdfBlob = await renderTemplatePdf(template, valuesForTemplate(template, values), worker.files); const pdfName = `${safeName(template.name)}.pdf`; workerZip.file(pdfName, pdfBlob); generated.push(pdfName); }
    worker.files.forEach((file) => workerZip.file(`المرفقات/${file.name}`, file));
    return { workerId: worker.id, zip: await workerZip.generateAsync({ type: "blob", compression: "DEFLATE" }), files: generated } satisfies WorkerResult;
  }

  async function refreshBatchZip(nextResults: WorkerResult[], workerList = workers) {
    const complete = new JSZip();
    nextResults.forEach((result) => complete.file(`${safeName(workerList.find((worker) => worker.id === result.workerId)?.name || result.workerId)}.zip`, result.zip));
    setBatchZip(nextResults.length ? await complete.generateAsync({ type: "blob", compression: "DEFLATE" }) : null);
  }

  async function runBatch() {
    if (!selectedTemplates.length || !workers.length) return;
    setRunning(true); setResults([]); setBatchZip(null); const completed: WorkerResult[] = [];
    for (const worker of workers) {
      setWorkers((current) => current.map((item) => item.id === worker.id ? { ...item, status: "reading", note: t.reading } : item));
      try {
        const requestedFields = selectedTemplates.flatMap(namespaceFields);
        if (!requestedFields.some((field) => field.semanticKey === "name" || field.semanticKey === "nameAr")) requestedFields.push({ key: "__worker::name", labelAr: "اسم العامل", labelEn: "Worker name", x: 0, y: 0, confidence: 100, semanticKey: "name" });
        const extraction = await analyzeDocuments(worker.files, requestedFields, setProgress);
        const detectedName = extractedWorkerName(extraction.values) || worker.name;
        const reviewKeys = extraction.values.filter(needsReview).map((value) => value.key); const reviewCount = reviewKeys.length;
        if (reviewCount) {
          setWorkers((current) => current.map((item) => item.id === worker.id ? { ...item, name: detectedName, status: "review", note: `${reviewCount} ${t.review}`, reviewValues: extraction.values, reviewKeys } : item));
        } else {
          const completedWorker = { ...worker, name: detectedName }; completed.push(await createWorkerResult(completedWorker, extraction.values));
          setWorkers((current) => current.map((item) => item.id === worker.id ? { ...item, name: detectedName, status: "ready", note: t.ready, reviewValues: undefined, reviewKeys: undefined } : item));
        }
      } catch { setWorkers((current) => current.map((item) => item.id === worker.id ? { ...item, status: "error", note: t.failed } : item)); }
    }
    setResults(completed); await refreshBatchZip(completed); setRunning(false);
  }

  function updateReviewValue(workerId: string, key: string, value: string) {
    const isName = ["name", "nameAr"].includes(fieldForValue(key)?.semanticKey || "");
    setWorkers((current) => current.map((worker) => worker.id !== workerId ? worker : { ...worker, name: isName && value.trim() ? safeName(value) : worker.name, reviewValues: worker.reviewValues?.map((item) => item.key === key ? { ...item, value, status: value.trim() ? "confirmed" : "missing" } : item) }));
  }

  async function approveWorker(workerId: string) {
    const worker = workers.find((item) => item.id === workerId); if (!worker?.reviewValues || worker.reviewKeys?.some((key) => !worker.reviewValues?.find((value) => value.key === key)?.value.trim())) return;
    setRunning(true);
    try {
      const result = await createWorkerResult(worker, worker.reviewValues); const nextResults = [...results.filter((item) => item.workerId !== workerId), result];
      setResults(nextResults); setWorkers((current) => current.map((item) => item.id === workerId ? { ...item, status: "ready", note: t.ready, reviewValues: undefined, reviewKeys: undefined } : item)); setExpandedReview(null);
      await refreshBatchZip(nextResults, workers);
    } catch { setWorkers((current) => current.map((item) => item.id === workerId ? { ...item, status: "error", note: t.failed } : item)); }
    finally { setRunning(false); }
  }

  function download(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = name; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }

  return <main className="batch-shell" dir={language === "ar" ? "rtl" : "ltr"}>
    <header className="batch-header"><div><span className="eyebrow">AI Batch Workspace</span><h1>{t.title}</h1><p>{t.subtitle}</p></div><div className="topbar__actions"><button className="secondary-button" onClick={onClear}>{language === "ar" ? "مسح الجلسة" : "Clear Session"}</button><button className="secondary-button" onClick={onClose}>{t.back}</button></div></header>
    <aside className="poc-warning" role="note">{language === "ar" ? "نسخة تجريبية لإثبات الفكرة — يجب مراجعة البيانات المستخرجة قبل اعتماد أو إصدار أي مستند." : "Proof of Concept — extracted data must be reviewed before any document is approved or issued."}</aside>
    <section className="batch-grid"><article className="panel batch-chat"><h2>{t.assistant}</h2><div className="chat-log">{messages.map((message, index) => <p key={index} className={message.role}><b>{message.role === "assistant" ? t.assistant : t.you}</b><span>{message.text}</span></p>)}</div><textarea aria-label={t.assistant} value={command} onChange={(event) => setCommand(event.target.value)} /><button className="primary-button full-button" onClick={interpretCommand}>{t.understand}</button></article>
      <article className="panel batch-setup"><h2>{t.templates}</h2>{templates.length ? <div className="template-checks">{templates.map((template) => <label key={template.id}><input type="checkbox" checked={selectedIds.includes(template.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, template.id] : current.filter((id) => id !== template.id))} /><span>{template.name}</span><small>{template.previews?.length || 1} {t.pages}</small></label>)}</div> : <p className="empty-note">{t.empty}</p>}<h2>{t.workerFiles}</h2><label className="upload-zone upload-zone--compact"><input type="file" multiple accept="image/png,image/jpeg" onChange={(event) => acceptFiles(event.target.files)} /><span className="upload-glyph">ZIP</span><strong>{t.choose}</strong><small>{t.naming}</small></label><label className="folder-upload">{t.folder}<input type="file" multiple {...({ webkitdirectory: "", directory: "" } as InputHTMLAttributes<HTMLInputElement>)} onChange={(event) => acceptFiles(event.target.files)} /></label></article>
    </section>
    <section className="panel batch-plan"><div className="batch-plan-head"><div><h2>{t.plan}</h2><p>{t.summary(workers.length, selectedTemplates.length)}</p></div><button className="primary-button" disabled={running || !workers.length || !selectedTemplates.length} onClick={runBatch}>{running ? t.running : t.start}</button></div>{running && <div className="ocr-progress"><div><span>{progress.file || t.processing}</span><b>{Math.round(progress.progress * 100)}%</b></div><div className="progress-track"><span style={{ width: `${Math.max(4, progress.progress * 100)}%`, animation: "none", transform: "none" }} /></div></div>}<div className="batch-table"><div className="batch-row batch-row--head"><span>{t.worker}</span><span>{t.attachments}</span><span>{t.status}</span><span>{t.download}</span></div>{workers.map((worker) => { const result = results.find((item) => item.workerId === worker.id); const reviewItems = worker.reviewValues?.filter((value) => worker.reviewKeys?.includes(value.key)) || []; return <div className="batch-worker" key={worker.id}><div className="batch-row"><span><input aria-label={t.worker} value={worker.name} onChange={(event) => setWorkers((current) => current.map((item) => item.id === worker.id ? { ...item, name: event.target.value } : item))} /></span><span>{worker.files.length}</span><span className={`batch-status status-${worker.status}`}>{worker.note}{worker.status === "review" && <button className="review-toggle" onClick={() => setExpandedReview(expandedReview === worker.id ? null : worker.id)}>{t.reviewNow}</button>}</span><span>{result && <><small className="output-count">{result.files.length} PDF</small><button onClick={() => download(result.zip, `${safeName(worker.name)}.zip`)}>{t.workerZip}</button></>}</span></div>{expandedReview === worker.id && reviewItems.length > 0 && <div className="batch-review"><div className="batch-review-grid">{reviewItems.map((value) => { const field = fieldForValue(value.key); return <label key={value.key}><span>{language === "ar" ? field?.labelAr : field?.labelEn}</span><input value={value.value} placeholder={t.emptyValue} onChange={(event) => updateReviewValue(worker.id, value.key, event.target.value)} /><small>{t.source}: {value.source}</small></label>; })}</div><button className="primary-button" disabled={running || reviewItems.some((item) => !item.value.trim())} onClick={() => approveWorker(worker.id)}>{t.confirmReview}</button></div>}</div>; })}</div>{batchZip && <button className="primary-button batch-download" onClick={() => download(batchZip, `دفعة-العمال-${new Date().toISOString().slice(0, 10)}.zip`)}>{t.batchZip}</button>}</section>
  </main>;
}
