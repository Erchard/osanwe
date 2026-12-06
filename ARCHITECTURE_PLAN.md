# Архітектура децентралізованої мережі Osanwe

Цей документ визначає **загальну мережеву, платіжну та економіко-рольову архітектуру протоколу Osanwe**. Конкретні криптографічні алгоритми, довжини ключів, формати шифрованих контейнерів і вимоги до квантової стійкості розглядаються окремо в криптографічній специфікації ([POST_QUANTUM_PLAN.md](POST_QUANTUM_PLAN.md)) і не змішуються з рівнем архітектури системи.

---

## 1. Концепція та фундаментальні властивості

**Osanwe** — це відкритий протокол обігу цифрових фінансових документів (підписаних електронних чеків) із децентралізованою інформаційною мережею та конкурентним ринком довіри.

Ключовий принцип: **передача грошей відокремлюється від послуги їхньої перевірки та гарантування.** Валідатори не надають дозволу на платіж і не можуть зупинити переказ; вони спостерігають за обігом, накопичують історію та конкурують за продаж інформаційних, аудиторських і гарантійних сервісів.

### Зафіксовані властивості протоколу
- Відсутність обов’язкових комісій за внутрішній обіг.
- Відсутність обов’язкового платіжного посередника чи єдиного оператора системи.
- Можливість створювати та передавати фінансові документи офлайн і будь-яким каналом зв’язку.
- Відсутність глобального консенсусу, блоків, майнінгу та стейкінгу.
- Автоматичне поширення інформації про фінансові події через P2P-мережу за наявності зв’язку (або з локальної черги після відновлення мережі).
- Відкритий конкурентний ринок незалежних валідаторів і фінансових шлюзів.
- Опціональність зовнішнього аудиту та фінансових гарантій для учасників.
- Мультивалютність без архітектурного обмеження кількості активів (підтримка всіх 57 наявних активів із можливістю розширення).

### Чотири окремі властивості платежу
Архітектура принципово розрізняє чотири стани, жоден із яких не підмінює інший:
1. **Справжність чека** — документ підписаний власником відповідного виходу.
2. **Відсутність відомих конфліктів** — за даними опитаних валідаторів у відомому їм графі походження вихід і його попередники не мають зафіксованої подвійної витрати.
3. **Остаточність платежу** — незворотна фіксація погашення або остаточного блокування всього незатвердженого графа походження коштів відповідним шлюзом-емітентом.
4. **Гарантія компенсації** — фінансове зобов’язання валідатора відшкодувати збитки отримувачу, якщо платіж буде визнано недійсним через конфлікт; **гарантія не робить конфліктну транзакцію остаточною**.

---

## 2. Модель обліку, граф переходів і взаємозамінність емітентів

### 2.1. Структура активу та невитраченого виходу (`UTXO`)
Облік побудовано за моделлю **UTXO (граф переходів права власності)**. Кожен вихід фінансового документа обов’язково ідентифікується не лише посиланням на документ і індексом виходу, а й двома атрибутами активу:
- **`currency_id`** — ідентифікатор номінального активу (усі 57+ підтримуваних валют/токенів);
- **`issuer_gateway_id`** — ідентифікатор фінансового шлюзу-емітента.

Прив’язка до `issuer_gateway_id` розмежовує фінансові зобов’язання різних організацій навіть у межах однієї номінальної валюти та однозначно визначає, який шлюз відповідає за остаточне погашення конкретного UTXO.

### 2.2. Взаємозамінність коштів різних емітентів (`PaymentBundle`)
На рівні користувача кошти однієї валюти від різних шлюзів повинні витрачатися так само зручно, як єдиний баланс. Наприклад, якщо гаманець тримає `40 USDT (Шлюз А) + 60 USDT (Шлюз Б) + 50 USDT (Шлюз В) = 150 USDT`, користувач повинен мати змогу здійснити платіж на `150 USDT` однією дією, не керуючи емітентами вручну.

Для цього вводиться **платіжний пакет (`PaymentBundle`)**:
- **Зручність на рівні гаманця:** гаманець автоматично підбирає потрібні UTXO (від одного чи кількох прийнятних для отримувача шлюзів) та пакує їх в один платіжний пакет на задану суму.
- **Ізоляція всередині протоколу:** у самому протоколі документи різних `issuer_gateway_id` **залишаються розділеними** (кожен перехід витрачає і створює виходи строго в межах одного `issuer_gateway_id`), щоб зберігалася точна відповідальність кожного емітента за свої зобов’язання.
- **Неатомарність остаточності між шлюзами:** оскільки кожен шлюз-емітент відповідає лише за власні зобов’язання, остаточність платіжного пакета, сформованого з активів різних шлюзів, **не є автоматично атомарною** (один складник може бути остаточно погашений Шлюзом А, тоді як складник Шлюзу Б перебуває на перевірці або має конфлікт). Статус і ризики кожного складника відстежуються в гаманці незалежно.

### 2.3. Граф криптографічних посилань і формати експорту
Кожен фінансовий документ має власний унікальний криптографічний ідентифікатор. Наступний документ посилається на ідентифікатори попередніх документів, утворюючи **спрямований ациклічний граф переходів**, а не нескінченно вкладений контейнер.

Гаманець підтримує два формати передачі та експорту:
- **Компактний чек** — поточний підписаний документ із посиланнями на попередні ідентифікатори (відсутні ланки завантажуються через P2P-мережу).
- **Самодостатній пакет** — документ разом з усіма необхідними доказами походження до емісії або останньої контрольної точки для повністю автономної перевірки.

### 2.4. Добровільні контрольні точки (`Checkpoints`)
Щоб обмежити глибину графа після багатьох переказів, шлюз-емітент може випускати **контрольну точку (перевипуск)** після повної перевірки, остаточного погашення й анулювання попередніх виходів.
- Контрольна точка згортає попередню гілку походження до нового чистого виходу емітента.
- Перевипуск є **строго добровільним** — протокол не встановлює обов’язковий платний перевипуск через фіксовану кількість кроків, щоб не створювати прихованої комісії за обіг.

---

## 3. Учасники мережі, ролі та розподіл даних

Центральний сервер є **необов’язковим**: система працює через взаємодію рівноправних і спеціалізованих учасників.

