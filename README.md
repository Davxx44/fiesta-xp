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

Cada cosa es su propio blob. No hay un JSON único que se lea, se modifique y se vuelva a escribir (eso se pisa cuando dos personas canjean a la vez).

| Ruta | Qué es |
| --- | --- |
| `users/<id>.json` | Cuenta. Contraseña con bcrypt. Blob privado. |
| `usernames/<nombre>.json` | Candado del nombre, sin sobrescribir. Así no hay dos «Ana». |
| `claims/<id>.json` | Un canjeo. |
| `votes/<claimId>/<voterId>.json` | Un voto. Se puede cambiar mientras la votación sigue abierta. |
| `mvp-pending/<userId>.json` | Como mucho un MVP pendiente por persona. |
| `ratelimit/<cubo>.json` | Ventana corta de intentos. |
| `images/<userId>/<uuid>.jpg` | Foto de perfil o prueba. Blob público, ruta imposible de adivinar. |

El XP no se guarda en un contador. Se suma al vuelo: canjeos aprobados más el bonus de relación. El ranking sale de listar usuarios y canjeos. Hay una caché en memoria de unos 10 segundos por instancia; cada escritura la tira.

`put` usa `addRandomSuffix: false`. Los candados de nombre y de MVP van con `allowOverwrite: false`. El resto de actualizaciones pisa el blob de esa persona o de ese canjeo, no un archivo compartido.

Las fotos se reducen en el móvil (lado máximo 1280 px, JPEG) antes de subirlas. El servidor rechaza lo que no sea JPG, PNG o WebP y lo que pase de 4,5 MB.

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
- Las fotos públicas no piden cookie. La ruta lleva un UUID. Las cuentas, con el hash de la contraseña, son blobs privados y solo las lee el servidor.
