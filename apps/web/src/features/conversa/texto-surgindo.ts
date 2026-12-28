import { useEffect, useState } from 'react';

const LETRAS_POR_SEGUNDO = 42;

const menosMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Quantas letras já apareceram. Quem pede menos movimento recebe o texto inteiro de uma vez. */
export function useTextoSurgindo(texto: string): { letras: number; pronto: boolean; completar: () => void } {
  const [estado, setEstado] = useState({ texto, letras: 0 });
  // Texto novo começa do zero já nesta renderização, sem mostrar um pedaço do anterior.
  const letras = estado.texto === texto ? estado.letras : 0;

  useEffect(() => {
    if (menosMovimento()) {
      setEstado({ texto, letras: texto.length });
      return;
    }
    const inicio = performance.now();
    let quadro = requestAnimationFrame(function passo(agora) {
      const n = Math.min(texto.length, Math.floor(((agora - inicio) / 1000) * LETRAS_POR_SEGUNDO));
      // O clique que completa ganha da animação.
      setEstado((e) => (e.texto === texto && e.letras >= n ? e : { texto, letras: n }));
      if (n < texto.length) quadro = requestAnimationFrame(passo);
    });
    return () => cancelAnimationFrame(quadro);
  }, [texto]);

  return {
    letras,
    pronto: letras >= texto.length,
    completar: () => setEstado({ texto, letras: texto.length }),
  };
}
