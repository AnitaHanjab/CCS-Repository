import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import ccsLogo from '../icons/CCS LOGO.png'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

const link = document.querySelector('link[rel="icon"]') || document.createElement('link')
link.setAttribute('rel', 'icon')
link.setAttribute('href', ccsLogo)
document.head.appendChild(link)
