/**
 * Fases largas (la de grupos de las copas tiene 96 partidos): cuántos días del principio se pliegan.
 * Se pliegan los días ya jugados menos el último, para que la lista arranque cerca de lo que falta y se
 * sigan viendo los resultados más recientes. Solo si quedan al menos `min` partidos plegados; si ya se jugó
 * todo, no se pliega nada.
 */
export function daysToFold<T>(days: T[][], isDone: (m: T) => boolean, min = 8): number {
  const firstPending = days.findIndex((d) => !d.every(isDone));
  if (firstPending <= 1) return 0;
  const fold = firstPending - 1;
  const count = days.slice(0, fold).reduce((a, d) => a + d.length, 0);
  return count >= min ? fold : 0;
}
