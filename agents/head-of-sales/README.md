# Mars Sales Agent

Head of Sales и четыре субагента для Hermes. **Не выпущен**: работает только на выдуманных клиентах.

- `mcp-sales/src/policy.ts` — права (RBAC и ABAC)
- `mcp-sales/src/rules.ts` — баллы, сроки, возврат
- `knowledge/` — база знаний
- `make-profiles.mjs` → `profiles/` — инструкции и настройки агентов; править генератор, не результат

```bash
cd mcp-sales
npm test                  # проверки безопасности
npm run seed              # пересоздать тестовую базу
npm run approve -- list   # решения человека
```

Нужен Node 24+. В Hermes переменная `MARS_SALES_DIR` указывает на эту папку.
