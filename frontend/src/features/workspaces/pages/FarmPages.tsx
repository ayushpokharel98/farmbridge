import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowLeft,
  ExternalLink,
  Loader2,
  Shield,
  ShoppingBasket,
  Sprout,
  Users,
} from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { LocationPicker } from '../../../components/shared/map/LocationPicker'
import { Card } from '../../../components/ui/Primitives'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Textarea } from '../../../components/ui/Textarea'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { ApiError, normalizeApiError } from '../../../lib/http/errors'
import {
  NEPAL_DISTRICTS_BY_PROVINCE,
  NEPAL_PROVINCES,
} from '../../profile/constants/nepalLocations'
import {
  farmFormSchema,
  serializeWard,
  type FarmFormValues,
} from '../schemas/workspaceSchemas'
import { useCreateFarm, useFarmManage, useUpdateFarm } from '../hooks/useWorkspaces'
import { VerificationBadge } from '../components/VerificationBadge'
import { WorkspaceMediaUploader } from '../components/WorkspaceMediaUploader'
import { TeamMembersSection } from '../components/TeamMembersSection'
import { VerificationDocumentsSection } from '../components/VerificationDocumentsSection'
import { FarmListingsSection } from '../../catalog/components/FarmListingsSection'
import type { FarmWorkspace } from '../types/workspace.types'

