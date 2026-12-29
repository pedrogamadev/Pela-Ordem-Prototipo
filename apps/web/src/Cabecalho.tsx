import type { ReactNode } from 'react';
import { Etiqueta } from './lib/ui.tsx';
import { useLoja } from './sessao/usar-loja.ts';

/** O topo de todas as telas: a marca, o que a tela quiser mostrar e o aviso de que a IA não é só a real. */
export function Cabecalho({ titulo, children }: { titulo?: ReactNode; children?: ReactNode }) {
  const ia = useLoja((s) => s.ia);
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-borda bg-topo px-6 py-2.5">
      <p className="font-serif text-xl font-bold">
        Pela <span className="text-destaque">Ordem</span>
      </p>
      {titulo}
      <div className="ml-auto flex flex-wrap items-center gap-3">
        {ia === 'fake' && <Etiqueta>IA gravada</Etiqueta>}
        {ia === 'mista' && <Etiqueta>IA mista</Etiqueta>}
        {children}
      </div>
    </header>
  );
}
