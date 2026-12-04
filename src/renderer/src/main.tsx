import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

document.documentElement.classList.toggle('mac', window.timedog.platform === 'darwin')
createRoot(document.getElementById('root') as HTMLElement).render(<App />)
