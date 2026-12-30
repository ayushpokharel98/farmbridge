import { z } from 'zod'
import type { SelectOption } from '../../../components/ui/Select'

export const BUSINESS_TYPE_OPTIONS: SelectOption[] = [
  { value: 'wholesaler', label: 'Wholesaler' },
  { value: 'retailer', label: 'Retailer' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'hotel', label: 'Hotel' },
  { value: 'cooperative', label: 'Cooperative' },
  { value: 'food_processor', label: 'Food Processor' },
  { value: 'other', label: 'Other' },
]

export const VERIFICATION_DOC_TYPE_OPTIONS: SelectOption[] = [
  { value: 'citizenship_front', label: 'Citizenship (Front)' },
  { value: 'citizenship_back', label: 'Citizenship (Back)' },
  { value: 'business_registration', label: 'Business Registration' },
  { value: 'pan_certificate', label: 'PAN / VAT Certificate' },
  { value: 'farm_photo', label: 'Farm Photo' },
  { value: 'other', label: 'Other Supporting Image' },
]

export const INVITE_ROLE_OPTIONS: SelectOption[] = [
  { value: 'member', label: 'Member' },
  { value: 'manager', label: 'Manager' },
]

const provinceEnum = z.enum([
  'koshi',
  'madhesh',
  'bagmati',
  'gandaki',
  'lumbini',
  'karnali',
  'sudurpashchim',
])

const baseLocationShape = {
  province: provinceEnum,
  district: z.string().trim().min(1, 'District is required.').max(100),
  municipality: z.string().trim().min(1, 'Municipality is required.').max(150),
  ward: z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 35), {
      message: 'Ward must be between 1 and 35.',
    }),
  landmark: z.string().trim().max(255),
  latitude: z.number({ message: 'Please drop a pin on the map.' }).min(-90).max(90),
  longitude: z.number({ message: 'Please drop a pin on the map.' }).min(-180).max(180),
}

export const farmFormSchema = z.object({
  name: z.string().trim().min(2, 'Farm name must be at least 2 characters.').max(150),
  description: z.string().trim().max(2000),
  contact_phone: z.string().trim().max(32),
  farm_size_label: z.string().trim().max(100),
  primary_focus: z.string().trim().max(255),
  show_exact_location: z.boolean(),
  ...baseLocationShape,
})

export type FarmFormValues = z.infer<typeof farmFormSchema>

export const businessFormSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters.').max(150),
  business_type: z.enum([
    'wholesaler',
    'retailer',
    'restaurant',
    'hotel',
    'cooperative',
    'food_processor',
    'other',
  ]),
  registration_number: z.string().trim().max(64),
  description: z.string().trim().max(2000),
  contact_phone: z.string().trim().max(32),
  ...baseLocationShape,
})

export type BusinessFormValues = z.infer<typeof businessFormSchema>

export const individualBuyerSchema = z.object({
  contact_phone: z.string().trim().max(32),
  delivery_notes: z.string().trim().max(500),
  ...baseLocationShape,
})

export type IndividualBuyerFormValues = z.infer<typeof individualBuyerSchema>

export const inviteMemberSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.'),
  role: z.enum(['member', 'manager']),
})

export type InviteMemberFormValues = z.infer<typeof inviteMemberSchema>

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024
export const MAX_VERIFICATION_DOC_BYTES = 10 * 1024 * 1024

export function validateImageUpload(file: File, maxBytes: number): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are allowed (PDFs are not supported).'
  }
  if (file.size === 0) {
    return 'Selected file is empty.'
  }
  if (file.size > maxBytes) {
    return `Image must be ${Math.round(maxBytes / (1024 * 1024))} MiB or smaller.`
  }
  return null
}

export function serializeWard(ward: string): number | null {
  return ward.trim() === '' ? null : Number(ward.trim())
}
