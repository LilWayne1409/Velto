import { existsSync } from "node:fs";
import { join } from "node:path";
import Image from "next/image";
import { ImageIcon } from "lucide-react";
import styles from "./public.module.css";

export function WebsiteImage({ category, file, label, aspect = "16/10", width = 1600, height = 1000, version, sizes = "(max-width: 768px) 100vw, 50vw" }: {
  category: "screenshots" | "team" | "marketing";
  file: string;
  label: string;
  aspect?: "16/10" | "3/2";
  width?: number;
  height?: number;
  version?: string;
  sizes?: string;
}) {
  const path = `/images/website/${category}/${file}${version ? `?v=${encodeURIComponent(version)}` : ""}`;
  const available = existsSync(join(process.cwd(), "public", "images", "website", category, file));
  return <figure className={styles.image}>
    {available && category === "screenshots" ? (
      <Image src={path} alt={label} width={width} height={height} sizes={sizes} className="h-auto w-full" />
    ) : <div className={`relative ${aspect === "3/2" ? "aspect-3/2" : "aspect-16/10"} overflow-hidden bg-slate-100`}>
      {available ? <Image src={path} alt={label} fill sizes={sizes} className="object-cover object-top" />
        : <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-500">
          <ImageIcon className="h-7 w-7" aria-hidden="true" />
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs">Bild wird ergänzt</p>
        </div>}
    </div>}
    <figcaption className="px-4 py-3 text-sm font-medium text-slate-700">{label}</figcaption>
  </figure>;
}
