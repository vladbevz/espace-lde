# Lymar Espace — особистий кабінет (етап 2)

Закритий кабінет (міні-CRM) для Anastasiia Lymar — Lymar Dermo Esthetic.
Розгортання: `espace.lymardermoesthetic.fr`. Публічний сайт — окремий репо `vladbevz/lymar`.

**Етап 2 — база Supabase + листи через Resend.** Дані в Supabase (проєкт `lymar-espace`, Париж), вхід — Supabase Auth
(e-mail + пароль, доступ лише акаунтам із таблиці `app_users`), нагадування надсилає щоденний cron Vercel.

## Запуск

```bash
npm install
npm run dev        # без .env.local — локальний режим у браузері (localStorage), вхід будь-який
                   # з .env.local (NEXT_PUBLIC_SUPABASE_URL/…_PUBLISHABLE_KEY) — справжня база
npm test           # vitest: логіка нагадувань, імпорт Planity, експорт, статистика
npm run lint
npm run build
```

Node ≥ 22.

## Стек

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript strict · Tailwind v4 ·
shadcn/ui (Base UI) · recharts · zustand + persist · date-fns (fr) · vitest.

## Де що лежить

| Шлях | Що це |
|---|---|
| `lib/types.ts` | доменні типи (Client, Prestation, Visit, Reminder, EmailTemplate…) |
| `lib/reminders.ts` | **чисті** функції нагадувань: `computeReminders`, `suggestVisit`, бакети |
| `lib/reminders.test.ts` | тести на кожне правило, перерахунок і межі дат |
| `lib/data/repository.ts` | інтерфейс `Repository` — єдиний контракт для UI |
| `lib/data/supabase-repository.ts` | реалізація для продакшну: Supabase, стан у пам'яті, запис одразу в базу |
| `lib/data/supabase-mapping.ts` | рядки таблиць ↔ доменні типи (snake_case ↔ camelCase) |
| `lib/data/mock-repository.ts` | локальна розробка без бази: zustand + localStorage |
| `lib/data/index.ts` | вибір: Supabase, якщо задано env, інакше mock |
| `lib/supabase/*` | клієнти Supabase: браузер, сервер (cookies, `currentStaff`), admin (секретний ключ, лише сервер) |
| `lib/email/*` | план розсилки (`planDispatch`), HTML листа, відписка (HMAC), відправка через Resend |
| `app/api/*` | cron розсилки, ручна відправка, тестовий лист, відписка в один клік |
| `supabase/migrations/*` | схема, RLS і початкові дані (каталог, шаблони); seed генерує `scripts/seed-sql.ts` |
| `lib/data/initial-data.ts` | порожній стартовий стан: каталог, шаблони, налаштування (без клієнток) |
| `lib/data/seed-prestations.ts` | каталог послуг із сайту (ціни, зони, терміни) |
| `lib/data/seed-templates.ts` | шаблони листів, налаштування за замовчуванням |
| `lib/import/planity.ts` | читач CSV + парсер експорту **записів** Planity (рядок = візит); в інтерфейсі не використовується, лишається для перенесення даних у Supabase |
| `lib/import/planity-clients.ts` | парсер **файлу клієнтів** Planity (рядок = клієнтка): розбір імені, дублікати, план імпорту; для скрипта перенесення в Supabase |
| `lib/import/first-names.ts` | список поширених імен для розбору поля «Nom» (без даних клієнток) |
| `lib/stats.ts`, `lib/export.ts` | агрегації для статистики; CSV + ZIP експорт |
| `components/views/*` | сторінки (клієнтські компоненти) |
| `app/(app)/*` | маршрути за `proxy.ts` (сесія Supabase; без неї — `/login`, API — 401). Публічні: `/login`, `/desinscription`, `/api/unsubscribe`, `/api/cron/*` (свій Bearer) |

## Дані

- Застосунок стартує **порожнім** (лише каталог послуг, шаблони листів і налаштування). Тестових клієнток немає.
- **Імпорту в інтерфейсі немає** (рішення 10/12/2026): файл Planity не дає потрібних даних. Наявних клієнток
  і історію візитів (з фото її блокнота) переносимо **напряму в базу Supabase** на етапі 2. Anastasiia вносить нові
  візити через «Nouvelle visite».
- **Тестові дані**: «Essayer avec des données de test» на порожній головній або Paramètres → Données de test.
  30 вигаданих клієнток (`lib/data/demo-data.ts`): e-mail на `example.com`, телефони з діапазону ARCEP для фікції
  (06 39 98…), id починаються з `demo-`, тож «Retirer les données de test» не чіпає справжніх записів.
