export function safeErrorLabel(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return 'UnknownError'

  const name = /^[A-Za-z][A-Za-z0-9_]*$/.test(error.name) ? error.name : 'Error'
  const code = 'code' in error && typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
    ? `, code=${error.code}`
    : ''
  const portConflict = 'code' in error && error.code === 'EADDRINUSE'
    ? ` (port ${error.message.match(/^EADDRINUSE: port (\d+) is already occupied\./)?.[1] ?? 'unknown'} is already in use)`
    : ''
  const cause = depth < 2 && error.cause instanceof Error ? ` <- ${safeErrorLabel(error.cause, depth + 1)}` : ''
  return `${name}${code}${portConflict}${cause}`
}
