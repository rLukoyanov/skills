---
name: ai-dev-issue
description: Implement a GitHub issue end-to-end in a dedicated branch with tests, verification, and a pull request. Use when an issue is labeled ai-dev, when an ISSUE_NUMBER env var is set, or when asked to turn an issue into a PR.
---

# AI Dev Issue → PR

Превращает GitHub issue в готовый pull request для ревью.

## Вход

- Номер issue: из текста запроса или переменной окружения `ISSUE_NUMBER`.
- Если номер не указан и его нельзя определить из контекста — спроси пользователя и остановись.

## Шаги

1. Прочитай issue целиком и правила репозитория:

   ```bash
   gh issue view "$ISSUE_NUMBER" --json title,body,comments,labels,url
   ```

   Прочитай `AGENTS.md`, `CLAUDE.md` или `README.md` в корне репозитория и следуй правилам оттуда.

2. Если задача неясна, противоречива или требует продуктового решения — напиши комментарий в issue с вопросами и остановись, не создавая PR:

   ```bash
   gh issue comment "$ISSUE_NUMBER" --body "..."
   ```

3. Проверь, есть ли уже открытый PR по этому issue:

   ```bash
   gh pr list --state open --search "$ISSUE_NUMBER" --json number,headRefName,url
   ```

   - Если PR есть — перейди в его ветку и обнови его.
   - Если PR нет — создай ветку от свежего `origin/main`:

     ```bash
     git fetch origin
     git switch -c "ai/issue-${ISSUE_NUMBER}-<короткий-kebab-slug>" origin/main
     ```

4. Реализуй изменение минимально и полно. Добавь или обнови тесты на новое поведение, для багфикса — регрессионный тест.

5. Запусти проверки проекта (из `AGENTS.md`, а если там не указано — по стеку):
   - Rust: `cargo test --workspace` и `cargo clippy --workspace --all-targets -- -D warnings`
   - Frontend: `npm ci && npm run build` (или команда из `package.json`)
   - Не игнорируй падающие проверки и не отключай тесты, чтобы «позеленить».

6. Закоммить изменения в стиле Conventional Commits и запушь ветку:

   ```bash
   git add -A
   git commit -m "feat: <краткое описание>" -m "Refs #${ISSUE_NUMBER}"
   git push -u origin HEAD
   ```

7. Открой PR в `main`:

   ```bash
   gh pr create --base main --head "$(git branch --show-current)" \
     --title "<type>: <краткое описание>" \
     --body "<резюме, список изменений, команды и результаты проверок, Closes #${ISSUE_NUMBER}>"
   ```

8. Если довести работу до готового PR не удалось — напиши комментарий в issue: что сделано, что запускалось и что именно блокирует.

## Запреты

- Никогда не пушь напрямую в `main`, не мержь PR и не апрувь собственный PR.
- Не трогай секреты и токены.
- Не меняй `.github/workflows`, если этого явно не требует issue.
- Не делай несвязанных рефакторингов и переформатирований.

В финальном ответе укажи ссылку на PR или причину, по которой он не создан.
