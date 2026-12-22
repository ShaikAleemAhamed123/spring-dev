interface CountUpProps {
  value: number
  prefix?: string
  suffix?: string
}

/**
 * Renders verified numeric metrics immediately in tabular numerals so screenshots,
 * anchor jumps, printouts, and reduced-motion sessions never stall at 0.
 */
export function CountUp({ value, prefix = '', suffix = '' }: CountUpProps) {
  return (
    <span className="tabular-nums">
      {prefix}
      {value.toLocaleString()}
      {suffix}
    </span>
  )
}
