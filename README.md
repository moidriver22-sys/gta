# Santa Cruz — Puerto Cabello

Juego 3D low-poly estilo GTA retro, hecho con Vite y Three.js.

```
npm install
npm run dev
```

## Módulos

| Archivo | Qué contiene |
| --- | --- |
| `src/map.js` | Plano de Santa Cruz: `CALZADAS`, `NODOS` (red de calles), hileras de casas, cancha, malecón, cerro, colisiones y luz |
| `src/obra.js` | Piezas para construir: `CASAS` (una función por cada casa de las fotos), rejas, techos, `fila()` y vegetación |
| `src/vehicles.js` | `CATALOGO` (modelos y física de cada moto o carro) y choques |
| `src/player.js` | Jugador y cámara |
| `src/police.js` | PoliCarabobo: sospecha, estrellas, rondas, patrullas, oficiales a pie, arresto y armas (`FUEGO`: qué usan en cada nivel) |
| `src/party.js` | Las rumbas (`RUMBAS`): lugar, letrero, luces y bailarines |
| `src/npc.js` | La gente: rondas, bailes y reacciones (correr, agacharse, mirar, manos arriba, volver a lo suyo) |
| `src/trafico.js` | Carros, motos, bicis y autobuses: seguir al de adelante, rebasar, orillarse y reaccionar |
| `src/rutina.js` | Cuánta vida hay en cada sitio según la hora (`TABLA`) |
| `src/ambiente.js` | Gaviotas, perros, polvo, hojas y polillas |
| `src/mandados.js` | Mandados de los vecinos y carreras de mototaxi |
| `src/progreso.js` | Respeto (`NIVELES_RESPETO`), multas, cuentas y guardado de la partida |
| `src/characters.js` | Muñeco articulado y sus animaciones |
| `src/modelos.js` | Modelos 3D de motos y carros |
| `src/audio.js` | Mezcla general, ambiente de cada zona (`_ambiente`), pasos, sirenas, corneta y choques |
| `src/motores.js` | Sonido de cada motor (`PERFILES`), sintetizado o desde archivo |
| `src/minitecas.js` | Las tres minitecas (`MINITECAS`), cuál suena en cada rumba y en el celular, y su panel |
| `src/rumba.js` | El reproductor: pistas locales que rotan o `RITMOS` sintetizados |
| `src/puestos.js` | Puestos de comida (`PUESTOS`): despachar por turnos y llevar pedidos |
| `src/tratos.js` | Tratos discretos: proveedor, compradores (`COMPRADORES`) y medidor de discreción |
| `src/ui.js`, `src/style.css` | HUD, minimapa, portada |
| `src/textures.js` | Texturas dibujadas por código (friso, laja, bloque, asfalto, tierra, cancha…) y `aplicarTextura()` para tus fotos |
| `src/ciclo.js` | Reloj del juego, cielo, alumbrado y faros según la hora |
| `src/armas.js` | La Glock: sacar, apuntar, disparar, recargar y atracar |
| `src/contactos.js` | El Catire, La Morocha y El Químico: qué vende cada uno |
| `src/robrun.js` | Rob & Run: `GOLPES` (sitio, riesgo, paga), alarma, botín, huida y `ENTREGAS` |
| `src/movidas.js` | Panel Movidas: golpes, cártel y policía |
| `src/cartel.js` | Cárteles dentro de una sala: fundar, invitar, unirse y repartir |
| `src/turno.js` | Guardia de PoliCarabobo: tiempo, faltas, sirena, casos, cerrar el paso y arrestar |
| `src/carcel.js` | La Zulia: motivo, fianza y tiempo de encierro |
| `src/lugares.js`, `src/puerto.js` | Nombres de las zonas; Banco de Venezuela, Catania, La Zulia, Muelle Pesquero y letreros |
| `src/camionetas.js` | Pick-up, buseta y camión de reparto |
| `src/multiplayer.js`, `src/remotos.js` | Sala, red y los demás jugadores |
| `src/vestibulo.js`, `src/sala.js` | Lista de salas activas y panel de la sala |
| `src/voice.js` | Chat de voz |
| `src/consumo.js` | Bolsillo (plata, mangos, birras, chispas) y efectos de consumir |
| `src/mangos.js` | Matas de mango |
| `src/cancha.js`, `src/caida.js` | Básquet, fútbol y la mesa de caída (reglas en `Partida`) |
| `src/interiores.js` | Casas a las que se puede entrar |
| `src/barrio.js` | Aseo, autobuses, bicicletas, niños y vecinos con su cornetica |
| `src/voces.js` | Frases del DJ y los vecinos (`FRASES`) |
| `src/effects.js`, `src/input.js`, `src/utils.js` | Humo, cauchos y balas, teclado y ratón, utilidades |

