# Code Changes Accordion

GUI-плагин для OpenCode Desktop: показывает изменения кода под каждым завершённым ответом ассистента в виде аккордеонов.

- Один аккордеон на изменённый файл: путь, `+added −deleted`, при раскрытии — inline unified diff (`ui.diffView`).
- Источник данных: `GET /api/session/:id/diff?from=<user message id>` — дифф конкретного хода (в git-репозиториях).
- Если сессия вне git-репозитория, плагин берёт патчи из `metadata.files` инструментов `edit`/`write` этого хода (через `GET /api/session/:id/message`).
- Контракт GUI-плагина: `1.22`.

## Установка

Добавь абсолютный путь к папке плагина в `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": [
    "/absolute/path/to/skills/plugins/code-changes-accordion"
  ]
}
```

Открой **Settings › Extensions › Plugins**, включи **Code Changes Accordion** и нажми **Reload**, если плагин не подхватился сразу.
