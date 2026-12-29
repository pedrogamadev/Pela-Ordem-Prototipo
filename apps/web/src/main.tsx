import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './estilos.css';
import { loja } from './sessao/usar-loja.ts';

void loja.getState().iniciar();
window.addEventListener('focus', () => void loja.getState().conferirIa());

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('index.html sem #raiz');
createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
