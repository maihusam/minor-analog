import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { Provider } from './theme/provider.jsx'
import { AppStateProvider } from './state/AppState.jsx'
import { Opening } from './components/Opening.jsx'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider>
      <HashRouter>
        <AppStateProvider>
          <Opening>
            <App />
          </Opening>
        </AppStateProvider>
      </HashRouter>
    </Provider>
  </React.StrictMode>
)
