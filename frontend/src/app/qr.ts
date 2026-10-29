// A QR code as an SVG path, drawn by React (no innerHTML); the encoder is qrcode-generator (MIT).
import qrcode from "qrcode-generator";

/** The dark modules of the QR code for `text` as one SVG path, and the side length in modules. */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, "M"); // smallest version that fits; M survives a bit of glare on a screen
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++)
      if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { size, d };
}
