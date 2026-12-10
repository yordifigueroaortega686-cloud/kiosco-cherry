# Kiosco Cherry

Sistema web de venta en línea de golosinas y alimentos, carrito, pagos, control de stock y panel de administración, diseñado para ejecutarse y desplegarse en **Cloudflare Workers + D1**.

## Arquitectura y Stack

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (servido como Static Assets de Cloudflare Workers).
- **Backend API:** Hono sobre **Cloudflare Workers** (`src/worker/index.ts`), 100 % compatible con el runtime edge (`nodejs_compat`, Web Crypto API).
- **Base de datos:** **Cloudflare D1** (SQLite en el borde) configurada en `cloudflare.config.ts` con migraciones en `migrations/0001_init.sql`.

## Puertos configurados

| Servicio | Puerto | Dirección local | Uso |
| --- | --- | --- | --- |
| Vite + `@cloudflare/vite-plugin` | `5173` | `http://127.0.0.1:5173` | Desarrollo local (Frontend + API Worker + D1 local integrados) |
| Vite Preview | `4173` | `http://127.0.0.1:4173` | Vista previa del build |
| Cloudflare Producción | `443` | `https://*.workers.dev` | Tráfico HTTPS en producción |

## Desarrollo local

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Configurar variables locales (ya existe `.dev.vars` para pruebas locales con `ADMIN_PIN=1234`; está excluido en `.gitignore`):
   ```bash
   cp .dev.vars.example .dev.vars
   ```
3. Aplicar migraciones a la base D1 local:
   ```bash
   npm run db:migrate:local
   ```
4. Iniciar el servidor de desarrollo en el puerto `5173`:
   ```bash
   npm run dev
   ```

## Despliegue en Cloudflare

1. Inicia sesión en Cloudflare CLI (`cf`):
   ```bash
   npx cf auth login
   ```
2. Crea la base de datos D1 en tu cuenta y reemplaza el `id` en `cloudflare.config.ts` y `package.json`:
   ```bash
   npx cf d1 create --name kiosco-cherry-db
   ```
3. Aplica las migraciones en tu base D1 remota (reemplazando `TU_DATABASE_ID` por el UUID que devolvió el paso anterior, sin `<` ni `>`):
   ```bash
   npx cf d1 migrations apply TU_DATABASE_ID
   ```
4. Despliega por primera vez pasando tus secretos (`ADMIN_PIN` y `SESSION_SECRET`) con `--secrets-file` (puedes usar `.dev.vars` para pruebas o crear un archivo `.env.production` excluido de Git):
   ```powershell
   npx cf deploy --secrets-file .dev.vars
   ```
   Luego, si quieres cambiar el PIN o la clave en producción sin volver a usar archivo, usa:
   ```powershell
   npx wrangler secret put ADMIN_PIN --name kiosco-cherry
   npx wrangler secret put SESSION_SECRET --name kiosco-cherry
   ```

## Subir a GitHub y CI/CD automático

El proyecto incluye el workflow [.github/workflows/deploy.yml](.github/workflows/deploy.yml) para validar tipos/build y desplegar automáticamente a Cloudflare al hacer `push` a `main` (agrega `CLOUDFLARE_API_TOKEN` en *Settings → Secrets and variables → Actions* de tu repo en GitHub).

1. Crea un repositorio vacío en GitHub (por ejemplo `kiosco-cherry`).
2. Conecta el remoto y sube la rama `main`:
   ```bash
   git remote add origin https://github.com/TU_USUARIO/kiosco-cherry.git
   git push -u origin main
   ```

## DNS y Dominio propio en Cloudflare

Actualmente la aplicación corre en el subdominio oficial de Cloudflare Workers:
- Producción: `https://kiosco-cherry.yordifigueroaortega686.workers.dev`

Si deseas usar un dominio propio (por ejemplo `kioscocherry.com`):
1. Agrega tu dominio en Cloudflare y apunta sus servidores DNS (nameservers).
2. Añade `domains: ["kioscocherry.com"]` dentro de `worker` en `cloudflare.config.ts`.
3. Vuelve a ejecutar `npx cf deploy`.
