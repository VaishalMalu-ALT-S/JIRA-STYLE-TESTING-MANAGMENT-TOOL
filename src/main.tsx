import '@fontsource-variable/plus-jakarta-sans'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { ToastProvider } from './components/ui'
import './index.css'

if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark')

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><ToastProvider><App /></ToastProvider></BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
