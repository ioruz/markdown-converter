import { Provider } from "./components/ui/provider"
import { createRoot } from 'react-dom/client'
import './index.css'
import MarkdownConverter from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <Provider>
    <MarkdownConverter />
  </Provider>
)
