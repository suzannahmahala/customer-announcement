import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Dashboard } from './pages/Dashboard'
import { Editor } from './pages/Editor'
import './styles/base.css'
import './styles/editor.css'
import './styles/dashboard.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/p/:id" element={<Editor />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
