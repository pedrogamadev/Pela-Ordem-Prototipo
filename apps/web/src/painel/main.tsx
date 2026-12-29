import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../estilos.css';
import { Painel } from './Painel.tsx';

const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('painel.html sem #raiz');
createRoot(raiz).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
