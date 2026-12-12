import type { Metadata } from "next";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DemoApp } from "@/components/demo/demo-app";
import { PublicFooter } from "@/components/landing/public-shell";

export const metadata: Metadata = {
  title: "Produktdemo | Velto Scope",
  description: "Velto Scope mit einer interaktiven Produktdemo kennenlernen.",
};

export default function DemoPage() {
  const reportPhotoAvailable = existsSync(join(process.cwd(), "public", "images", "demo", "bericht-leuchte.webp"));
  return <><DemoApp reportPhotoAvailable={reportPhotoAvailable} /><PublicFooter /></>;
}