| Учасник | Роль у системі | Дані, які зберігає |
| :--- | :--- | :--- |
| **Звичайний гаманець** | Локально створює, підписує та приймає чеки/пакети; працює онлайн або офлайн | Ключі, власні чеки, необхідні докази походження та локальні резервні копії історії |
| **Незалежний валідатор** | Спостерігає за публічними витратами UTXO, індексує граф конфліктів і продає послуги аудиту | Публічні докази витрачання UTXO, докази конфліктів, репліки зашифрованих документів (за політикою вузла) |
| **Фінансовий гарант** | Надає забезпечені заставою гарантії компенсації ризиків за платежами (може діяти окремо або поєднуватися з роллю валідатора) | Зарезервовані застави, видані сертифікати гарантій, звіти про аудит і конфлікти |
| **Фінансовий шлюз (емітент)** | Здійснює емісію й остаточне погашення під своїм `issuer_gateway_id`, тримає резерви та контролює ліміти застав гарантів | Емісія, остаточно погашені/заблоковані графи, зовнішні резерви, застави й ліміти гарантій |
| **Архівний вузол** | Забезпечує довгострокову доступність та реплікацію історичних документів і доказів | Публічні докази витрат та зашифровані фінансові документи для видачі за запитом |

### Розділення мережевої та фінансової ідентичності
- **Мережевий ідентифікатор (`PeerId`)** слугує лише для пошуку вузлів, маршрутизації та обміну повідомленнями в P2P-мережі.
- **Фінансова ідентичність (адреса гаманця)** слугує лише для володіння й розпорядження фінансовими документами.
- Мережева ідентичність не надає жодних фінансових повноважень; компрометація мережевого шару не дозволяє підробити чек чи розшифрувати приватні документи, але може порушити доступність або затримати поширення повідомлень.

---

## 4. P2P-мережа: DHT, GossipSub та доступність історії

Мережевою основою виступає стек **libp2p**:

| Механізм | Призначення в Osanwe |
| :--- | :--- |
| **Kademlia DHT** | Пошук валідаторів, шлюзів і провайдерів потрібних об’єктів за їхнім ідентифікатором |
| **Content Addressing** | Пошук публічних доказів витрати або зашифрованих документів за криптографічним хешем |
| **GossipSub** | Поширення компактних анонсів про нові витрати та доказів конфліктів за підписками |
| **Request / Response** | Синхронізація пропущених подій, адресне завантаження публічних доказів витрати, зашифрованих документів і результатів аудиту |

### 4.1. Тематичні канали підписок (`GossipSub`)

| Канал | Зміст потоку |
| :--- | :--- |
| `osanwe/transactions/all` | Компактні анонси про всі оголошені витрати UTXO |
| `osanwe/transactions/{currency_id}` | Анонси витрат за конкретною валютою |
| `osanwe/issuance` | Події емісії нових активів шлюзами |
| `osanwe/redemption` | Події остаточного погашення та контрольних точок |
| `osanwe/conflicts` | Публічні докази виявлених подвійних витрат |
| `osanwe/gateways` | Інформація та сервісні оголошення фінансових шлюзів |
| `osanwe/validators` | Відомості про доступні аудиторські й гарантійні сервіси |

### 4.2. Розділення анонсу, публічного доказу витрати та зашифрованого документа
1. **Компактний анонс у `GossipSub`:** у публікаційний канал надходить лише легке повідомлення-вказівник (ідентифікатор події, ідентифікатори витрачених UTXO, `currency_id`, `issuer_gateway_id`). Анонс сам собою **не є доказом витрати**.
2. **Завантаження через `Request/Response` без розкриття таємниць:** зацікавлені валідатори завантажують не приватний розшифрований текст платежу, а **публічний доказ витрачання UTXO** (див. розділ 5) та — за політикою зберігання/реплікації — **зашифрований контейнер документа**.
3. **Толерантність до пропущеної історії:** невідомий валідатору попередній UTXO не вважається автоматично недійсним — вузол ініціює дозавантаження відсутніх ланок графа через P2P-мережу або архівні вузли.
4. **Захист від спаму без PoW:** обов’язковий Proof-of-Work не застосовується. Використовуються ліміти розміру повідомлень, частотні обмеження й квоти, дедуплікація, локальне кешування, поетапна перевірка структур до дорогої верифікації та оцінювання репутації вузлів (`peer scoring`).

### 4.3. Гарантування доступності фінансової історії
Оскільки `Kademlia DHT` виконує роль каталогу маршрутизації, а не надійного сховища, доступність документів забезпечується комплексом заходів:
- **Реплікація зацікавленими вузлами:** архівні вузли, валідатори та шлюзи підтримують взаємну реплікацію публічних доказів витрат і зашифрованих документів для обраних валют/емітентів.
- **Протокол синхронізації пропущених подій:** вузли звіряють пропущені інтервали й відсутні вузли графа по `Request/Response` після тимчасового відключення.
- **Резервне копіювання разом із документами:** резервна копія гаманця користувача **обов’язково містить як секретні ключі, так і локально збережені фінансові документи та докази походження UTXO**. Відновлення лише секретних ключів без документів недостатнє для доступу до локально отриманих, але не опублікованих коштів.
- **Перевірка доступності перед прийняттям платежу:** приймаючи чек, гаманець отримувача перевіряє локальну наявність або мережеву досяжність усього незатвердженого ланцюга доказів (або вимагає від відправника **самодостатній пакет**).
- **Повне відновлення гаманця:** процедура відновлення поєднує імпорт ключів, відновлення локального архіву документів із резервної копії та дозавантаження відомих мережі/шлюзу станів.

---

## 5. Три категорії даних та модель приватності

Для усунення суперечності між незалежним спостереженням валідаторів і фінансовою таємницею користувачів протокол чітко розділяє дані на **три категорії доступності**:

| Категорія даних | Що містить | Кому доступна |
| :--- | :--- | :--- |
| **1. Публічні докази витрачання UTXO** | Ідентифікатор витрати, посилання на витрачений UTXO, `issuer_gateway_id`, `currency_id`, криптографічне зобов’язання до змісту нового документа та підпис витрачальника; докази конфліктів (`osanwe/conflicts`) | **Усім учасникам мережі** (гаманцям, валідаторам, шлюзам) |
| **2. Зашифровані фінансові документи** | Контейнери, у яких сума, адреса отримувача, інвойс та ланцюг деталей закриті шифруванням | **Можуть зберігатися та реплікуватися мережею** (кешами, архівами, валідаторами) без розкриття відкритого змісту |
| **3. Розшифрований зміст документів** | Точна сума, адреса отримувача, призначення платежу, деталі інвойсу та повні докази походження | **Лише законним власникам та авторизованим учасникам** (обраному аудитору на час перевірки, шлюзу-емітенту при погашенні) |

