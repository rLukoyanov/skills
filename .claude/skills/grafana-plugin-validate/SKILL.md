---
name: grafana-plugin-validate
description: Validate a Grafana plugin with the official Grafana plugin validator. Use when asked to validate, lint, check, or prepare a Grafana plugin for publishing.
---

# Validate Grafana Plugin

Запускай из корня репозитория плагина.

## Шаги

1. Проверь, доступен ли `npx` (предпочтительно) или `docker` (запасной вариант):

   ```bash
   RUN_ENGINE=$(command -v npx >/dev/null 2>&1 && echo "npx" || (command -v docker >/dev/null 2>&1 && echo "docker" || echo "none"))
   ```

   Если `RUN_ENGINE=none` — остановись и сообщи: «Neither npx nor docker is installed. Please install Node.js (for npx) or Docker to run the plugin validator.»

2. Извлеки ID плагина из `src/plugin.json` (или `plugin.json`) и очисти его до допустимых символов:

   ```bash
   PLUGIN_ID=$(grep '"id"' src/plugin.json | sed -E 's/.*"id" *: *"(.*)".*/\1/' | tr -cd 'a-zA-Z0-9._-')
   ```

3. Собери плагин — используй скилл `grafana-plugin-build` (фронтенд и бэкенд, если он есть).

4. Упакуй `dist/` в zip с таймстампом:

   ```bash
   TIMESTAMP=$(date +%Y%m%d-%H%M%S)
   ZIP_NAME="${PLUGIN_ID}-${TIMESTAMP}.zip"
   cp -r dist "${PLUGIN_ID}"
   zip -qr "${ZIP_NAME}" "${PLUGIN_ID}"
   rm -rf "${PLUGIN_ID}"
   ```

5. Запусти валидатор:

   Для `npx`:

   ```bash
   npx --cache .cache/npm -y @grafana/plugin-validator@latest -jsonOutput "$ZIP_NAME"
   ```

   Для `docker`:

   ```bash
   docker run --pull=always \
     -v "${PWD}/${ZIP_NAME}:/archive.zip:ro" \
     grafana/plugin-validator-cli -jsonOutput /archive.zip
   ```

6. Разбери JSON-вывод и резюмируй:
   - сколько ошибок, предупреждений и успешных проверок;
   - каждую ошибку: заголовок, детали и конкретное предложение по исправлению;
   - каждое предупреждение: заголовок, детали и предложение по исправлению.

7. Сообщи пользователю имя созданного zip-файла и предложи удалить его вручную, когда он будет не нужен. Не удаляй zip самостоятельно.
