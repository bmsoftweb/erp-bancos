import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './app/globals.css';
import { ThemeProvider } from '@/context/ThemeContext';
import { definirToken } from '@/lib/api';
import { lerSessao } from '@/lib/session';
import { instalarSelecaoAoFocar } from '@/lib/selecaoAoFocar';
import { App } from './App';
import { Dica } from './components/Dica';

// O token salvo precisa estar no cliente HTTP antes das primeiras chamadas das telas
definirToken(lerSessao().token);
instalarSelecaoAoFocar();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
        <Dica />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
