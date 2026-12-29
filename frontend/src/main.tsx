import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,Link} from 'react-router-dom'
import {QueryClientProvider} from '@tanstack/react-query'
import {Files} from 'lucide-react'
import {client} from './api'
import {Track} from './track'
import './style.css'
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={client}><BrowserRouter><header><nav><Link className="brand" to="/"><Files/>PaperTrail</Link><Link to="/track">Track an order</Link><Link to="/login">Staff sign in</Link></nav></header><main><Routes><Route path="*" element={<Track/>}/></Routes></main></BrowserRouter></QueryClientProvider>)

