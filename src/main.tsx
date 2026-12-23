import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App'

if (/Android/.test(navigator.userAgent)) document.documentElement.classList.add('lite')
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
