---
target: página de inicio, vista móvil y desktop
p3_count: 13
url: 
pr: 
title: "Copiloto Financiero"
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 4
p2_count: 13
heuristics: [{"n":1,"score":3},{"n":2,"score":2},{"n":3,"score":3},{"n":4,"score":2},{"n":5,"score":2},{"n":6,"score":2},{"n":7,"score":3},{"n":8,"score":2},{"n":9,"score":3},{"n":10,"score":3}]
target_identity: "file:/home/user/Copiloto-financiero/src/pages/Inicio.jsx"
target_fingerprint: "sha256:47e92674015014c2d87eafbbed4050d20b4e70459d84161ef44be94ad94caaeb"
target_path: /home/user/Copiloto-financiero/src/pages/Inicio.jsx
timestamp: 2026-12-28T00-41-35Z
slug: src-pages-inicio-jsx
---
# Critique de Inicio, móvil y desktop

Inicio obtiene **25 de 40** (aceptable): el celular está bien encaminado y el desktop es la misma columna estirada. Lo primero por corregir son cuatro problemas P1, y ninguno impide usar la app.

## Qué funciona

- **La tarjeta verde decide rápido.** Un número, un botón y la cuenta explicada en palabras, visible sin bajar incluso a 320 px.
- **"Ritmo del mes" es una buena idea.** Compara tu gasto con lo que tocaría hoy, en vez de imponer un límite diario.
- **La identidad es propia.** Los colores, el robot, "¿Puedo comprarlo?" y el dólar por banco no parecen de otra app. Lo genérico son las tres tarjetas del mes y la pila de tarjetas iguales.

## Prioridades

1. **"Disponible para gastar" contradice a "¿Puedo comprarlo?" (F1, P1, ambas vistas).** Con Bs 4.650 disponibles, una compra de Bs 200 responde "Conviene esperar". Además, la reserva baja de 5.900 a 4.450 por esa compra: el "antes" no se limita al dinero disponible y el "después" sí. Pasa cuando hay ahorros anotados a mano, sin cuenta de Ahorros. Arreglo: calcular ambos igual y, si la reserva ya estaba corta, decirlo así.
2. **El precio se sale del formulario de compra (F3, P1, móvil).** A 390 px queda a 5 px del borde y a 320 px se corta. Arreglo: permitir que el campo del nombre se encoja y apilar los campos en pantallas angostas.
3. **Los montos del mes se parten en dos líneas (F5, P1, móvil y tablet).** "Bs 4.000,00" se ve como "Bs 4.000" y ",00" a 375 px o menos; a 390 px pasa con Bs 12.500,00. Arreglo: una lista de tres filas en celular y no cortar números.
4. **Al pasarte del plan, la ayuda desaparece (F4, P1, ambas vistas).** Con 900 gastados de 550, no dice que te pasaste por Bs 350, la barra se ve igual que al 101 % y se oculta el consejo. Arreglo: decir el exceso y ofrecer un siguiente paso.
5. **El desktop no aprovecha el ancho (F11, P2, desktop).** El botón principal mide 904 px y el dólar empieza en y=982, fuera de una pantalla de 900. Arreglo: dos columnas, con saldo y mes a la izquierda, y ritmo y próximos pagos a la derecha.

## Puntaje por criterio

| Criterio (heurísticas de Nielsen) | Nota de 4 | Qué la sube |
|---|---|---|
| Estado visible | 3 | F4, F6, F13 |
| Lenguaje del usuario | 2 | F1, F2, F9, F10 |
| Control y libertad | 3 | F14 |
| Consistencia | 2 | F1, F14, F17, F18 |
| Prevención de errores | 2 | F1, F3, F5 |
| Reconocer antes que recordar | 2 | F2, F7, F8 |
| Eficiencia | 3 | F11, F14 |
| Diseño minimalista | 2 | F5, F11, F12, F15 |
| Recuperación de errores | 3 | F6, F7 |
| Ayuda | 3 | F16 |

## Quién la pasa peor

- **Quien recién empieza:** lee "Vas bien" sin haber anotado nada (F6) y ve cuatro botones para registrar (F12).
- **Quien usa el celular con una mano:** el robot le dice qué hacer sin darle un botón (F7), y al cerrar el registro ya no está en Inicio (F14).
- **Quien usa teclado o ve poco:** el foco queda detrás de la barra inferior (F21) y "Débil" casi no contrasta (F19).

## Todos los hallazgos

Son 30: 4 P1, 13 P2 y 13 P3. P1 dificulta el uso, P2 molesta y P3 es pulido.

