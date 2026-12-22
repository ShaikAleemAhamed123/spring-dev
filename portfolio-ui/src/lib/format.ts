export function interpolateTemplate(
  template: string,
  values: Record<string, string | number>
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    const replacement = values[key]
    return replacement !== undefined ? String(replacement) : match
  })
}

export function buildTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`
}

export function formatRelativeYear(isoDate: string): string {
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' }).format(date)
}

export function normalizeSkillKey(value: string): string {
  return value.trim().toLowerCase()
}

export function externalLinkProps(external?: boolean): {
  target?: '_blank'
  rel?: 'noopener noreferrer'
} {
  return external ? { target: '_blank', rel: 'noopener noreferrer' } : {}
}
