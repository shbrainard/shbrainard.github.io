import type { Loader } from 'astro/loaders';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import extras from '../data/publication-extras.json';
import others from '../data/other-publications.json';
import { site } from '../data/site';

// The publication list is read from the public ORCID record when the site is
// built. ORCID supplies each work's title, journal, date and authors.
// publication-extras.json adds the PDF, data and code links, and replaces a
// title or an author list where the publisher's record is formatted
// differently from the rest of the list. other-publications.json lists works
// that are not in the ORCID record, such as a report with no DOI.

const ORCID_API = `https://pub.orcid.org/v3.0/${site.orcid}`;

// A PDF this large or larger has its size shown beside its link.
const LARGE_FILE_MB = 10;

interface Extra {
  title?: string;
  titleHtml?: string;
  authors?: string[];
  pdf?: string;
  data?: string;
  code?: string;
}

interface OrcidExternalId {
  'external-id-type'?: string;
  'external-id-value'?: string;
  'external-id-relationship'?: string;
}

interface OrcidWorkSummary {
  'put-code': number;
  'display-index'?: string;
  title?: { title?: { value?: string } | null } | null;
  'journal-title'?: { value?: string } | null;
  'publication-date'?: {
    year?: { value?: string } | null;
    month?: { value?: string } | null;
    day?: { value?: string } | null;
  } | null;
  'external-ids'?: { 'external-id'?: OrcidExternalId[] } | null;
  url?: { value?: string } | null;
}

interface OrcidContributor {
  'credit-name'?: { value?: string } | null;
  'contributor-attributes'?: { 'contributor-role'?: string | null } | null;
}

interface OrcidWorks {
  group?: Array<{ 'work-summary'?: OrcidWorkSummary[] }>;
}

interface OrcidWork {
  contributors?: { contributor?: OrcidContributor[] } | null;
}

function normalizeDoi(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .toLowerCase();
}

const extrasByDoi = new Map<string, Extra>(
  Object.entries(extras as Record<string, Extra>).map(([doi, extra]) => [normalizeDoi(doi), extra])
);

// ORCID is asked up to three times, because one failed request would
// otherwise stop the whole site from being published.
async function fetchJson(url: string): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) return await res.json();
      lastError = new Error(`ORCID returned ${res.status} for ${url}`);
      // A refusal other than "too many requests" will not change on a retry.
      if (res.status < 500 && res.status !== 429) break;
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
  }
  throw lastError;
}

// ORCID groups the records of one work that came from different sources and
// gives the preferred record the highest display index.
function preferredSummary(summaries: OrcidWorkSummary[]): OrcidWorkSummary | undefined {
  return [...summaries]
    .sort((a, b) => Number(b['display-index'] ?? 0) - Number(a['display-index'] ?? 0))
    .find((summary) => summary.title?.title?.value?.trim());
}

function workDoi(summary: OrcidWorkSummary): string | undefined {
  const dois = (summary['external-ids']?.['external-id'] ?? []).filter(
    (id) => id['external-id-type'] === 'doi' && id['external-id-value']?.trim()
  );
  const own = dois.find((id) => id['external-id-relationship'] === 'self') ?? dois[0];
  return own?.['external-id-value'] ? normalizeDoi(own['external-id-value']) : undefined;
}

function doiUrl(doi: string): string {
  return `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`;
}

// The sort key keeps works in date order when ORCID gives only a year or a
// year and month, and puts a work with no date last.
function publicationDate(summary: OrcidWorkSummary): { year?: number; sortKey: string } {
  const date = summary['publication-date'];
  const year = Number(date?.year?.value);
  if (!Number.isInteger(year) || year < 1000) return { sortKey: '0000-00-00' };
  const part = (value: string | undefined, max: number) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= max ? String(n).padStart(2, '0') : '00';
  };
  return { year, sortKey: `${year}-${part(date?.month?.value, 12)}-${part(date?.day?.value, 31)}` };
}

// Some publishers send initials without periods ("Scott H Brainard").
function tidyName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(?<![\p{L}.])(\p{Lu})(?=\s|$)/gu, '$1.');
}

const surname = site.name.split(' ').at(-1) ?? site.name;
const ownName = new RegExp(`^${site.name[0]}[\\p{L}.\\s]*\\s${surname}$|^${surname},\\s*${site.name[0]}`, 'iu');

