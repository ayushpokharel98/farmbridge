import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  acceptInvitationById,
  acceptInvitationByToken,
  createBusinessWorkspace,
  createFarmWorkspace,
  createWorkspaceInvitation,
  declineInvitationById,
  declineInvitationByToken,
  deleteVerificationDocument,
  deleteWorkspaceMedia,
  getBusinessManage,
  getFarmManage,
  getIndividualBuyer,
  getMyWorkspacesSummary,
  getPublicFarm,
  leaveWorkspace,
  listPublicFarms,
  listVerificationDocuments,
  listWorkspaceInvitations,
  listWorkspaceMembers,
  previewInvitation,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateBusinessWorkspace,
  updateFarmWorkspace,
  updateWorkspaceMemberRole,
  uploadVerificationDocument,
  uploadWorkspaceMedia,
  upsertIndividualBuyer,
  type PublicFarmsQueryParams,
} from '../api/workspaceApi'
import type {
  InvitableRole,
  VerificationDocumentTypeValue,
  WorkspaceKind,
} from '../types/workspace.types'

export const workspaceKeys = {
  summary: ['workspaces', 'me'] as const,
  publicFarms: (params: PublicFarmsQueryParams) => ['farms', 'public', params] as const,
  publicFarm: (slug: string) => ['farms', 'public', 'detail', slug] as const,
  farmManage: (id: string) => ['workspaces', 'farm', id] as const,
  businessManage: (id: string) => ['workspaces', 'business', id] as const,
  individualBuyer: ['workspaces', 'individual-buyer'] as const,
  members: (kind: WorkspaceKind, id: string) => ['workspaces', kind, id, 'members'] as const,
  invitations: (kind: WorkspaceKind, id: string) =>
    ['workspaces', kind, id, 'invitations'] as const,
  verificationDocs: (kind: WorkspaceKind, id: string) =>
    ['workspaces', kind, id, 'verification-docs'] as const,
  invitePreview: (token: string) => ['workspaces', 'invite-preview', token] as const,
}

export function usePublicFarms(params: PublicFarmsQueryParams) {
  return useQuery({
    queryKey: workspaceKeys.publicFarms(params),
    queryFn: () => listPublicFarms(params),
  })
}

export function usePublicFarm(slug: string) {
  return useQuery({
    queryKey: workspaceKeys.publicFarm(slug),
    queryFn: () => getPublicFarm(slug),
    enabled: Boolean(slug),
  })
}

export function useMyWorkspaces() {
  return useQuery({
    queryKey: workspaceKeys.summary,
    queryFn: getMyWorkspacesSummary,
  })
}

export function useCreateFarm() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createFarmWorkspace,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
      void qc.invalidateQueries({ queryKey: ['farms', 'public'] })
    },
  })
}

export function useFarmManage(id: string) {
  return useQuery({
    queryKey: workspaceKeys.farmManage(id),
    queryFn: () => getFarmManage(id),
    enabled: Boolean(id),
  })
}

export function useUpdateFarm(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateFarmWorkspace(id, payload),
    onSuccess: (updated) => {
      qc.setQueryData(workspaceKeys.farmManage(id), updated)
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
      void qc.invalidateQueries({ queryKey: ['farms', 'public'] })
    },
  })
}

export function useCreateBusiness() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createBusinessWorkspace,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useBusinessManage(id: string) {
  return useQuery({
    queryKey: workspaceKeys.businessManage(id),
    queryFn: () => getBusinessManage(id),
    enabled: Boolean(id),
  })
}

export function useUpdateBusiness(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: Record<string, unknown>) => updateBusinessWorkspace(id, payload),
    onSuccess: (updated) => {
      qc.setQueryData(workspaceKeys.businessManage(id), updated)
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useIndividualBuyer() {
  return useQuery({
    queryKey: workspaceKeys.individualBuyer,
    queryFn: getIndividualBuyer,
  })
}

export function useUpsertIndividualBuyer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: upsertIndividualBuyer,
    onSuccess: (updated) => {
      qc.setQueryData(workspaceKeys.individualBuyer, updated)
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useUploadWorkspaceMedia(
  kind: WorkspaceKind,
  workspaceId: string,
  mediaType: 'logo' | 'cover',
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (file: File) => uploadWorkspaceMedia(kind, workspaceId, mediaType, file),
    onSuccess: (updated) => {
      qc.setQueryData(
        kind === 'farm'
          ? workspaceKeys.farmManage(workspaceId)
          : workspaceKeys.businessManage(workspaceId),
        updated,
      )
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
      if (kind === 'farm') void qc.invalidateQueries({ queryKey: ['farms', 'public'] })
    },
  })
}