- Іконки (`app/favicon.ico`, `app/icon.png`, `app/apple-icon.png`, `public/icon-192/512.png`, `app/manifest.ts`) —
  «L» і «LYMAR / DERMO ESTHETIC» шрифтами сайту; на телефоні можна «Додати на головний екран».
- **Реальні файли (експорт Planity, ZIP-бекапи) не можна класти в репозиторій чи `public/`**: усе, що потрапляє в
  код або `public/`, стає доступним на сайті. Шаблони таких файлів є в `.gitignore`.
- Дані — у Supabase, доступні з будь-якого пристрою після входу. Резервна копія — **Paramètres → Exporter (ZIP)**
  (і щоденні бекапи Supabase на платному плані).

### Правила розбору файлу клієнтів Planity (для перенесення в Supabase)

Формат: `Nom, Téléphone, Email, Commentaires, адреса, Genre, Anniversaire, Année de naissance, Crée le, Supprimé le`.
Візитів у файлі **немає**: нагадування з'являються лише з візитами.

- Рядки з `Supprimé le` пропускаються; «Carte cadeau», «consult», надто короткі імена тощо — «Pas une cliente».
- Ім'я в одному полі в різному порядку: розбір за титулом («Mme X» → лише прізвище), прізвищем КАПСОМ,
  списком імен (жіночі мають пріоритет), e-mail («marie.dupont@…»), інакше «Prénom Nom».
- Дублікати зливаються, якщо збігаються слова імені в будь-якому порядку, або спільний e-mail/телефон **і** одне ім'я
  містить інше. Лише спільний контакт не зливає (родини часто мають спільний e-mail/телефон).
- Повторний імпорт безпечний: наявні клієнтки розпізнаються, доповнюються лише порожні e-mail/телефон/нотатки.
- E-mail салону (`…lymar…@`), підставлений замість клієнтського, видаляється; описки в доменах
  (`oranfe.fr`, `homail.fr`, `hotmail.fe`) виправляються — усе видно в попередньому перегляді.
- Згода на розсилку — за замовчуванням (див. рішення нижче). Без імені лист звертається «Madame {Nom}».

## Правила нагадувань (коротко)

1. `merci_avis` — наступного дня після візиту `correction`.
2. `correction_manquee` — процедура з корекцією залишається останнім візитом зони `correctionDelayDays + 21` днів.
3. `renouvellement` — останній візит зони + `renewalDelayDays`.
4. Новий візит у зоні переносить якір → старе нагадування зникає (id = тип + id візиту-якоря).
5. `anniversaire` — лише з датою народження й згодою (мітка «Option»).
6. Без email / без згоди → попередження, відправка неможлива.
7. Ручні статуси (`envoye`, `deja_reserve`, `ignore`) зберігаються окремо й не перезаписуються.

### Узгоджені рішення (07/12/2026)

- **Усі листи йдуть автоматично** (`autoSend: true` для всіх шаблонів; перемикачів режиму в інтерфейсі немає).

### Спрощений інтерфейс (08/12/2026)

- **Rappels** — три списки за `reminderGroup()`: «À contacter vous-même» (немає e-mail, термін ≤ 7 днів →
  подзвонити, кнопка «Fait» = статус `contacte`), «Prochains e-mails» (підуть самі; одна дія «Déjà réservé»),
  «Déjà envoyés». Без ручного «Envoyer», чекбоксів, масових дій і фільтрів. Тап по рядку → перегляд листа.
  Клієнтки, що відмовились від листів (`no_consent`), у списках не з'являються.
- **Accueil** — велика «+ Nouvelle visite», «À contacter», рядок «N e-mails partent cette semaine», останні візити.
  Виручка — лише в Statistiques. Бейдж «Rappels» у меню = кількість «À contacter».
- **Prestations** — компактний список без цін; тап → форма: retouche (тижні), entretien (місяці), «Proposée»;
  тариф — за посиланням «Modifier le tarif».
- **Clientes** — картки (ініціали, контакт, зони, остання візита), пошук + кнопка «Filtres».
  **Fiche** — картка-«посвідчення» (ініціали, контакти, згода, кнопки Visite / Modifier); «Supprimer» унизу.
  Тап по візиті → «Modifier la visite» (дата, послуга, тип, нотатка, ціна за посиланням) і «Supprimer cette visite»
  з підтвердженням. Id візиту зберігається, тож статуси нагадувань не губляться.
