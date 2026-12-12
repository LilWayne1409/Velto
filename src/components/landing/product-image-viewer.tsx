"use client";

import { useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import styles from "./public.module.css";

export function ProductImageViewer({ title, description, image, previewClassName = "" }: {
  title: string;
  description: string;
  image: ReactNode;
  previewClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return <>
    <div className={`relative ${previewClassName}`}>
      {image}
      <button type="button" className={styles.imageOpen} onClick={() => dialogRef.current?.showModal()} aria-label={`${title} vergrößern`} />
    </div>
    <dialog
      ref={dialogRef}
      className={styles.imageDialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}
      onKeyDown={(event) => { if (event.key === "Escape") dialogRef.current?.close(); }}
    >
      <div className="flex items-center justify-between gap-4 p-4 sm:px-6">
        <h3 id={titleId} className="text-lg font-semibold">{title}</h3>
        <button type="button" className={styles.buttonSecondary} onClick={() => dialogRef.current?.close()} aria-label="Vergrößerte Ansicht schließen"><X size={20} aria-hidden="true" /></button>
      </div>
      <div className={styles.imageScroll} role="region" aria-label="Vergrößertes Bild, seitlich scrollbar" tabIndex={0}>{image}</div>
      <div className="px-4 pb-5 pt-4 sm:px-6">
        <p id={descriptionId} className={`${styles.muted} text-sm leading-6`}>{description}</p>
        <p className={`${styles.muted} mt-2 text-xs sm:hidden`}>Auf kleinen Bildschirmen das Bild seitlich verschieben.</p>
      </div>
    </dialog>
  </>;
}