### Доступність фінансової історії для наступних власників та межі приватності
Якщо ланцюг переходів виглядає як `Шлюз -> Аліса -> Богдан -> Віктор -> Марія`, і кожен документ зашифровано лише для безпосереднього отримувача, `Марія` не зможе перевірити збереження сум у попередніх ланках. Щоб цього уникнути без втрати приватності персональних коментарів, приватний вміст документа поділяється на чотири категорії:

| Категорія приватного змісту | Поведінка при подальшій передачі |
| :--- | :--- |
| **Фінансові докази (`FinancialProofs`)** | Автоматично передаються наступним власникам коштів у необхідному для перевірки походження обсязі (в межах `PaymentBundle`) |
| **Персональні деталі платежу (`PersonalDetails`)** | Залишаються виключно між безпосереднім відправником і отримувачем; наступним власникам не передаються |
| **Результати аудитів (`AuditReport`)** | Передаються далі лише за потреби |
| **Фінансові гарантії (`GuaranteeCertificate`)** | Передаються лише відповідно до умов конкретної гарантії |

- **Доказ витрати без дублювання підпису:** публічний доказ витрати UTXO (`PublicSpendProof`) перевикористовує вже наявний підпис авторизації відповідного входу (`InputAuthorization`) разом із публічним заголовком транзакції, не вимагаючи другого підпису.
- **Аудит за вибірковим розкриттям:** для незалежної перевірки балансу сум уздовж графа клієнт передає аудитору чи шлюзу лише необхідний набір `FinancialProofs`.
- **Чесні межі конфіденційності:** публічні ідентифікатори витрат відображають топологію переходів між виходами, а **повна приватність попередніх сум від наступних власників тих самих коштів (`Віктор -> Марія`) без додаткових криптографічних доказів не забезпечується** (водночас суми й персональні коментарі залишаються прихованими від сторонніх спостерігачів мережі та архівних вузлів).

---

## 6. Життєвий цикл платежу

```mermaid
sequenceDiagram
    participant Alice as "Гаманець Аліси"
    participant Bob as "Гаманець Богдана"
    participant P2P as "P2P (GossipSub / DHT)"
    participant Val as "Незалежні валідатори"
    participant GW as "Шлюз-емітент"

    Alice->>Alice: 1. Локальне формування чека / PaymentBundle (0 комісії)
    Alice->>Bob: 2. Передача зашифрованого чека або пакета (P2P, месенджер, QR, офлайн)
    Bob->>Bob: 3. Перевірка підписів і доступності графа походження
    opt За наявності зв'язку (або пізніше з черги)
        Alice->>P2P: 4. Публікація компактного анонсу витрати UTXO
        P2P-->>Val: Валідатори завантажують публічний доказ витрати (без відкритого змісту)
    end
    Bob->>Bob: 5. Вільне подальше використання активу без дозволу мережі
    opt Опціональні послуги довіри та остаточне погашення
        Bob->>Val: 6a. Вибіркове розкриття для аудиту / платної гарантії компенсації
        Bob->>GW: 6b. Атомарна перевірка всього незатвердженого графа й погашення
    end
```

---

## 7. Конфлікти в усьому графі, остаточність і гарантії

### 7.1. Діапазон послуг довіри
| Механізм | Що отримує користувач | Хто несе відповідальність |
| :--- | :--- | :--- |
| **Безкоштовний прямий платіж** | Справжній підписаний документ/пакет без мережевих комісій | Ризик подвійної витрати приймає отримувач |
| **Платний аудит** | Незалежну перевірку доступної історії походження, сум та відсутності відомих конфліктів | Валідатор відповідає за точність звіту на момент перевірки (без гарантійної виплати, якщо гарантію не замовлено окремо) |
| **Платна гарантія фінансового гаранта** | Зобов’язання грошової компенсації з застави гаранта, якщо актив буде відхилено через конфлікт | Фінансовий гарант (окремий або поєднаний із валідатором) у межах зарезервованої застави та умов покриття |
| **Остаточне підтвердження шлюзом** | Незворотну реєстрацію або погашення відповідного графа/UTXO у шлюзі-емітенті | Шлюз-емітент (`issuer_gateway_id`) |

### 7.2. Подвійні витрати на будь-якому рівні графа
Подвійне витрачання може статися не лише в останній транзакції, а й **на будь-якому попередньому рівні незатвердженого графа**. Одна подвійна витрата вище за ланцюгом робить спірною всю подальшу гілку платежів, навіть якщо всі наступні учасники діяли добросовісно.

З огляду на це встановлюються жорсткі правила:
1. **Публічний доказ конфлікту:** валідатор публікує в `osanwe/conflicts` обидва автентифіковані докази витрати одного й того самого UTXO. Кожен гаманець перевіряє цей конфлікт самостійно і може відстежити всі похідні гілки, що спираються на скомпрометований вузол графа.
2. **Атомарна перевірка повного графа шлюзом:** під час погашення, блокування або випуску контрольної точки шлюз-емітент зобов’язаний **атомарно перевірити та зафіксувати весь незатверджений граф походження коштів** (від емісії чи останньої затвердженої контрольної точки до кінцевого UTXO), а не лише останню операцію.
3. **Об’єктивне правило першості:** час надходження повідомлень до окремих валідаторів не визначає переможця. У разі конфлікту дійсною визнається лише та гілка, яка **першою успішно погашена або остаточно заблокована у відповідному шлюзі-емітенті**.
4. **Явна зона покриття гарантій:** кожна гарантія фінансового гаранта обов’язково визначає, чи покриває вона **усі можливі конфлікти в усьому незатвердженому графі походження** (до останньої контрольної точки/емісії), чи лише визначену підмножину переходів.
5. **Контроль застав:** шлюз-емітент контролює ліміти застав гарантів, щоб одна й та сама застава не могла забезпечувати необмежену кількість гарантій, а компенсація виплачується саме з цієї застави у разі визнання гілки недійсною.

---

## 8. Клієнтський інтерфейс дій, стани довіри та універсальний протокол платних послуг

Архітектура націлена на максимально простий інтерфейс користувача, у якому всі базові платіжні дії виконуються **автономно, без обов’язкових посередників і з нульовою комісією (`0`)**, а будь-яка платна послуга (аудит, гарантія, випуск чи погашення, архівування) працює через єдиний платіжний механізм протоколу.

### 8.1. Базові дії користувача (повний продукт без скорочень)

