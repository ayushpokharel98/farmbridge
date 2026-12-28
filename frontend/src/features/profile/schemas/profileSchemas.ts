import { z } from 'zod'

export const profileSchema = z.object({
  first_name: z.string().trim().min(1, 'First name is required.').max(150),
  last_name: z.string().trim().min(1, 'Last name is required.').max(150),
  display_name: z.string().trim().max(150),
  bio: z.string().trim().max(1000, 'Bio must be 1,000 characters or fewer.'),
  phone_number: z.string().trim().max(32),
  date_of_birth: z.string().trim(),
  gender: z.enum(['', 'male', 'female', 'non_binary', 'prefer_not_to_say']),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use a 2-letter ISO country code (e.g. NP).'),
  preferred_language: z.enum(['en', 'ne']),
  timezone: z.string().trim().min(1, 'Timezone is required.'),
  province: z.enum([
    '',
    'koshi',
    'madhesh',
    'bagmati',
    'gandaki',
    'lumbini',
    'karnali',
    'sudurpashchim',
  ]),
  district: z.string().trim().max(100),
  municipality: z.string().trim().max(150),
})

export type ProfileFormValues = z.infer<typeof profileSchema>

export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024 // 5 MiB

export function validateAvatarFile(file: File): string | null {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    return 'Please select a JPEG, PNG, or WebP image.'
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return 'Profile picture must be 5 MiB or smaller.'
  }
  if (file.size === 0) {
    return 'Selected file is empty.'
  }
  return null
}
