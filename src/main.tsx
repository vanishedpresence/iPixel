import { createRoot } from 'react-dom/client';
import { setGlassQuality } from '@zakisheriff/liquid-glass';
import '@zakisheriff/liquid-glass/styles.css';
import './index.css';
import {
  applyGlassTierToDocument,
  getCachedGlassDetection,
  resolveGlassTier,
} from './ipixel/perfTier.ts';
import { loadPrefs } from './ipixel/storage.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import App from './App.tsx';

// Apply optimal Liquid Glass rendering tier before first paint (zero WebGL stall / heavy-blur flash)
const initialPrefs = loadPrefs();
const initialDetection = getCachedGlassDetection();
applyGlassTierToDocument(
  resolveGlassTier(initialPrefs.glassTierPref, initialDetection),
  setGlassQuality
);

const rootEl = document.getElementById('root')!;
// Paint the pure-HTML splash frame first, then hydrate the app smoothly without freezing frame 0
requestAnimationFrame(() => {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
});
