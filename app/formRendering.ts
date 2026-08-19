import type { DetectedField, ExtractedValue } from "./ocr";

export function drawMappedValues(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  fields: DetectedField[],
  values: ExtractedValue[],
  pageIndex: number,
  direction: "rtl" | "ltr",
) {
  const fontSize = Math.max(12, Math.round(canvas.width * .014));
  ctx.fillStyle = "#102a43";
  ctx.textAlign = "center";
  ctx.font = `600 ${fontSize}px Arial`;
  fields.filter((field) => (field.page || 0) === pageIndex).forEach((field) => {
    if (field.semanticKey === "photo") return;
    const value = values.find((item) => item.key === field.key)?.value;
    if (!value) return;
    ctx.direction = /[\u0600-\u06ff]/.test(value) ? "rtl" : "ltr";
    const directionOffset = direction === "rtl" ? ctx.measureText(value).width / 2 : 0;
    const calibratedOffset = field.semanticKey === "dob" ? canvas.width * .04 : 0;
    ctx.fillText(
      value,
      field.x / 100 * canvas.width + directionOffset + calibratedOffset,
      field.y / 100 * canvas.height,
    );
  });
}

function loadMappedImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("MAPPED_IMAGE_LOAD_FAILED"));
    image.src = url;
  });
}

export async function drawMappedPhotos(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  fields: DetectedField[],
  values: ExtractedValue[],
  pageIndex: number,
) {
  const photoFields = fields.filter((field) => (field.page || 0) === pageIndex && field.semanticKey === "photo");
  for (const field of photoFields) {
    const value = values.find((item) => item.key === field.key)?.value;
    if (!value?.startsWith("data:image/")) continue;
    const image = await loadMappedImage(value);
    // Match the browser preview exactly: its height is derived from its width
    // (13/17), rather than independently from the page height.
    const boxWidth = canvas.width * .13; const boxHeight = boxWidth * 17 / 13;
    const left = field.x / 100 * canvas.width - boxWidth / 2; const top = field.y / 100 * canvas.height - boxHeight / 2;
    const scale = Math.max(boxWidth / image.naturalWidth, boxHeight / image.naturalHeight);
    const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
    ctx.save(); ctx.beginPath(); ctx.rect(left, top, boxWidth, boxHeight); ctx.clip();
    ctx.drawImage(image, left + (boxWidth - width) / 2, top + (boxHeight - height) / 2, width, height);
    ctx.restore(); ctx.strokeStyle = "#64748b"; ctx.lineWidth = Math.max(1, canvas.width * .001); ctx.strokeRect(left, top, boxWidth, boxHeight);
  }
}
