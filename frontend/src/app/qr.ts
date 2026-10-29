// A QR code as an SVG path, drawn by React (no innerHTML); the encoder is qrcode-generator (MIT).
import qrcode from "qrcode-generator";

/**
 * The dark modules of the QR code for `text` as one SVG path, and the side length in modules;
 * null when the text does not fit into a QR code (about 2300 bytes).
 */
export function qrPath(text: string): { size: number; d: string } | null {
  const qr = qrcode(0, "M"); // smallest version that fits; M survives a bit of glare on a screen
  qr.addData(text);
  try {
    qr.make();
  } catch {
    return null; // the encoder throws a string: "code length overflow"
  }
  const size = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { size, d };
}
