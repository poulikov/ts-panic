import "@/lib/logger";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/manrope'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/jetbrains-mono/700.css'
import './index.css'
import './v2.css'
import { TRPCProvider } from "@/providers/trpc"
import { IS_STATIC_PAGES } from "@/lib/runtimeMode"
import App from './App.tsx'

const Router = IS_STATIC_PAGES ? HashRouter : BrowserRouter

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <TRPCProvider>
        <App />
      </TRPCProvider>
    </Router>
  </StrictMode>,
)
