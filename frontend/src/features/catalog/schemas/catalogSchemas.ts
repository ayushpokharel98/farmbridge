import { z } from 'zod'
import {
  DISCRETE_UNITS,
  MAX_LISTING_PHOTO_BYTES,
  todayLocalIsoDate,
} from '../constants/catalogConstants'
import type { ProduceUnit } from '../types/catalog.types'

const unitEnum = z.enum([
  'kg',
  'quintal',
  'ton',
  'crate',
  'bora',
  'mutha',
  'dozen',
  'liter',
  'piece',
])

const statusEnum = z.enum(['draft', 'active', 'paused', 'sold_out', 'archived'])
const gradeEnum = z.enum(['', 'grade_a', 'standard', 'economy'])

const positiveDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) > 0, {
      message: `${label} must be a positive number (up to 2 decimal places).`,
    })

const nonNegativeDecimalString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((val) => /^\d+(\.\d{1,2})?$/.test(val) && Number(val) >= 0, {
      message: `${label} must be 0 or greater (up to 2 decimal places).`,
    })

export const listingFormSchema = z
  .object({
    crop_id: z.string().min(1, 'Select a crop.'),
    is_other_crop: z.boolean().optional(),
    variety_title: z.string().max(160, 'Keep the title under 160 characters.'),
    description: z.string().max(3000, 'Keep the description under 3,000 characters.'),
    unit: unitEnum,
    price_per_unit: positiveDecimalString('Price per unit'),
    is_negotiable: z.boolean(),
    available_quantity: nonNegativeDecimalString('Available quantity'),
    min_order_quantity: positiveDecimalString('Minimum order quantity'),
    harvest_date: z
      .string()
      .min(1, 'Harvest date is required.')
      .refine((val) => val <= todayLocalIsoDate(), {
        message: 'Harvest date cannot be in the future. Only harvested ready stock is allowed.',
      }),
    quality_grade: gradeEnum,
    is_organic: z.boolean(),
    packaging_note: z.string().max(200, 'Keep packaging notes under 200 characters.'),
    status: statusEnum,
  })
  .superRefine((values, ctx) => {
    if (values.is_other_crop && !values.variety_title.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['variety_title'],
        message: 'Enter a custom title describing this produce item.',
      })
    }

    const avail = Number(values.available_quantity)
    const moq = Number(values.min_order_quantity)
    if (DISCRETE_UNITS.has(values.unit as ProduceUnit)) {
      if (Number.isFinite(avail) && !Number.isInteger(avail)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['available_quantity'],
          message: `Use a whole number when selling by ${values.unit}.`,
        })
      }
      if (Number.isFinite(moq) && !Number.isInteger(moq)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['min_order_quantity'],
          message: `Use a whole number when selling by ${values.unit}.`,
        })
      }
    }

    if (values.status === 'active') {
      if (!Number.isFinite(avail) || avail <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['available_quantity'],
          message: 'Available quantity must be greater than 0 to publish an active listing.',
        })
      } else if (Number.isFinite(moq) && moq > avail) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['min_order_quantity'],
          message: 'Minimum order quantity cannot exceed available stock.',
        })
      }
    }
  })

export type ListingFormValues = z.infer<typeof listingFormSchema>

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export function validateListingPhotoFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed.'
  }
  if (file.size === 0) {
    return 'Selected image file is empty.'
  }
  if (file.size > MAX_LISTING_PHOTO_BYTES) {
    return 'Each listing photo must be 5 MiB or smaller.'
  }
  return null
}
