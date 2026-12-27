import '@fontsource-variable/heebo';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/play/700.css';
import './styles/globals.css';

import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
