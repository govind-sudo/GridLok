import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initClientSentry } from './services/sentry';
import './index.css';

initClientSentry();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
