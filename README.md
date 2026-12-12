# Fiesta XP

App móvil para un grupo de amigos: se entra con un enlace, se canjean las copas de la noche con foto, se gana XP, se sube de rango y se compite en un ranking. El texto de la interfaz está en español (España).

Bebe con responsabilidad.

## Qué necesitas en Vercel (plan Hobby)

Dos variables de entorno, nada de servicios de pago:

| Variable | Para qué |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob. Ahí van las cuentas, los canjeos, los votos y las fotos. |
| `SESSION_SECRET` | Firma la cookie de sesión. Mínimo 32 caracteres. |

Genera el secreto en tu máquina:

```bash
openssl rand -base64 32
```

Hay una plantilla en `.env.example`.

## Desplegar

1. Sube este repositorio a GitHub (la rama `main`).
2. En Vercel, **Add New Project** e importa el repo. El preset es Next.js; el comando de build es `npm run build`. No hace falta cambiar el directorio de salida.
3. En el proyecto de Vercel abre **Storage → Create → Blob** (o conecta un Blob store que ya tengas). Al conectarlo al proyecto, Vercel crea `BLOB_READ_WRITE_TOKEN`.
4. En **Settings → Environment Variables** añade `SESSION_SECRET` para Production (y Preview, si quieres que las previews inicien sesión).
5. Lanza el deploy. Cuando termine, abre la URL en el móvil y, en el navegador, **Añadir a pantalla de inicio**. El manifest y los iconos ya van en la app.

Si el deploy falla por un secreto o por el Blob, el arreglo está en el panel de Vercel. No hace falta otra base de datos ni un cron.

## Probar en local

```bash
npm install
cp .env.example .env.local
# rellena SESSION_SECRET; el token puedes dejarlo vacío
npm run dev
```

Sin `BLOB_READ_WRITE_TOKEN`, `next dev` guarda los datos en la memoria del proceso: sirven para mirar la interfaz y se pierden al parar el servidor. En producción (`next start` o Vercel) esa memoria no se usa. Si falta el token, la API responde que hay que configurarlo.

```bash
npm test
npm run build
```

## Cómo se guardan los datos

El Blob store de Vercel es **público o privado para siempre**, según se cree. Esta app funciona con un store **público** (el de `fiesta-xp-blob`). Todo `put` usa `access: 'public'`. Un store público rechaza las lecturas `private` con `400 Bad Request`, y también rechaza `cache=0`, que es la única forma del SDK de saltarse la CDN.

Los JSON (cuentas, con el hash de la contraseña, canjeos, votos, anulaciones) no van en una ruta adivinable. Cuelgan de un prefijo `d/<hmac>` calculado con HMAC-SHA256 a partir de `SESSION_SECRET`. Esas URLs no se envían al cliente. Si cambias `SESSION_SECRET`, la app deja de ver los datos antiguos: siguen en el store, bajo el prefijo viejo.

| Ruta lógica | Qué es |
| --- | --- |
| `users/<id>/<versión>.json` | Cuenta. Cada cambio es un blob nuevo; `list()` (la API, no la CDN) elige el más reciente y borra el anterior. Así no se lee una versión caducada. |
| `usernames/<nombre>.json` | Candado del nombre, un solo blob, sin sobrescribir. La existencia se mira con `head()`. |
| `claims/<id>/<versión>.json` | Un canjeo. Igual que las cuentas: versión nueva en cada cambio. |
| `votes/<claimId>/<voterId>/<versión>.json` | Un voto. |
| `annulments/<claimId>.json` | Anulación de un canjeo. Un blob propio, sin tocar el canjeo a la vez que otra persona. |
| `mvp-pending/<userId>.json` | Como mucho un MVP pendiente por persona. |
| `bootstrap/admin.json` | Lo crea quien se registra primero y así queda como admin. |
| `images/<userId>/<uuid>.jpg` | Foto. URL pública. El UUID no se puede adivinar. |

El XP es la suma de canjeos aprobados que no estén anulados, más el bonus de relación. Hay una caché en memoria de unos 10 segundos por instancia.

Las fotos se reducen en el móvil (lado máximo 1280 px, JPEG) antes de subirlas. El servidor rechaza lo que no sea JPG, PNG o WebP y lo que pase de 4,5 MB.

