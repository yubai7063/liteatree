import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import '@tree/ui/tokens.css'
import './ui/base.css'
import { AuthPage } from './auth/AuthPage'
import { EditorPage } from './editor/EditorPage'

// The ops console is its own chunk: buyers never download it (ARCHITECTURE §10.3).
const OpsApp = lazy(() => import('./ops/OpsApp'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/ops/*" element={<Suspense fallback={<div className="boot" />}><OpsApp /></Suspense>} />
        <Route path="*" element={<EditorPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
