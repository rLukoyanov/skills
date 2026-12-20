# Code Changes Accordion

GUI-плагин для OpenCode Desktop: показывает изменения кода под каждым завершённым ответом ассистента в виде аккордеонов.

- Карточка на `surface-1` с рамкой и скруглением; в шапке — счётчик файлов и цветные `+added` / `−removed`.
- Один аккордеон на изменённый файл: путь, `+added −deleted`, при раскрытии — diff в отдельной рамке `bg-base`: добавления подсвечены `status-success-bg` / `status-success`, удаления — `status-danger-bg` / `status-danger`, контекст — `text-base`, хунки — `text-faint`.
- Нативный `ui.diffView` не используется, потому что на кастомных патчах он падал с `index_out_of_bounds` в `rune-kit-core/src/diff/view.rs`.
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
