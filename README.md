# Skills

Мои личные Agent Skills для Claude Code, OpenCode и Claude Managed Agents.

Каждый скилл — это директория с `SKILL.md` (YAML frontmatter + инструкции) в формате, который понимают Claude Code, OpenCode и Claude Managed Agents.

## Состав

| Скилл | Когда используется |
| --- | --- |
| [`ai-dev-issue`](.claude/skills/ai-dev-issue/SKILL.md) | Взять GitHub issue (например, с меткой `ai-dev`) и довести до PR: ветка, код, тесты, проверки, описание PR. |
| [`pr-review`](.claude/skills/pr-review/SKILL.md) | Ревью PR или локального диффа: баги, регрессии, тесты, безопасность, вердикт. |
| [`rust-workspace`](.claude/skills/rust-workspace/SKILL.md) | Изменения в Rust Cargo workspace: минимальный дифф, тесты, `cargo test` и `clippy`. |
| [`grafana-plugin-build`](.claude/skills/grafana-plugin-build/SKILL.md) | Сборка Grafana-плагина: фронтенд через webpack и бэкенд через `mage`, если он есть. |
| [`grafana-plugin-validate`](.claude/skills/grafana-plugin-validate/SKILL.md) | Проверка Grafana-плагина официальным `@grafana/plugin-validator` с разбором ошибок и предупреждений. |
| [`frontend-design`](.claude/skills/frontend-design/SKILL.md) | Официальный скилл Anthropic для фронтенд-дизайна: выразительная визуальная подача, типографика, вёрстка без шаблонных AI-клише. |
| [`webapp-testing`](.claude/skills/webapp-testing/SKILL.md) | Тестирование локальных веб-приложений через Playwright: сценарии, скриншоты, консольные логи, отладка UI. |
| [`claude-api`](.claude/skills/claude-api/SKILL.md) | Справочник по Claude API / Anthropic SDK: модели, цены, streaming, tools, MCP, кэширование, Managed Agents, миграции. |
| [`mcp-builder`](.claude/skills/mcp-builder/SKILL.md) | Создание MCP-серверов для интеграции LLM с внешними API и сервисами. |
| [`skill-creator`](.claude/skills/skill-creator/SKILL.md) | Создание, улучшение и бенчмаркинг Agent Skills. |
| [`vercel-react-best-practices`](.claude/skills/vercel-react-best-practices/SKILL.md) | Правила Vercel по производительности React/Next.js: 70 правил по категориям (рендеринг, бандл, данные, кэш). |
| [`web-design-guidelines`](.claude/skills/web-design-guidelines/SKILL.md) | Ревью UI-кода на соответствие Web Interface Guidelines: доступность, UX, дизайн. |
| [`agent-team`](.claude/skills/agent-team/SKILL.md) | Команда агентов: архитектор → согласование с пользователем → реализатор → ревьюер → тестировщик. Запускается командой `/team`. |

## Команда агентов (`/team`)

Небольшая команда специализированных субагентов для задач, которые больше мелкой правки:

| Агент | Роль | Права |
| --- | --- | --- |
| `team-architect` | Изучает код и предлагает архитектуру, план по файлам, тесты и риски | read-only (`edit` запрещён) |
| `team-implementer` | Пишет код и тесты по утверждённому плану | может редактировать файлы |
| `team-reviewer` | Ревьюит дифф: баги, регрессии, скоуп, качество тестов | read-only (`edit` запрещён) |
| `team-tester` | Запускает тесты, линтеры, тайпчек и сборку | read-only (`edit` запрещён) |

Процесс: `/team <задача>` → архитектор строит план → **обязательная остановка на согласование с тобой** → реализатор пишет код и тесты → ревьюер и тестировщик проверяют → цикл исправлений (до 3 раундов) → итоговый отчёт.

Файлы в репозитории:

```text
.claude/skills/agent-team/SKILL.md   # процесс оркестрации (кросс-харнесс)
.opencode/commands/team.md           # команда /team
.opencode/agents/team-architect.md
.opencode/agents/team-implementer.md
.opencode/agents/team-reviewer.md
.opencode/agents/team-tester.md
```

