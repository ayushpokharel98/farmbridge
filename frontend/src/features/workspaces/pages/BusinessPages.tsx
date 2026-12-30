import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Building2, Loader2, Shield, Users } from 'lucide-react'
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
  BUSINESS_TYPE_OPTIONS,
  businessFormSchema,
  serializeWard,
  type BusinessFormValues,
} from '../schemas/workspaceSchemas'
import {
  useBusinessManage,
  useCreateBusiness,
  useUpdateBusiness,
} from '../hooks/useWorkspaces'
import { VerificationBadge } from '../components/VerificationBadge'
import { WorkspaceMediaUploader } from '../components/WorkspaceMediaUploader'
import { TeamMembersSection } from '../components/TeamMembersSection'
import { VerificationDocumentsSection } from '../components/VerificationDocumentsSection'
import type { BusinessBuyerWorkspace } from '../types/workspace.types'

function BusinessDetailsForm({
  initial,
  canEdit,
  onSubmitValues,
  isSubmitting,
  serverError,
  successMessage,
}: {
  initial?: BusinessBuyerWorkspace
  canEdit: boolean
  onSubmitValues: (payload: Record<string, unknown>) => Promise<void>
  isSubmitting: boolean
  serverError: string | null
  successMessage: string | null
}) {
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<BusinessFormValues>({
    resolver: zodResolver(businessFormSchema),
    defaultValues: {
      name: initial?.name ?? '',
      business_type: initial?.business_type ?? 'restaurant',
      registration_number: initial?.registration_number ?? '',
      description: initial?.description ?? '',
      contact_phone: initial?.contact_phone ?? '',
      province: (initial?.province || 'gandaki') as BusinessFormValues['province'],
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
      onSubmit={handleSubmit((values) =>
        onSubmitValues({
          ...values,
          ward: serializeWard(values.ward),
        }),
      )}
      className="space-y-6"
      noValidate
    >
      {serverError && <Alert variant="error">{serverError}</Alert>}
      {successMessage && <Alert variant="success">{successMessage}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Business name"
          placeholder="e.g. Lakeside Kitchen Hotel"
          disabled={!canEdit}
          error={errors.name?.message}
          {...register('name')}
        />
        <Select
          label="Business type"
          options={BUSINESS_TYPE_OPTIONS}
          disabled={!canEdit}
          error={errors.business_type?.message}
          {...register('business_type')}
        />
        <Input
          label="PAN / Registration number (optional)"
          placeholder="Optional for now"
          disabled={!canEdit}
          error={errors.registration_number?.message}
          {...register('registration_number')}
        />
        <Input
          label="Contact phone (optional)"
          type="tel"
          placeholder="+977 98XXXXXXXX"
          disabled={!canEdit}
          error={errors.contact_phone?.message}
          {...register('contact_phone')}
        />
      </div>

      <Textarea
        label="Description (optional)"
        placeholder="Share what produce your business regularly sources…"
        disabled={!canEdit}
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="border-t border-divider pt-5 space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Delivery / business location (required)</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Province"
            options={NEPAL_PROVINCES}
            disabled={!canEdit}
            error={errors.province?.message}
            {...register('province')}
          />
          <div>
            <Input
              label="District"
              list="biz-district-options"
              disabled={!canEdit}
              error={errors.district?.message}
              {...register('district')}
            />
            {districts.length > 0 && (
              <datalist id="biz-district-options">
                {districts.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            )}
          </div>
          <Input
            label="Municipality / Rural municipality"
            disabled={!canEdit}
            error={errors.municipality?.message}
            {...register('municipality')}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Ward (1–35)"
              inputMode="numeric"
              disabled={!canEdit}
              error={errors.ward?.message}
              {...register('ward')}
            />
            <Input
              label="Landmark"
              placeholder="e.g. Lakeside Rd"
              disabled={!canEdit}
              error={errors.landmark?.message}
              {...register('landmark')}
            />
          </div>
        </div>

        <LocationPicker
          latitude={typeof latitude === 'number' ? latitude : null}
          longitude={typeof longitude === 'number' ? longitude : null}
          readOnly={!canEdit}
          error={errors.latitude?.message || errors.longitude?.message}
          onChange={({ latitude: lat, longitude: lng }) => {
            setValue('latitude', lat, { shouldValidate: true, shouldDirty: true })
            setValue('longitude', lng, { shouldValidate: true, shouldDirty: true })
          }}
        />
      </div>

      {canEdit && (
        <div className="flex justify-end border-t border-divider pt-5">
          <Button type="submit" size="lg" isLoading={isSubmitting}>
            {initial ? 'Save changes' : 'Create business workspace'}
          </Button>
        </div>
      )}
    </form>
  )
}

export function CreateBusinessPage() {
  const navigate = useNavigate()
  const createMutation = useCreateBusiness()
  const [serverError, setServerError] = useState<string | null>(null)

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
            Create Business Buyer Workspace
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Private workspace for your restaurant, hotel, shop, wholesaler, or cooperative.
          </p>
        </div>
        <Card className="p-6">
          <BusinessDetailsForm
            canEdit
            isSubmitting={createMutation.isPending}
            serverError={serverError}
            successMessage={null}
            onSubmitValues={async (payload) => {
              setServerError(null)
              try {
                const business = await createMutation.mutateAsync(payload)
                navigate(`/workspaces/businesses/${business.id}`, { replace: true })
              } catch (error) {
                setServerError(normalizeApiError(error).message)
              }
            }}
          />
        </Card>
      </div>
    </AppShell>
  )
}

export function BusinessManagePage() {
  const { id = '' } = useParams<{ id: string }>()
  const businessQuery = useBusinessManage(id)
  const updateMutation = useUpdateBusiness(id)
  const [tab, setTab] = useState<'overview' | 'team' | 'verification'>('overview')
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const tabs = [
    { id: 'overview' as const, label: 'Overview & Location', Icon: Building2 },
    { id: 'team' as const, label: 'Team & Invites', Icon: Users },
    { id: 'verification' as const, label: 'Verification', Icon: Shield },
  ]

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/workspaces"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to workspaces
        </Link>

        {businessQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : businessQuery.isError || !businessQuery.data ? (
          <Alert variant="error">{normalizeApiError(businessQuery.error).message}</Alert>
        ) : (
          <>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  {businessQuery.data.name}
                </h1>
                <VerificationBadge
                  status={businessQuery.data.verification_status}
                  kind="business"
                />
              </div>
              <p className="text-sm text-muted-foreground">
                {businessQuery.data.business_type_display} · {businessQuery.data.municipality},{' '}
                {businessQuery.data.district} · Your role:{' '}
                <strong className="text-foreground capitalize">{businessQuery.data.my_role}</strong>
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Business management sections"
              className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface-secondary p-1"
            >
              {tabs.map(({ id: tabId, label, Icon }) => (
                <button
                  key={tabId}
                  role="tab"
                  type="button"
                  aria-selected={tab === tabId}
                  onClick={() => setTab(tabId)}
                  className={`inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                    tab === tabId
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            <Card className="p-6">
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="border-b border-divider pb-6">
                    <WorkspaceMediaUploader
                      kind="business"
                      workspaceId={businessQuery.data.id}
                      mediaType="logo"
                      imageUrl={businessQuery.data.logo_url}
                      label="Business logo"
                      canEdit={businessQuery.data.my_role !== 'member'}
                    />
                  </div>
                  <BusinessDetailsForm
                    initial={businessQuery.data}
                    canEdit={businessQuery.data.my_role !== 'member'}
                    isSubmitting={updateMutation.isPending}
                    serverError={feedback?.variant === 'error' ? feedback.message : null}
                    successMessage={feedback?.variant === 'success' ? feedback.message : null}
                    onSubmitValues={async (payload) => {
                      setFeedback(null)
                      try {
                        await updateMutation.mutateAsync(payload)
                        setFeedback({ variant: 'success', message: 'Business workspace updated.' })
                      } catch (error) {
                        setFeedback({
                          variant: 'error',
                          message: normalizeApiError(error).message,
                        })
                      }
                    }}
                  />
                </div>
              )}

              {tab === 'team' && (
                <TeamMembersSection
                  kind="business"
                  workspaceId={businessQuery.data.id}
                  myRole={businessQuery.data.my_role}
                />
              )}

              {tab === 'verification' && (
                <VerificationDocumentsSection
                  kind="business"
                  workspaceId={businessQuery.data.id}
                  myRole={businessQuery.data.my_role}
                  verificationStatus={businessQuery.data.verification_status}
                  rejectionReason={businessQuery.data.verification_rejection_reason}
                />
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  )
}
