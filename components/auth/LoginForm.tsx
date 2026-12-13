'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { createClient } from '@/lib/supabase/client'
import { loginSchema, type LoginInput } from '@/lib/utils/validation'
import { useRouter } from 'next/navigation'

export function LoginForm() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginInput) => {
    try {
      setLoading(true)
      setError(null)

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: data.email,
        password: data.password,
      })

      if (signInError) throw signInError

      router.push('/chat')
      router.refresh()
    } catch (err: any) {
      setError(err.message || 'Failed to sign in')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="panel-glass mx-auto w-full max-w-md p-6">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="email" className="aeris-label mb-1.5 block">
            Email
          </label>
          <input
            id="email"
            type="email"
            {...register('email')}
            className="aeris-input h-11 w-full px-4 text-base"
            placeholder="your@email.com"
          />
          {errors.email && (
            <p className="mt-1 text-chrome font-bold text-aeris-danger">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="aeris-label mb-1.5 block">
            Password
          </label>
          <input
            id="password"
            type="password"
            {...register('password')}
            className="aeris-input h-11 w-full px-4 text-base"
            placeholder="••••••••"
          />
          {errors.password && (
            <p className="mt-1 text-chrome font-bold text-aeris-danger">{errors.password.message}</p>
          )}
        </div>

        {error && (
          <div role="alert" className="aeris-notice px-3 py-2" data-tone="danger">
            <p className="text-body-sm font-bold text-aeris-danger">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="aeris-btn-cta w-full"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </div>
  )
}

