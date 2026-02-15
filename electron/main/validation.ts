import { z } from 'zod'

export const ocrInputSchema = z.object({
  imageDataUrl: z.string().startsWith('data:image/'),
  imageWidth: z.number().int().positive(),
  imageHeight: z.number().int().positive()
})

export const captureUpdateSchema = z.object({
  captureId: z.number().int().positive(),
  text: z.string().min(1)
})

export const captureMetaUpdateSchema = z.object({
  captureId: z.number().int().positive(),
  title: z.string().trim().min(1).max(300),
  note: z.string().max(2000)
})

export const captureRemoveSchema = z.object({
  captureId: z.number().int().positive()
})

export const captureOrderSchema = z.object({
  captureIds: z.array(z.number().int().positive())
})

export const createLinkSchema = z.object({
  url: z.string().url()
})

export const updateLinkTitleSchema = z.object({
  linkId: z.number().int().positive(),
  title: z.string().min(1).max(300)
})

export const updateLinkMetaSchema = z.object({
  linkId: z.number().int().positive(),
  title: z.string().trim().min(1).max(300),
  note: z.string().max(2000)
})

export const linkRemoveSchema = z.object({
  linkId: z.number().int().positive()
})

export const linkOrderSchema = z.object({
  linkIds: z.array(z.number().int().positive())
})

export const createCategorySchema = z.object({
  name: z.string().min(1).max(80)
})

export const attachCategorySchema = z.object({
  linkId: z.number().int().positive(),
  categoryId: z.number().int().positive()
})

export const classifyInputSchema = z.object({
  targetType: z.enum(['capture', 'link']),
  targetId: z.number().int().positive()
})

export const applySuggestionSchema = z.object({
  suggestionId: z.number().int().positive(),
  approved: z.boolean()
})