## Controles

| A pie | | Manejando | | Siempre | |
| --- | --- | --- | --- | --- | --- |
| WASD / Shift | caminar / correr | WASD | manejar | K / G | Movidas (golpes, cártel, policía) / un golpe al azar o dejarlo |
| Espacio / C | saltar / agacharse | Espacio | freno de mano | T | adelantar la hora |
| E (o clic) | acción | Shift | caballito (KLR / DR) | Z | soltar el ratón para tocar los botones |
| Q | sacar o guardar la Glock | H / R | corneta / provocar | M | silenciar |
| Clic / clic derecho / R | disparar / apuntar / recargar | F | bajarse | Tab | ocultar ayuda |
| 1 / 2 / 3 | mango / birra / chispa | | | Esc | pausa |
| V / F | celebrar / subir a un vehículo | | | B | guía al puesto de comida más cercano |
| | | L | sirena (de guardia, en patrulla) | J | cártel, o aceptar la invitación |
| | | | | X | guía al próximo trato discreto |
| | | | | I | minitecas y música del celular |

Espacio (o correr de frente) pasa por encima de muros bajos. Agachado te ven menos y te tapan hasta los muros bajos. Si te agarran, Espacio repetido te suelta mientras tengas aire.

## Sospecha y estrellas

Lo menor (una birra, un choque, el hierro en la mano, un trato) solo llena la barra de sospecha, y solo si un policía lo ve. Baja sola, más rápido si te pierden de vista. Al llenarse sale la primera estrella. Disparar, atracar, robar un vehículo o atropellar a alguien frente a un policía la da de una vez; sin policía, depende de los testigos. Ajustes al inicio de `src/police.js` (`OJOS`, `OLVIDO`, `VISTA`, `ESCONDITE`, `FUEGO`).

La "chispa" es una sustancia inventada para el juego.

## En el teléfono

1. En la computadora: `npm run movil`. Imprime una dirección `Network: http://192.168.x.x:5173/`.
2. Abre esa dirección en el navegador del teléfono, conectado al mismo wifi. Si Windows pregunta, permite el acceso en redes privadas.
3. Pon el teléfono en horizontal y toca **Arrancar**.

En iPhone el navegador no permite pantalla completa a una página: usa Compartir > Agregar a inicio.

El botón **Instalar** de la portada (`src/instalar.js`) abre el diálogo del navegador en Android y PC, y en iPhone explica los pasos. No sale si el juego ya se abrió como app. El manifest y los íconos están en `public/`. No hay *service worker*: el juego instalado también necesita internet, y siempre abre la versión publicada.

- Izquierda: palanca. A fondo corre; en un vehículo dirige.
- Deslizar en cualquier otro lado gira la cámara (también mientras se dispara).
- Derecha: botones según lo que estés haciendo. **Acciones** abre todo lo del barrio; si algo queda lejos, lo marca en azul en el mapa.
- Junto al mapa: pausa, pantalla completa y mostrar u ocultar los controles.

Calidad (portada): **Ultra Fluido**, **Normal** y **Alto**. En teléfonos arranca en Ultra Fluido. Los valores están en `NIVELES`, en `src/calidad.js`.

Módulos: `calidad.js` (niveles), `tactil.js` (palanca y botones), `acciones.js` (menú Acciones), `pantalla.js` (giro y pantalla completa).

## Publicar

El juego sale en https://mkdir-santa-cruz-gta-cd-santa-cruz.vercel.app. Cada push a `main` lo publica solo.

```
npm run publicar -- "qué cambió"
npm run verificar
```