| Дія користувача | Поведінка системи | Залежність від посередників | Комісія протоколу |
| :--- | :--- | :--- | :--- |
| **Перегляд балансу всіх валют** | Показує зведений баланс за кожним `currency_id` (57+ активів) шляхом агрегації незалежних `PaymentTrustState` локальних UTXO з опційною деталізацією за `issuer_gateway_id` | **Немає** (локальний стан + опційна синхронізація P2P) | `0` |
| **Відправлення на будь-яку адресу** | Атомарно в локальній БД резервує UTXO, формує чек або `PaymentBundle`, підписує та ставить у чергу відправлення ДО самої передачі | **Немає** (можливе навіть офлайн) | `0` |
| **Створення рахунку на оплату** | Локально формує та підписує структурований `Invoice` із потрібною сумою, валютою та переліком прийнятних емітентів | **Немає** | `0` |
| **Оплата рахунку** | Перевіряє підпис `Invoice`, формує чек або `PaymentBundle` із прив’язкою `invoice_id` і передає отримувачу | **Немає** | `0` |
| **Запит платної послуги (аудиту/гарантії)** | Гаманець автоматично знаходить провайдерів, показує прості пропозиції, оплачує `ServiceQuote` безкомісійним платежем, виконує ідемпотентний запит і перевіряє підписаний результат | **Опціональна ринкова послуга** (вибір пропозиції одним підтвердженням) | **Платна послуга** (оплачується звичайним безкомісійним `PaymentBundle`) |

Користувач не повинен вручну шукати валідаторів у DHT, розбиратися в їхніх мережевих адресах чи вибирати глибину графа UTXO — це автоматично виконує гаманець.

### 8.2. Ортогональні стани довіри (`PaymentTrustState`) та клієнтські структури

Статуси коштів реалізуються не одним взаємовиключним переліком `enum`, а **незалежними ортогональними характеристиками** (`PaymentTrustState`), оскільки платіж може бути одночасно локально перевіреним, аудованим і гарантованим, а згодом отримати конфлікт:

```text
PaymentTrustState {
    local_validation:     enum { VALID, INCOMPLETE, INVALID }
    conflict_status:      enum { NO_KNOWN_CONFLICT, CONFLICT_DETECTED }
    finality_status:      enum { UNFINALIZED, FINALIZED, REJECTED_BY_ISSUER }
    audit_reports:        List<AuditReport>
    guarantees:           List<GuaranteeCertificate>
}

WalletCurrencySummary {
    currency_id:          CurrencyId
    total_local_amount:   U256
    locally_available:    U256              // local_validation == VALID && conflict_status == NO_KNOWN_CONFLICT
    needs_verification:   U256              // local_validation == INCOMPLETE && conflict_status == NO_KNOWN_CONFLICT
    conflicted_amount:    U256              // conflict_status == CONFLICT_DETECTED || finality_status == REJECTED_BY_ISSUER
    audited_amount:       U256              // count(audit_reports) > 0 (ортогонально до інших станів)
    guaranteed_amount:    U256              // є чинні guarantees (не скасовує finality_status)
    finalized_amount:     U256              // finality_status == FINALIZED
    by_gateway:           List<{
                              issuer_gateway_id:  GatewayId
                              amount:             U256
                              utxo_refs:          List<UtxoRef>
                              finalized_amount:   U256
                              unfinalized_amount: U256
                          }>
}

TrustTier = enum {
    LOCAL_INVALID_OR_CONFLICTED, // порушення правил протоколу, виявлений конфлікт або відхилення шлюзом
    LOCAL_INCOMPLETE_HISTORY,    // відсутня частина ланок FinancialProofs до емісії/контрольної точки
    LOCAL_VALID_UNOBSERVED,      // локально валідно, без зовнішньої перевірки мережею чи валідаторами
    AUDITED_SINGLE,              // CLEAN_IN_OBSERVED_GRAPH від 1 валідатора без критичних попереджень
    AUDITED_MULTI_INDEPENDENT,   // узгоджені незалежні AuditReport від >= k різних валідаторів
    ECONOMICALLY_GUARANTEED,     // чинна гарантія покриває весь незатверджений граф до повної суми пакета
    ISSUER_FINALIZED             // усі складники PaymentBundle мають finality_status == FINALIZED
}

PaymentTrustAssessment {
    payment_id:                 DocumentId
    trust_tier:                 TrustTier
    trust_state:                PaymentTrustState
    unfinalized_graph_depth:    u32              // максимальна глибина кроків від емісії / контрольної точки
    missing_proofs_count:       u32              // кількість відсутніх попередніх документів
    independent_audits_clean:   u32              // кількість унікальних валідаторів із вердиктом CLEAN
    audits_with_warnings:       u32              // звіти з INCOMPLETE_HISTORY або розбіжностями
    guaranteed_ratio_bps:       u16              // частка суми пакета (0..10000), покрита повними гарантіями
    finalized_ratio_bps:        u16              // частка суми пакета (0..10000), остаточно підтверджена шлюзами
    explicit_risk_factors:      List<RiskReason> // прозорий перелік залишкових ризиків без магічних оцінок
    recommended_next_action:    Optional<ActionType>
}
```

#### Прогресивна оцінка довіри (`Progressive Trust Disclosure`)
Щоб не змушувати користувача розбиратися в графі UTXO під час звичайних платежів, але водночас дозволяти точно оцінити ризик за потреби:
1. **За замовчуванням** платіж приймається та відображається в балансі локально без обов’язкових запитів до валідаторів.
2. **За запитом користувача або перевищенні налаштованого локального порогу** клієнт детерміновано обчислює `PaymentTrustAssessment`, окремо враховуючи частки кожного `issuer_gateway_id` у складі `PaymentBundle` (щоб часткова остаточність одного шлюзу не приховувала незатверджений залишок іншого).
3. **За потреби високої впевненості без централізованого посередника** клієнт може ініціювати незалежний **мульти-аудит** ($k$ валідаторів різних операторів), замовити гарантію покриття графа або ініціювати остаточну фіксацію у відповідному шлюзі-емітенті.

```mermaid
flowchart TD
    A["Локальне отримання чека / PaymentBundle"] --> B["Автономна перевірка підписів, сум і відомих конфліктів"]
    B --> C{"Звичайний платіж чи підвищений ризик?"}
    C -- "Звичайний" --> D["Локальне зарахування без зовнішніх запитів"]
    C -- "Підвищений ризик" --> E["Оцінка PaymentTrustAssessment + P2P-дозавантаження графа"]
    E --> F["Крок 1: Платний аудит (1 або k незалежних валідаторів)"]
    F --> G["Крок 2: Опціональна гарантія покриття незатвердженого графа"]
    G --> H["Крок 3: Остаточне погашення / контрольна точка у шлюзі-емітенті"]
```

### 8.3. Універсальний механізм платних послуг

