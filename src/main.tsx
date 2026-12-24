import { createRoot } from 'react-dom/client';
import '@zakisheriff/liquid-glass/styles.css';
import './index.css';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
