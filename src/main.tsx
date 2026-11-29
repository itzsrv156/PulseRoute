import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import './styles/foundation.css'
import './styles/global.css'
import './styles/dashboard.css'
import './styles/stream.css'
import './styles/command-center.css'
import { getInitialTheme } from './utils/theme'

const initialTheme = getInitialTheme()
document.documentElement.dataset.theme = initialTheme

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App initialTheme={initialTheme} />
  </StrictMode>,
)