Замість створення окремої платіжної інфраструктури під кожен сервіс усі платні операції використовують **єдиний універсальний цикл**, побудований поверх стандартних `Invoice` та `PaymentBundle`:

| Послуга | Формальний результат (`SignedServiceResult`) |
| :--- | :--- |
| Аудит платежу | `AuditReport` |
| Фінансова гарантія | `GuaranteeCertificate` |
| Емісія активу | `IssuanceDocument` |
| Погашення активу | `RedemptionReceipt` |
| Перевипуск / контрольна точка | `CheckpointDocument` |
| Архівне зберігання | `StorageReceipt` |

```text
ServiceDiscovery (DHT) -> ServiceRequest -> ServiceQuote + Invoice -> PaymentBundle -> Виконання послуги -> SignedServiceResult
```

Такий підхід дозволяє стороннім розробникам запускати нові види фінансових послуг без зміни базового платіжного протоколу Osanwe.

### 8.4. Єдина структура транзакції та формальні структури протоколу

Щоб уникнути дублювання громіздких постквантових підписів, транзакція та `PublicSpendProof` спираються на **єдиний підпис авторизації входу** всередині структури `Transaction`:

```text
Transaction {
    PublicHeader {
        protocol_version:           u16
        network_id:                 u32
        tx_id:                      DocumentId        // хеш канонічних полів PublicHeader (крім tx_id)
        currency_id:                CurrencyId
        issuer_gateway_id:          GatewayId
        inputs:                     List<UtxoRef>     // відсортовано й унікально: (prev_tx_id, prev_out_idx)
        output_commitments:         List<OutputCommit>// фіксований порядок: output_index = 0, 1, ...
        private_payload_commitment: Digest            // прив'язка до FinancialProofs || personal_details_hash
    }
    InputAuthorizations: List<{
        input_index:                u32
        spend_pubkey:               PublicKey
        lock_salt:                  Optional<Bytes32> // лише для статичного режиму блокування
        signature:                  Signature         // один підпис над PublicHeader: авторизує витрату й цілісність чека
    }>
    PrivatePayload {
        financial_proofs: {                           // передається наступним власникам для перевірки графа
            input_amounts:          List<U256>
            output_amounts:         List<U256>        // суворо > 0; U256 checked_add без переповнення
            value_salts:            List<Bytes32>
            lock_salts:             List<Bytes32>
            invoice_ref:            Optional<DocumentId>
        }
        personal_details: {                           // залишається лише між безпосередніми сторонами
            recipient_address:      WalletAddress
            memo:                   Optional<String>
            invoice_line_items:     Optional<Bytes>
        }                                             // наступні власники отримують лише personal_details_hash
    }
}

// PublicSpendProof не створює окремого підпису, а перевикористовує існуючі поля Transaction
PublicSpendProof {
    public_header:        Transaction.PublicHeader
    input_authorization:  Transaction.InputAuthorizations[i]
}

PaymentContactCard {
    protocol_version:       u16
    wallet_address:         WalletAddress
    encryption_key_binding: SignedEncryptionKeyBinding // підписаний власником ключ конфіденційного обміну
    onetime_spend_pubkey:   Optional<PublicKey>        // одноразовий ключ; заборонено повторне використання після отримання
    valid_until_ms:         u64
    owner_signature:        Signature
}

Invoice {
    protocol_version:       u16
    invoice_id:             DocumentId        // унікальний хеш інвойсу
    payee_address:          WalletAddress
    encryption_key_binding: Optional<SignedEncryptionKeyBinding>
    onetime_spend_pubkey:   Optional<PublicKey>
    currency_id:            CurrencyId
    amount:                 U256              // суворо > 0
    accepted_gateways:      List<GatewayId>   // порожній список = на розсуд політики гаманця
    require_full_bundle:    bool              // вимога самодостатнього пакета історії
    created_at_ms:          u64
    expires_at_ms:          u64
    memo:                   Optional<String>
    payee_signature:        Signature
}

AuditQuote {
    quote_id:             DocumentId
    target_payment_id:    DocumentId        // обов'язкова прив'язка пропозиції до конкретного платежу
    validator_address:    WalletAddress
    target_scope:         enum { SINGLE_CHECK, FULL_UNFINALIZED_GRAPH }
    service_fee_invoice:  Invoice           // оплата послуги аудиту звичайним платежем
    valid_until_ms:       u64
    validator_signature:  Signature
}

AuditRequest {
    request_id:           DocumentId        // ключ ідемпотентності (повтор не вимагає повторної оплати)
    quote_id:             DocumentId
    target_payment_id:    DocumentId
    disclosure_package:   EncryptedContainer// вибіркове розкриття чека + графа походження для валідатора
    disclosure_commitment:Digest            // криптографічна прив'язка до набору розкритих документів
    fee_payment:          PaymentBundle     // безкомісійна оплата за service_fee_invoice
}

AuditReport {
    report_id:            DocumentId
    quote_id:             DocumentId        // прив'язка результату до погодженої комерційної пропозиції
    target_payment_id:    DocumentId
    validator_address:    WalletAddress
    observed_at_ms:       u64
    observation_cutoff_ms:u64               // момент часу, станом на який зафіксовано знання про конфлікти
    checked_issuers:      List<GatewayId>
    checked_documents:    List<DocumentId>
    missing_documents:    List<DocumentId>
    disclosure_commitment:Digest            // прив'язка до набору розкритих документів
    checked_depth:        u32
    reached_checkpoint:   bool
    sum_conservation_ok:  bool
    validation_errors:    List<String>      // виявлені порушення правил протоколу
    conflicts_found:      List<ConflictProof>
    verdict:              enum { CLEAN_IN_OBSERVED_GRAPH, INCOMPLETE_HISTORY, CONFLICT_DETECTED, PROTOCOL_ERROR }
    validator_signature:  Signature
}
```

#### Механіка та комерційні ризики аудиту
- **Ідемпотентність запиту:** повторна відправка того самого `AuditRequest` (через втрату зв’язку або таймаут) повинна повертати вже сформований `AuditReport` або статус очікування без вимоги повторної оплати.
- **Комерційний ризик невиконання:** зберігається ризик, що користувач оплатить `service_fee_invoice`, а аудитор не надасть результат. Цей ризик знижується репутацією провайдерів у мережі, підписаним `AuditQuote` як доказом умов та добровільними гарантійними/ескроу-механізмами без запровадження обов’язкового посередника.

