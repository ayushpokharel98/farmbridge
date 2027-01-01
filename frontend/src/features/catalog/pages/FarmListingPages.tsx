import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { AppShell } from '../../../components/shared/AppShell'
import { Card } from '../../../components/ui/Primitives'
import { Input } from '../../../components/ui/Input'
import { Select } from '../../../components/ui/Select'
import { Textarea } from '../../../components/ui/Textarea'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import { useFarmManage } from '../../workspaces/hooks/useWorkspaces'
import {
  LISTING_STATUS_OPTIONS,
  PRODUCE_UNITS,
  QUALITY_GRADES,
  todayLocalIsoDate,
} from '../constants/catalogConstants'
import { listingFormSchema, type ListingFormValues } from '../schemas/catalogSchemas'
import {
  useCategories,
  useCreateFarmListing,
  useFarmListing,
  useUpdateFarmListing,
} from '../hooks/useCatalog'
import { ListingPhotoManager } from '../components/ListingPhotoManager'
import type { Category, ManageListing } from '../types/catalog.types'

function ListingForm({
  categories,
  initial,
  canEdit,
  isSubmitting,
  serverError,
  successMessage,
  onSubmitPayload,
}: {
  categories: Category[]
  initial?: ManageListing
  canEdit: boolean
  isSubmitting: boolean
  serverError: string | null
  successMessage: string | null
  onSubmitPayload: (payload: Record<string, unknown>) => Promise<void>
}) {
  const initialCategorySlug = initial?.crop.category_slug ?? categories[0]?.slug ?? ''
  const [selectedCategorySlug, setSelectedCategorySlug] = useState(initialCategorySlug)

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<ListingFormValues>({
    resolver: zodResolver(listingFormSchema),
    defaultValues: {
      crop_id: initial?.crop.id ?? '',
      is_other_crop: initial?.crop.is_other ?? false,
      variety_title: initial?.variety_title ?? '',
      description: initial?.description ?? '',
      unit: initial?.unit ?? 'kg',
      price_per_unit: initial?.price_per_unit ?? '',
      is_negotiable: initial?.is_negotiable ?? true,
      available_quantity: initial?.available_quantity ?? '',
      min_order_quantity: initial?.min_order_quantity ?? '1',
      harvest_date: initial?.harvest_date ?? todayLocalIsoDate(),
      quality_grade: initial?.quality_grade ?? '',
      is_organic: initial?.is_organic ?? false,
      packaging_note: initial?.packaging_note ?? '',
      status: initial?.status ?? 'active',
    },
  })

  const selectedCropId = useWatch({ control, name: 'crop_id' })
  const isOtherCrop = useWatch({ control, name: 'is_other_crop' })
  const selectedCategory = categories.find((c) => c.slug === selectedCategorySlug)
  const cropsInCategory = selectedCategory?.crops ?? []

  function handleCategoryChange(nextSlug: string) {
    setSelectedCategorySlug(nextSlug)
    setValue('crop_id', '', { shouldValidate: false })
    setValue('is_other_crop', false, { shouldValidate: false })
  }

  function handleCropChange(nextCropId: string) {
    const matched = cropsInCategory.find((c) => c.id === nextCropId)
    setValue('crop_id', nextCropId, { shouldValidate: true, shouldDirty: true })
    setValue('is_other_crop', Boolean(matched?.is_other), { shouldValidate: false })
    if (matched) {
      setValue('unit', matched.default_unit, { shouldValidate: true, shouldDirty: true })
    }
  }

  return (
    <form
      onSubmit={handleSubmit((values) =>
        onSubmitPayload({
          crop_id: values.crop_id,
          variety_title: values.variety_title.trim(),
          description: values.description.trim(),
          unit: values.unit,
          price_per_unit: values.price_per_unit,
          is_negotiable: values.is_negotiable,
          available_quantity: values.available_quantity,
          min_order_quantity: values.min_order_quantity,
          harvest_date: values.harvest_date,
          quality_grade: values.quality_grade,
          is_organic: values.is_organic,
          packaging_note: values.packaging_note.trim(),
          status: values.status,
        }),
      )}
      className="space-y-6"
      noValidate
    >
      {serverError && <Alert variant="error">{serverError}</Alert>}
      {successMessage && <Alert variant="success">{successMessage}</Alert>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Category"
          disabled={!canEdit}
          value={selectedCategorySlug}
          onChange={(e) => handleCategoryChange(e.target.value)}
          placeholder="Select category"
          options={categories.map((cat) => ({ value: cat.slug, label: cat.display_name }))}
        />

        <Select
          label="Crop / Produce item"
          disabled={!canEdit || cropsInCategory.length === 0}
          value={selectedCropId}
          onChange={(e) => handleCropChange(e.target.value)}
          placeholder="Select crop"
          error={errors.crop_id?.message}
          options={cropsInCategory.map((c) => ({ value: c.id, label: c.display_name }))}
        />
      </div>

      <Input
        label={isOtherCrop ? 'Custom produce title (required)' : 'Variety / custom title (optional)'}
        placeholder="e.g. Srijana Organic Tomato"
        disabled={!canEdit}
        error={errors.variety_title?.message}
        {...register('variety_title')}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input
          label="Price per unit (NPR)"
          inputMode="decimal"
          placeholder="85"
          disabled={!canEdit}
          error={errors.price_per_unit?.message}
          {...register('price_per_unit')}
        />
        <Select
          label="Selling unit"
          disabled={!canEdit}
          options={PRODUCE_UNITS}
          error={errors.unit?.message}
          {...register('unit')}
        />
        <Input
          label="Harvest date (today or past)"
          type="date"
          max={todayLocalIsoDate()}
          disabled={!canEdit}
          error={errors.harvest_date?.message}
          {...register('harvest_date')}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input
          label="Available quantity"
          inputMode="decimal"
          placeholder="120"
          disabled={!canEdit}
          error={errors.available_quantity?.message}
          {...register('available_quantity')}
        />
        <Input
          label="Minimum order qty (MOQ)"
          inputMode="decimal"
          placeholder="5"
          disabled={!canEdit}
          error={errors.min_order_quantity?.message}
          {...register('min_order_quantity')}
        />
        <Select
          label="Quality grade (optional)"
          disabled={!canEdit}
          options={QUALITY_GRADES}
          error={errors.quality_grade?.message}
          {...register('quality_grade')}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Packaging / handling note (optional)"
          placeholder="e.g. Packed in 20 kg plastic crates"
          disabled={!canEdit}
          error={errors.packaging_note?.message}
          {...register('packaging_note')}
        />
        <Select
          label="Listing status"
          disabled={!canEdit}
          options={
            initial
              ? LISTING_STATUS_OPTIONS
              : LISTING_STATUS_OPTIONS.filter((opt) => opt.value === 'active' || opt.value === 'draft')
          }
          error={errors.status?.message}
          {...register('status')}
        />
      </div>

      <div className="flex flex-wrap gap-6">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            disabled={!canEdit}
            className="h-4 w-4 rounded border-input-border accent-primary"
            {...register('is_negotiable')}
          />
          Price is negotiable
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            disabled={!canEdit}
            className="h-4 w-4 rounded border-input-border accent-primary"
            {...register('is_organic')}
          />
          Organically grown
        </label>
      </div>

      <Textarea
        label="Description (optional)"
        placeholder="Share harvest notes, freshness, sorting details, or preferred pickup times…"
        disabled={!canEdit}
        error={errors.description?.message}
        {...register('description')}
      />

      {canEdit && (
        <div className="flex justify-end border-t border-divider pt-5">
          <Button type="submit" size="lg" isLoading={isSubmitting}>
            {initial ? 'Save listing changes' : 'Save listing'}
          </Button>
        </div>
      )}
    </form>
  )
}

export function CreateFarmListingPage() {
  const { id: farmId = '' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const farmQuery = useFarmManage(farmId)
  const categoriesQuery = useCategories()
  const createMutation = useCreateFarmListing(farmId)
  const [serverError, setServerError] = useState<string | null>(null)

  const canEdit = farmQuery.data?.my_role === 'owner' || farmQuery.data?.my_role === 'manager'

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          to={`/workspaces/farms/${farmId}?tab=listings`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to farm listings
        </Link>

        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Add Ready-Stock Produce Listing
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Location is inherited automatically from your farm workspace. Photos can be added
            right after saving.
          </p>
        </div>

        {farmQuery.isLoading || categoriesQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : farmQuery.isError || !farmQuery.data ? (
          <Alert variant="error">{normalizeApiError(farmQuery.error).message}</Alert>
        ) : !canEdit ? (
          <Alert variant="error">Only farm owners and managers can create listings.</Alert>
        ) : (
          <Card className="p-6">
            <ListingForm
              key={categoriesQuery.data?.[0]?.slug ?? 'empty'}
              categories={categoriesQuery.data ?? []}
              canEdit
              isSubmitting={createMutation.isPending}
              serverError={serverError}
              successMessage={null}
              onSubmitPayload={async (payload) => {
                setServerError(null)
                try {
                  const created = await createMutation.mutateAsync(payload)
                  navigate(`/workspaces/farms/${farmId}/listings/${created.id}`, {
                    replace: true,
                  })
                } catch (error) {
                  setServerError(normalizeApiError(error).message)
                }
              }}
            />
          </Card>
        )}
      </div>
    </AppShell>
  )
}

export function EditFarmListingPage() {
  const { id: farmId = '', listingId = '' } = useParams<{ id: string; listingId: string }>()
  const farmQuery = useFarmManage(farmId)
  const categoriesQuery = useCategories()
  const listingQuery = useFarmListing(farmId, listingId)
  const updateMutation = useUpdateFarmListing(farmId, listingId)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null,
  )

  const canEdit = farmQuery.data?.my_role === 'owner' || farmQuery.data?.my_role === 'manager'

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          to={`/workspaces/farms/${farmId}?tab=listings`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to farm listings
        </Link>

        {farmQuery.isLoading || categoriesQuery.isLoading || listingQuery.isLoading ? (
          <Card className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" />
          </Card>
        ) : listingQuery.isError || !listingQuery.data ? (
          <Alert variant="error">{normalizeApiError(listingQuery.error).message}</Alert>
        ) : (
          <>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {listingQuery.data.variety_title || listingQuery.data.crop.name_en}
              </h1>
              <p className="text-sm text-muted-foreground">
                {listingQuery.data.crop.display_name} · {listingQuery.data.farm_name}
              </p>
            </div>

            <Card className="p-6">
              <ListingPhotoManager
                farmId={farmId}
                listingId={listingId}
                photos={listingQuery.data.photos}
                canEdit={canEdit}
              />
            </Card>

            <Card className="p-6">
              <ListingForm
                key={listingQuery.data.id}
                categories={categoriesQuery.data ?? []}
                initial={listingQuery.data}
                canEdit={canEdit}
                isSubmitting={updateMutation.isPending}
                serverError={feedback?.variant === 'error' ? feedback.message : null}
                successMessage={feedback?.variant === 'success' ? feedback.message : null}
                onSubmitPayload={async (payload) => {
                  setFeedback(null)
                  try {
                    await updateMutation.mutateAsync({ id: listingId, payload })
                    setFeedback({ variant: 'success', message: 'Listing updated.' })
                  } catch (error) {
                    setFeedback({
                      variant: 'error',
                      message: normalizeApiError(error).message,
                    })
                  }
                }}
              />
            </Card>
          </>
        )}
      </div>
    </AppShell>
  )
}
