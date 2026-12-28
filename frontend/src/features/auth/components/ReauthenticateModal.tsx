import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Modal } from '../../../components/ui/Primitives'
import { PasswordInput } from '../../../components/ui/PasswordInput'
import { Button } from '../../../components/ui/Button'
import { Alert } from '../../../components/ui/Alert'
import { normalizeApiError } from '../../../lib/http/errors'
import {
  reauthenticateSchema,
  type ReauthenticateFormValues,
} from '../schemas/authSchemas'
import { useReauthenticate } from '../hooks/useAuth'

export interface ReauthenticateModalProps {
  open: boolean
  onClose: () => void
  onVerified: () => void
}

function ReauthenticateForm({
  onClose,
  onVerified,
}: Omit<ReauthenticateModalProps, 'open'>) {
  const [formError, setFormError] = useState<string | null>(null)
  const mutation = useReauthenticate()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReauthenticateFormValues>({
    resolver: zodResolver(reauthenticateSchema),
    defaultValues: { password: '' },
  })

  const onSubmit = async (values: ReauthenticateFormValues) => {
    setFormError(null)
    try {
      await mutation.mutateAsync(values.password)
      onVerified()
    } catch (error) {
      setFormError(normalizeApiError(error).message)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {formError && <Alert variant="error">{formError}</Alert>}

      <PasswordInput
        label="Current password"
        autoComplete="current-password"
        autoFocus
        error={errors.password?.message}
        {...register('password')}
      />

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="outline" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button type="submit" isLoading={mutation.isPending}>
          Verify &amp; continue
        </Button>
      </div>
    </form>
  )
}

export function ReauthenticateModal({
  open,
  onClose,
  onVerified,
}: ReauthenticateModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirm your password"
      description="For your security, please verify your password before changing account email settings."
    >
      {open && <ReauthenticateForm onClose={onClose} onVerified={onVerified} />}
    </Modal>
  )
}
