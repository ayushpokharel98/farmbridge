import { Navigate, Route, Routes } from 'react-router'
import { GuestRoute, HomeRedirect, ProtectedRoute } from './guards'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { SignupPage } from '../../features/auth/pages/SignupPage'
import { VerifyEmailPendingPage } from '../../features/auth/pages/VerifyEmailPendingPage'
import { VerifyEmailConfirmPage } from '../../features/auth/pages/VerifyEmailConfirmPage'
import { ForgotPasswordPage } from '../../features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '../../features/auth/pages/ResetPasswordPage'
import { AccountPage } from '../../features/profile/pages/AccountPage'
import { FarmsDirectoryPage } from '../../features/workspaces/pages/FarmsDirectoryPage'
import { FarmStorefrontPage } from '../../features/workspaces/pages/FarmStorefrontPage'
import { WorkspacesHubPage } from '../../features/workspaces/pages/WorkspacesHubPage'
import { CreateFarmPage, FarmManagePage } from '../../features/workspaces/pages/FarmPages'
import {
  BusinessManagePage,
  CreateBusinessPage,
} from '../../features/workspaces/pages/BusinessPages'
import { IndividualBuyerPage } from '../../features/workspaces/pages/IndividualBuyerPage'
import { AcceptInvitationPage } from '../../features/workspaces/pages/AcceptInvitationPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

      {/* Public marketplace discovery & invitation preview */}
      <Route path="/farms" element={<FarmsDirectoryPage />} />
      <Route path="/farms/:slug" element={<FarmStorefrontPage />} />
      <Route path="/invitations/:token" element={<AcceptInvitationPage />} />

      {/* Authentication */}
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <GuestRoute>
            <SignupPage />
          </GuestRoute>
        }
      />
      <Route path="/verify-email" element={<VerifyEmailPendingPage />} />
      <Route path="/verify-email/:key" element={<VerifyEmailConfirmPage />} />
      <Route
        path="/forgot-password"
        element={
          <GuestRoute>
            <ForgotPasswordPage />
          </GuestRoute>
        }
      />
      <Route path="/reset-password/:key" element={<ResetPasswordPage />} />

      {/* Protected workspaces & account */}
      <Route
        path="/workspaces"
        element={
          <ProtectedRoute>
            <WorkspacesHubPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/farms/new"
        element={
          <ProtectedRoute>
            <CreateFarmPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/farms/:id"
        element={
          <ProtectedRoute>
            <FarmManagePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/businesses/new"
        element={
          <ProtectedRoute>
            <CreateBusinessPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/businesses/:id"
        element={
          <ProtectedRoute>
            <BusinessManagePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/workspaces/individual-buyer"
        element={
          <ProtectedRoute>
            <IndividualBuyerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/account"
        element={
          <ProtectedRoute>
            <AccountPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
