import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    subtitle: z.string(),
    summary: z.string(),
    rank: z.number(),
    category: z.enum(['AI Systems', 'Mobile & Android', 'Data Science & ML', 'Scientific & Web']),
    ownership: z.enum(['own', 'fork', 'team']),
    ownershipLabel: z.string(),
    upstreamRepo: z.string().optional(),
    repoUrl: z.url(),
    companionRepoUrl: z.url().optional(),
    companionRepoLabel: z.string().optional(),
    status: z.string(),
    timeframe: z.string(),
    stack: z.array(z.string()),
    highlights: z.array(z.string()),
    diagramId: z.enum(['mika', 'cue', 'spectralx', 'nus-companion', 'quietly', 'fraud']),
    featured: z.boolean().default(true),
  }),
});

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()),
    readingTime: z.string(),
    relatedProject: z.string().optional(),
    relatedProjectTitle: z.string().optional(),
    repoUrl: z.url(),
  }),
});

export const collections = { projects, blog };
