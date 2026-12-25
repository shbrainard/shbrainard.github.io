import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { orcidLoader } from './lib/orcid-loader';

const publications = defineCollection({
  loader: orcidLoader(),
  schema: z.object({
    title: z.string().min(1),
    titleHtml: z.string().optional(),
    authors: z.array(z.object({ name: z.string(), self: z.boolean() })),
    venue: z.string(),
    year: z.number().int().optional(),
    sortKey: z.string(),
    link: z.url().optional(),
    pdf: z.string().startsWith('/files/').optional(),
    pdfSizeMb: z.number().optional(),
    data: z.url().optional(),
    code: z.url().optional(),
  }),
});

const tutorials = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/tutorials' }),
  schema: z.object({
    title: z.string(),
    venue: z.string().optional(),
    date: z.coerce.date(),
  }),
});

const software = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/software' }),
  schema: z.object({
    title: z.string(),
    // Entries are shown in ascending order.
    order: z.number(),
  }),
});

export const collections = { publications, tutorials, software };
