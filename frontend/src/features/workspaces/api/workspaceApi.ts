import { apiRequest } from '../../../lib/http/client'
import type {
  BusinessBuyerWorkspace,
  FarmWorkspace,
  IndividualBuyerProfile,
  InvitableRole,
  PaginatedResponse,
  PublicFarm,
  PublicInvitationPreview,
  VerificationDocument,
  VerificationDocumentTypeValue,
  WorkspaceInvitation,
  WorkspaceKind,
  WorkspaceMember,
  WorkspacesSummary,
} from '../types/workspace.types'

const BASE = '/workspaces'

function kindPath(kind: WorkspaceKind): string {
  return kind === 'farm' ? 'farms' : 'businesses'
}

export interface PublicFarmsQueryParams {
  q?: string
  province?: string
  district?: string
  verified?: boolean
  lat?: number | null
  lng?: number | null
  radius_km?: number | null
  ordering?: 'newest' | 'distance' | 'name' | 'verified'
}

export async function listPublicFarms(
  params: PublicFarmsQueryParams = {},
): Promise<PaginatedResponse<PublicFarm>> {
  const query: Record<string, string | number | boolean> = {}
  if (params.q) query.q = params.q
  if (params.province) query.province = params.province
  if (params.district) query.district = params.district
  if (params.verified) query.verified = true
  if (params.lat !== undefined && params.lat !== null) query.lat = params.lat
  if (params.lng !== undefined && params.lng !== null) query.lng = params.lng
  if (params.radius_km !== undefined && params.radius_km !== null) {
    query.radius_km = params.radius_km
  }
  if (params.ordering) query.ordering = params.ordering

  return apiRequest<PaginatedResponse<PublicFarm>>({
    method: 'GET',
    url: `${BASE}/farms/`,
    params: query,
    _skipAuthRefresh: true,
  })
}

export async function getPublicFarm(slug: string): Promise<PublicFarm> {
  return apiRequest<PublicFarm>({
    method: 'GET',
    url: `${BASE}/farms/${slug}/`,
    _skipAuthRefresh: true,
  })
}

export async function getMyWorkspacesSummary(): Promise<WorkspacesSummary> {
  return apiRequest<WorkspacesSummary>({
    method: 'GET',
    url: `${BASE}/me/`,
  })
}

export async function createFarmWorkspace(
  payload: Record<string, unknown>,
): Promise<FarmWorkspace> {
  return apiRequest<FarmWorkspace>({
    method: 'POST',
    url: `${BASE}/farms/`,
    data: payload,
  })
}

export async function getFarmManage(workspaceId: string): Promise<FarmWorkspace> {
  return apiRequest<FarmWorkspace>({
    method: 'GET',
    url: `${BASE}/farms/${workspaceId}/manage/`,
  })
}

export async function updateFarmWorkspace(
  workspaceId: string,
  payload: Record<string, unknown>,
): Promise<FarmWorkspace> {
  return apiRequest<FarmWorkspace>({
    method: 'PATCH',
    url: `${BASE}/farms/${workspaceId}/manage/`,
    data: payload,
  })
}

export async function createBusinessWorkspace(
  payload: Record<string, unknown>,
): Promise<BusinessBuyerWorkspace> {
  return apiRequest<BusinessBuyerWorkspace>({
    method: 'POST',
    url: `${BASE}/businesses/`,
    data: payload,
  })
}

export async function getBusinessManage(
  workspaceId: string,
): Promise<BusinessBuyerWorkspace> {
  return apiRequest<BusinessBuyerWorkspace>({
    method: 'GET',
    url: `${BASE}/businesses/${workspaceId}/manage/`,
  })
}

export async function updateBusinessWorkspace(
  workspaceId: string,
  payload: Record<string, unknown>,
): Promise<BusinessBuyerWorkspace> {
  return apiRequest<BusinessBuyerWorkspace>({
    method: 'PATCH',
    url: `${BASE}/businesses/${workspaceId}/manage/`,
    data: payload,
  })
}

export async function getIndividualBuyer(): Promise<IndividualBuyerProfile | null> {
  return apiRequest<IndividualBuyerProfile | null>({
    method: 'GET',
    url: `${BASE}/individual-buyer/`,
  })
}

export async function upsertIndividualBuyer(
  payload: Record<string, unknown>,
): Promise<IndividualBuyerProfile> {
  return apiRequest<IndividualBuyerProfile>({
    method: 'PUT',
    url: `${BASE}/individual-buyer/`,
    data: payload,
  })
}

