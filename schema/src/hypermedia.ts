import { z } from "zod";

export const hypermediaLinkSchema = z.object({
  rel: z.array(z.string()),
  href: z.string(),
  title: z.string().optional(),
});

export const hypermediaActionFieldSchema = z.object({
  name: z.string(),
  type: z.string(),
});

export const hypermediaActionSchema = z.object({
  name: z.string(),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
  href: z.string(),
  type: z.string().optional(),
  fields: z.array(hypermediaActionFieldSchema).optional(),
});

export const leanHypermediaDocumentSchema = z.object({
  class: z.array(z.string()),
  properties: z.record(z.unknown()),
  links: z.array(hypermediaLinkSchema),
  actions: z.array(hypermediaActionSchema),
});

export type LeanHypermediaDocument = z.infer<typeof leanHypermediaDocumentSchema>;