- **Nouvelle visite** — покроковий майстер, на кожному екрані одне питання з великими кнопками:
  «Pour qui ?» (Cliente existante / Nouvelle cliente) → пошук або коротка форма → «Quelle zone ?» → «Quelle prestation ?»
  → «On enregistre ?» (séance / retouche, Aujourd'hui / Hier / Autre date) → Enregistrer. Ціна береться звичайна;
  змінити — посилання «Prix différent ?».
  Якщо в клієнтки є незроблена безкоштовна ретуш, вона пропонується першою («Elle vient sûrement pour…»).
- **Statistiques** — CA по місяцях, топ послуг, неактивні клієнтки (без «Nouvelles vs fidèles» і «Taux de retour»).
- **Залишаються всі 4 типи**: подяка + відгук, пропущена корекція, оновлення, день народження.
- **Давно прострочене оновлення надсилається один раз** (не приховується). Id нагадування прив'язаний
  до останнього візиту, тож повторно лист не піде, доки клієнтка не прийде знову.
  Подяка застаріває через 14 днів, пропущена корекція — через 120 днів (`DEFAULT_STALE_DAYS`).
- **Клієнтки з імпорту Planity отримують згоду за замовчуванням** (soft opt-in CNIL для існуючих клієнтів;
  у кожному листі є «Se désinscrire»). Варто підтвердити з юристом/Anastasiia.
- **День народження вноситься вручну** (картка клієнтки або форма швидкого створення в «Nouvelle visite»).
- **Меню з 6 розділів**: Accueil, Clientes, Rappels, Prestations, Statistiques, Paramètres.
  Шаблони листів та історія відправок — вкладки всередині Paramètres (імпорту й «Tout effacer» немає).
- **Гроші — лише в Statistiques** (10/12/2026): у списках, картках, на головній і в майстрі сум не показуємо
  (клієнтка часто поруч з екраном). Ціна редагується лише за окремим посиланням.
- **Терміни корекції/оновлення по кожній процедурі** — Anastasiia надасть пізніше; поки стоять припущення
  з міткою «À confirmer», редагуються на сторінці Prestations.
- Автовибір корекції: якщо в зоні остання процедура з корекцією і минуло ≤ `correctionDelayDays + 120` днів.

## Етап 2: Supabase + Resend

### Змінні середовища (Vercel, production)

| Змінна | Що це |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | публічні, для браузера |
| `SUPABASE_SECRET_KEY` | лише сервер (cron, відписка) — обходить RLS |
| `RESEND_API_KEY` | відправка листів |
| `EMAIL_MODE` | `off` (нічого не шле) · `test` · `live` |
| `EMAIL_TEST_TO` | у режимі `test` **усі** листи йдуть сюди |
| `CRON_SECRET` | Vercel Cron надсилає його як Bearer на `/api/cron/reminders` |
| `UNSUBSCRIBE_SECRET` | ключ посилань відписки; **не змінювати** — старі посилання перестануть працювати |
| `APP_URL` | необов'язково, за замовчуванням `https://espace.lymardermoesthetic.fr` |

### Розсилка

- Cron `vercel.json`: щодня о 08:00 UTC → `/api/cron/reminders`. «Сьогодні» рахується за часом Парижа.
- Надсилаються нагадування зі статусом «prévu», термін яких настав, шаблон активний і `autoSend`; клієнтка має
  e-mail і згоду. Не більше 80 листів на день (решта — наступного дня), пауза 600 мс між листами.
- Повторна відправка неможлива: `email_logs` має унікальний індекс на успішний лист для `reminder_id`,
  а Resend отримує `idempotencyKey`.
- Відправник `Lymar Dermo Esthetic <rappels@lymardermoesthetic.fr>`, відповіді — на Gmail Anastasiia.
  Кожен лист має посилання «Se désinscrire» і заголовок `List-Unsubscribe` (один клік).
- **Режим `test`**: розглядаються лише тестові клієнтки (`demo-`), кожен лист іде на `EMAIL_TEST_TO` з темою
  «[TEST → справжня адреса]». Переводити в `live` — лише після перенесення справжніх даних і перевірки.

### Доступ

- Реєстрацію в Supabase Auth вимкнено; акаунти створюються вручну, а їхній `id` додається в `app_users`.
  RLS на всіх таблицях: `public.is_staff()` (є в `app_users`).

### Ще не зроблено

- Перенесення ~700 клієнток і паперової історії візитів у базу (скрипт на основі `lib/import/`).
- Передати організацію Supabase на акаунт Anastasiia.