```mermaid
sequenceDiagram
    participant User as "Гаманець користувача"
    participant DHT as "libp2p Kademlia DHT"
    participant Val as "Обраний валідатор"

    User->>DHT: 1. Автоматичний ServiceDiscovery для валюти/емітента платежу
    User->>Val: 2. Запит ServiceQuote для target_payment_id (Request/Response)
    Val-->>User: 3. Підписаний AuditQuote (із target_payment_id + service_fee_invoice)
    User->>User: 4. Атомарний локальний запис fee_payment (комісія = 0) + формування disclosure_package
    User->>Val: 5. Ідемпотентний AuditRequest (повтор при збої без повторної оплати)
    Val->>Val: 6. Перевірка оплати, сумового балансу графа та бази конфліктів до observation_cutoff_ms
    Val-->>User: 7. Підписаний AuditReport (перевірка підпису, quote_id, платежу та disclosure_commitment)
```

### 8.5. Атомарність локального гаманця, багатопристроєвість та псевдокод

Критичною умовою запобігання випадковим подвійним витратам при збоях є **атомарна фіксація витрати UTXO та нових документів у локальній БД ДО будь-якої передачі чека отримувачу або в P2P-мережу**:

```text
function create_autonomous_payment(wallet, recipient_target, currency_id, target_amount, invoice_opt):
    assert target_amount > 0
    db_tx = wallet.local_db.begin_serializable_tx()
    try:
        (bundle, _delivery_id) = build_and_commit_payment_in_tx(
            wallet, db_tx, recipient_target, currency_id, target_amount, invoice_opt
        )
        db_tx.commit()
    catch err:
        db_tx.rollback()
        throw err

    dispatch_pending_deliveries_and_outbox(wallet)
    return bundle


function build_and_commit_payment_in_tx(wallet, db_tx, recipient_target, currency_id, target_amount, invoice_opt):
    recipient_address = resolve_wallet_address(recipient_target)
    if invoice_opt != null:
        assert verify_signature(invoice_opt) == true
        assert now_ms() <= invoice_opt.expires_at_ms
        assert invoice_opt.payee_address == recipient_address
        assert invoice_opt.currency_id == currency_id
        assert invoice_opt.amount == target_amount
        allowed_gateways = invoice_opt.accepted_gateways
    else:
        allowed_gateways = wallet.default_accepted_gateways(currency_id)

    // Одноразовий SpendKey із контактної картки/інвойсу не використовується повторно після споживання
    recipient_auth = resolve_output_auth(recipient_target, db_tx)

    selected_utxos = db_tx.select_spendable_utxos(currency_id, allowed_gateways, target_amount)
    assert checked_sum_u256(selected_utxos) >= target_amount

    grouped_inputs = group_by(selected_utxos, u -> u.issuer_gateway_id)
    documents = []
    change_utxos = []
    public_spend_proofs = []
    actually_spent_utxos = []
    remaining_needed = target_amount

    for (gateway_id, inputs) in grouped_inputs:
        input_sum = checked_sum_u256(inputs)
        allocated = min(input_sum, remaining_needed)
        if allocated == 0:
            continue
        remaining_needed = checked_sub_u256(remaining_needed, allocated)
        change = checked_sub_u256(input_sum, allocated)

        // Заборона нульових виходів і переповнень U256; один підпис на вхід у InputAuthorizations
        outputs = [ output(recipient_auth, allocated, invoice_id = invoice_opt?.invoice_id) ]
        if change > 0:
            outputs.append(output(wallet.fresh_change_spend_key(), change))

        tx = build_and_sign_transaction(
            currency_id = currency_id,
            issuer_gateway_id = gateway_id,
            inputs = sort_unique_inputs(inputs),
            outputs = outputs,
            personal_details = build_personal_details(recipient_address, invoice_opt)
        )

        // PublicSpendProof формується БЕЗ створення нового підпису (перевикористовує tx.InputAuthorizations)
        spend_proofs = extract_public_spend_proofs(tx.public_header, tx.input_authorizations)

        documents.append(package_for_recipient(tx, recipient_target))
        if change > 0:
            change_utxos.append(tx.change_output())
        public_spend_proofs.extend(spend_proofs)
        actually_spent_utxos.extend(inputs)

    assert remaining_needed == 0

    bundle = PaymentBundle(
        documents = documents,
        // Передаються лише FinancialProofs попередніх ланок + personal_details_hash (без чужих мемо)
        provenance_graph = db_tx.collect_financial_proofs_ancestors(actually_spent_utxos),
        network_fee = 0
    )

    // Позначаємо витраченими ВИКЛЮЧНО ті UTXO, які фактично увійшли до підписаних документів
    db_tx.mark_utxos_spent(actually_spent_utxos, by_bundle = bundle.id)
    db_tx.insert_utxos(change_utxos)
    db_tx.save_payment_bundle(bundle)
    db_tx.cache_public_spend_proofs(public_spend_proofs)
    delivery_id = db_tx.enqueue_delivery_task(recipient_address, bundle)
    db_tx.enqueue_outbox_announcements(to_compact_announcements(public_spend_proofs))

    return (bundle, delivery_id)


function verify_received_invoice_payment(invoice, payment_bundle):
    assert verify_signature(invoice) == true
    assert invoice.amount > 0
    matched_sum = 0
    for doc in payment_bundle.documents:
        assert doc.public_header.currency_id == invoice.currency_id
        if length(invoice.accepted_gateways) > 0:
            assert doc.public_header.issuer_gateway_id in invoice.accepted_gateways
        for out in doc.outputs_for(invoice.payee_address):
            if out.invoice_ref == invoice.invoice_id:
                assert out.amount > 0
                matched_sum = checked_add_u256(matched_sum, out.amount)
    assert matched_sum >= invoice.amount
    return true


function request_paid_audit(wallet, target_payment_id, validator_peer, audit_scope, allow_new_audit_opt):
    quote = p2p_request(validator_peer, GetAuditQuote(target_payment_id, audit_scope))
    assert verify_signature(quote) == true
    assert quote.target_payment_id == target_payment_id
    assert quote.target_scope == audit_scope
    assert now_ms() <= quote.valid_until_ms

    // Паралельне замовлення та відновлення перевіряються ВСЕРЕДИНІ серіалізованої db_tx (з UNIQUE індексом БД)
    db_tx = wallet.local_db.begin_serializable_tx()
    order = null
    need_dispatch = false
    try:
        existing = db_tx.find_pending_audit_order(target_payment_id, validator_peer, audit_scope)
        if existing != null:
            order = existing
        else:
            if not allow_new_audit_opt:
                completed = db_tx.find_completed_audit(target_payment_id, validator_peer, audit_scope)
                if completed != null:
                    db_tx.rollback()
                    return completed.report

            (fee_payment, _deliv) = build_and_commit_payment_in_tx(
                wallet = wallet,
                db_tx = db_tx,
                recipient_target = quote.service_fee_invoice,
                currency_id = quote.service_fee_invoice.currency_id,
                target_amount = quote.service_fee_invoice.amount,
                invoice_opt = quote.service_fee_invoice
            )

            (disclosure, expected_commitment) = build_selective_disclosure(
                payment_id = target_payment_id,
                include_ancestors = (audit_scope == FULL_UNFINALIZED_GRAPH),
                encrypt_for = quote.validator_address
            )

            req = AuditRequest(
                request_id = deterministic_request_id(quote.quote_id, target_payment_id),
                quote_id = quote.quote_id,
                target_payment_id = target_payment_id,
                disclosure_package = disclosure,
                disclosure_commitment = expected_commitment,
                fee_payment = fee_payment
            )

            // UNIQUE(target_payment_id, validator_address, audit_scope) WHERE status = 'PAID_PENDING_REPORT'
            order = db_tx.save_audit_order(
                quote = quote,
                audit_request = req,
                fee_payment_id = fee_payment.id,
                status = "PAID_PENDING_REPORT"
            )
            need_dispatch = true
        db_tx.commit()
    catch err:
        db_tx.rollback()
        throw err

    if need_dispatch:
        dispatch_pending_deliveries_and_outbox(wallet)

    report = p2p_request_idempotent(validator_peer, order.audit_request)
    return finalize_audit_order(wallet, order, report)


function finalize_audit_order(wallet, order, report):
    assert verify_signature(report, expected_signer = order.quote.validator_address) == true
    assert report.quote_id == order.quote.quote_id
    assert report.target_payment_id == order.audit_request.target_payment_id
    assert report.validator_address == order.quote.validator_address
    assert report.disclosure_commitment == order.audit_request.disclosure_commitment
    wallet.local_db.complete_audit_order(order.id, report)
    return report


function evaluate_payment_trust(wallet, payment_bundle, min_independent_auditors):
    state = wallet.compute_payment_trust_state(payment_bundle)
    risks = []

    conflict_reports = filter(state.audit_reports, r -> r.verdict == CONFLICT_DETECTED or length(r.conflicts_found) > 0)
    if state.local_validation == INVALID or state.conflict_status == CONFLICT_DETECTED or state.finality_status == REJECTED_BY_ISSUER or length(conflict_reports) > 0:
        return PaymentTrustAssessment(
            payment_id = payment_bundle.id,
            trust_tier = LOCAL_INVALID_OR_CONFLICTED,
            trust_state = state,
            explicit_risk_factors = derive_conflict_or_invalidity_reasons(state, conflict_reports),
            recommended_next_action = REJECT_OR_DISPUTE
        )

    missing_count = count_missing_ancestors(wallet.local_db, payment_bundle)
    depth = max_unfinalized_depth(wallet.local_db, payment_bundle)
    if depth > wallet.policy.recommended_checkpoint_depth:
        risks.append(DEEP_UNFINALIZED_GRAPH(depth))

    if state.local_validation == INCOMPLETE or missing_count > 0:
        risks.append(MISSING_PROVENANCE_LINKS(missing_count))
        return PaymentTrustAssessment(
            payment_id = payment_bundle.id,
            trust_tier = LOCAL_INCOMPLETE_HISTORY,
            trust_state = state,
            unfinalized_graph_depth = depth,
            missing_proofs_count = missing_count,
            explicit_risk_factors = risks,
            recommended_next_action = FETCH_P2P_PROOFS
        )

    // Точний розрахунок часток у базисних пунктах (0..10000) з урахуванням неатомарності шлюзів
    finalized_bps = checked_ratio_bps(compute_finalized_amount(payment_bundle, state), payment_bundle.total_amount)
    if finalized_bps == 10000:
        return PaymentTrustAssessment(
            payment_id = payment_bundle.id,
            trust_tier = ISSUER_FINALIZED,
            trust_state = state,
            unfinalized_graph_depth = 0,
            missing_proofs_count = 0,
            finalized_ratio_bps = 10000,
            explicit_risk_factors = [],
            recommended_next_action = null
        )

    guaranteed_bps = checked_ratio_bps(compute_full_graph_guaranteed_amount(payment_bundle, state.guarantees), payment_bundle.total_amount)
    protocol_err_audits = filter(state.audit_reports, r -> r.verdict == PROTOCOL_ERROR)
    incomplete_audits = filter(state.audit_reports, r -> r.verdict == INCOMPLETE_HISTORY)
    clean_validators = distinct_validators_with_verdict(state.audit_reports, CLEAN_IN_OBSERVED_GRAPH)
    warning_count = length(protocol_err_audits) + length(incomplete_audits)

    if finalized_bps < 10000:
        risks.append(NOT_FINALIZED_BY_ISSUER(finalized_bps))
    if length(protocol_err_audits) > 0:
        risks.append(VALIDATOR_REPORTED_PROTOCOL_ERROR(length(protocol_err_audits)))
    if length(incomplete_audits) > 0:
        risks.append(VALIDATOR_OBSERVED_INCOMPLETE_HISTORY(length(incomplete_audits)))

    if guaranteed_bps == 10000 and length(protocol_err_audits) == 0:
        tier = ECONOMICALLY_GUARANTEED
        next_action = FINALIZE_AT_GATEWAY
    elif length(clean_validators) >= min_independent_auditors and warning_count == 0:
        tier = AUDITED_MULTI_INDEPENDENT
        next_action = BUY_GUARANTEE
    elif length(clean_validators) >= 1 and length(protocol_err_audits) == 0:
        tier = AUDITED_SINGLE
        risks.append(SINGLE_VALIDATOR_BLIND_SPOT)
        next_action = ORDER_MULTI_AUDIT
    else:
        tier = LOCAL_VALID_UNOBSERVED
        risks.append(UNAUDITED_DOUBLE_SPEND_RISK)
        next_action = ORDER_MULTI_AUDIT

    return PaymentTrustAssessment(
        payment_id = payment_bundle.id,
        trust_tier = tier,
        trust_state = state,
        unfinalized_graph_depth = depth,
        missing_proofs_count = 0,
        independent_audits_clean = length(clean_validators),
        audits_with_warnings = warning_count,
        guaranteed_ratio_bps = guaranteed_bps,
        finalized_ratio_bps = finalized_bps,
        explicit_risk_factors = risks,
        recommended_next_action = next_action
    )


function request_multi_validator_audit(wallet, payment_bundle, validator_peers, audit_scope, min_independent_auditors):
    distinct_peers = unique_by_validator_address(validator_peers)
    for peer in distinct_peers:
        request_paid_audit(wallet, payment_bundle.id, peer, audit_scope, allow_new_audit_opt = false)
    return evaluate_payment_trust(wallet, payment_bundle, min_independent_auditors)
```

