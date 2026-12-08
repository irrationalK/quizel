# Quizel

Live-Quiz für den Matheunterricht: Lehrkraft am Beamer, Schülerinnen und Schüler per QR-Code am Smartphone.
Die verbindliche Spezifikation steht in [`CLAUDE.md`](./CLAUDE.md).

## Entwicklung

```bash
npm install
cp .env.example .env.local   # Supabase-URL und anon-Schlüssel eintragen
npm run dev
```

| Befehl              | Zweck                          |
| ------------------- | ------------------------------ |
| `npm run dev`       | Entwicklungsserver             |
| `npm test`          | Unit-Tests (vitest)            |
| `npm run lint`      | Lint (oxlint)                  |
| `npm run format`    | Formatieren (Prettier)         |
| `npm run typecheck` | TypeScript prüfen              |
| `npm run build`     | Produktions-Build nach `dist/` |

Der Style-Guide mit allen Grundkomponenten liegt unter `#/styleguide`.

## Supabase

- Projekt in der Region **Frankfurt (eu-central-1)**.
- Migrationen liegen in `supabase/migrations/` und werden nur ergänzt, nie geändert.
  Einspielen per Supabase-CLI (`supabase db push`) oder den Inhalt im SQL-Editor ausführen.
- Im Frontend nur die öffentliche URL und der anon-/publishable-Schlüssel – **nie** der `service_role`-Schlüssel.

## Deployment (GitHub Pages)

1. Repository → Settings → Pages → Source: **GitHub Actions**.
2. Repository → Settings → Secrets and variables → Actions → **Variables**:
   `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`.
3. Jeder Push auf `main` prüft (Lint, Format, Tests), baut und veröffentlicht die App unter
   `https://irrationalk.github.io/quizel/`. Pull Requests werden nur geprüft.
