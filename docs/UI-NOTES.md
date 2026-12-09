# UI: dirección visual y skills aplicadas

## Dirección: "tablero de estadio"

El prototipo era correcto pero genérico: cards redondeadas, emojis y todo con el mismo peso. La versión nueva toma la identidad del marcador de cancha:

- **Marcador oscuro**: los resultados se muestran en un panel tinta con celdas tipo LED y numerales grandes condensados (Barlow Condensed 700, `tabular-nums`). Cuando el partido está en vivo, los dígitos pasan a ámbar, como la pantalla del estadio.
- **Tablero de inicio**: el resumen (sin pronosticar, tu mejor posición, partidos en vivo) es una pantalla de estadio. Tiene líneas de escaneo muy tenues y una franja con el color del torneo.
- **Rótulos de tribuna**: los encabezados de sección van en mayúscula condensada con tracking 0.06em y se continúan en una línea de cal.
- **Código de invitación**: se muestra como en un marcador, con una celda por letra.
- **Tabla de posiciones**: es una tabla de liga de verdad. Tiene una columna de puesto en numerales, el #1 en oro, la fila propia con una barra de acento y flechas de subida y bajada que llevan ícono, color y texto para lector.
- **Color del torneo**: se usa solo como acento (punto, franja lateral, subrayado de pestaña). El color principal sigue siendo el azul del spec.
- **Tipografías**: Space Grotesk para la interfaz (pedida por el spec) y Barlow Condensed para títulos, números y rótulos. Las dos se sirven desde npm con @fontsource y no dependen de Google Fonts en runtime.
- **Íconos**: lucide-react en lugar de emojis.

## Qué apliqué de cada skill (jakubkrehel/skills)

**better-colors**
- Las rampas son OKLCH de 12 pasos por rol (modelo Radix), generadas con culori en `scripts/gen-tokens.ts` y no a ojo.
- La neutral es fría (tono 262, croma baja). Además hay una rampa de acento azul, cuyo paso 9 es exactamente `#2563eb` en claro y `#4a80f0` en oscuro, y rampas de estado: éxito, aviso, peligro y oro.
- Hay dos niveles de tokens: primitivas (`--accent-9`) y semánticos (`--color-accent-solid`, `--color-text-secondary`…). Los componentes usan solo los semánticos.
- El contraste de 44 pares renderizados se mide en los dos temas (`docs/contrast-report.txt`) y el script falla si alguno no llega a 4.5:1 en texto o a 3:1 en bordes y foco.
- La medición encontró que el blanco sobre `#4a80f0` daba 3.73:1. Por eso, en oscuro, el texto sobre el acento pasa a tinta y queda en 5.22:1.
- "En vivo" tiene su propio rol de color (`--color-live-*`) y no usa el de peligro.
- Un solo mecanismo de tema: `data-theme` en `<html>`.

**better-typography**
- La escala tiene roles con tamaño, interlineado y peso, en `rem`, con interlineado sin unidad.
- Marcadores, puntos, contadores y columnas numéricas usan `tabular-nums`.
- Los inputs van a 16px para que iOS no haga zoom.
- Títulos con `text-wrap: balance` y párrafos con `pretty`.
- El suavizado de fuentes se define una sola vez en la raíz.

**better-ui**
- Las superficies usan sombras en capas en lugar de bordes de profundidad, con `border: transparent` para el modo de colores forzados.
- Los radios son concéntricos: 10 para controles y 16 para tarjetas.
- Los hovers quedan detrás de `@media (hover: hover)`.
- Los diálogos llevan `overscroll-behavior: contain`.
- Los íconos usan `currentColor` y el trazo sigue al peso del texto.

**better-layout**
- Es mobile-first, con barra inferior en mobile y sidebar desde 60rem.
- Se usan propiedades lógicas.
- Las filas de selectores y pestañas se desvanecen en el borde, para que se note que hay más contenido al costado.
- La barra "Guardar N pronósticos" queda pegada en el flujo de la página.
- `scroll-padding` evita que el foco quede debajo de la barra de navegación o de la de guardado.
- La tabla de posiciones scrollea dentro de su propia región si no entra.

**better-motion**
- Las transiciones son sobrias: el botón se achica a 0.96 al tocarlo, el toast entra con opacidad y 8px, el diálogo escala de 0.98 y el ícono de copiar hace un cross-fade.
- Se animan solo las propiedades que cambian.
- Las transiciones se apagan durante el cambio de tema.
- Todo movimiento queda detrás de `prefers-reduced-motion: no-preference`, incluido el pulso del punto "en vivo".

**better-accessibility**
- Las áreas táctiles son de 44px: steppers, pestañas, navegación y switches.
- El foco es un anillo visible de 2px con 3:1 medido.
- Hay un link para saltar al contenido.
- Los diálogos son `<dialog>` nativos (atrapan el foco, se cierran con Escape y tienen nombre accesible).
- Todo control tiene label. Los errores van junto al campo, con `aria-describedby`, y el foco salta al primer campo inválido.
- Hay una región `role="status"` siempre montada para "guardado" y los toasts. Los errores no desaparecen solos.
- El estado nunca depende solo del color: siempre hay ícono o texto.

**better-writing**
- El tono es rioplatense, con voseo ("Pronosticá", "Unite", "Guardá").
- Los botones empiezan con un verbo y nombran lo que hacen ("Guardar 3 pronósticos", "Quitar a Carlos M.", "Borrar grupo").
- Las confirmaciones destructivas nombran el objeto y la consecuencia.
- Los errores dicen cómo arreglarlo ("Usá de 3 a 24 letras minúsculas…") y no usan "Oops".
- Los plurales salen de `Intl.PluralRules` y las fechas de `Intl` en hora de Montevideo.
- Los estados vacíos dicen qué hacer después.

## Revisión final (better-interface)

Un revisor independiente aplicó `better-interface` sobre Inicio, Partidos, Grupo y ajustes, Crear grupo, Login, Perfil y Admin torneo. Probó claro y oscuro, anchos de 320 y 390px, teclado y texto al 200%. Encontró 15 problemas y los corregí todos:

- **Foco tapado por barras fijas**: ahora se usa `scroll-padding`.
- **Nombres de equipos truncados sin forma de verlos completos**: ahora se parten en varias líneas, y los steppers se compactan con container query.
- **Tabla, formularios y navegación al 200%**: la tabla scrollea en su propia región y los formularios y la navegación pasan a varias líneas.
- **Pestañas de fase sin pista de que hay más**: tienen el mismo desvanecido en el borde que el selector de torneo.
- **Diálogos de confirmación sin nombre accesible**: se resolvió con `useId`.
- **Estado seleccionado solo por color en oscuro**: ahora el segmentado y el torneo activo tienen un anillo de acento.
- **Pronóstico incompleto sin decir cuál era**: ahora el aviso aparece en la tarjeta, la barra nombra el partido y ya no muestra "Guardar 0".
- **Steppers que no se anunciaban**: se anuncian, y la región de estado queda siempre montada.
- **Doble envío al guardar**: está bloqueado.
- **Errores sin `aria-describedby` y sin mover el foco**: ahora tienen las dos cosas.
- **Mensajes de error en crudo**: se traducen a mensajes en español.
- **Rojo de peligro usado para "en vivo"**: ahora hay un token propio.
- **Botón de ícono deshabilitado que parecía activo**: tiene su estilo de deshabilitado.
- **Links metidos dentro de los encabezados**: se sacaron.
- **Movimiento del switch**: queda detrás de `prefers-reduced-motion`.

Lo que no se verificó: lector de pantalla real, colores forzados y RTL.
