"use client";
/* eslint-disable @next/next/no-img-element -- local blob previews must remain on-device */

import { useEffect, useRef, useState } from "react";
import { analyzeDocuments, analyzeTemplate, SAMPLE_TEMPLATE_FIELDS, type DetectedField, type ExtractedValue, type FieldKey, type OcrProgress, type SemanticKey } from "./ocr";
import BatchAssistant from "./BatchAssistant";
import { drawMappedPhotos, drawMappedValues } from "./formRendering";

type SavedTemplate = { id: string; name: string; preview: string | null; previews?: string[]; width: number; height: number; pageSizes?: Array<{ width: number; height: number }>; fields: DetectedField[] };

const SEMANTIC_OPTIONS: Array<{ value: SemanticKey | ""; ar: string; en: string }> = [
  { value: "", ar: "حقل غير مرتبط بمستند", en: "Unmapped field" },
  { value: "nameAr", ar: "اسم العامل بالعربية", en: "Worker name in Arabic" },
  { value: "name", ar: "اسم العامل بالإنجليزية", en: "Worker name in English" },
  { value: "passport", ar: "رقم الجواز", en: "Passport number" },
  { value: "iqama", ar: "رقم الإقامة", en: "Iqama number" },
  { value: "nationality", ar: "الجنسية", en: "Nationality" },
  { value: "dob", ar: "تاريخ الميلاد", en: "Date of birth" },
  { value: "expiry", ar: "تاريخ الانتهاء", en: "Expiry date" },
  { value: "profession", ar: "المهنة", en: "Profession" },
  { value: "employeeNo", ar: "رقم الموظف", en: "Employee number" },
  { value: "insuranceExpiry", ar: "انتهاء التأمين", en: "Insurance expiry" },
  { value: "medicalExpiry", ar: "انتهاء الفحص الطبي", en: "Medical expiry" },
  { value: "photo", ar: "الصورة الشخصية", en: "Personal photo" },
];

const SAMPLE_VALUES: ExtractedValue[] = [
  { key: "name", value: "محمد أحمد القحطاني", source: "passport-demo.png", confidence: 99, status: "confirmed" },
  { key: "iqama", value: "٢٣٤٥٦٧٨٩٠١", source: "iqama-demo.png", confidence: 98, status: "confirmed" },
  { key: "passport", value: "N8473921", source: "passport-demo.png", confidence: 97, status: "confirmed" },
  { key: "nationality", value: "SAU", source: "passport-demo.png", confidence: 99, status: "confirmed" },
  { key: "profession", value: "فني كهرباء", source: "iqama-demo.png", confidence: 91, status: "review" },
  { key: "expiry", value: "2027-11-21", source: "passport-demo.png", confidence: 94, status: "confirmed" },
];

