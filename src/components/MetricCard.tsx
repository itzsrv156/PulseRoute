interface MetricCardProps {
  label: string
  value: string | number
  detail: string
  tone?: 'neutral' | 'amber' | 'red' | 'green'
}

export function MetricCard({ label, value, detail, tone = 'neutral' }: MetricCardProps) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <div className="metric-label">{label}</div>
      <div className="metric-row"><strong>{value}</strong><span className="metric-detail">{detail}</span></div>
    </article>
  )
}