| ID | Nivel | Vista | Qué pasa | Arreglo |
|---|---|---|---|---|
| F1 | P1 | Ambas | El disponible contradice a "¿Puedo comprarlo?" | Misma base antes y después; avisar si la reserva ya estaba corta |
| F3 | P1 | Móvil | El precio se sale del formulario de compra | Campos que se encogen; una columna bajo 360 px |
| F4 | P1 | Ambas | Al exceder el plan no se dice cuánto ni qué hacer | "Te pasaste por Bs 350" y un siguiente paso |
| F5 | P1 | Móvil y tablet | Los montos del mes se parten; también a 768 px | Lista de tres filas; no cortar números |
| F2 | P2 | Ambas | "Balance" resta la tarjeta de crédito y el saldo de arriba no; no se explica | Nombrar la tarjeta en la nota del balance |
| F6 | P2 | Ambas | "Vas bien" sin ningún movimiento registrado | Estado neutro "Aún sin datos" |
| F7 | P2 | Ambas | El robot da una instrucción sin botón y repite la tarjeta de abajo | Un botón por mensaje |
| F8 | P2 | Ambas | "Próximos pagos" muestra 4 y omite el resto sin avisar | "4 de 5", total y enlace |
| F9 | P2 | Ambas | "Alimentación: 280% más. Bs 150 frente a Bs 570" se lee al revés | "Gastaste Bs 570, Bs 420 más que en noviembre" |
| F10 | P2 | Ambas | "Confianza media" y "Fórmula" no se explican | Decir por qué; usar "Cómo se calcula" |
| F11 | P2 | Desktop | Es la columna del celular estirada | Dos columnas; botón a su tamaño |
| F12 | P2 | Ambas | Cuatro botones de registrar para un usuario nuevo | Quitar el recordatorio hasta completar los primeros movimientos |
| F13 | P2 | Ambas | Si no hay variación, no se dice | "Igual que noviembre" o "Sin comparación" |
| F14 | P2 | Ambas | El botón principal te saca de Inicio; el del recordatorio no | Registrar en la misma pantalla |
| F15 | P2 | Móvil | La cotización se ve más grande (24 px) que tus ingresos y gastos (14 px) | Unos 18 px y al menos 16 px |
| F19 | P2 | Ambas | "Débil" tiene contraste 2,67:1; se necesita 4,5:1 | Usar el ocre oscuro para texto |
| F21 | P2 | Móvil | El foco del teclado queda detrás de la barra inferior | Margen de desplazamiento inferior |
| F16 | P3 | Ambas | La guía menciona "Dinero disponible", que no existe | Reescribirla con lo que hay en pantalla |
| F17 | P3 | Ambas | Tres estilos distintos de borde y sombra | Un solo estilo |
| F18 | P3 | Ambas | El botón principal cambia de color: miel o negro | Fijar una regla |
| F20 | P3 | Desktop | "Evalúa una compra antes" tiene contraste 4,36:1 | Subir la opacidad del texto |
| F22 | P3 | Móvil | Zonas táctiles menores a 44 px: engranaje, Cuentas, dolar_tracking | Agrandarlas |
| F23 | P3 | Móvil | El texto de "Ver más de tu mes" toca el borde | Espacio vertical |
| F24 | P3 | Ambas | La barra del ritmo da un valor inválido a lectores de pantalla | Limitarlo y describir el exceso |
| F25 | P3 | Ambas | Un lector de pantalla puede no anunciar el veredicto de compra | Región de aviso siempre presente |
| F26 | P3 | Ambas | Emojis y franja lateral en el consejo; el resto usa íconos | Ícono con fondo suave |
| F27 | P3 | Móvil | El menú de usuario no responde a las flechas (visto solo en código) | Completarlo o simplificar sus roles |
| F28 | P3 | Ambas | "Completa tus primeros movimientos" no es un título real | Usar un encabezado |
| F29 | P3 | Desktop | Los títulos de tarjetas vecinas no se alinean | Altura mínima de cabecera |
| F30 | P3 | Móvil | "Actualizado hoy" queda 3 px más abajo que "Dólar en bancos" | Alinear a la misma línea |

## Cómo se revisó

- Hubo dos revisiones independientes, una de diseño y otra con el detector de Impeccable y mediciones, con datos de ejemplo y no con cuentas reales.
- Se vieron pantallas de 320, 390 y 1440 px, en tema claro y oscuro, como usuario con un mes de datos y como usuario nuevo. El desborde de los montos se midió también a 360, 375 y 768 px.
- El detector marcó también el fondo crema y el rebote del robot. Son decisiones de estilo de la marca, no defectos. Otros avisos venían de la animación de arranque y del enlace para saltar al contenido.
- No se probó en un iPhone real ni con sesión de Google iniciada.
