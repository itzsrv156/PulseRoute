import { useEffect, useRef, useState } from 'react'

interface MetricCardProps {
  label: string
  value: string | number
  detail: string
  tone?: 'neutral' | 'amber' | 'red' | 'green'
}

export function MetricCard({ label, value, detail, tone = 'neutral' }: MetricCardProps) {
  const previousValue = useRef(value)
  const [updated, setUpdated] = useState(false)
  useEffect(() => {
    if (previousValue.current === value) return
    previousValue.current = value
    setUpdated(true)
    const timer = window.setTimeout(() => setUpdated(false), 450)
    return () => window.clearTimeout(timer)
  }, [value])

  return (
    <article className={`metric-card metric-${tone}`}>
      <div className="metric-label">{label}</div>
      <div className="metric-row"><strong className={updated ? 'metric-value-updated' : undefined}>{value}</strong><span className="metric-detail">{detail}</span></div>
    </article>
  )
}
