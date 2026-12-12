"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ProductImageViewer } from "./product-image-viewer";
import styles from "./public.module.css";

type Slide = {
  title: string;
  description: string;
  image: ReactNode;
};

const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeToMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function prefersReducedMotion() { return window.matchMedia(motionQuery).matches; }
function serverPrefersReducedMotion() { return true; }

export function ProductSlideshow({ slides }: { slides: [Slide, Slide, Slide] }) {
  const [index, setIndex] = useState(0);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, serverPrefersReducedMotion);
  const playing = !reducedMotion;
  const carouselRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const carousel = carouselRef.current;
      if (document.hidden || !carousel || carousel.matches(":hover") || carousel.contains(document.activeElement) || carousel.querySelector("dialog[open]")) return;
      setIndex((current) => (current + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [playing, slides.length]);

  return <section ref={carouselRef} aria-label="Weitere Produktansichten" aria-roledescription="Slideshow">
    <div>
      <h3 className={`${styles.sectionTitle} text-2xl font-semibold`}>Weitere Produktansichten</h3>
      <p className={`${styles.muted} mt-2 text-sm`}>Die Ansichten zeigen Beispieldaten. Bild anklicken, um es zu vergrößern.</p>
    </div>
    <div className={`${styles.slideStage} mt-5`}>
      {slides.map((slide, slideIndex) => {
        const position = (slideIndex - index + slides.length) % slides.length;
        const positionClass = position === 0 ? styles.slideCenter : position === 1 ? styles.slideRight : styles.slideLeft;
        return <div key={slide.title} className={`${styles.slideLayer} ${positionClass}`}>
          {position === 0
            ? <ProductImageViewer title={slide.title} description={slide.description} image={slide.image} previewClassName={styles.slideFrame} />
            : <div className={`${styles.slideFrame} relative`}>
              <div className={styles.slideSideImage} aria-hidden="true">{slide.image}</div>
              <button type="button" className={styles.slideSelect} onClick={() => setIndex(slideIndex)} aria-label={`${slide.title} anzeigen`} />
            </div>}
        </div>;
      })}
    </div>
    <div className="mt-2 flex justify-center" aria-label="Produktansicht auswählen">
      {slides.map((slide, slideIndex) => <button
        key={slide.title}
        type="button"
        className={`${styles.slideDot} ${slideIndex === index ? styles.slideDotActive : ""}`}
        aria-label={`${slide.title} anzeigen`}
        aria-current={slideIndex === index ? "true" : undefined}
        onClick={() => setIndex(slideIndex)}
      ><span aria-hidden="true" /></button>)}
    </div>
    <span className="sr-only" aria-live={playing ? "off" : "polite"}>{slides[index].title}</span>
  </section>;
}
