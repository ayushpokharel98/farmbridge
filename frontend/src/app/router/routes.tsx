import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { FullPageLoader, GuestRoute, HomeRedirect, ProtectedRoute } from './guards'

const LoginPage = lazy(() =>
  import('../../features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const SignupPage = lazy(() =>
  import('../../features/auth/pages/SignupPage').then((m) => ({ default: m.SignupPage })),
)
const VerifyEmailPendingPage = lazy(() =>
  import('../../features/auth/pages/VerifyEmailPendingPage').then((m) => ({
    default: m.VerifyEmailPendingPage,
  })),
)
const VerifyEmailConfirmPage = lazy(() =>
  import('../../features/auth/pages/VerifyEmailConfirmPage').then((m) => ({
    default: m.VerifyEmailConfirmPage,
  })),
)
const ForgotPasswordPage = lazy(() =>
  import('../../features/auth/pages/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)
const ResetPasswordPage = lazy(() =>
  import('../../features/auth/pages/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
)
const AccountPage = lazy(() =>
  import('../../features/profile/pages/AccountPage').then((m) => ({ default: m.AccountPage })),
)
const MarketplacePage = lazy(() =>
  import('../../features/catalog/pages/MarketplacePage').then((m) => ({
    default: m.MarketplacePage,
  })),
)
const ListingDetailPage = lazy(() =>
  import('../../features/catalog/pages/ListingDetailPage').then((m) => ({
    default: m.ListingDetailPage,
  })),
)
const CreateFarmListingPage = lazy(() =>
  import('../../features/catalog/pages/FarmListingPages').then((m) => ({
    default: m.CreateFarmListingPage,
  })),
)
const EditFarmListingPage = lazy(() =>
  import('../../features/catalog/pages/FarmListingPages').then((m) => ({
    default: m.EditFarmListingPage,
  })),
)
const FarmsDirectoryPage = lazy(() =>
  import('../../features/workspaces/pages/FarmsDirectoryPage').then((m) => ({
    default: m.FarmsDirectoryPage,
  })),
)
const FarmStorefrontPage = lazy(() =>
  import('../../features/workspaces/pages/FarmStorefrontPage').then((m) => ({
    default: m.FarmStorefrontPage,
  })),
)
const WorkspacesHubPage = lazy(() =>
  import('../../features/workspaces/pages/WorkspacesHubPage').then((m) => ({
    default: m.WorkspacesHubPage,
  })),
)
const CreateFarmPage = lazy(() =>
  import('../../features/workspaces/pages/FarmPages').then((m) => ({
    default: m.CreateFarmPage,
  })),
)
const FarmManagePage = lazy(() =>
  import('../../features/workspaces/pages/FarmPages').then((m) => ({
    default: m.FarmManagePage,
  })),
)
const CreateBusinessPage = lazy(() =>
  import('../../features/workspaces/pages/BusinessPages').then((m) => ({
    default: m.CreateBusinessPage,
  })),
)
const BusinessManagePage = lazy(() =>
  import('../../features/workspaces/pages/BusinessPages').then((m) => ({
    default: m.BusinessManagePage,
  })),
)
const IndividualBuyerPage = lazy(() =>
  import('../../features/workspaces/pages/IndividualBuyerPage').then((m) => ({
    default: m.IndividualBuyerPage,
  })),
)
const AcceptInvitationPage = lazy(() =>
  import('../../features/workspaces/pages/AcceptInvitationPage').then((m) => ({
    default: m.AcceptInvitationPage,
  })),
)

export function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />

        {/* Public marketplace discovery & invitation preview */}
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/marketplace/:id" element={<ListingDetailPage />} />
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
          path="/workspaces/farms/:id/listings/new"
          element={
            <ProtectedRoute>
              <CreateFarmListingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/workspaces/farms/:id/listings/:listingId"
          element={
            <ProtectedRoute>
              <EditFarmListingPage />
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
    </Suspense>
  )
}
