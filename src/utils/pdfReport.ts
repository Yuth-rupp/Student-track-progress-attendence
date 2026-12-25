import type { jsPDF } from 'jspdf';

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 10;
const MARGIN_Y_MM = 10;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const CONTENT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_Y_MM * 2;
const CAPTURE_WIDTH_PX = 794;
const BLOB_REVOKE_DELAY_MS = 30000;

interface AvoidRange {
  top: number;
  bottom: number;
}

export type PdfShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'needs-gesture';

function createLightCaptureHost(source: HTMLElement): {
  host: HTMLDivElement;
  clone: HTMLElement;
} {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${CAPTURE_WIDTH_PX}px`;
  host.style.display = 'block';
  host.style.overflow = 'visible';
  host.style.backgroundColor = '#FFFFFF';
  host.style.color = '#0F172A';
  host.style.colorScheme = 'light';
  host.style.padding = '0';
  host.style.margin = '0';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';

  // Override any inherited dark-mode CSS custom properties inside the capture subtree
  const lightVars: Record<string, string> = {
    '--rc-bg': '#FFFFFF',
    '--rc-surface': '#FFFFFF',
    '--rc-surface-2': '#F1F5F9',
    '--rc-border': '#CBD5E1',
    '--rc-outline': '#0F172A',
    '--rc-text': '#0F172A',
    '--rc-muted': '#475569',
    '--rc-primary': '#4F46E5',
    '--rc-primary-soft': '#EEF2FF',
    '--rc-present-soft': '#DCFCE7',
    '--rc-present-ink': '#166534',
    '--rc-late-soft': '#FEF3C7',
    '--rc-late-ink': '#92400E',
    '--rc-leave-soft': '#E0F2FE',
    '--rc-leave-ink': '#075985',
    '--rc-absent-soft': '#FFE4E6',
    '--rc-absent-ink': '#9F1239',
  };
  for (const [k, v] of Object.entries(lightVars)) {
    host.style.setProperty(k, v);
  }

  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.display = 'block';
  clone.style.overflow = 'visible';
  clone.style.width = `${CAPTURE_WIDTH_PX}px`;
  clone.style.maxWidth = 'none';
  clone.style.margin = '0';
  clone.style.padding = '0';
  clone.style.border = 'none';
  clone.style.borderRadius = '0';
  clone.style.boxShadow = 'none';
  clone.style.backgroundColor = '#FFFFFF';
  clone.style.color = '#0F172A';

  // Ensure nested overflow wrappers expand cleanly at full A4 capture width so no columns clip
  clone.querySelectorAll<HTMLElement>('.overflow-x-auto').forEach((el) => {
    el.style.overflow = 'visible';
  });

  // Reset preview-only top divider/spacing on Page 2 daily log section
  const dailyEl = clone.querySelector<HTMLElement>('[data-pdf-section="daily"]');
  if (dailyEl) {
    dailyEl.style.marginTop = '0';
    dailyEl.style.paddingTop = '0';
    dailyEl.style.borderTop = 'none';
  }

  host.appendChild(clone);
  document.body.appendChild(host);
  return { host, clone };
}

function measureAvoidBreakRanges(sectionEl: HTMLElement): AvoidRange[] {
  const baseTop = sectionEl.getBoundingClientRect().top;
  const nodes = sectionEl.querySelectorAll<HTMLElement>('tr, .print-avoid-break');
  const ranges: AvoidRange[] = [];
  nodes.forEach((node) => {
    const rect = node.getBoundingClientRect();
    if (rect.height <= 0) return;
    ranges.push({
      top: Math.max(0, rect.top - baseTop),
      bottom: Math.max(0, rect.bottom - baseTop),
    });
  });
  return ranges.sort((a, b) => a.top - b.top);
}

function appendCanvasToPdf(
  pdf: jsPDF,
  canvas: HTMLCanvasElement,
  avoidRangesCssPx: AvoidRange[],
  sectionCssHeight: number,
  isFirstPageRef: { current: boolean },
): void {
  const scaleY = sectionCssHeight > 0 ? canvas.height / sectionCssHeight : 2;
  const pxPerMm = canvas.width / CONTENT_WIDTH_MM;
  const maxSlicePx = Math.floor(CONTENT_HEIGHT_MM * pxPerMm);
  const scaledRanges: AvoidRange[] = avoidRangesCssPx.map((r) => ({
    top: r.top * scaleY,
    bottom: r.bottom * scaleY,
  }));

  let cursorY = 0;
  const totalHeight = canvas.height;

  while (cursorY < totalHeight - 2) {
    let endY = Math.min(cursorY + maxSlicePx, totalHeight);

    // Avoid cutting through table rows or signature/KPI blocks where possible
    if (endY < totalHeight) {
      let bestCut = endY;
      for (const range of scaledRanges) {
        if (range.top < endY && range.bottom > endY) {
          const candidate = Math.floor(range.top);
          if (candidate > cursorY + maxSlicePx * 0.35 && candidate < bestCut) {
            bestCut = candidate;
          }
        }
      }
      if (bestCut > cursorY + 20) {
        endY = bestCut;
      }
    }

    const sliceHeight = Math.max(1, endY - cursorY);
    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = sliceHeight;

    const ctx = sliceCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        cursorY,
        canvas.width,
        sliceHeight,
        0,
        0,
        canvas.width,
        sliceHeight,
      );
    }

    if (!isFirstPageRef.current) {
      pdf.addPage('a4', 'portrait');
    }
    isFirstPageRef.current = false;

    const sliceHeightMm = (sliceHeight / canvas.width) * CONTENT_WIDTH_MM;
    const imgData = sliceCanvas.toDataURL('image/png');
    pdf.addImage(
      imgData,
      'PNG',
      MARGIN_X_MM,
      MARGIN_Y_MM,
      CONTENT_WIDTH_MM,
      sliceHeightMm,
      undefined,
      'FAST',
    );

    cursorY = endY;
  }
}

/**
 * Generates a real multi-page A4 PDF Blob from the FormalReportDocument element.
 * Deep-clones into a visible off-screen light-mode container at 794px width so
 * display:none print containers, narrow mobile viewports, and Dark Mode never
 * produce blank or distorted PDF pages.
 */
export async function generateFormalPdfBlob(sourceEl: HTMLElement): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed if fonts API rejects
    }
  }

  const [{ default: html2canvas }, { jsPDF: JsPdfCtor }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ]);

  const { host, clone } = createLightCaptureHost(sourceEl);

  try {
    // Allow browser layout to settle before measuring and rasterizing
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => resolve());
    });

    const sections = Array.from(clone.querySelectorAll<HTMLElement>('[data-pdf-section]'));
    const targets = sections.length > 0 ? sections : [clone];

    const pdf = new JsPdfCtor({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const isFirstPageRef = { current: true };

    for (const sectionEl of targets) {
      const rect = sectionEl.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) continue;

      const avoidRanges = measureAvoidBreakRanges(sectionEl);
      const canvas = await html2canvas(sectionEl, {
        scale: 2,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        logging: false,
        width: CAPTURE_WIDTH_PX,
        windowWidth: CAPTURE_WIDTH_PX,
      });

      appendCanvasToPdf(pdf, canvas, avoidRanges, rect.height, isFirstPageRef);
    }

    return pdf.output('blob');
  } finally {
    host.remove();
  }
}

function detectTouchMobile(): { isIos: boolean; isMobileTouch: boolean } {
  if (typeof navigator === 'undefined') {
    return { isIos: false, isMobileTouch: false };
  }
  const ua = navigator.userAgent || '';
  const isIos =
    (/iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
    !('MSStream' in window);
  const hasCoarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const isMobileTouch = isIos || hasCoarsePointer || /Android|Mobile|Tablet/i.test(ua);
  return { isIos, isMobileTouch };
}

/**
 * Fallback download/open handler for desktop, Android, or restricted iOS browsers
 * where navigator.share({ files }) is unavailable. Keeps the Blob URL alive for
 * 30s so iOS WebKit never aborts with WebKitBlobResource errors.
 */
export function downloadPdfBlobFallback(blob: Blob, filename: string): void {
  const { isIos } = detectTouchMobile();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;

  if (isIos) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  } else {
    a.download = filename;
  }

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  window.setTimeout(() => URL.revokeObjectURL(blobUrl), BLOB_REVOKE_DELAY_MS);
}

/**
 * Shares a generated PDF on iOS/mobile via the Web Share API when supported,
 * or triggers downloadPdfBlobFallback on desktop/unsupported browsers.
 * Returns 'cancelled' on user AbortError and 'needs-gesture' on iOS NotAllowedError.
 */
export async function saveOrSharePdfBlob(
  blob: Blob,
  filename: string,
  title: string,
): Promise<PdfShareOutcome> {
  const { isMobileTouch } = detectTouchMobile();
  const file = new File([blob], filename, { type: 'application/pdf' });

  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    (() => {
      try {
        return navigator.canShare({ files: [file] });
      } catch {
        return false;
      }
    })();

  if (isMobileTouch && canShareFiles) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError') {
        return 'cancelled';
      }
      if (errName === 'NotAllowedError') {
        return 'needs-gesture';
      }
      // Fall through to browser download / open fallback
    }
  }

  downloadPdfBlobFallback(blob, filename);
  return 'downloaded';
}