## Highlights

En **Noches** cualquiera sube fotos y vídeos de la salida. Una noche va de las 10:00 a las 09:59 del día siguiente, hora de Madrid: lo de las 23:00 del sábado y lo de las 02:00 del domingo es la misma «Noche del sábado». La hora sale del EXIF de la foto si existe; si no, de la fecha del archivo. Se puede corregir la noche antes de subir, y también moverla después.

Los vídeos no pasan por la función de Vercel (el cuerpo se corta cerca de 4,5 MB). El navegador los sube directo a Blob con un token que solo se da si hay sesión, y solo acepta MP4, MOV o WebM de como mucho **50 MB**. En el móvil, además, se rechazan los de más de **60 s**. En el servidor, MP4 y MOV se vuelven a medir. Las fotos se comprimen como el resto. Cada highlight es su propio JSON bajo el prefijo secreto.

En local, sin token de Blob, el vídeo se guarda en la memoria del proceso para poder probar. En Vercel hace falta el token.

## Panel admin

Quien se registra el primero es admin. Desde **Admin** puede anular un canjeo (deja de sumar XP y desaparece del muro), cerrar un MVP en votación, cambiar la contraseña de alguien, dar o quitar admin y borrar una cuenta. Siempre tiene que quedar al menos un admin. La API lo comprueba en el servidor: entrar a `/admin` sin serlo no sirve.

## Reglas de juego

- Cerveza 10 XP, chupito 15, cubata 25, lío 100, MVP 300. En copas y líos se puede poner cantidad (hasta 10) con una foto. El MVP es uno, con hasta 4 fotos, y no suma hasta que sale la votación.
- El lío no se puede canjear estando en relación.
- El MVP lo votan los demás (quien lo pide no vota). Se acepta cuando los votos a favor llegan al 50 % de la gente registrada, sin contar a quien lo pide. Se rechaza si ya no se puede llegar a ese 50 %, o a las 48 h. Si todavía no hay nadie más registrado, se queda pendiente y a las 48 h se rechaza. No hay cron: se cierra la próxima vez que alguien abre la app o vota.
- En relación se elige a otra persona registrada. Las dos fichas quedan enlazadas, con un corazón en el ranking. El bonus es 20 XP por cada semana completa desde la fecha de inicio. Al quitar la relación el bonus se para (no se guarda lo ya «ganado»).
- Rangos, de 0 a 6500 XP: Novato de Botellón, Colega de Previa, Catador de Chupitos, Artista del Cubata, Alma de la Pista, Imán de la Noche, VIP del After, Ídolo del Garito, Leyenda de la Noche, Rey de la Discoteca.

La sesión es una cookie `HttpOnly` firmada con `jose` (30 días). Sin sesión solo se abren entrar y registrarse.

## Límites que conviene conocer

- Vercel Blob en Hobby tiene cuota gratuita. Muchas fotos durante meses pueden acercarse a ese tope; se mira en el panel de Storage.
- El cuerpo de una petición en Vercel ronda los 4,5 MB. Por eso la foto se comprime antes.
- No hay correo: no se puede recuperar la contraseña. Quien la olvide necesita que alguien con acceso al Blob borre su `users/<id>.json` y su `usernames/<nombre>.json`, y se registre otra vez.
- El cierre del MVP y el bonus semanal no usan un reloj externo. Ocurren cuando la app lee los datos.
- El límite de intentos es ligero: dos peticiones en el mismo instante pueden colarse una de más.
- Pensada para un grupo de unas 5 a 30 personas. Cada canjeo es un blob, así que un muro de miles de fotos se vuelve lento al listar.
- Algunas fotos HEIC del iPhone no se pueden leer en todos los navegadores. En ese caso, prueba con JPG.
- Las fotos son públicas y la ruta lleva un UUID. Los JSON también están en el store público, pero bajo un prefijo que sale de `SESSION_SECRET` y que el cliente no recibe. Quien no tenga el secreto no puede pedir esas URLs.
- No rotes `SESSION_SECRET` si ya hay cuentas: el prefijo cambia y la app no las encuentra.
