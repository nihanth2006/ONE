// MA INTI PACHALLU - receipt actions: print and download (PDF). Works on web and on iOS / Android through Expo modules.
// The receipt data is the real ReceiptData from Supabase; nothing here talks to a server.
import { Platform, Share } from '@/theme/newThemedReactNative';
import { buildReceiptPdf } from './newReceiptPdf';
import { receiptPageHeightMm, receiptPdfFileName, receiptToHtml } from './newReceiptPrintRules';
import { receiptToPlainText, type ReceiptData } from './newReceiptRules';

/** Opens the system print dialog for the receipt (80 mm paper, readable monospace text). */
export async function printReceipt(receipt: ReceiptData): Promise<void> {
  const html = receiptToHtml(receipt);

  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') throw new Error('Printing is not available here.');
    await new Promise<void>((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('title', 'Receipt for printing');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
      const remove = () => frame.parentNode?.removeChild(frame);
      frame.onload = () => {
        try {
          const win = frame.contentWindow;
          if (!win) throw new Error('The print window could not be opened.');
          // The browser owns the dialog from here: keep the frame until printing is over (afterprint), with a
          // long fallback for browsers that never report it. Removing it early would cancel the print in some browsers.
          win.addEventListener('afterprint', remove);
          setTimeout(remove, 120000);
          win.focus();
          win.print();
          resolve();
        } catch (err: any) {
          remove();
          reject(new Error(err?.message || 'The receipt could not be printed.'));
        }
      };
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    return;
  }

  const Print = await import('expo-print');
  const mmToPt = (mm: number) => Math.round((mm / 25.4) * 72);
  await Print.printAsync({ html, width: mmToPt(80), height: mmToPt(receiptPageHeightMm(receipt.items.length)) });
}

export type DownloadResult = 'downloaded' | 'shared';

/** Generates the receipt PDF and saves it (browser download) or hands it to the share sheet (save to Files, send). */
export async function downloadReceiptPdf(receipt: ReceiptData): Promise<DownloadResult> {
  const bytes = await buildReceiptPdf(receipt);
  const fileName = receiptPdfFileName(receipt);

  if (Platform.OS === 'web') {
    const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'downloaded';
  }

  const Sharing = await import('expo-sharing');
  if (!(await Sharing.isAvailableAsync())) {
    // No share sheet on this device: fall back to sharing the plain-text receipt rather than failing.
    await Share.share({ title: `Receipt ${receipt.orderNumber}`, message: receiptToPlainText(receipt) });
    return 'shared';
  }
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Receipt ${receipt.orderNumber}`,
  });
  return 'shared';
}
