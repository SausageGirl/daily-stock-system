"use client";

import React, { useEffect, useRef, useState } from "react";
import { renderStockImage } from "@/lib/stock-image-canvas";
import { stockImageFilename, stockImageShareText, type StockImageCard } from "@/lib/stock-image";

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

function saveCanvas(canvas: HTMLCanvasElement, filename: string) {
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function canShareFile(file: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function") return true;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function StockImageDialog({
  card,
  onClose,
  onBack,
}: {
  card: StockImageCard;
  onClose: () => void;
  onBack?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      await renderStockImage(canvas, card);
      if (!active) return;
    })();
    return () => {
      active = false;
    };
  }, [card]);

  function readyCanvas(): HTMLCanvasElement | null {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width < 32) return null;
    return canvas;
  }

  function handleSave() {
    const canvas = readyCanvas();
    if (!canvas) {
      setFeedbackError(true);
      setFeedback("The image is not ready yet. Wait a moment and try again.");
      return;
    }
    saveCanvas(canvas, stockImageFilename(card.date, card.supplierName));
    setFeedbackError(false);
    setFeedback("Image saved.");
  }

  async function handleSend() {
    const canvas = readyCanvas();
    if (!canvas) {
      setFeedbackError(true);
      setFeedback("The image is not ready yet. Wait a moment and try again.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    const filename = stockImageFilename(card.date, card.supplierName);
    try {
      const blob = await canvasBlob(canvas);
      if (!blob) throw new Error("no_blob");
      const file = new File([blob], filename, { type: "image/png" });
      const share = stockImageShareText(card);
      if (canShareFile(file)) {
        await navigator.share({ title: share.title, text: share.text, files: [file] });
        setFeedbackError(false);
        setFeedback("Shared. LINE receives the image when you pick it in the share sheet.");
      } else {
        saveCanvas(canvas, filename);
        setFeedbackError(false);
        setFeedback("This browser cannot send a file to LINE directly. The image was saved so you can attach it there.");
      }
    } catch (error) {
      const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
      if (name === "AbortError") return;
      saveCanvas(canvas, filename);
      setFeedbackError(false);
      setFeedback("The image could not be sent. It was saved instead so you can attach it in LINE.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="dialog-backdrop no-print"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="dialog dialog-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stock-image-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-chrome flex items-start justify-between gap-3 px-5 py-4">
          <div>
            <h2 id="stock-image-title" className="text-lg font-semibold">
              Stock image
            </h2>
            {card.headerLines.map((line, index) => (
              <p key={`${index}-${line}`} className={index === 0 ? "mt-1 text-sm font-medium" : "text-sm"}>
                {line}
              </p>
            ))}
          </div>
          <button ref={closeRef} type="button" className="btn btn-small" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="image-preview">
          <canvas ref={canvasRef} aria-label={`Stock image for ${card.supplierName}`} />
        </div>
        <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
          {feedback ? (
            <p className={feedbackError ? "notice notice-error" : "notice notice-ok"} role="status">
              {feedback}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {onBack ? (
              <button type="button" className="btn mr-auto" onClick={onBack}>
                Choose another supplier
              </button>
            ) : null}
            <button type="button" className="btn" disabled={busy} onClick={handleSave}>
              Save image
            </button>
            <button type="button" className="btn btn-line" disabled={busy} onClick={() => void handleSend()}>
              Send on LINE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SupplierImagePicker({
  suppliers,
  dateLabel,
  onPick,
  onClose,
}: {
  suppliers: { id: string; name: string }[];
  dateLabel: string;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="dialog-backdrop no-print" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-supplier-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="pick-supplier-title" className="text-lg font-semibold">
          Choose a supplier
        </h2>
        <p className="legend mt-1">Stock date {dateLabel}</p>
        {suppliers.length === 0 ? (
          <p className="mt-4">No suppliers for this date.</p>
        ) : (
          <div className="pick-list">
            {suppliers.map((supplier) => (
              <button key={supplier.id} type="button" className="btn" onClick={() => onPick(supplier.id)}>
                {supplier.name}
              </button>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <button ref={closeRef} type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
