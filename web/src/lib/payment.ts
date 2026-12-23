/** Reads the receiver name from an EMV payment QR code, the standard that KHQR uses. */
export function paymentName(text: string): string | undefined {
  if (!text.startsWith('000201')) return undefined;
  let at = 0;
  while (at + 4 <= text.length) {
    const size = Number(text.slice(at + 2, at + 4));
    if (!Number.isInteger(size)) break;
    if (text.slice(at, at + 2) === '59') return text.slice(at + 4, at + 4 + size);
    at += 4 + size;
  }
  return '';
}
