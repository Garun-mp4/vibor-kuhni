# Выбор кухни

Демонстрационная страница, закрытая от индексации через robots. Публичный URL доступен без авторизации.

## Материалы

[Карточка и отзывы на Яндекс Картах](https://yandex.ru/maps/org/vybor_kukhni/103285285782/reviews/). Проект со светлым низом и верхними фасадами под дуб взят из отзыва Arina Ponkratova от 29 мая 2023 года. Размеры модели оценочные, обеденная группа добавлена для масштаба. Видео и обложки созданы по пяти интерьерным визуализациям с плавным кадрированием и перекрёстными переходами. На всех экранах сайт сразу показывает рейтинг и пять отзывов из сохранённого ответа публичного виджета Яндекса от 20 декабря 2026 года (`catalog/reviews.json`). При загрузке страницы они обновляются через `/api/reviews`. Сервер кеширует данные на час. Если ответ пустой или недоступен, карточки остаются на странице.

- [0.jpg](https://avatars.mds.yandex.net/get-altay/14377326/2a000001955b790096dfad53a5e60f5acedc/XXL_height)
- [1.jpg](https://avatars.mds.yandex.net/get-altay/15017195/2a000001955b78f1fc46db0face47b14bdba/XXL_height)
- [2.jpg](https://avatars.mds.yandex.net/get-altay/15153151/2a000001955b78ed7555fc3c6d54a94fcfd8/XXL_height)
- [7.jpg](https://avatars.mds.yandex.net/get-altay/13941727/2a000001924e54d52762b143a645deeed25f/XXL_height)
- [8.jpg](https://avatars.mds.yandex.net/get-altay/14402904/2a000001924e54d79c6ab10ac0a12b41709d/XXL_height)
- [9.jpg](https://avatars.mds.yandex.net/get-altay/10141118/2a0000018a7dbe622973c5a4fa4ee5dbee80/XXL_height)
- [10.jpg](https://avatars.mds.yandex.net/get-altay/9770129/2a0000018a7dbe61e5a9d9d18ccfefc95ca4/XXL_height)
- [17.jpg](https://avatars.mds.yandex.net/get-altay/1005628/2a0000018867f24ddddc185736cca4006284/XXL_height)
- [18.jpg](https://avatars.mds.yandex.net/get-altay/927353/2a0000018867f22b2fbb2af0df32030c767b/XXL_height)
- [20.jpg](https://avatars.mds.yandex.net/get-altay/8075227/2a0000018877c6418cc607a81f48487f1871/XXL_height)
- [21.jpg](https://avatars.mds.yandex.net/get-altay/7981565/2a0000018877c6435ebacfbd8effe36fd4d9/XXL_height)

## Перед коммерческим запуском

Согласовать фотографии, права, тексты, контакты и расценки. В calculator.js заданы условные ставки за метр, надбавка за угол и разброс ±10%. Сумма видна только в демо. В обращение попадают планировка, длина кухни и материал фасадов. Номер для звонков и WhatsApp задан в catalog/contact.js. Сайт не собирает телефоны.

## Разработка

Node.js 22.12+, npm ci, npm run dev. Для Vercel используется Vite, сборка npm run build, каталог dist.

## Материалы 3D-сцены

Текстуры Poly Haven, CC0 — [дуб](https://polyhaven.com/a/oak_veneer_01), [орех](https://polyhaven.com/a/natural_walnut_veneer), [камень](https://polyhaven.com/a/marble_01). Диффузные карты 1K сжаты в WebP.

Дополнительные ракурсы кухни из отзыва Марии — [15.jpg](https://avatars.mds.yandex.net/get-altay/10092863/2a0000018d5ff230071db8df772d452a261b/XXL_height), [16.jpg](https://avatars.mds.yandex.net/get-altay/11003990/2a0000018d5ff232f7d4e35f2740f74916e7/XXL_height).

Отзыв Ирины Корольковой с фотографиями шкафа и кухни — [шкаф](https://avatars.mds.yandex.net/get-altay/9831711/2a0000018e8e522c1430356d336104b19f53/XXL_height), [кухня](https://avatars.mds.yandex.net/get-altay/13299246/2a0000018e8e51846c1c64bb24b0ddf439fa/XXL_height), [мойка](https://avatars.mds.yandex.net/get-altay/911432/2a0000018e8e51c22e0123c65a3e8365f8ba/XXL_height).

«Выбор мебели» — рабочее название концепта. Виджеты показывают исходную карточку «Выбор кухни». Визуализации в ролике и блоке услуг иллюстрируют варианты меблировки и не являются фотографиями работ. Фабрики упомянуты по информации Светланы. Перед открытием индексации согласовать бренд и добавить утверждённые каталоги и условия.

## Визуализации для витрины

Встроенный генератор изображений создал файлы `public/interiors/*.webp` по мотивам исходных кадров. Кухня marble и образцы materials основаны на 15.jpg и 16.jpg, oak на 18.jpg, wardrobe на 6.jpg, ash на 9.jpg, graphite на 8.jpg, ivory на 3.jpg, table на dining.webp. Для кадров `*-detail.webp` использованы соответствующие визуализации кухонь.

Отделка и детали могут отличаться от оригиналов. В тестах эти обложки используются для примеров моделей. На рабочую витрину фотографии моделей попадают только через админку. В разделе «Готовые проекты» и при открытии фотографий из блока «О компании» остаются оригинальные снимки.
