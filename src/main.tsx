import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource/fusion-pixel-12px-proportional-sc/index.css'
import '@fontsource/press-start-2p/latin-400.css'
import './styles/index.css'
import App from './App'
import { backend } from './backend'
import { SetupScreen } from './pages/SetupScreen'
import { AuthProvider } from './state/AuthProvider'
import { ToastProvider } from './state/ToastProvider'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root is missing')

createRoot(rootElement).render(
  backend ? (
    <HashRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  ) : (
    <SetupScreen />
  ),
)
