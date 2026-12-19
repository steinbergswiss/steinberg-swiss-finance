import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import { StoreProvider } from './lib/store.jsx';
import './styles/design.css';

// Never leave a blank white page: any render crash shows a recovery screen.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8f8f8', fontFamily: 'sans-serif' }}>
          <div style={{ textAlign: 'center', background: '#fff', border: '1px solid #d8dce7', borderRadius: 14, padding: '32px 40px', maxWidth: 420 }}>
            <div style={{ fontWeight: 800, fontSize: 20, color: '#0a1023' }}>Something went wrong</div>
            <p style={{ color: '#848894', margin: '12px 0 20px' }}>The page hit an unexpected error. Reload to continue — your data is saved.</p>
            <button
              onClick={() => window.location.reload()}
              style={{ cursor: 'pointer', background: '#f20823', color: '#fff', border: 0, borderRadius: 999, padding: '12px 26px', fontWeight: 700 }}
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <StoreProvider>
        <HashRouter>
          <App />
        </HashRouter>
      </StoreProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
