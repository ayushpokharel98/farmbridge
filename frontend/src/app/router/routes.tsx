import { Navigate, Route, Routes } from 'react-router'
import { GuestRoute, HomeRedirect, ProtectedRoute } from './guards'
import { LoginPage } from '../../features/auth/pages/LoginPage'
import { SignupPage } from '../../features/auth/pages/SignupPage'
import { VerifyEmailPendingPage } from '../../features/auth/pages/VerifyEmailPendingPage'
import { VerifyEmailConfirmPage } from '../../features/auth/pages/VerifyEmailConfirmPage'
import { ForgotPasswordPage } from '../../features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '../../features/auth/pages/ResetPasswordPage'
import { AccountPage } from '../../features/profile/pages/AccountPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />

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
