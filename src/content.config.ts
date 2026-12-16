// Статті і поради: один файл .md на статтю в src/content/articles/ (як додати нову: docs/ARTICLES.md).
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const articles = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/articles' }),
  schema: z.object({
    title: z.string().max(90),
    description: z.string().min(70).max(170),
    /** Короткий анонс для списку статей. */
    excerpt: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    /** Зображення з public/, наприклад /img/site/interior.webp (з нього ж робиться og:image). */
    image: z.string().default('/img/site/interior.webp'),
    imageAlt: z.string().default(''),
    /** Розділ каталогу, товари з якого показати під статтею (slug з categories.mjs). */
    category: z.string().optional(),
    /** Серії цього розділу, з яких брати товари (slug серій). */
    series: z.array(z.string()).optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { articles };