`publicar` compila, hace commit, sube a GitHub y espera hasta ver la versión nueva en la web. `verificar` solo compara lo publicado con tu último commit.

La portada y la pausa muestran abajo la fecha y el commit de la versión. Si el juego quedó abierto y ya salió otra, ahí mismo aparece un botón para actualizar. La caché está en `vercel.json`: todo se revalida al recargar, menos `assets/`, que cambia de nombre en cada versión.

`public/referencias/` no se sube a GitHub (está en `.gitignore`).

## Jugar con amigos y chat de voz

Hasta 6 personas por sala, con enlace o código. Supabase Realtime solo presenta a los jugadores (sin tablas);
las posiciones y la voz van directo entre los aparatos por WebRTC.

1. Copia `.env.example` como `.env` y pon la dirección y la clave pública (*anon* o *publishable*) del proyecto de Supabase.
2. En Vercel, agrega las mismas dos variables y vuelve a publicar.

### Voz entre casas y datos móviles (TURN)

Entre casas suele bastar con los STUN públicos, que ya vienen puestos. Si una red no acepta conexiones directas hace falta un servidor TURN:

1. Crea uno en un servicio de TURN y pon `VITE_TURN_URL`, `VITE_TURN_USERNAME` y `VITE_TURN_CREDENTIAL` en `.env` y en Vercel. Luego vuelve a publicar: se leen al compilar.
2. Para probarlo, abre el juego con `?relevo` en la dirección: todo pasa por el TURN, aunque los aparatos estén en la misma casa. En la lista de la sala debe decir «por relevo».

Esos datos quedan a la vista dentro de la página, así que el servicio debe tener la cuota limitada. Si a los 20 s no hay conexión con alguien, el juego lo avisa, sigue intentando y muestra su posición por el servidor; la causa sale en la consola con `[red]`.

Sin las variables de Supabase el juego funciona igual que siempre y no muestra nada de esto. El micrófono exige `https` (o `localhost`).

La lista de salas activas sale en **Jugar con amigos**. Quien crea la sala decide con «En la lista» si la ve cualquiera que abra el juego o si solo se entra con el código.

Los golpes, el cártel, la guardia y la cárcel viajan en una ficha que cada quien repite cada 5 s y que caduca a los 16 s: si alguien se desconecta, su golpe se borra solo. Hay guardia para la mitad de la sala como máximo. No hay servidor que arbitre: cada aparato revisa lo que recibe, pero alguien con el código modificado podría hacer trampa.

Teclas: `Y` hablar, `U` proximidad o banda, `O` mantener o abierto.

## Texturas reales

Pon `pared.jpg`, `asfalto.jpg` y `acera.jpg` en `public/texturas/`. Las que falten usan la textura dibujada por código.

## Audio propio

- `public/audio/motos/`: `calle_loop`, `alta_loop`, `carro_loop` (.wav, .mp3 u .ogg).
- `public/audio/rumba/mis_canciones/`: tus temas, para la Miniteca MoyC. El nombre del archivo es el que sale en pantalla.
- `public/audio/rumba/salsa_baul/` y `reggaeton_viejo/`: el audio propio de esas dos minitecas. Mientras estén vacías suenan `salsa_y_calle/` y `reggaeton/`. Licencias en `CREDITOS.md`.
- Las minitecas se cambian con `I`, en **Acciones** o en la mesa del DJ. Solo cambia lo que oye cada quien, no lo de toda la sala.

- `public/audio/armas/`, `public/audio/rumba/voces/` y `public/audio/rumba/cornetica/`: disparos, voces del DJ y los vecinos, y música de las corneticas. Los nombres están en el `LEEME.txt` de cada carpeta.

Si faltan, todo se sintetiza. Las voces usan las que tenga instaladas el navegador en español.

## Agregar un vehículo

Agrega una entrada a `CATALOGO` en `src/vehicles.js` y estaciónalo en `estacionar()`.

## Nota sobre la carpeta

La ruta actual contiene `&&`, y eso rompe los comandos `.cmd` de npm en Windows. Por eso los scripts
llaman a Vite con `node` directamente. Si renombras la carpeta (p. ej. `santa-cruz-gta`), todo sigue igual.
