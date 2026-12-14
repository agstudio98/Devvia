import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { AuthProvider } from './context/AuthContext'
import { DialogProvider } from './context/DialogContext'
import App from './App'
import './index.css'
import './i18n'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthProvider>
      <DialogProvider>
        <Suspense fallback={<div className="min-h-screen bg-black flex items-center justify-center text-white">Cargando...</div>}>
          <App />
        </Suspense>
      </DialogProvider>
    </AuthProvider>
  </React.StrictMode>,
)