#### Багатопристроєве використання гаманця та межі синхронізації стану
Для роботи на кількох пристроях під єдиною ідентичністю (`RootIdentity`) кожен пристрій отримує **незалежні ключі витрачання та власні призначені виходи (`AssignedUTXOs`)** без центрального сервера координації:

```text
Wallet
+-- RootIdentity
+-- Desktop    -> DeviceSpendKeys + AssignedUTXOs
+-- Smartphone -> DeviceSpendKeys + AssignedUTXOs
+-- Tablet     -> DeviceSpendKeys + AssignedUTXOs
```

- Кожен пристрій автономно й атомарно витрачає лише свої `AssignedUTXOs`; перекази між власними пристроями виконуються як звичайні безкомісійні транзакції, а інтерфейс може показувати зведений баланс станом на останню синхронізацію.
- **Спільне автономне витрачання одних і тих самих UTXO на кількох пристроях без ризику подвійної витрати неможливе.**
- Мережева звірка після відновлення застарілої резервної копії зменшує ризик повторної витрати, але **не гарантує відсутності ще не опублікованих транзакцій**.

---

## 9. Межі відповідальності архітектурних компонентів

Жоден компонент не повинен перебирати на себе повноваження іншого рівня:

| Компонент | Відповідальність |
| :--- | :--- |
| **Гаманець** | Автономний фінансовий облік, атомарне керування локальною БД UTXO, інтерфейс та операції користувача |
| **Платіжний протокол** | Формальні правила формування, серіалізації та перевірки фінансових документів, інвойсів і пакетів |
| **Криптографічне ядро** | Справжність підписів, цілісність ідентифікаторів та конфіденційність документів/ключів |
| **P2P-мережа (`libp2p`)** | Пошук учасників/документів, доставка та асинхронне поширення інформації без права цензури |
| **Валідатор** | Збір публічних фактів витрат, виявлення конфліктів у графі та надання платного аудиту |
| **Фінансовий гарант** | Економічна компенсація визначених ризиків із зарезервованої застави |
| **Фінансовий шлюз** | Емісія, облік резервів і лімітів застав, остаточність і погашення всього незатвердженого графа |
| **Архівний вузол** | Довгострокова реплікація й доступність публічних доказів та зашифрованих документів |

