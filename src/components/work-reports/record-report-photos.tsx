import Link from "next/link";

type Photo = { id: string; report_id: string; filename: string; mime_type: string };

export function RecordReportPhotos({ photos }: { photos: Photo[] }) {
  if (!photos.length) return <p className="mt-4 text-sm text-slate-500">Keine sichtbaren zugeordneten Fotos auf dieser Seite.</p>;
  return <ul className="mt-4 grid grid-cols-2 gap-3">{photos.map((photo) => {
    const url = `/api/work-reports/${photo.report_id}/media/${photo.id}`;
    return <li key={photo.id} className="min-w-0 rounded-lg border border-slate-200 p-2">
      {photo.mime_type !== "image/heic" ? (
        // The authenticated endpoint must be accessed by the viewer, not the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={photo.filename} className="h-36 w-full rounded object-contain" />
      ) : <p className="py-4 text-sm">HEIC-Originaldatei</p>}
      <p className="mt-2 break-all text-sm">{photo.filename}</p>
      <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-block min-h-11 py-2 text-sm underline">Original öffnen</a>
      <Link href={`/work-reports/${photo.report_id}`} className="block min-h-11 py-2 text-sm underline">Zum Bericht</Link>
    </li>;
  })}</ul>;
}
