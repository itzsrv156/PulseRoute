import type { TelemetryActivity } from '../api/fleet'

interface ActivityChartProps {
  activity: TelemetryActivity[]
  source: 'simulation' | 'kafka' | 'snapshot' | 'demo'
}

export function ActivityChart({ activity, source }: ActivityChartProps) {
  const peak = Math.max(1, ...activity.map((bucket) => bucket.messages))
  const isLive = source === 'kafka' || source === 'snapshot'
  return (
    <section className="panel analytics-panel activity-panel">
      <div className="analytics-heading"><div><div className="eyebrow">TELEMETRY ACTIVITY</div><h2>Accepted messages · last 30 minutes</h2></div><span className={source === 'kafka' ? 'stream-chip' : 'simulated-chip'}>{source === 'kafka' ? 'SESSION HISTORY' : source === 'snapshot' ? 'KAFKA SESSION SNAPSHOT' : source === 'demo' ? 'SYNTHETIC SERIES' : 'NO LIVE HISTORY'}</span></div>
      {activity.length > 0 ? <>
        <div className="activity-chart" role="img" aria-label={`Telemetry messages per minute, peak ${peak}`}>
          <div className="activity-y-axis"><span>{peak}</span><span>{Math.round(peak / 2)}</span><span>0</span></div>
          <div className="activity-bars">{activity.map((bucket, index) => <div className="activity-bar-wrap" key={`${bucket.timestamp}-${index}`} title={`${new Date(bucket.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}: ${bucket.messages} accepted messages`}><i style={{ height: `${bucket.messages / peak * 100}%` }} /></div>)}</div>
        </div>
        <div className="activity-x-axis"><span>{activity[0] ? new Date(activity[0].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span><span>Messages received per minute</span><span>{activity.at(-1) ? new Date(activity.at(-1)!.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span></div>
        <p className="panel-note">{source === 'demo' ? 'Synthetic demonstration series, separate from Kafka.' : isLive ? 'Bounded in-memory receive history; it resets when the backend restarts and is not persisted.' : 'Connect the backend and accept telemetry to begin collecting session history.'}</p>
      </> : <div className="analytics-empty"><strong>No session activity yet</strong><span>Accepted message history is collected in memory while the backend runs. It is not persisted.</span></div>}
    </section>
  )
}