const copy = {
  ar: {
    app: "منصة ذكية لقراءة المستندات", demo: "", title: "النموذج أولًا، ثم مستندات العامل",
    subtitle: "يقرأ النظام النموذج المرفوع ويحدد حقوله، ثم يقرأ مستندًا واحدًا أو عدة مستندات للعامل ويضع كل قيمة تلقائيًا في مكانها الصحيح.",
    privacy: "تتم القراءة على جهازك ولا تُرسل الملفات إلى خدمة خارجية.",
    steps: ["تحليل النموذج", "حقول النموذج", "قراءة المرفقات", "الناتج النهائي"],
    templateTitle: "ارفع نموذج العميل", templateBody: "ارفع ملف PDF أو صورة للنموذج المطلوب. سيقرأ النظام النموذج نفسه ويحدد عناوين الحقول ومواقع التعبئة تلقائيًا.",
    chooseTemplate: "اختيار ملف النموذج", sampleTemplate: "استخدام نموذج تجريبي", analyzeTemplate: "قراءة النموذج وتحديد حقوله",
    analyzing: "جاري التحليل…", imageOnly: "PDF أو PNG أو JPG — الملف يبقى على جهازك", noFile: "لم يتم اختيار ملف",
    detectedTitle: "الحقول التي اكتشفها النظام", detectedBody: "هذه الحقول ستحدد المعلومات المطلوبة فقط من مستندات العامل.",
    detected: "تم التعرف", confidence: "الثقة", continueDocs: "المتابعة إلى مرفقات العامل", retryTemplate: "اختيار نموذج آخر",
    docsTitle: "ارفع مرفقات العامل", docsBody: "يمكن اختيار الجواز والإقامة والتأمين والفحص الطبي معًا. سيبحث النظام عن الحقول المطلوبة في جميع المرفقات.",
    chooseDocs: "اختيار مرفق أو عدة مرفقات", docsAccepted: "PNG أو JPG — يمكنك تحديد عدة ملفات", sampleDocs: "استخدام مرفقات تجريبية",
    readDocs: "قراءة المرفقات واستخراج البيانات", readingDocs: "جاري قراءة المرفقات…", filesSelected: "مرفقات محددة",
    extracted: "البيانات المستخرجة", source: "المصدر", status: "الحالة", confirmed: "مؤكد", review: "يحتاج مراجعة", missing: "غير موجود",
    buildOutput: "تعبئة النموذج تلقائيًا", finalTitle: "النموذج جاهز للمراجعة", finalBody: "تمت مطابقة بيانات المرفقات مع حقول النموذج ووضعها تلقائيًا في المواقع المكتشفة.",
    download: "تنزيل النموذج المعبأ", print: "طباعة / حفظ PDF", restart: "بدء تجربة جديدة", ready: "جاهز", downloadPrepared: "تم تجهيز النموذج وإرساله للتنزيل.",
    optionalAdjust: "يمكن سحب أي قيمة لتصحيح موقعها عند الحاجة.", rawNotice: "النتائج الآلية تحتاج مراجعة بشرية قبل الاعتماد.",
    templateError: "لم يتمكن النظام من العثور على حقول واضحة. جرّب صورة أوضح أو استخدم النموذج التجريبي.",
    ocrError: "تعذرت قراءة أحد المرفقات. تأكد من أن الملفات صور واضحة ثم حاول مرة أخرى.",
    warning: "نسخة تجريبية لإثبات الفكرة — يجب مراجعة البيانات المستخرجة قبل اعتماد أو إصدار أي مستند.", clearSession: "مسح الجلسة",
  },
  en: {
    app: "Intelligent Document Reading Platform", demo: "", title: "Form first, then worker documents",
    subtitle: "The system reads the uploaded form and detects its fields, then reads one or more worker documents and automatically places each value in the correct position.",
    privacy: "OCR runs on your device. Files are not sent to an external service.",
    steps: ["Analyze form", "Form fields", "Read attachments", "Final output"],
    templateTitle: "Upload the client form", templateBody: "Upload the required PDF or form image. The system reads that form and detects its labels and fill positions automatically.",
    chooseTemplate: "Choose form file", sampleTemplate: "Use sample form", analyzeTemplate: "Read form and detect fields",
    analyzing: "Analyzing…", imageOnly: "PDF, PNG, or JPG — the file stays on your device", noFile: "No file selected",
    detectedTitle: "Fields detected by the system", detectedBody: "Only these requested fields will be searched for across worker documents.",
    detected: "Detected", confidence: "Confidence", continueDocs: "Continue to worker attachments", retryTemplate: "Choose another form",
    docsTitle: "Upload worker attachments", docsBody: "Select passport, Iqama, insurance, and medical files together. The system searches all attachments for the requested fields.",
    chooseDocs: "Choose one or more attachments", docsAccepted: "PNG or JPG — multiple files are supported", sampleDocs: "Use sample attachments",
    readDocs: "Read attachments and extract data", readingDocs: "Reading attachments…", filesSelected: "attachments selected",
    extracted: "Extracted data", source: "Source", status: "Status", confirmed: "Confirmed", review: "Needs review", missing: "Missing",
    buildOutput: "Fill the form automatically", finalTitle: "Form ready for review", finalBody: "Attachment data was matched to the detected form fields and placed automatically in the detected positions.",
    download: "Download filled form", print: "Print / Save PDF", restart: "Start a new demo", ready: "Ready", downloadPrepared: "The form was prepared and sent to downloads.",
    optionalAdjust: "Drag any value to correct its position if needed.", rawNotice: "Automated results require human review before approval.",
    templateError: "No clear form fields were found. Try a clearer image or use the sample form.",
    ocrError: "An attachment could not be read. Make sure the files are clear images and try again.",
    warning: "Proof of Concept — extracted data must be reviewed before any document is approved or issued.", clearSession: "Clear Session",
  },
};

