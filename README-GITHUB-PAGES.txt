QUIZ PWA — ПУБЛИКАЦИЯ НА GITHUB PAGES

Эта версия настроена для GitHub Pages через GitHub Actions. Не нужно вручную создавать папку docs и копировать туда файлы сборки.

1. Открой репозиторий https://github.com/dau1ets/sessia667
2. Распакуй этот ZIP на компьютере.
3. Загрузи СОДЕРЖИМОЕ распакованной папки в корень репозитория (рядом с package.json, index.html, src и vite.config.js). Не загружай сам ZIP как единственный файл.
4. Обязательно загрузи скрытую папку .github/workflows/deploy.yml. Если GitHub web upload не показывает скрытые папки, используй GitHub Desktop или Git.
5. Сделай Commit changes в ветку main.
6. В репозитории открой Settings → Pages → Build and deployment → Source и выбери GitHub Actions.
7. Открой вкладку Actions. Дождись зелёного завершения workflow “Deploy QUIZ PWA to GitHub Pages”.
8. Открой https://dau1ets.github.io/sessia667/ .

Если уже выбрано Deploy from a branch /docs — переключи Source на GitHub Actions. Этот workflow публикует именно собранную Vite папку dist.

Если после публикации всё ещё показывается старая версия:
- Открой сайт в приватной вкладке.
- На телефоне закрой установленное PWA и открой сайт в Safari/Chrome.
- Если старый Service Worker продолжает показывать старую версию, очисти данные сайта dau1ets.github.io в настройках браузера и открой сайт заново.

Локальный запуск (не нужен для публикации через Actions):
  npm install
  npm run dev

Важно: приложение сейчас хранит прогресс локально в IndexedDB этого браузера/устройства. Облачная синхронизация Supabase в этой версии не подключена.
