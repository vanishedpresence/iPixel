import { createRoot } from 'react-dom/client';
import { setGlassQuality } from '@zakisheriff/liquid-glass';
import '@zakisheriff/liquid-glass/styles.css';
import './index.css';
import {
  applyGlassTierToDocument,
  detectGlassTier,
  readBrowserSignals,
  resolveGlassTier,
} from './ipixel/perfTier.ts';
import { loadPrefs } from './ipixel/storage.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import App from './App.tsx';

// Apply optimal Liquid Glass rendering tier before first paint (zero heavy-blur flash on older Android)
const initialPrefs = loadPrefs();
const initialDetection = detectGlassTier(readBrowserSignals());
applyGlassTierToDocument(
  resolveGlassTier(initialPrefs.glassTierPref, initialDetection),
  setGlassQuality
);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
