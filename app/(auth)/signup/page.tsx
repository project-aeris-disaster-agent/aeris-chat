import { redirect } from 'next/navigation'
import Link from 'next/link'

import { SignupForm } from '@/components/auth/SignupForm'
import { AUTH_DISABLED } from '@/lib/config'

export default function SignupPage() {
  if (AUTH_DISABLED) {
    redirect('/chat')
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-sky p-6">

      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="aeris-title mb-2 text-3xl">Create Account</h1>
          <p className="text-body-sm font-semibold text-aeris-muted">Sign up to get started</p>
        </div>
        <SignupForm />
        <div className="mt-6 text-center">
          <p className="text-body-sm font-semibold text-aeris-muted">
            Already have an account?{' '}
            <Link href="/login" className="font-extrabold text-aeris-accent hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </main>
  )
}