function SampleFormBackground() {
  return <div className="sample-form-bg" aria-hidden="true">
    <div className="sample-form-head"><div className="brand-mark">كنوز</div><div><strong>نموذج بيانات العامل</strong><small>WORKER INFORMATION FORM</small></div><div className="form-number">رقم الطلب<br /><span>REQ-2026-014</span></div></div>
    <div className="sample-form-rule" />
    <div className="sample-form-labels">
      <span style={{ top: "21%" }}>اسم العامل / Worker name</span><span style={{ top: "32%" }}>رقم الإقامة / Iqama number</span><span style={{ top: "43%" }}>رقم الجواز / Passport number</span>
      <span style={{ top: "54%" }}>الجنسية / Nationality</span><span style={{ top: "65%" }}>المهنة / Profession</span><span style={{ top: "76%" }}>تاريخ الانتهاء / Expiry date</span>
    </div>
    <div className="signature-line"><span>اعتماد المسؤول</span><span>التاريخ</span></div>
  </div>;
}

function Progress({ progress, language }: { progress: OcrProgress; language: "ar" | "en" }) {
  const percent = Math.max(4, Math.round(progress.progress * 100));
  const status = progress.status === "recognizing text" ? (language === "ar" ? "التعرف على النص" : "Recognizing text") : progress.status === "preparing image" ? (language === "ar" ? "تجهيز الصورة" : "Preparing image") : (language === "ar" ? "تحميل محرك القراءة" : "Loading OCR engine");
  return <div className="ocr-progress" role="status"><div><span>{status}</span><b>{percent}٪</b></div><div className="progress-track"><span style={{ width: `${percent}%`, animation: "none", transform: "none" }} /></div>{progress.file && <small>{progress.file}</small>}</div>;
}

