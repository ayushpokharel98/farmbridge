import { z } from 'zod'

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email address is required.')
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.')

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password is too long.')

export const signupSchema = z
  .object({
    first_name: z
      .string()
      .trim()
      .min(1, 'First name is required.')
      .max(150, 'First name is too long.'),
    last_name: z
      .string()
      .trim()
      .min(1, 'Last name is required.')
      .max(150, 'Last name is too long.'),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    acceptTerms: z.boolean().refine((value) => value === true, {
      message: 'Please accept the terms to create an account.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export type SignupFormValues = z.infer<typeof signupSchema>

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean(),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const emailOnlySchema = z.object({
  email: emailSchema,
})

export type EmailOnlyFormValues = z.infer<typeof emailOnlySchema>

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>

export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Current password is required.'),
    new_password: passwordSchema,
    confirm_password: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'New passwords do not match.',
    path: ['confirm_password'],
  })
  .refine((data) => data.new_password !== data.current_password, {
    message: 'New password must be different from your current password.',
    path: ['new_password'],
  })

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>

export const reauthenticateSchema = z.object({
  password: z.string().min(1, 'Password is required.'),
})

export type ReauthenticateFormValues = z.infer<typeof reauthenticateSchema>

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  checks: {
    length: boolean
    mixedCase: boolean
    number: boolean
    symbol: boolean
  }
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const checks = {
    length: password.length >= 8,
    mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  }

  let score = 0
  if (checks.length) score += 1
  if (checks.mixedCase) score += 1
  if (checks.number) score += 1
  if (checks.symbol) score += 1
  if (password.length >= 12 && score >= 3) score = 4

  const labels = ['Too weak', 'Weak', 'Fair', 'Strong', 'Very strong']
  return {
    score: score as 0 | 1 | 2 | 3 | 4,
    label: password ? labels[score] : '',
    checks,
  }
}
