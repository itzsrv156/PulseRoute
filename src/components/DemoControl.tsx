import { demoScenarios, type DemoScenarioId } from '../data/demo'

interface DemoControlProps {
  active: boolean
  scenario: DemoScenarioId
  running: boolean
  onEnter: () => void
  onExit: () => void
  onScenario: (scenario: DemoScenarioId) => void
  onRunning: (running: boolean) => void
  onReset: () => void
}

export function DemoControl({ active, scenario, running, onEnter, onExit, onScenario, onRunning, onReset }: DemoControlProps) {
  if (!active) return <button type="button" className="demo-entry-button" onClick={onEnter}>Explore demo <span aria-hidden="true">↗</span></button>
  const selected = demoScenarios.find((item) => item.id === scenario) ?? demoScenarios[0]
  return (
    <div className="demo-toolbar" aria-label="Demo mode controls">
      <label><span>SCENARIO</span><select value={scenario} onChange={(event) => onScenario(event.target.value as DemoScenarioId)}>{demoScenarios.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
      <p>{selected.description}</p>
      <button type="button" className="button-secondary" onClick={() => onRunning(!running)}>{running ? 'Pause' : 'Resume'}</button>
      <button type="button" className="button-secondary" onClick={onReset}>Reset</button>
      <button type="button" className="button-quiet" onClick={onExit}>Return to live view</button>
    </div>
  )
}
