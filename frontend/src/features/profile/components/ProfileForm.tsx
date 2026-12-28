import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Textarea } from '../../../components/ui/Textarea'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError, normalizeApiError } from '../../../lib/http/errors'
import {
  GENDER_OPTIONS,
  LANGUAGE_OPTIONS,
  NEPAL_DISTRICTS_BY_PROVINCE,
  NEPAL_PROVINCES,
  TIMEZONE_OPTIONS,
} from '../constants/nepalLocations'
import { profileSchema, type ProfileFormValues } from '../schemas/profileSchemas'
import { useUpdateProfile } from '../hooks/useProfile'
import type { AccountProfile } from '../types/profile.types'

export interface ProfileFormProps {
  account: AccountProfile
}

export function ProfileForm({ account }: ProfileFormProps) {
  const updateMutation = useUpdateProfile()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: account.first_name,
      last_name: account.last_name,
      display_name: account.profile.display_name,
      bio: account.profile.bio,
      phone_number: account.profile.phone_number,
      date_of_birth: account.profile.date_of_birth ?? '',
      gender: account.profile.gender,
      country: account.profile.country || 'NP',
      preferred_language: account.profile.preferred_language || 'en',
      timezone: account.profile.timezone || 'Asia/Kathmandu',
      province: account.profile.province,
      district: account.profile.district,
      municipality: account.profile.municipality,
    },
  })

  useEffect(() => {
    reset({
      first_name: account.first_name,
      last_name: account.last_name,
      display_name: account.profile.display_name,
      bio: account.profile.bio,
      phone_number: account.profile.phone_number,
      date_of_birth: account.profile.date_of_birth ?? '',
      gender: account.profile.gender,
      country: account.profile.country || 'NP',
      preferred_language: account.profile.preferred_language || 'en',
      timezone: account.profile.timezone || 'Asia/Kathmandu',
      province: account.profile.province,
      district: account.profile.district,
      municipality: account.profile.municipality,
    })
  }, [account, reset])

  const selectedProvince = useWatch({ control, name: 'province' }) ?? ''
  const selectedCountry = useWatch({ control, name: 'country' }) ?? 'NP'
  const districtSuggestions =
    selectedCountry === 'NP' && selectedProvince
      ? (NEPAL_DISTRICTS_BY_PROVINCE[selectedProvince] ?? [])
      : []

  const onSubmit = async (values: ProfileFormValues) => {
    setFeedback(null)
    try {
      await updateMutation.mutateAsync({
        ...values,
        date_of_birth: values.date_of_birth || null,
        phone_number: values.phone_number || '',
      })
      setFeedback({ variant: 'success', message: 'Profile changes saved.' })
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        for (const [field, message] of Object.entries(error.fieldErrors)) {
          if (field in values) {
            setError(field as keyof ProfileFormValues, { message })
          }
        }
        setFeedback({ variant: 'error', message: error.message })
        return
      }
      setFeedback({ variant: 'error', message: normalizeApiError(error).message })
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Personal information</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="First name"
            error={errors.first_name?.message}
            {...register('first_name')}
          />
          <Input
            label="Last name"
            error={errors.last_name?.message}
            {...register('last_name')}
          />
          <Input
            label="Display name"
            placeholder="Shown on your profile"
            error={errors.display_name?.message}
            {...register('display_name')}
          />
          <Input
            label="Phone number"
            type="tel"
            placeholder="+977 98XXXXXXXX"
            hint="Nepal (+977) numbers are validated automatically."
            error={errors.phone_number?.message}
            {...register('phone_number')}
          />
          <Input
            label="Date of birth (optional)"
            type="date"
            error={errors.date_of_birth?.message}
            {...register('date_of_birth')}
          />
          <Select
            label="Gender (optional)"
            options={GENDER_OPTIONS}
            error={errors.gender?.message}
            {...register('gender')}
          />
        </div>
        <Textarea
          label="Bio / About"
          placeholder="Tell other participants a bit about yourself..."
          error={errors.bio?.message}
          {...register('bio')}
        />
      </div>

      <div className="border-t border-divider pt-6 space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Location &amp; preferences</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Country code"
            placeholder="NP"
            hint="2-letter ISO code (default: NP for Nepal)"
            error={errors.country?.message}
            {...register('country')}
          />
          <Select
            label="Preferred language"
            options={LANGUAGE_OPTIONS}
            error={errors.preferred_language?.message}
            {...register('preferred_language')}
          />
          <Select
            label="Timezone"
            options={TIMEZONE_OPTIONS}
            error={errors.timezone?.message}
            {...register('timezone')}
          />
          <Select
            label="Province"
            placeholder="Select province"
            options={NEPAL_PROVINCES}
            error={errors.province?.message}
            {...register('province')}
          />
          <div>
            <Input
              label="District"
              list="nepal-district-options"
              placeholder="e.g. Kaski"
              error={errors.district?.message}
              {...register('district')}
            />
            {districtSuggestions.length > 0 && (
              <datalist id="nepal-district-options">
                {districtSuggestions.map((district) => (
                  <option key={district} value={district} />
                ))}
              </datalist>
            )}
          </div>
          <Input
            label="Municipality / Rural municipality"
            placeholder="e.g. Pokhara Metropolitan City"
            error={errors.municipality?.message}
            {...register('municipality')}
          />
        </div>
      </div>

      <div className="flex justify-end border-t border-divider pt-5">
        <Button type="submit" isLoading={updateMutation.isPending} disabled={!isDirty}>
          Save changes
        </Button>
      </div>
    </form>
  )
}