Чтобы команда была доступна в OpenCode в любом проекте, слинкуй файлы в глобальный конфиг:

```bash
mkdir -p ~/.config/opencode/commands ~/.config/opencode/agents
ln -sf "$(pwd)/.opencode/commands/team.md" ~/.config/opencode/commands/team.md
for f in .opencode/agents/team-*.md; do
  ln -sf "$(pwd)/$f" ~/.config/opencode/agents/"$(basename "$f")"
done
```

## Плагин: аккордеоны изменений кода

`plugins/code-changes-accordion/` — GUI-плагин для OpenCode Desktop. Под каждым завершённым ответом ассистента показывает стек раскрывающихся аккордеонов: по одному на изменённый файл, с `+added −deleted` и inline-диффом внутри. Дифф рисуется безопасно — строками `ui.text` с цветами `status-success` / `status-danger` (без нативного `ui.diffView`, который падал на кастомных патчах с `index_out_of_bounds`).

- Данные берутся из `GET /api/session/:id/diff?from=<user message id>` — то есть дифф конкретного хода, а не всей сессии.
- В папках без git (и когда turn-снапшоты пусты) плагин использует fallback: патчи из `metadata.files` инструментов `edit`/`write` этого хода.
- Требует OpenCode Desktop с контрактом GUI-плагинов `1.22`.

Подключение — в `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": [
    "/absolute/path/to/skills/plugins/code-changes-accordion"
  ]
}
```

После изменения конфига плагин появится в **Settings › Extensions › Plugins** — его нужно включить и при необходимости нажать **Reload**.

## Структура

```text
.
└── .claude/
    └── skills/
        └── <skill-name>/
            ├── SKILL.md        # name + description + инструкции
            ├── references/     # (опционально) справочные файлы
            └── scripts/        # (опционально) исполняемые скрипты
```

Скиллы лежат в `.claude/skills/`, поэтому репозиторий можно монтировать в Claude Managed Agents или клонировать внутрь проекта — сканер найдёт их автоматически.

## Подключение

### OpenCode

Глобально — добавь путь к скиллам в `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "skills": ["~/path/to/skills/.claude/skills"]
}
```

Либо склонируй репозиторий рядом с проектом — OpenCode сам ищет `.claude/skills/` вверх по дереву от текущей директории.

### Claude Code

Скопируй или слинкуй нужные скиллы в `~/.claude/skills/` (глобально) или в `<project>/.claude/skills/`:

```bash
ln -s "$(pwd)/.claude/skills/rust-workspace" ~/.claude/skills/rust-workspace
```

### Claude Managed Agents

Смонтируй этот репозиторий как `github_repository` ресурс сессии — `.claude/skills/` в корне обнаружится автоматически при старте сессии.

## Добавление скилла

1. Создай директорию `.claude/skills/<kebab-case-name>/`.
2. Добавь `SKILL.md` с frontmatter:

   ```markdown
   ---
   name: my-skill
   description: Что делает скилл и когда его использовать (это описание модель сопоставляет с запросом).
   ---

   # My Skill

   Шаги, команды, ограничения.
   ```

3. Если скиллу нужны справочники или скрипты — положи их рядом (`references/`, `scripts/`) и сошлись на них из `SKILL.md`.

## Сторонние скиллы

- `frontend-design`, `webapp-testing`, `claude-api`, `mcp-builder`, `skill-creator` — из репозитория [anthropics/skills](https://github.com/anthropics/skills), лицензия Apache 2.0 (файлы `LICENSE.txt` сохранены в директориях скиллов).
- `vercel-react-best-practices` (директория переименована из `react-best-practices`, чтобы ID в OpenCode совпадал с `name`), `web-design-guidelines` — из репозитория [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills), лицензия MIT.

## Лицензия

MIT (кроме сторонних скиллов, у которых своя лицензия).
