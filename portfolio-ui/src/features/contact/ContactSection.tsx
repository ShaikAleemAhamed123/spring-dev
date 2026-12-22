import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUp, Check, CheckCircle2, Copy, ExternalLink, Mail, Phone } from 'lucide-react'
import { ProblemDetailAlert } from '@/components/common/ProblemDetailAlert'
import { GlassSpotlight } from '@/components/fx/GlassSpotlight'
import { MagneticButton } from '@/components/fx/MagneticButton'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useContactForm } from '@/hooks/useContactForm'
import { buildTelHref, externalLinkProps, interpolateTemplate } from '@/lib/format'
import { resolveIcon } from '@/lib/iconRegistry'
import type { ContactContent, SiteContent } from '@/types/portfolio'

const CURRENT_YEAR = new Date().getFullYear()

interface ContactSectionProps {
  contact: ContactContent
  site: SiteContent
  onCopyText: (value: string, label: string) => void
  copiedKey: string | null
}

export function ContactSection({
  contact,
  site,
  onCopyText,
  copiedKey,
}: ContactSectionProps) {
  const form = useContactForm(contact)
  const [showFallbackNotice, setShowFallbackNotice] = useState(false)
  const footerText = interpolateTemplate(contact.footerTemplate, { year: CURRENT_YEAR })

  return (
    <footer
      id="contact"
      aria-labelledby="contact-heading"
      className="bg-gradient-to-b from-transparent via-workbench/40 to-workbench/80 text-workbench-fg"
    >
      <div className="page-wrap pt-12 pb-8 sm:pt-14 sm:pb-10">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left: clear hierarchy — Heading -> Direct Email/Phone w/ inline copy icons -> Resume CTA */}
          <div className="space-y-6 lg:col-span-6">
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.06em] text-primary">
                {contact.eyebrow}
              </p>
              <h2
                id="contact-heading"
                className="font-display font-extrabold leading-[1.04] tracking-[-0.03em] text-workbench-fg"
                style={{ fontSize: 'clamp(2.25rem, 1.5rem + 2.2vw, 3.5rem)' }}
              >
                {contact.title}
              </h2>
              <p className="max-w-[44ch] text-[16px] leading-relaxed text-workbench-muted">
                {contact.subtitle}
              </p>
            </div>

            <div className="space-y-3">
              {/* Email row with compact inline copy icon */}
              <div className="flex items-center gap-2.5">
                <a
                  href={`mailto:${contact.email}`}
                  className="inline-flex items-center gap-2.5 text-base font-semibold text-workbench-fg transition-colors hover:text-primary sm:text-lg"
                >
                  <Mail className="size-5 shrink-0 text-primary" />
                  <span>{contact.email}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onCopyText(contact.email, 'email')}
                  aria-label={contact.copyEmailLabel}
                  title={copiedKey === 'email' ? contact.copiedLabel : contact.copyEmailLabel}
                  className="tactile-press inline-flex size-8 items-center justify-center rounded-md text-workbench-muted hover:bg-workbench-surface hover:text-foreground"
                >
                  {copiedKey === 'email' ? (
                    <m.span initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
                      <Check className="size-4 text-workbench-positive" />
                    </m.span>
                  ) : (
                    <Copy className="size-4" />
                  )}
                </button>
              </div>

              {/* Phone row with compact inline copy icon */}
              {contact.showPhone && contact.phone && (
                <div className="flex items-center gap-2.5">
                  <a
                    href={buildTelHref(contact.phone)}
                    className="inline-flex items-center gap-2.5 font-mono text-base font-medium tabular-nums text-workbench-fg transition-colors hover:text-primary"
                  >
                    <Phone className="size-5 shrink-0 text-workbench-positive" />
                    <span>{contact.phone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onCopyText(contact.phone ?? '', 'phone')}
                    aria-label={contact.copyPhoneLabel}
                    title={copiedKey === 'phone' ? contact.copiedLabel : contact.copyPhoneLabel}
                    className="tactile-press inline-flex size-8 items-center justify-center rounded-md text-workbench-muted hover:bg-workbench-surface hover:text-foreground"
                  >
                    {copiedKey === 'phone' ? (
                      <m.span initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
                        <Check className="size-4 text-workbench-positive" />
                      </m.span>
                    ) : (
                      <Copy className="size-4" />
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Dedicated Resume CTA row — cleanly separated from social links */}
            <div className="flex flex-wrap items-center gap-4 pt-1 print-hide">
              <MagneticButton>
                <a
                  href={contact.resume.href}
                  {...externalLinkProps(contact.resume.external)}
                  className="tactile-press inline-flex h-11 items-center gap-2 rounded-md bg-foreground px-5 text-[15px] font-semibold text-background hover:bg-primary hover:text-primary-foreground"
                >
                  <span>{contact.resume.label}</span>
                  <ExternalLink className="size-4" />
                </a>
              </MagneticButton>
              <a
                href="/Aleem_Ahamed_Shaik_Resume.docx"
                download
                className="tactile-press inline-flex items-center gap-1 text-sm font-medium text-workbench-muted underline decoration-workbench-border underline-offset-4 hover:text-primary hover:decoration-primary"
              >
                Download .docx
              </a>
            </div>
          </div>

          {/* Right: always-visible liquid-glass message form */}
          {site.features.contactForm && (
            <GlassSpotlight className="glass-surface print-hide rounded-lg p-6 focus-within:ring-2 focus-within:ring-primary/35 lg:col-span-6">
              <div className="relative z-10 mb-4 space-y-0.5">
                <h3 className="font-display text-lg font-bold text-workbench-fg">
                  {contact.form.title}
                </h3>
                <p className="text-sm text-workbench-muted">{contact.form.description}</p>
              </div>

              <form
                className="relative z-10 space-y-4"
                onSubmit={(event) => {
                  setShowFallbackNotice(true)
                  void form.handleSubmit(event)
                }}
                noValidate
              >
                <div className="sr-only" aria-hidden="true">
                  <label htmlFor="contact-website">Website</label>
                  <input
                    id="contact-website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={form.website}
                    onChange={(event) => form.setWebsite(event.target.value)}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name" className="text-sm font-medium">
                      {contact.form.nameLabel}
                    </Label>
                    <Input
                      id="contact-name"
                      className="h-10 bg-workbench-surface text-[15px]"
                      value={form.name}
                      onChange={(event) => form.setName(event.target.value)}
                      placeholder={contact.form.namePlaceholder}
                      aria-invalid={Boolean(form.fieldErrors.name)}
                      required
                    />
                    {form.fieldErrors.name && (
                      <p className="text-xs text-destructive">{form.fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-email" className="text-sm font-medium">
                      {contact.form.emailLabel}
                    </Label>
                    <Input
                      id="contact-email"
                      type="email"
                      className="h-10 bg-workbench-surface text-[15px]"
                      value={form.email}
                      onChange={(event) => form.setEmail(event.target.value)}
                      placeholder={contact.form.emailPlaceholder}
                      aria-invalid={Boolean(form.fieldErrors.email)}
                      required
                    />
                    {form.fieldErrors.email && (
                      <p className="text-xs text-destructive">{form.fieldErrors.email}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-message" className="text-sm font-medium">
                    {contact.form.messageLabel}
                  </Label>
                  <Textarea
                    id="contact-message"
                    rows={3}
                    className="bg-workbench-surface text-[15px]"
                    value={form.message}
                    onChange={(event) => form.setMessage(event.target.value)}
                    placeholder={contact.form.messagePlaceholder}
                    aria-invalid={Boolean(form.fieldErrors.message)}
                    required
                  />
                  {form.fieldErrors.message && (
                    <p className="text-xs text-destructive">{form.fieldErrors.message}</p>
                  )}
                </div>

                <ProblemDetailAlert error={form.error} serviceName="Contact service" />

                <AnimatePresence>
                  {showFallbackNotice && form.submittedMode && (
                    <m.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                    >
                      <Alert variant="success">
                        <CheckCircle2 />
                        <AlertTitle>{contact.form.successTitle}</AlertTitle>
                        <AlertDescription>
                          {form.submittedMode === 'mailto'
                            ? contact.form.mailtoSuccessBody
                            : contact.form.successBody}
                        </AlertDescription>
                      </Alert>
                    </m.div>
                  )}
                </AnimatePresence>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button
                    type="submit"
                    disabled={form.submitting}
                    className="tactile-press shimmer-btn h-10 rounded-md px-5 text-sm font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
                  >
                    {form.submitting
                      ? contact.form.sendingLabel
                      : form.mode === 'mailto'
                        ? contact.form.mailtoDraftLabel
                        : contact.form.submitLabel}
                  </Button>
                </div>
              </form>
            </GlassSpotlight>
          )}
        </div>

        {/* Dedicated bottom utility bar: Copyright · Social links · Back to top */}
        <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-workbench-border pt-6 text-sm text-workbench-muted sm:flex-row sm:items-center">
          <p>{footerText}</p>

          <div className="flex flex-wrap items-center gap-6 print-hide">
            {site.socials.map((social) => {
              const Icon = resolveIcon(social.icon)
              return (
                <a
                  key={social.label}
                  href={social.href}
                  {...externalLinkProps(social.external)}
                  className="tactile-press inline-flex items-center gap-1.5 font-medium text-workbench-fg hover:text-primary"
                >
                  <Icon className="size-4" />
                  <span>{social.label}</span>
                </a>
              )
            })}
            <span className="hidden h-4 w-px bg-workbench-border sm:inline-block" aria-hidden="true" />
            <a
              href="#hero"
              className="tactile-press inline-flex items-center gap-1.5 font-medium hover:text-primary"
            >
              <span>{contact.backToTopLabel}</span>
              <ArrowUp className="size-4" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
