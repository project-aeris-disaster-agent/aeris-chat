import { redirect } from 'next/navigation'
import Link from 'next/link'

import { LoginForm } from '@/components/auth/LoginForm'
import { AUTH_DISABLED } from '@/lib/config'

export default function LoginPage() {
  if (AUTH_DISABLED) {
    redirect('/chat')
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-sky p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="aeris-title mb-2 text-3xl">Welcome Back</h1>
          <p className="text-body-sm font-semibold text-aeris-muted">Sign in to your account</p>
        </div>
        <LoginForm />
        <div className="mt-6 text-center">
          <p className="text-body-sm font-semibold text-aeris-muted">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="font-extrabold text-aeris-accent hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      </div>
    </main>
  )
}

