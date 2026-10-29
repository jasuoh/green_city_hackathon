import { useRef, useState } from "react";
import { qrPath } from "../app/qr";
import { useApp } from "../app/state";
import { t } from "../i18n";
import "./share.css";

type Copy = "idle" | "copied" | "failed";

/**
 * "Route teilen": a dialog with a QR code of the link (the URL already holds the route, #83),
 * the link itself, copy, and the phone's share sheet where the browser has one.
 */
export function ShareButton() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const dialog = useRef<HTMLDialogElement>(null);
  const [link, setLink] = useState("");
  const [copy, setCopy] = useState<Copy>("idle");
  const canShare = typeof navigator.share === "function";

  const open = () => {
    // a running day would change the time (and the link) under the open dialog, as for the walk
    if (state.playing) {
      dispatch({ type: "setPlaying", playing: false });
      dispatch({ type: "previewTime", time: state.routeTime });
    }
    setLink(window.location.href); // App keeps it current with history.replaceState
    setCopy("idle");
    dialog.current?.showModal();
  };
  const copyLink = () => {
    setCopy("idle"); // a second copy is announced again
    // no clipboard API outside https and localhost: say so instead of failing silently
    (navigator.clipboard?.writeText(link) ?? Promise.reject()).then(
      () => setCopy("copied"),
      () => setCopy("failed"),
    );
  };
  const shareLink = () =>
    // a closed share sheet rejects; nothing to tell the user then
    navigator
      .share({ title: t(lang, "documentTitle"), url: link })
      .catch(() => {});

  // a link too long for a QR code (very long names) still shows as text
  const qr = link ? qrPath(link) : null;
  return (
    <>
      <button type="button" className="button-secondary" onClick={open}>
        {t(lang, "shareButton")}
      </button>
      <dialog ref={dialog} className="share" aria-labelledby="share-title">
        <h2 id="share-title">{t(lang, "shareButton")}</h2>
        <p className="hint">{t(lang, "shareHint")}</p>
        {qr && (
          <svg
            className="qr"
            viewBox={`-4 -4 ${qr.size + 8} ${qr.size + 8}`} // 4 modules quiet zone
            role="img"
            aria-label={t(lang, "shareQrLabel")}
          >
            <rect x="-4" y="-4" width={qr.size + 8} height={qr.size + 8} />
            <path d={qr.d} />
          </svg>
        )}
        <label htmlFor="share-link">{t(lang, "shareLinkLabel")}</label>
        <input
          id="share-link"
          type="url"
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="share-actions">
          <button type="button" className="button-primary" onClick={copyLink}>
            {t(lang, "shareCopy")}
          </button>
          {canShare && (
            <button
              type="button"
              className="button-secondary"
              onClick={shareLink}
            >
              {t(lang, "shareNative")}
            </button>
          )}
          <button
            type="button"
            className="button-secondary"
            onClick={() => dialog.current?.close()}
          >
            {t(lang, "shareClose")}
          </button>
        </div>
        <p className="hint" role="status">
          {copy === "copied" && t(lang, "shareCopied")}
          {copy === "failed" && t(lang, "shareCopyFailed")}
        </p>
      </dialog>
    </>
  );
}
