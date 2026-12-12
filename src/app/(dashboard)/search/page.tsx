import Link from "next/link";
import { Search } from "lucide-react";
import { requireOrganization } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import {
  parseSearchInput, parseSearchPage, searchCategories, searchCategory, searchLabels,
  type SearchCategory, type SearchPage,
} from "@/modules/search/global-search";

function searchHref(query: string, category?: SearchCategory, page?: number) {
  const params = new URLSearchParams({ q: query });
  if (category) params.set("type", category);
  if (page && page > 1) params.set("page", String(page));
  return `/search?${params.toString()}`;
}

function Results({ category, data }: { category: SearchCategory; data: SearchPage }) {
  return <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
    <div className="border-b border-slate-100 px-5 py-4">
      <h2 className="font-semibold">{searchLabels[category]}</h2>
    </div>
    {!data.results.length ? <p className="px-5 py-5 text-sm text-slate-500">Keine Treffer.</p>
      : <ul className="divide-y divide-slate-100">{data.results.map((result) =>
        <li key={result.id}>
          <Link href={result.href} className="block px-5 py-4 hover:bg-slate-50">
            <span className="block break-words text-sm font-medium text-slate-900">{result.title}</span>
            {result.detail && <span className="mt-1 block break-words text-xs text-slate-500">
              {category === "reports" ? formatDate(result.detail) : result.detail}
            </span>}
          </Link>
        </li>)}</ul>}
  </section>;
}

export default async function SearchPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; type?: string | string[]; page?: string | string[] }>;
}) {
  const { supabase, organizationId, user, role } = await requireOrganization();
  const params = await searchParams;
  const input = parseSearchInput(params.q);
  const category = typeof params.type === "string" && searchCategories.some((key) => key === params.type)
    ? params.type as SearchCategory : null;
  const invalidType = params.type !== undefined && !category;
  const page = parseSearchPage(params.page);
  const invalidPage = !page || (!category && params.page !== undefined);
  const error = input.error || (invalidType ? "Der ausgewählte Suchbereich ist ungültig." : "") ||
    (invalidPage ? "Die angeforderte Suchseite ist ungültig." : "");

  let groups: Array<{ category: SearchCategory; data: SearchPage }> = [];
  if (input.query && !error) {
    const categories = category ? [category] : [...searchCategories];
    groups = await Promise.all(categories.map(async (kind) => ({
      category: kind,
      data: await searchCategory(supabase, organizationId, user.id, role, kind, input.query, category ? page! : 1, category ? 20 : 5),
    })));
  }

  return <div className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
    <p className="text-sm text-slate-500">Aktuelles Unternehmen</p>
    <h1 className="mt-1 text-2xl font-semibold text-slate-900">Globale Suche</h1>
    <p className="mt-2 text-sm text-slate-600">Suche in Kunden, Aufträgen, Einsatzorten, E-Mails und Arbeitsberichten, auf die du Zugriff hast.</p>
    <form method="get" action="/search" className="mt-6 flex flex-wrap gap-3">
      <label className="min-w-0 flex-1">
        <span className="sr-only">Suchbegriff</span>
        <input name="q" type="search" defaultValue={input.query} minLength={2} maxLength={100} required
          placeholder="Name, Auftragsnummer oder Stichwort" className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm" />
      </label>
      <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800">
        <Search className="h-4 w-4" aria-hidden="true" /> Suchen
      </button>
    </form>
    {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    {!input.query && !error && <p className="mt-8 rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Gib mindestens zwei Zeichen ein, um die Suche zu starten.</p>}
    {input.query && !error && <>
      <nav aria-label="Suchbereiche" className="mt-6 flex flex-wrap gap-2">
        <Link href={searchHref(input.query)} aria-current={!category ? "page" : undefined}
          className={`rounded-full px-3 py-2 text-sm ${!category ? "bg-slate-900 text-white" : "bg-white text-slate-700"}`}>Alle</Link>
        {searchCategories.map((kind) => <Link key={kind} href={searchHref(input.query, kind)} aria-current={category === kind ? "page" : undefined}
          className={`rounded-full px-3 py-2 text-sm ${category === kind ? "bg-slate-900 text-white" : "bg-white text-slate-700"}`}>{searchLabels[kind]}</Link>)}
      </nav>
      {!category && <p className="mt-4 text-xs text-slate-500">Vorschau mit bis zu fünf Treffern je Bereich. Weitere Treffer sind im jeweiligen Bereich verfügbar.</p>}
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        {groups.map((group) => <div key={group.category}>
          <Results category={group.category} data={group.data} />
          {!category && group.data.hasMore && <Link href={searchHref(input.query, group.category)} className="mt-2 inline-block text-sm font-medium text-slate-700 underline">Weitere Treffer in {searchLabels[group.category]}</Link>}
        </div>)}
      </div>
      {category && page && <nav aria-label="Suchergebnisseiten" className="mt-5 flex items-center gap-4 text-sm">
        {page > 1 && <Link className="font-medium underline" href={searchHref(input.query, category, page - 1)}>Zurück</Link>}
        <span className="text-slate-500">Seite {page}</span>
        {groups[0]?.data.hasMore && <Link className="font-medium underline" href={searchHref(input.query, category, page + 1)}>Weiter</Link>}
      </nav>}
    </>}
  </div>;
}
