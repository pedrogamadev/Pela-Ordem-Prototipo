/** Quem pede menos movimento, no sistema, não espera por animação nenhuma. */
export const menosMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
