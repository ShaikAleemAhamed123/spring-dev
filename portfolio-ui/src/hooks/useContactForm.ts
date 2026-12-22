import { useEffect, useMemo, useRef, useState } from 'react'
import { createContactTransport, type ContactMode } from '@/api/contactTransport'
import { getConfigValue } from '@/lib/runtimeConfig'
import { recordPortfolioEvent } from '@/lib/telemetry'
import { ApiError } from '@/types/api'
import type { ContactContent } from '@/types/portfolio'

export interface ContactFieldErrors {
  name?: string
  email?: string
  message?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function useContactForm(contact: ContactContent) {
  const startedAtRef = useRef<number>(0)
  useEffect(() => {
    startedAtRef.current = Date.now()
  }, [])
  const transport = useMemo(
    () =>
      createContactTransport({
        mode: getConfigValue('VITE_CONTACT_MODE', 'mailto'),
        endpoint: getConfigValue('VITE_CONTACT_API_BASE_URL', ''),
        recipientEmail: contact.email,
      }),
    [contact.email]
  )

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [fieldErrors, setFieldErrors] = useState<ContactFieldErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submittedMode, setSubmittedMode] = useState<ContactMode | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  function validate(): ContactFieldErrors {
    const errors: ContactFieldErrors = {}
    if (name.trim().length < 2) {
      errors.name = contact.form.errors.name
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      errors.email = contact.form.errors.email
    }
    const len = message.trim().length
    if (len < 10 || len > 2000) {
      errors.message = contact.form.errors.message
    }
    return errors
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSubmittedMode(null)

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    if (website.trim().length > 0) {
      setSubmittedMode(transport.mode)
      return
    }

    setSubmitting(true)
    try {
      const result = await transport.submit({
        name,
        email,
        message,
        website,
        startedAt: startedAtRef.current,
      })
      setSubmittedMode(result.mode)
      setName('')
      setEmail('')
      setMessage('')
      startedAtRef.current = Date.now()
      recordPortfolioEvent('contact_submit', { mode: result.mode, outcome: 'success' })
    } catch (err) {
      const apiError =
        err instanceof ApiError ? err : new ApiError(contact.form.errorFallback, 0)
      setError(apiError)
      recordPortfolioEvent('contact_submit', { mode: transport.mode, outcome: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  return {
    mode: transport.mode,
    name,
    setName,
    email,
    setEmail,
    message,
    setMessage,
    website,
    setWebsite,
    fieldErrors,
    submitting,
    submittedMode,
    error,
    handleSubmit,
  }
}