function FarmDetailsForm({
  initial,
  canEdit,
  onSubmitValues,
  isSubmitting,
  serverError,
  successMessage,
}: {
  initial?: FarmWorkspace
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
  } = useForm<FarmFormValues>({
    resolver: zodResolver(farmFormSchema),
    defaultValues: {
      name: initial?.name ?? '',
      description: initial?.description ?? '',
      contact_phone: initial?.contact_phone ?? '',
      farm_size_label: initial?.farm_size_label ?? '',
      primary_focus: initial?.primary_focus ?? '',
      show_exact_location: initial?.show_exact_location ?? true,
      province: (initial?.province || 'gandaki') as FarmFormValues['province'],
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
  const showExact = useWatch({ control, name: 'show_exact_location' })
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
          label="Farm name"
          placeholder="e.g. Hemja Fresh Organics"
          disabled={!canEdit}
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Contact phone (optional)"
          type="tel"
          placeholder="+977 98XXXXXXXX"
          disabled={!canEdit}
          error={errors.contact_phone?.message}
          {...register('contact_phone')}
        />
        <Input
          label="Primary focus (optional)"
          placeholder="e.g. Tomatoes, Leafy greens, Strawberries"
          disabled={!canEdit}
          error={errors.primary_focus?.message}
          {...register('primary_focus')}
        />
        <Input
          label="Farm size (optional)"
          placeholder="e.g. 5 ropani"
          disabled={!canEdit}
          error={errors.farm_size_label?.message}
          {...register('farm_size_label')}
        />
      </div>

      <Textarea
        label="About your farm"
        placeholder="Share your growing practices, harvest cadence, or pickup notes…"
        disabled={!canEdit}
        error={errors.description?.message}
        {...register('description')}
      />

      <div className="border-t border-divider pt-5 space-y-4">
        <h3 className="text-sm font-semibold text-foreground">Farm location (required)</h3>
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
              list="farm-district-options"
              disabled={!canEdit}
              error={errors.district?.message}
              {...register('district')}
            />
            {districts.length > 0 && (
              <datalist id="farm-district-options">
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
              placeholder="e.g. Near Hemja Chowk"
              disabled={!canEdit}
              error={errors.landmark?.message}
              {...register('landmark')}
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground">
          <input
            type="checkbox"
            disabled={!canEdit}
            className="mt-0.5 h-4 w-4 rounded border-input-border accent-primary"
            {...register('show_exact_location')}
          />
          <span>
            Show exact farm pin on the public directory (when unchecked, public visitors only see
            an approximate ~1 km area).
          </span>
        </label>

        <LocationPicker
          latitude={typeof latitude === 'number' ? latitude : null}
          longitude={typeof longitude === 'number' ? longitude : null}
          approximate={!showExact}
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
            {initial ? 'Save changes' : 'Create farm workspace'}
          </Button>
        </div>
      )}
    </form>
  )
}

export function CreateFarmPage() {
  const navigate = useNavigate()
  const createMutation = useCreateFarm()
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
            Create Farm Workspace
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Set up your farm profile with your Nepal address and map pin so local buyers can
            discover you.
          </p>
        </div>
        <Card className="p-6">
          <FarmDetailsForm
            canEdit
            isSubmitting={createMutation.isPending}
            serverError={serverError}
            successMessage={null}
            onSubmitValues={async (payload) => {
              setServerError(null)
              try {
                const farm = await createMutation.mutateAsync(payload)
                navigate(`/workspaces/farms/${farm.id}`, { replace: true })
              } catch (error) {
                setServerError(
                  error instanceof ApiError
                    ? error.message
                    : normalizeApiError(error).message,
                )
              }
            }}
          />
        </Card>
      </div>
    </AppShell>
  )
}

export function FarmManagePage() {
  const { id = '' } = useParams<{ id: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const farmQuery = useFarmManage(id)
  const updateMutation = useUpdateFarm(id)
  const rawTab = searchParams.get('tab')
  const tab: 'overview' | 'listings' | 'team' | 'verification' =
    rawTab === 'listings' || rawTab === 'team' || rawTab === 'verification' ? rawTab : 'overview'
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const tabs = [
    { id: 'overview' as const, label: 'Overview & Location', Icon: Sprout },
    { id: 'listings' as const, label: 'Produce Listings', Icon: ShoppingBasket },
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

        {farmQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : farmQuery.isError || !farmQuery.data ? (
          <Alert variant="error">{normalizeApiError(farmQuery.error).message}</Alert>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    {farmQuery.data.name}
                  </h1>
                  <VerificationBadge status={farmQuery.data.verification_status} kind="farm" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {farmQuery.data.municipality}, {farmQuery.data.district} · Your role:{' '}
                  <strong className="text-foreground capitalize">{farmQuery.data.my_role}</strong>
                </p>
              </div>

              <Link to={`/farms/${farmQuery.data.slug}`}>
                <Button variant="outline" size="sm">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  View public storefront
                </Button>
              </Link>
            </div>

            <div
              role="tablist"
              aria-label="Farm management sections"
              className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface-secondary p-1"
            >
              {tabs.map(({ id: tabId, label, Icon }) => (
                <button
                  key={tabId}
                  role="tab"
                  type="button"
                  aria-selected={tab === tabId}
                  onClick={() => setSearchParams(tabId === 'overview' ? {} : { tab: tabId })}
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
                  <div className="grid grid-cols-1 gap-6 border-b border-divider pb-6 md:grid-cols-2">
                    <WorkspaceMediaUploader
                      kind="farm"
                      workspaceId={farmQuery.data.id}
                      mediaType="logo"
                      imageUrl={farmQuery.data.logo_url}
                      label="Farm logo"
                      canEdit={farmQuery.data.my_role !== 'member'}
                    />
                    <WorkspaceMediaUploader
                      kind="farm"
                      workspaceId={farmQuery.data.id}
                      mediaType="cover"
                      imageUrl={farmQuery.data.cover_url}
                      label="Cover photo"
                      canEdit={farmQuery.data.my_role !== 'member'}
                    />
                  </div>
                  <FarmDetailsForm
                    initial={farmQuery.data}
                    canEdit={farmQuery.data.my_role !== 'member'}
                    isSubmitting={updateMutation.isPending}
                    serverError={feedback?.variant === 'error' ? feedback.message : null}
                    successMessage={feedback?.variant === 'success' ? feedback.message : null}
                    onSubmitValues={async (payload) => {
                      setFeedback(null)
                      try {
                        await updateMutation.mutateAsync(payload)
                        setFeedback({ variant: 'success', message: 'Farm workspace updated.' })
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

              {tab === 'listings' && (
                <FarmListingsSection
                  farmId={farmQuery.data.id}
                  myRole={farmQuery.data.my_role}
                />
              )}

              {tab === 'team' && (
                <TeamMembersSection
                  kind="farm"
                  workspaceId={farmQuery.data.id}
                  myRole={farmQuery.data.my_role}
                />
              )}

              {tab === 'verification' && (
                <VerificationDocumentsSection
                  kind="farm"
                  workspaceId={farmQuery.data.id}
                  myRole={farmQuery.data.my_role}
                  verificationStatus={farmQuery.data.verification_status}
                  rejectionReason={farmQuery.data.verification_rejection_reason}
                />
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  )
}
