import '@fontsource-variable/newsreader'
import '@fontsource-variable/newsreader/wght-italic.css'
import '@fontsource-variable/instrument-sans'
import '@fontsource-variable/jetbrains-mono'
import './styles.css'

import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { Provider } from './theme/provider.jsx'
import { AppStateProvider } from './state/AppState.jsx'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider>
      <HashRouter>
        <AppStateProvider>
          <App />
        </AppStateProvider>
      </HashRouter>
    </Provider>
  </React.StrictMode>
)