export function useDeleteWorkspaceMedia(
  kind: WorkspaceKind,
  workspaceId: string,
  mediaType: 'logo' | 'cover',
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => deleteWorkspaceMedia(kind, workspaceId, mediaType),
    onSuccess: (updated) => {
      qc.setQueryData(
        kind === 'farm'
          ? workspaceKeys.farmManage(workspaceId)
          : workspaceKeys.businessManage(workspaceId),
        updated,
      )
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
      if (kind === 'farm') void qc.invalidateQueries({ queryKey: ['farms', 'public'] })
    },
  })
}

export function useWorkspaceMembers(kind: WorkspaceKind, workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.members(kind, workspaceId),
    queryFn: () => listWorkspaceMembers(kind, workspaceId),
    enabled: Boolean(workspaceId),
  })
}

export function useUpdateMemberRole(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (args: { membershipId: string; role: InvitableRole }) =>
      updateWorkspaceMemberRole(kind, workspaceId, args.membershipId, args.role),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.members(kind, workspaceId) })
    },
  })
}

export function useRemoveMember(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (membershipId: string) => removeWorkspaceMember(kind, workspaceId, membershipId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.members(kind, workspaceId) })
    },
  })
}

export function useLeaveWorkspace(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => leaveWorkspace(kind, workspaceId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useWorkspaceInvitations(kind: WorkspaceKind, workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.invitations(kind, workspaceId),
    queryFn: () => listWorkspaceInvitations(kind, workspaceId),
    enabled: Boolean(workspaceId),
  })
}

export function useCreateInvitation(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: { email: string; role: InvitableRole }) =>
      createWorkspaceInvitation(kind, workspaceId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.invitations(kind, workspaceId) })
    },
  })
}

export function useRevokeInvitation(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (invitationId: string) => revokeWorkspaceInvitation(kind, workspaceId, invitationId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.invitations(kind, workspaceId) })
    },
  })
}

export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: workspaceKeys.invitePreview(token),
    queryFn: () => previewInvitation(token),
    enabled: Boolean(token),
    retry: false,
  })
}

export function useAcceptInvitationByToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: acceptInvitationByToken,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useDeclineInvitationByToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: declineInvitationByToken,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useAcceptInvitationById() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: acceptInvitationById,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useDeclineInvitationById() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: declineInvitationById,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useVerificationDocuments(kind: WorkspaceKind, workspaceId: string) {
  return useQuery({
    queryKey: workspaceKeys.verificationDocs(kind, workspaceId),
    queryFn: () => listVerificationDocuments(kind, workspaceId),
    enabled: Boolean(workspaceId),
  })
}

export function useUploadVerificationDocument(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      document_type: VerificationDocumentTypeValue
      file: File
      caption?: string
    }) => uploadVerificationDocument(kind, workspaceId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.verificationDocs(kind, workspaceId) })
      void qc.invalidateQueries({
        queryKey:
          kind === 'farm'
            ? workspaceKeys.farmManage(workspaceId)
            : workspaceKeys.businessManage(workspaceId),
      })
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}

export function useDeleteVerificationDocument(kind: WorkspaceKind, workspaceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (docId: string) => deleteVerificationDocument(kind, workspaceId, docId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: workspaceKeys.verificationDocs(kind, workspaceId) })
      void qc.invalidateQueries({
        queryKey:
          kind === 'farm'
            ? workspaceKeys.farmManage(workspaceId)
            : workspaceKeys.businessManage(workspaceId),
      })
      void qc.invalidateQueries({ queryKey: workspaceKeys.summary })
    },
  })
}
