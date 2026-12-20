---
name: grafana-plugin-build
description: Build a Grafana plugin (frontend with webpack and Go backend with mage when present). Use when asked to build, rebuild, or package a Grafana plugin repository.
---

# Build Grafana Plugin

Запускай из корня репозитория плагина.

## Шаги

1. Определи пакетный менеджер: поле `packageManager` в `package.json`, иначе lock-файл (`pnpm-lock.yaml` → pnpm, `yarn.lock` → yarn, иначе npm):

   ```bash
   PKG_MANAGER=$(
     if grep -q '"packageManager"' package.json 2>/dev/null; then
       grep '"packageManager"' package.json | sed -E 's/.*"packageManager" *: *"([^@]+).*/\1/'
     elif [ -f "pnpm-lock.yaml" ]; then
       echo "pnpm"
     elif [ -f "yarn.lock" ]; then
       echo "yarn"
     else
       echo "npm"
     fi
   )
   ```

2. Проверь, есть ли бэкенд:

   ```bash
   HAS_BACKEND=$(grep -c '"backend" *: *true' src/plugin.json || true)
   ```

3. Если в репозитории есть `.config/AGENTS/instructions.md` — прочитай его. Никогда не изменяй файлы внутри `.config/`.

4. Собери фронтенд:

   ```bash
   ${PKG_MANAGER} run build
   ```

   Если сборка упала — остановись и покажи ошибку пользователю.

5. Если `HAS_BACKEND` не равно нулю — собери бэкенд через `mage` (SDK Grafana):

   ```bash
   mage -v
   ```

   - Если `mage` не установлен — остановись и скажи пользователю:
     `go install github.com/magefile/mage@latest`
   - Если сборка упала — остановись и покажи ошибку.
   - После успешной сборки выдай права на исполнение бинарникам в `dist/`:

     ```bash
     chmod 0755 dist/gpx_*
     ```

6. В финальном ответе перечисли, что собрано (фронтенд/бэкенд) и какие артефакты появились в `dist/`.