export default function Home() {
  const [language] = useState<"ar" | "en">("ar");
  const [batchMode, setBatchMode] = useState(false);
  const [step, setStep] = useState(1);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [templatePreview, setTemplatePreview] = useState<string | null>(null);
  const [templatePages, setTemplatePages] = useState<string[]>([]);
  const [templateSize, setTemplateSize] = useState({ width: 1400, height: 990 });
  const [templatePageSizes, setTemplatePageSizes] = useState<Array<{ width: number; height: number }>>([{ width: 1400, height: 990 }]);
  const [activeTemplatePage, setActiveTemplatePage] = useState(0);
  const [templateFields, setTemplateFields] = useState<DetectedField[]>([]);
  const [documentFiles, setDocumentFiles] = useState<File[]>([]);
  const [documentPreviews, setDocumentPreviews] = useState<string[]>([]);
  const [values, setValues] = useState<ExtractedValue[]>([]);
  const [progress, setProgress] = useState<OcrProgress>({ status: "", progress: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sampleTemplate, setSampleTemplate] = useState(false);
  const [sampleDocuments, setSampleDocuments] = useState(false);
  const [dragging, setDragging] = useState<FieldKey | null>(null);
  const [downloadPrepared, setDownloadPrepared] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState<SavedTemplate[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [templateSaved, setTemplateSaved] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const t = copy[language];
  const direction = language === "ar" ? "rtl" : "ltr";

  useEffect(() => { document.documentElement.lang = language; document.documentElement.dir = direction; }, [language, direction]);
  useEffect(() => () => { if (templatePreview) URL.revokeObjectURL(templatePreview); }, [templatePreview]);
  useEffect(() => () => { templatePages.slice(1).filter((url) => url.startsWith("blob:")).forEach(URL.revokeObjectURL); }, [templatePages]);
  useEffect(() => () => { documentPreviews.forEach(URL.revokeObjectURL); }, [documentPreviews]);

  function chooseTemplate(file?: File) {
    if (!file) return;
    if (templatePreview) URL.revokeObjectURL(templatePreview);
    setTemplateFile(file); setTemplatePreview(URL.createObjectURL(file)); setTemplatePages([]); setActiveTemplatePage(0); setTemplateName(file.name.replace(/\.[^.]+$/, "")); setTemplateSaved(false); setSampleTemplate(false); setError("");
  }

  function chooseDocuments(files?: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    setDocumentFiles(selected); setSampleDocuments(false); setError("");
    documentPreviews.forEach(URL.revokeObjectURL);
    setDocumentPreviews(selected.map(URL.createObjectURL));
  }

  function updateTemplateField(key: FieldKey, patch: Partial<DetectedField>) {
    setTemplateFields((current) => current.map((field) => field.key === key ? { ...field, ...patch } : field));
    setTemplateSaved(false);
  }

  function removeTemplateField(key: FieldKey) {
    setTemplateFields((current) => current.filter((field) => field.key !== key));
    setTemplateSaved(false);
  }

  function addTemplateField() {
    const index = templateFields.length + 1;
    setTemplateFields((current) => [...current, { key: `manual-${Date.now()}`, labelAr: `حقل جديد ${index}`, labelEn: `New field ${index}`, x: 50, y: 50, page: activeTemplatePage, confidence: 100 }]);
    setTemplateSaved(false);
  }

  async function saveApprovedTemplate() {
    const name = templateName.trim() || (language === "ar" ? "نموذج معتمد" : "Approved template");
    const sourcePages = templatePages.length ? templatePages : (templatePreview ? [templatePreview] : []);
    const storedPages = await Promise.all(sourcePages.map(async (url) => {
      if (!url.startsWith("blob:")) return url;
      const blob = await fetch(url).then((response) => response.blob());
      return await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
    }));
    const storedPreview = storedPages[0] || templatePreview;
    const saved: SavedTemplate = { id: `${Date.now()}`, name, preview: storedPreview, previews: storedPages, width: templateSize.width, height: templateSize.height, pageSizes: templatePageSizes, fields: templateFields };
    const next = [saved, ...savedTemplates.filter((item) => item.name !== name)].slice(0, 12);
    setSavedTemplates(next); setTemplateName(name); setTemplateSaved(true);
  }

  function loadApprovedTemplate(template: SavedTemplate) {
    const pages = template.previews?.length ? template.previews : (template.preview ? [template.preview] : []);
    setTemplateFields(template.fields); setTemplatePreview(pages[0] || template.preview); setTemplatePages(pages); setActiveTemplatePage(0); setTemplateSize({ width: template.width, height: template.height }); setTemplatePageSizes(template.pageSizes?.length ? template.pageSizes : [{ width: template.width, height: template.height }]);
    setTemplateName(template.name); setTemplateFile(null); setSampleTemplate(false); setTemplateSaved(true); setStep(2);
  }

  async function runTemplateAnalysis() {
    setError(""); setBusy(true); setProgress({ status: "loading", progress: 0, file: templateFile?.name });
    try {
      if (sampleTemplate || !templateFile) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        setTemplateFields(SAMPLE_TEMPLATE_FIELDS); setTemplatePreview(null); setTemplatePages([]); setActiveTemplatePage(0); setTemplateSize({ width: 1400, height: 990 }); setTemplatePageSizes([{ width: 1400, height: 990 }]); setTemplateName(language === "ar" ? "نموذج العامل التجريبي" : "Sample worker form"); setTemplateSaved(false); setSampleTemplate(true);
      } else {
        const result = await analyzeTemplate(templateFile, setProgress);
        setTemplateFields(result.fields); setTemplatePreview(result.preview); setTemplatePages(result.previews); setActiveTemplatePage(0); setTemplateSize({ width: result.width, height: result.height }); setTemplatePageSizes(result.pageSizes); setTemplateSaved(false);
      }
      setStep(2);
    } catch { setError(t.templateError); }
    finally { setBusy(false); }
  }

  async function runDocumentAnalysis() {
    setError(""); setBusy(true); setProgress({ status: "loading", progress: 0, file: documentFiles[0]?.name });
    try {
      if (sampleDocuments || !documentFiles.length) {
        await new Promise((resolve) => setTimeout(resolve, 800));
        setValues(templateFields.map((field) => {
          const sample = SAMPLE_VALUES.find((value) => value.key === field.semanticKey);
          return sample ? { ...sample, key: field.key } : { key: field.key, value: "", source: "—", confidence: 0, status: "missing" };
        }));
      } else {
        const result = await analyzeDocuments(documentFiles, templateFields, setProgress);
        setValues(result.values); setDocumentPreviews(result.previews);
      }
    } catch { setError(t.ocrError); }
    finally { setBusy(false); }
  }

  function updateValue(key: FieldKey, value: string) { setValues((current) => current.map((item) => item.key === key ? { ...item, value, status: "review" } : item)); }

  function placeField(clientX: number, clientY: number, key: FieldKey) {
    const rect = formRef.current?.getBoundingClientRect(); if (!rect) return;
    const x = Math.max(5, Math.min(92, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(7, Math.min(93, ((clientY - rect.top) / rect.height) * 100));
    setTemplateFields((current) => current.map((field) => field.key === key ? { ...field, x, y } : field));
    setTemplateSaved(false);
  }

  async function drawValuesOnCanvas(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, pageIndex = 0) {
      drawMappedValues(ctx, canvas, templateFields, values, pageIndex, direction);
      await drawMappedPhotos(ctx, canvas, templateFields, values, pageIndex);
  }

  function renderFilledForm(onReady: (canvas: HTMLCanvasElement) => void) {
    const canvas = document.createElement("canvas");
    const drawValues = async (ctx: CanvasRenderingContext2D) => {
      await drawValuesOnCanvas(ctx, canvas, 0);
      onReady(canvas);
    };
    if (templatePreview) {
      const image = new Image();
      image.onload = () => {
        canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
        const ctx = canvas.getContext("2d"); if (!ctx) return;
        ctx.drawImage(image, 0, 0); void drawValues(ctx);
      };
      image.src = templatePreview;
    } else {
      canvas.width = templateSize.width; canvas.height = templateSize.height;
      const ctx = canvas.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#0b6675"; ctx.fillRect(0, 0, canvas.width, canvas.height * .12); ctx.fillStyle = "white"; ctx.textAlign = "center"; ctx.font = `bold ${Math.round(canvas.width * .025)}px Arial`; ctx.fillText(language === "ar" ? "نموذج بيانات العامل — شركة كنوز" : "Worker Information Form — Knooz", canvas.width / 2, canvas.height * .075); void drawValues(ctx);
    }
  }

  function downloadForm() {
    renderFilledForm((canvas) => canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob); const a = document.createElement("a");
      a.href = url; a.download = language === "ar" ? "نموذج-عامل-معبأ.png" : "filled-worker-form.png";
      document.body.appendChild(a); a.click(); a.remove(); setDownloadPrepared(true);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png", 1));
  }

  function printForm() {
    const createImageCanvas = (url: string, pageIndex: number, fillValues: boolean) => new Promise<HTMLCanvasElement>((resolve, reject) => {
      const image = new Image(); image.onload = async () => { const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight; const ctx = canvas.getContext("2d"); if (!ctx) { reject(new Error("CANVAS_UNAVAILABLE")); return; } ctx.drawImage(image, 0, 0); if (fillValues) await drawValuesOnCanvas(ctx, canvas, pageIndex); resolve(canvas); }; image.onerror = () => reject(new Error("PRINT_IMAGE_FAILED")); image.src = url;
    });
    const prepare = async () => {
      const formPageUrls = templatePages.length ? templatePages : (templatePreview ? [templatePreview] : []);
      let formImages: string[] = [];
      if (formPageUrls.length) {
        const canvases = await Promise.all(formPageUrls.map((url, index) => createImageCanvas(url, index, true)));
        formImages = canvases.map((canvas) => canvas.toDataURL("image/png", 1));
      } else {
        formImages = [await new Promise<string>((resolve) => renderFilledForm((canvas) => resolve(canvas.toDataURL("image/png", 1))))];
      }
      const allPages = [...formImages, ...documentPreviews];
      const pageMarkup = allPages.map((url, index) => `<section class="page"><img src="${url}" alt="${index < formImages.length ? "Form page" : "Source attachment"} ${index + 1}"></section>`).join("");
      const frame = document.createElement("iframe"); frame.style.position = "fixed"; frame.style.width = "1px"; frame.style.height = "1px"; frame.style.opacity = "0"; frame.style.pointerEvents = "none";
      frame.onload = () => { frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 60000); };
      frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${language === "ar" ? "طباعة النموذج والمرفقات" : "Print form and attachments"}</title><style>@page{size:auto;margin:8mm}*{box-sizing:border-box}html,body{margin:0;background:#fff}.page{width:100%;height:calc(100vh - 1px);display:flex;align-items:center;justify-content:center;break-after:page;page-break-after:always;overflow:hidden}.page:last-child{break-after:auto;page-break-after:auto}.page img{display:block;width:auto;height:auto;max-width:100%;max-height:100%;object-fit:contain;object-position:center center;margin:auto}</style></head><body>${pageMarkup}</body></html>`;
      document.body.appendChild(frame);
    };
    void prepare();
  }

  function restart() { setStep(1); setTemplateFile(null); setTemplatePreview(null); setTemplatePages([]); setActiveTemplatePage(0); setTemplateSize({ width: 1400, height: 990 }); setTemplatePageSizes([{ width: 1400, height: 990 }]); setTemplateFields([]); setTemplateName(""); setTemplateSaved(false); setDocumentFiles([]); setDocumentPreviews([]); setValues([]); setError(""); setSampleTemplate(false); setSampleDocuments(false); setDownloadPrepared(false); }

  function clearSession() {
    if (templatePreview?.startsWith("blob:")) URL.revokeObjectURL(templatePreview);
    templatePages.filter((url) => url.startsWith("blob:")).forEach(URL.revokeObjectURL);
    documentPreviews.filter((url) => url.startsWith("blob:")).forEach(URL.revokeObjectURL);
    localStorage.removeItem("knooz-approved-templates");
    sessionStorage.clear();
    setSavedTemplates([]); setBatchMode(false); restart();
  }

  if (batchMode) return <BatchAssistant language={language} templates={savedTemplates} onClose={() => setBatchMode(false)} onClear={clearSession} />;

  return <main className="app-shell" dir={direction}>
    <header className="topbar"><div className="topbar__brand"><span className="logo-box">K</span><div><strong>{t.app}</strong></div></div><div className="topbar__actions"><button className="secondary-button" onClick={clearSession}>{t.clearSession}</button><button className="secondary-button batch-entry" onClick={() => setBatchMode(true)}>{language === "ar" ? "مساعد الدفعات" : "Batch assistant"}</button></div></header>
    <aside className="poc-warning" role="note">{t.warning}</aside>
    <nav className="stepper" aria-label={t.title}>{t.steps.map((label, index) => <div key={label} className={`stepper__item ${step === index + 1 ? "is-active" : ""} ${step > index + 1 ? "is-done" : ""}`}><span>{step > index + 1 ? "✓" : ["١", "٢", "٣", "٤"][index]}</span><p>{label}</p></div>)}</nav>
    <section className="workspace">
      {step === 1 && <div className="split-layout"><article className="panel"><div className="section-heading"><span>١</span><div><h2>{t.templateTitle}</h2><p>{t.templateBody}</p></div></div><label className="upload-zone"><input type="file" accept="application/pdf,image/png,image/jpeg" onChange={(e) => chooseTemplate(e.target.files?.[0])} /><span className="upload-glyph">FORM</span><strong>{t.chooseTemplate}</strong></label><div className="file-row"><span className={templateFile || sampleTemplate ? "file-status is-ready" : "file-status"} /><b>{templateFile?.name || (sampleTemplate ? "worker-form-demo.png" : t.noFile)}</b></div><div className="button-row"><button className="primary-button" disabled={busy || (!templateFile && !sampleTemplate)} onClick={runTemplateAnalysis}>{busy ? t.analyzing : t.analyzeTemplate}</button></div>{busy && <Progress progress={progress} language={language} />}{error && <p className="error-message">{error}</p>}{savedTemplates.length > 0 && <div className="saved-templates"><h3>{language === "ar" ? "النماذج المعتمدة" : "Approved templates"}</h3>{savedTemplates.map((item) => <button key={item.id} onClick={() => loadApprovedTemplate(item)}><span>{item.name}</span><small>{item.fields.length} {language === "ar" ? "حقلاً معتمدًا" : "approved fields"}</small></button>)}</div>}</article><aside className="preview-card"><div className="preview-card__label"><span>AI</span><b>{language === "ar" ? "معاينة النموذج" : "Form preview"}</b></div>{templatePreview ? <img className="document-image" src={templatePreview} alt="Uploaded form" /> : <div className="form-preview-mini"><SampleFormBackground /></div>}</aside></div>}

      {step === 2 && <div className="mapping-layout designer-layout">
        <aside className="panel field-sidebar designer-sidebar">
          <div className="section-heading section-heading--compact"><span>٢</span><div><h2>{language === "ar" ? "مراجعة واعتماد النموذج" : "Review and approve form"}</h2><p>{language === "ar" ? "صحح الحقول وأنواعها، واسحب كل بطاقة إلى موضع الكتابة الدقيق، ثم احفظ النموذج." : "Correct fields and types, drag each card to its exact fill position, then save the form."}</p></div></div>
          <div className="designer-fields">{templateFields.filter((field) => (field.page || 0) === activeTemplatePage).map((field) => <div className="designer-field" key={field.key}>
            <input aria-label={language === "ar" ? "اسم الحقل" : "Field name"} value={language === "ar" ? field.labelAr : field.labelEn} onChange={(event) => updateTemplateField(field.key, language === "ar" ? { labelAr: event.target.value, originalLabel: event.target.value } : { labelEn: event.target.value, originalLabel: event.target.value })} />
            <select aria-label={language === "ar" ? "نوع البيانات" : "Data type"} value={field.semanticKey || ""} onChange={(event) => updateTemplateField(field.key, { semanticKey: (event.target.value || undefined) as SemanticKey | undefined })}>{SEMANTIC_OPTIONS.map((option) => <option key={option.value || "none"} value={option.value}>{language === "ar" ? option.ar : option.en}</option>)}</select>
            <button className="remove-field" aria-label={language === "ar" ? "حذف الحقل" : "Remove field"} onClick={() => removeTemplateField(field.key)}>×</button>
          </div>)}</div>
          <button className="secondary-button full-button" onClick={addTemplateField}>{language === "ar" ? "+ إضافة حقل ناقص" : "+ Add missing field"}</button>
          <label className="template-name"><span>{language === "ar" ? "اسم النموذج المعتمد" : "Approved template name"}</span><input value={templateName} onChange={(event) => { setTemplateName(event.target.value); setTemplateSaved(false); }} placeholder={language === "ar" ? "مثال: نموذج بتروكيميا" : "Example: Petrokemya form"} /></label>
          <button className="primary-button full-button" onClick={saveApprovedTemplate}>{language === "ar" ? "حفظ واعتماد النموذج" : "Save and approve template"}</button>
          {templateSaved && <span className="download-message">{language === "ar" ? "تم حفظ النموذج ومواضع حقوله." : "Template and field positions saved."}</span>}
          <button className="primary-button full-button" disabled={!templateSaved} onClick={() => setStep(3)}>{t.continueDocs}</button>
          <button className="text-button" onClick={() => setStep(1)}>{t.retryTemplate}</button>
        </aside>
        <div>{templatePages.length > 1 && <div className="page-tabs">{templatePages.map((_, index) => <button key={index} className={activeTemplatePage === index ? "is-active" : ""} onClick={() => setActiveTemplatePage(index)}>{language === "ar" ? `الصفحة ${index + 1}` : `Page ${index + 1}`}</button>)}</div>}<p className="designer-hint">{language === "ar" ? "اسحب بطاقات الحقول فوق النموذج حتى تصبح داخل مساحات الكتابة." : "Drag field cards onto the exact fill areas."}</p><FormCanvas fields={templateFields} values={[]} preview={templatePages[activeTemplatePage] || templatePreview} formRef={formRef} language={language} aspectRatio={(templatePageSizes[activeTemplatePage]?.width || templateSize.width) / (templatePageSizes[activeTemplatePage]?.height || templateSize.height)} pageIndex={activeTemplatePage} editable onMove={placeField} dragging={dragging} setDragging={setDragging} /></div>
      </div>}

      {step === 3 && <div className="split-layout docs-layout"><article className="panel"><div className="section-heading"><span>٣</span><div><h2>{t.docsTitle}</h2><p>{t.docsBody}</p></div></div><label className="upload-zone upload-zone--compact"><input type="file" multiple accept="image/png,image/jpeg" onChange={(e) => chooseDocuments(e.target.files)} /><span className="upload-glyph">DOCS</span><strong>{t.chooseDocs}</strong><small>{t.docsAccepted}</small></label><div className="selected-files">{documentFiles.map((file) => <span key={`${file.name}-${file.size}`}>{file.name}</span>)}{sampleDocuments && <><span>passport-demo.png</span><span>iqama-demo.png</span></>}</div><div className="button-row"><button className="primary-button" disabled={busy || (!documentFiles.length && !sampleDocuments)} onClick={runDocumentAnalysis}>{busy ? t.readingDocs : t.readDocs}</button></div>{busy && <Progress progress={progress} language={language} />}{error && <p className="error-message">{error}</p>}</article><aside className="panel extraction-panel"><h3>{t.extracted}</h3>{values.length ? <><div className="extracted-list">{templateFields.map((field) => { const item = values.find((value) => value.key === field.key); const isPhoto = field.semanticKey === "photo"; return <label key={field.key}><span>{language === "ar" ? field.labelAr : field.labelEn}</span>{isPhoto && item?.value ? <img className="extracted-photo" src={item.value} alt={language === "ar" ? "الصورة الشخصية المستخرجة" : "Extracted personal photo"} /> : <input value={item?.value || ""} onChange={(e) => updateValue(field.key, e.target.value)} />}<small>{t.source}: {item?.source || "—"}</small><em className={`status-${item?.status || "missing"}`}>{item?.status === "confirmed" ? t.confirmed : item?.status === "review" ? t.review : t.missing}</em></label>; })}</div><p className="review-notice">{t.rawNotice}</p><button className="primary-button full-button" onClick={() => setStep(4)}>{t.buildOutput}</button></> : <div className="empty-state"><b>{language === "ar" ? "بانتظار قراءة المرفقات" : "Waiting for attachment reading"}</b><span>{templateFields.length} {language === "ar" ? "حقول مطلوبة من النموذج" : "fields requested by the form"}</span></div>}</aside></div>}

      {step === 4 && <div className="mapping-layout"><aside className="panel field-sidebar"><div className="section-heading section-heading--compact"><span>٤</span><div><h2>{t.finalTitle}</h2><p>{t.finalBody}</p></div></div><p className="mapping-hint">{t.optionalAdjust}</p><div className="mapping-fields">{templateFields.map((field) => { const value = values.find((item) => item.key === field.key)?.value; return <button key={field.key}><span>{language === "ar" ? field.labelAr : field.labelEn}</span>{field.semanticKey === "photo" && value ? <img className="mapping-photo" src={value} alt="" /> : <strong>{value || t.missing}</strong>}</button>; })}</div><button className="primary-button full-button" onClick={downloadForm}>{t.download}</button>{downloadPrepared && <span className="download-message" role="status">{t.downloadPrepared}</span>}<button className="secondary-button full-button" onClick={printForm}>{t.print}</button><button className="text-button" onClick={restart}>{t.restart}</button></aside><div>{templatePages.length > 1 && <div className="page-tabs">{templatePages.map((_, index) => <button key={index} className={activeTemplatePage === index ? "is-active" : ""} onClick={() => setActiveTemplatePage(index)}>{language === "ar" ? `الصفحة ${index + 1}` : `Page ${index + 1}`}</button>)}</div>}<FormCanvas fields={templateFields} values={values} preview={templatePages[activeTemplatePage] || templatePreview} formRef={formRef} language={language} aspectRatio={(templatePageSizes[activeTemplatePage]?.width || templateSize.width) / (templatePageSizes[activeTemplatePage]?.height || templateSize.height)} pageIndex={activeTemplatePage} showLabels={false} editable onMove={placeField} dragging={dragging} setDragging={setDragging} /></div></div>}
    </section>
    <footer><span>{language === "ar" ? "نسخة تجريبية" : "Demo version"}</span></footer>
  </main>;
}

function FormCanvas({ fields, values, preview, formRef, language, aspectRatio, pageIndex = 0, showLabels = true, editable = false, onMove, dragging, setDragging }: { fields: DetectedField[]; values: ExtractedValue[]; preview: string | null; formRef: React.RefObject<HTMLDivElement | null>; language: "ar" | "en"; aspectRatio: number; pageIndex?: number; showLabels?: boolean; editable?: boolean; onMove?: (x: number, y: number, key: FieldKey) => void; dragging?: FieldKey | null; setDragging?: (key: FieldKey | null) => void }) {
  const beginDrag = (event: React.PointerEvent<HTMLButtonElement>, field: DetectedField) => { if (editable) { event.stopPropagation(); setDragging?.(field.key); event.currentTarget.setPointerCapture(event.pointerId); } };
  return <article className="form-stage"><div className="form-stage__bar"><div><span className="status-dot" />{language === "ar" ? `النموذج الذي تم تحليله — الصفحة ${pageIndex + 1}` : `Analyzed form — page ${pageIndex + 1}`}</div><span>{language === "ar" ? "جاهز" : "Ready"}</span></div><div ref={formRef} className={`form-canvas ${editable ? "is-mapping" : ""}`} style={{ aspectRatio }} onPointerMove={(e) => { if (editable && dragging && onMove) onMove(e.clientX, e.clientY, dragging); }} onPointerUp={() => setDragging?.(null)} onPointerLeave={() => setDragging?.(null)}>{preview ? <img className="template-image" src={preview} alt="Analyzed form" /> : <SampleFormBackground />}{fields.filter((field) => (field.page || 0) === pageIndex).map((field) => {
    const value = values.find((item) => item.key === field.key)?.value; if (!value && !showLabels) return null;
    const style = { left: `${field.x}%`, top: `${field.y}%` };
    if (field.semanticKey === "photo" && value?.startsWith("data:image/")) return <button key={field.key} type="button" className="placed-photo" style={style} onPointerDown={(event) => beginDrag(event, field)}><img src={value} alt={language === "ar" ? "الصورة الشخصية المستخرجة" : "Extracted personal photo"} /></button>;
    return <button key={field.key} type="button" className={`placed-field ${field.semanticKey === "photo" ? "placed-field--photo" : ""}`} style={style} onPointerDown={(event) => beginDrag(event, field)}>{value || (language === "ar" ? field.labelAr : field.labelEn)}</button>;
  })}</div></article>;
}