export async function uploadWorkspaceMedia<T>(
  kind: WorkspaceKind,
  workspaceId: string,
  mediaType: 'logo' | 'cover',
  file: File,
): Promise<T> {
  const formData = new FormData()
  formData.append('file', file)
  return apiRequest<T>({
    method: 'PATCH',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/${mediaType}/`,
    data: formData,
    headers: { 'Content-Type': undefined },
  })
}

export async function deleteWorkspaceMedia<T>(
  kind: WorkspaceKind,
  workspaceId: string,
  mediaType: 'logo' | 'cover',
): Promise<T> {
  return apiRequest<T>({
    method: 'DELETE',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/${mediaType}/`,
  })
}

export async function listWorkspaceMembers(
  kind: WorkspaceKind,
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  return apiRequest<WorkspaceMember[]>({
    method: 'GET',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/members/`,
  })
}

export async function updateWorkspaceMemberRole(
  kind: WorkspaceKind,
  workspaceId: string,
  membershipId: string,
  role: InvitableRole,
): Promise<WorkspaceMember> {
  return apiRequest<WorkspaceMember>({
    method: 'PATCH',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/members/${membershipId}/`,
    data: { role },
  })
}

export async function removeWorkspaceMember(
  kind: WorkspaceKind,
  workspaceId: string,
  membershipId: string,
): Promise<void> {
  await apiRequest({
    method: 'DELETE',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/members/${membershipId}/`,
  })
}

export async function leaveWorkspace(
  kind: WorkspaceKind,
  workspaceId: string,
): Promise<void> {
  await apiRequest({
    method: 'POST',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/leave/`,
  })
}

export async function listWorkspaceInvitations(
  kind: WorkspaceKind,
  workspaceId: string,
): Promise<WorkspaceInvitation[]> {
  return apiRequest<WorkspaceInvitation[]>({
    method: 'GET',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/invitations/`,
  })
}

export async function createWorkspaceInvitation(
  kind: WorkspaceKind,
  workspaceId: string,
  payload: { email: string; role: InvitableRole },
): Promise<WorkspaceInvitation> {
  return apiRequest<WorkspaceInvitation>({
    method: 'POST',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/invitations/`,
    data: payload,
  })
}

export async function revokeWorkspaceInvitation(
  kind: WorkspaceKind,
  workspaceId: string,
  invitationId: string,
): Promise<void> {
  await apiRequest({
    method: 'DELETE',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/invitations/${invitationId}/`,
  })
}

export async function previewInvitation(token: string): Promise<PublicInvitationPreview> {
  return apiRequest<PublicInvitationPreview>({
    method: 'GET',
    url: `${BASE}/invitations/${encodeURIComponent(token)}/`,
    _skipAuthRefresh: true,
  })
}

export async function acceptInvitationByToken(
  token: string,
): Promise<{ workspace_type: WorkspaceKind; workspace_id: string; role: string }> {
  return apiRequest({
    method: 'POST',
    url: `${BASE}/invitations/${encodeURIComponent(token)}/accept/`,
  })
}

export async function declineInvitationByToken(token: string): Promise<void> {
  await apiRequest({
    method: 'POST',
    url: `${BASE}/invitations/${encodeURIComponent(token)}/decline/`,
  })
}

export async function acceptInvitationById(
  invitationId: string,
): Promise<{ workspace_type: WorkspaceKind; workspace_id: string; role: string }> {
  return apiRequest({
    method: 'POST',
    url: `${BASE}/invitations/id/${invitationId}/accept/`,
  })
}

export async function declineInvitationById(invitationId: string): Promise<void> {
  await apiRequest({
    method: 'POST',
    url: `${BASE}/invitations/id/${invitationId}/decline/`,
  })
}

export async function listVerificationDocuments(
  kind: WorkspaceKind,
  workspaceId: string,
): Promise<VerificationDocument[]> {
  return apiRequest<VerificationDocument[]>({
    method: 'GET',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/verification-documents/`,
  })
}

export async function uploadVerificationDocument(
  kind: WorkspaceKind,
  workspaceId: string,
  payload: { document_type: VerificationDocumentTypeValue; file: File; caption?: string },
): Promise<VerificationDocument> {
  const formData = new FormData()
  formData.append('document_type', payload.document_type)
  formData.append('file', payload.file)
  if (payload.caption) formData.append('caption', payload.caption)
  return apiRequest<VerificationDocument>({
    method: 'POST',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/verification-documents/`,
    data: formData,
    headers: { 'Content-Type': undefined },
  })
}

export async function deleteVerificationDocument(
  kind: WorkspaceKind,
  workspaceId: string,
  docId: string,
): Promise<void> {
  await apiRequest({
    method: 'DELETE',
    url: `${BASE}/${kindPath(kind)}/${workspaceId}/verification-documents/${docId}/`,
  })
}