---

## 10. Фундаментальний тест коректності та відкриті виклики

### 10.1. Критерій автономності: «Що станеться, якщо всі зовнішні сервіси Osanwe одночасно стануть недоступними?»

Будь-яке архітектурне рішення перевіряється цим тестом: якщо недоступність зовнішнього сервісу блокує базові платіжні операції, воно суперечить концепції Osanwe.

| Функція | Поведінка при повній недоступності зовнішніх сервісів |
| :--- | :--- |
| Перегляд локальних балансів | **Працює** |
| Створення гаманця | **Працює** |
| Створення платежу | **Працює** |
| Передача чека файлом / офлайн-каналом | **Працює** |
| Імпорт отриманого чека / пакета | **Працює** |
| Створення рахунку | **Працює** |
| Оплата рахунку | **Працює** |
| Локальна криптографічна перевірка | **Працює** |
| Перевірка наявної локальної історії | **Працює** |
| Подальше витрачання локально доступних коштів | **Працює** (із прийняттям відповідних ризиків при неповній історії) |
| Мережева синхронізація та публікація анонсів | **Очікує відновлення зв’язку** (у локальній черзі) |
| Зовнішній аудит | **Тимчасово недоступний** |
| Фінансове гарантування | **Тимчасово недоступне** |
| Емісія та погашення активів | **Тимчасово недоступні** |

### 10.2. Подальші напрями формалізації (без скорочення продукту)
Фундаментальна концепція сформована; подальша інженерна деталізація перед реалізацією зосереджується на чотирьох питаннях:
1. Формальна коректність переходів фінансового протоколу та тест-вектори графа.
2. Захист від випадкових подвійних витрат при відновленні застарілих бекапів і мультипристроєвому використанні.
3. Надійність реплікації й доступності приватної історії походження коштів.
4. Механіка економічної забезпеченості застав гарантів у конкурентному ринку шлюзів.

---

## 11. Порівняння з типовим блокчейном

| Властивість | Типовий блокчейн | Osanwe |
| :--- | :--- | :--- |
| Створення платежу | Локально | Локально |
| Передача платежу | Через мережу блокчейну | Будь-яким способом (P2P, месенджер, QR, офлайн) |
| Глобальний консенсус | Необхідний для проведення й остаточності | Не потрібний для передачі чека |
| Блоки | Так | Ні |
| Майнінг або стейкінг | Залежно від мережі | Не потрібні |
| Комісія за прямий переказ | Зазвичай є | Відсутня (`0`) |
| Зберігання історії | Усі повні вузли мережі | Зацікавлені учасники (валідатори, архіви, шлюзи, локальні бекапи гаманців) |
| Валідація | Обов’язковий допуск платежу до виконання | Незалежна конкурентна інформаційна послуга |
| Остаточність платежу | Забезпечується глобальним консенсусом | Визначається виключно шлюзом-емітентом через атомарну реєстрацію всього незатвердженого графа |
| Гарантія від збитків | Не відокремлена від остаточності | Окрема платна послуга фінансового гаранта (компенсація із застави; не робить конфліктну транзакцію остаточною) |
| Джерело доходів вузлів | Обов’язкові комісії та емісійна винагорода | Платний аудит, фінансові гарантії та шлюзові сервіси |

---

## 12. Зв’язок з іншими документами проєкту

- Повна продуктова концепція, сценарії інтерфейсу користувача та логічна структура автономного гаманця описані в **[APP_CONCEPT.md](APP_CONCEPT.md)**.
- Конкретні криптографічні алгоритми, вимоги до квантової стійкості, керування ключами, серіалізація та формати зашифрованих контейнерів описано окремо в **[POST_QUANTUM_PLAN.md](POST_QUANTUM_PLAN.md)** (розділи `POST_QUANTUM_PLAN.md`, що торкаються застарілої серверної моделі, мають узгоджуватися з цією децентралізованою архітектурою без зміни самих криптографічних примітивів).
- Поточний вебзастосунок у цьому репозиторії демонструє попередню централізовану пісочницю протоколу; цей документ фіксує цільову децентралізовану архітектуру без зміни коду застосунку.
