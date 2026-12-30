import { useState } from 'react'
import { Link } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { LocationPicker } from '../../../components/shared/map/LocationPicker'
import { Card } from '../../../components/ui/Primitives'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Textarea } from '../../../components/ui/Textarea'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  NEPAL_DISTRICTS_BY_PROVINCE,
  NEPAL_PROVINCES,
} from '../../profile/constants/nepalLocations'
import {
  individualBuyerSchema,
  serializeWard,
  type IndividualBuyerFormValues,
} from '../schemas/workspaceSchemas'
import { useIndividualBuyer, useUpsertIndividualBuyer } from '../hooks/useWorkspaces'
import type { IndividualBuyerProfile } from '../types/workspace.types'

function IndividualBuyerForm({ initial }: { initial: IndividualBuyerProfile | null }) {
  const upsertMutation = useUpsertIndividualBuyer()
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<IndividualBuyerFormValues>({
    resolver: zodResolver(individualBuyerSchema),
    defaultValues: {
      contact_phone: initial?.contact_phone ?? '',
      delivery_notes: initial?.delivery_notes ?? '',
      province: (initial?.province || 'gandaki') as IndividualBuyerFormValues['province'],
      district: initial?.district ?? 'Kaski',
      municipality: initial?.municipality ?? 'Pokhara Metropolitan City',
      ward: initial?.ward ? String(initial.ward) : '',
      landmark: initial?.landmark ?? '',
      latitude: initial?.latitude ?? (undefined as unknown as number),
      longitude: initial?.longitude ?? (undefined as unknown as number),
    },
  })

  const province = useWatch({ control, name: 'province' })
  const latitude = useWatch({ control, name: 'latitude' })
  const longitude = useWatch({ control, name: 'longitude' })
  const districts = NEPAL_DISTRICTS_BY_PROVINCE[province] ?? []

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        setFeedback(null)
        try {
          await upsertMutation.mutateAsync({
            ...values,
            ward: serializeWard(values.ward),
          })
          setFeedback({ variant: 'success', message: 'Individual buyer profile saved.' })
        } catch (error) {
          setFeedback({ variant: 'error', message: normalizeApiError(error).message })
        }
      })}
      className="space-y-5"
      noValidate
    >
      {feedback && <Alert variant={feedback.variant}>{feedback.message}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Province"
          options={NEPAL_PROVINCES}
          error={errors.province?.message}
          {...register('province')}
        />
        <div>
          <Input
            label="District"
            list="ind-district-options"
            error={errors.district?.message}
            {...register('district')}
          />
          {districts.length > 0 && (
            <datalist id="ind-district-options">
              {districts.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          )}
        </div>
        <Input
          label="Municipality / Rural municipality"
          error={errors.municipality?.message}
          {...register('municipality')}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Ward (1–35)"
            inputMode="numeric"
            error={errors.ward?.message}
            {...register('ward')}
          />
          <Input
            label="Landmark"
            placeholder="e.g. Near Matepani"
            error={errors.landmark?.message}
            {...register('landmark')}
          />
        </div>
        <Input
          label="Contact phone (optional)"
          type="tel"
          placeholder="+977 98XXXXXXXX"
          error={errors.contact_phone?.message}
          {...register('contact_phone')}
        />
      </div>

      <Textarea
        label="Delivery notes (optional)"
        placeholder="Gate instructions or preferred pickup/delivery timing…"
        error={errors.delivery_notes?.message}
        {...register('delivery_notes')}
      />

      <LocationPicker
        latitude={typeof latitude === 'number' ? latitude : null}
        longitude={typeof longitude === 'number' ? longitude : null}
        error={errors.latitude?.message || errors.longitude?.message}
        onChange={({ latitude: lat, longitude: lng }) => {
          setValue('latitude', lat, { shouldValidate: true, shouldDirty: true })
          setValue('longitude', lng, { shouldValidate: true, shouldDirty: true })
        }}
      />

      <div className="flex justify-end border-t border-divider pt-5">
        <Button type="submit" size="lg" isLoading={upsertMutation.isPending}>
          Save buyer profile
        </Button>
      </div>
    </form>
  )
}

export function IndividualBuyerPage() {
  const query = useIndividualBuyer()

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          to="/workspaces"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to workspaces
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Individual Buyer Profile
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Required before placing personal orders. Your address and pin stay strictly private.
          </p>
        </div>

        <Card className="p-6">
          {query.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
            </div>
          ) : query.isError ? (
            <Alert variant="error">{normalizeApiError(query.error).message}</Alert>
          ) : (
            <IndividualBuyerForm initial={query.data ?? null} />
          )}
        </Card>
      </div>
    </AppShell>
  )
}
