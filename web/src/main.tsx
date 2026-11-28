import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { httpApi } from './api';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root');
if (root === null) throw new Error('Élément #root introuvable');

// Composition côté interface : on injecte le client HTTP réel.
createRoot(root).render(
  <StrictMode>
    <App api={httpApi} />
  </StrictMode>,
);