// Only these tags may appear in a title that is written with formatting in
// publication-extras.json, because that title is placed in the page as HTML.
function checkTitleHtml(html: string, doi: string): void {
  if (/<(?!\/?(?:i|em|sub|sup)>)/i.test(html)) {
    throw new Error(`The titleHtml for ${doi} may contain only <i>, <em>, <sub> and <sup> tags`);
  }
}

export function orcidLoader(): Loader {
  return {
    name: 'orcid-publications',
    async load({ store, logger, parseData, config }) {
      logger.info('Fetching publications from ORCID...');
      const works = (await fetchJson(`${ORCID_API}/works`)) as OrcidWorks;
      if (!Array.isArray(works.group)) throw new Error('ORCID returned no list of works');

      const matched = new Set<string>();
      const entries = await Promise.all(
        works.group.map(async (group) => {
          const summary = preferredSummary(group['work-summary'] ?? []);
          if (!summary) {
            logger.warn('Skipped an ORCID work that has no title');
            return undefined;
          }
          const doi = workDoi(summary);
          const extra = doi ? extrasByDoi.get(doi) : undefined;
          if (doi && extra) matched.add(doi);

          let names = extra?.authors;
          if (!names) {
            const work = (await fetchJson(`${ORCID_API}/work/${summary['put-code']}`)) as OrcidWork;
            names = (work.contributors?.contributor ?? [])
              // The record of a paper can also list its editor, who is not an author.
              .filter((contributor) => {
                const role = contributor['contributor-attributes']?.['contributor-role'];
                return !role || role === 'author';
              })
              .map((contributor) => tidyName(contributor['credit-name']?.value ?? ''))
              .filter(Boolean);
          }

          if (extra?.titleHtml) checkTitleHtml(extra.titleHtml, doi ?? '');

          let pdfSizeMb: number | undefined;
          if (extra?.pdf) {
            const file = fileURLToPath(new URL(`.${extra.pdf}`, config.publicDir));
            if (!existsSync(file)) throw new Error(`publication-extras.json names ${extra.pdf}, which is not in public/`);
            const megabytes = statSync(file).size / 1_000_000;
            if (megabytes >= LARGE_FILE_MB) pdfSizeMb = Math.round(megabytes);
          }

          const fallbackUrl = summary.url?.value?.trim();
          return {
            id: doi ?? `orcid-${summary['put-code']}`,
            data: {
              title: extra?.title ?? summary.title?.title?.value?.trim() ?? '',
              titleHtml: extra?.titleHtml,
              authors: names.map((name) => ({ name, self: ownName.test(name) })),
              venue: summary['journal-title']?.value?.trim() ?? '',
              ...publicationDate(summary),
              link: doi ? doiUrl(doi) : fallbackUrl && /^https?:\/\//.test(fallbackUrl) ? fallbackUrl : undefined,
              pdf: extra?.pdf,
              pdfSizeMb,
              data: extra?.data,
              code: extra?.code,
            },
          };
        })
      );

      for (const doi of extrasByDoi.keys()) {
        if (!matched.has(doi)) logger.warn(`publication-extras.json has an entry for ${doi}, which is not in the ORCID record`);
      }

      // A work listed by hand appears once. When ORCID has it too, the ORCID entry is shown with the
      // authors and venue written here, because a work imported into ORCID from BibTeX has neither.
      const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
      for (const other of others) {
        const authors = other.authors.map((name) => ({ name, self: ownName.test(name) }));
        const match = entries.find(
          (entry) => entry && (same(entry.data.title, other.title) || (entry.data.link && same(entry.data.link, other.link)))
        );
        if (match) {
          match.data.authors = authors;
          match.data.venue = other.venue;
          match.data.link ??= other.link;
          logger.info(`"${other.title}" is in ORCID and in other-publications.json; shown once`);
          continue;
        }
        entries.push({
          id: other.id,
          data: {
            title: other.title,
            titleHtml: undefined,
            authors,
            venue: other.venue,
            year: other.year,
            sortKey: `${other.year}-${String(other.month ?? 0).padStart(2, '0')}-00`,
            link: other.link,
            pdf: undefined,
            pdfSizeMb: undefined,
            data: undefined,
            code: undefined,
          },
        });
      }

      // The list is replaced only after every request has succeeded, so a work
      // removed from ORCID also leaves the site.
      store.clear();
      for (const entry of entries) {
        if (!entry) continue;
        store.set({ id: entry.id, data: await parseData(entry) });
      }
      logger.info(`Loaded ${store.keys().length} publications, ${works.group.length} of them from ORCID`);
    },
  };
}
