init -1:
    style wnfh_logbook_body is default:
        font wnfh_FONTS + "IntroDemo-BlackCAPS.otf"
        color "#FFFFFF"
        size 21
        text_align 0.5
        line_spacing 2
        outlines [(0, "#000", 2, 2)]
        kerning 0.6

    style wnfh_logbook_small is wnfh_logbook_body:
        size 14
        line_spacing 0


default wnfh_logbook_unlocked_characters = []
default wnfh_logbook_unlocked_facts = []
default wnfh_logbook_unlocked_gallery = []


init python:
    # Правая половина frame_gradient.png (578x50): яркость у левого края, затухание вправо.
    wnfh_logbook_left_gradient_crop = (289, 0, 289, 50)

    # Редактируемый контент раздела «Персонажи».
    # bio — абзац под портретом, facts — список строк для правой колонки.
    wnfh_logbook_characters_info = {
        "kat": {
            "bio": u"Новенькая в отряде. Смелая, ироничная и очень наблюдательная. Не спешит открываться незнакомым людям, но ради близких готова на многое.",
            "facts": [
                u"Новенькая в отряде: держится настороженно и не сразу подпускает к себе.",
                u"Замечает мелкие детали и хорошо чувствует, когда собеседник недоговаривает.",
                u"Ценит людей, которые держат слово и не бросают в беде.",
                u"Колючие шутки — её способ скрыть смущение.",
            ],
        },
        "un": {
            "bio": u"Тихая, деликатная и очень наблюдательная. Любит рисовать и подолгу остаётся наедине с собой; рядом с ней хочется говорить тише.",
            "facts": [
                u"Обожает рисовать и может часами не замечать, что происходит вокруг.",
                u"Предпочитает тишину и небольшие компании шумным сборищам.",
                u"Стесняется громких комплиментов, но тонко чувствует искренность.",
                u"В её рисунках гораздо больше решимости, чем в словах.",
            ],
        },
        "mi": {
            "bio": u"Энергичная, общительная и непоседливая. Заряжает окружающих оптимизмом, обожает музыку и терпеть не может скуку.",
            "facts": [
                u"Очень долго рассказывает о своей семье и почти не устаёт от собственного рассказа.",
                u"Боится американцев из-за пережитого в детстве опыта.",
                u"Так ответственно относится к порядку в своём кружке, что умудряется там же засыпать.",
                u"Не любит муравьёв после того, как они покусали её, пока она тыкала муравейник веткой.",
                u"Обожает чай редких сортов, но никогда не выговаривает их названия с первого раза.",
                u"Ненавидит манную кашу.",
                u"Характер общительный. Пока не замужем.",
            ],
        },
        "dv": {
            "bio": u"Дерзкая и независимая. Производит впечатление грозы лагеря, но за этой бронёй скрывается честный и преданный человек.",
            "facts": [
                u"Остра на язык и не боится вступать в спор.",
                u"Не терпит несправедливости, даже если защищать приходится того, кто ей не нравится.",
                u"Любит громкую музыку и умеет постоять за себя.",
                u"Свою уязвимость прячет за сарказмом и вызовом.",
            ],
        },
        "usw": {
            "bio": u"Заводная и озорная, вечно втягивает окружающих в свои авантюры. Под детской непосредственностью прячет ответственность, о которой не любит говорить вслух.",
            "facts": [
                u"Неутомимая выдумщица: её розыгрыши успевают надоесть раньше, чем она сама.",
                u"Обожает приключения и с трудом высиживает на месте дольше пяти минут.",
                u"Гораздо внимательнее и взрослее, чем хочет казаться.",
                u"Старается сохранить юный задор, совмещая его с вполне взрослыми заботами.",
            ],
        },
        "sl": {
            "bio": u"Отзывчивая, деятельная и ответственная. Ей хочется помочь каждому, поэтому она часто забывает, что помощь иногда нужна и ей самой.",
            "facts": [
                u"Берёт на себя организацию дел, когда остальные ещё только собираются с мыслями.",
                u"Ко всем относится внимательно и старается никого не оставлять в стороне.",
                u"Редко жалуется на усталость и просит помощи, даже когда она действительно нужна.",
                u"Верит, что доброе дело убедительнее любых слов.",
            ],
        },
        "mt": {
            "bio": u"Вожатая отряда. Строгая и требовательная, но под её командирским тоном прячется искренняя забота о воспитанниках.",
            "facts": [
                u"Ведёт отряд твёрдой рукой и требует порядка во всём.",
                u"Переживает за каждого пионера, хотя не всегда показывает это открыто.",
                u"Умеет быть неожиданно мягкой, когда ситуация того действительно требует.",
                u"Её строгость — не каприз, а попытка уберечь от лишних ошибок.",
            ],
        },
        "din": {
            "bio": u"Спокойная и вдумчивая. Не терпит суеты и пустых разговоров, зато внимательна к тем, кто ей по-настоящему интересен.",
            "facts": [
                u"Не любит лишней суеты и предпочитает сначала всё как следует обдумать.",
                u"Замечает детали, которые обычно ускользают от остальных.",
                u"Говорит прямо и не тратит слов на пустые любезности.",
            ],
        },
        "sv": {
            "bio": u"Открытая, бойкая и доброжелательная. Умеет организовать окружающих и поддержать тех, кому в этот момент непросто.",
            "facts": [
                u"Легко находит общий язык с новыми людьми и быстро становится своей в компании.",
                u"Не боится брать на себя ответственность, если видит, что дело стоит того.",
                u"Умеет подбодрить в нужный момент, даже если сама устала.",
            ],
        },
        "mz": {
            "bio": u"Хозяйка библиотеки и строгая хранительница порядка. Ворчливая и требовательная, но переживает за своё дело и за тех, кто приходит к ней за помощью.",
            "facts": [
                u"Ответственно относится к работе в библиотеке и трепетно следит за порядком.",
                u"Любит книги и печатную технику, с которой умеет обращаться на «ты».",
                u"Строгость прячет за ворчливым тоном, но переживает за дело и людей искренне.",
                u"Ценит честность и не выносит, когда правила нарушают без уважения.",
            ],
        },
    }

    wnfh_logbook_default_character_info = {
        "bio": u"Информация о герое будет дополняться по мере развития сюжета.",
        "facts": [u"Список интересных фактов пока пуст."],
    }

    def wnfh_logbook_character_info(character):
        return wnfh_logbook_characters_info.get(character, wnfh_logbook_default_character_info)

    def wnfh_logbook_fact_key(character, fact_number):
        return "%s:%d" % (character, fact_number)

    def wnfh_logbook_is_character_unlocked(character):
        return character in wnfh_logbook_unlocked_characters

    def wnfh_logbook_is_fact_unlocked(character, fact_number):
        return wnfh_logbook_fact_key(character, fact_number) in wnfh_logbook_unlocked_facts

    def wnfh_logbook_first_unlocked_character():
        for character in wnfh_character_order:
            if character in wnfh_logbook_unlocked_characters:
                return character
        return None

    def wnfh_logbook_unlock_character(character):
        """Открыть персонажа в дневнике. Пример: $ wnfh_logbook_unlock_character("kat")"""
        if character not in wnfh_character_order:
            return False
        if character not in wnfh_logbook_unlocked_characters:
            wnfh_logbook_unlocked_characters.append(character)
        return True

    def wnfh_logbook_unlock_fact(character, fact_number):
        """Открыть факт персонажа. Нумерация фактов — с единицы.

        Пример: $ wnfh_logbook_unlock_fact("kat", 1)
        """
        try:
            fact_number = int(fact_number)
        except Exception:
            return False

        if character not in wnfh_character_order:
            return False

        character_info = wnfh_logbook_character_info(character)
        if fact_number < 1 or fact_number > len(character_info.get("facts", [])):
            return False

        if not wnfh_logbook_unlock_character(character):
            return False

        fact_key = wnfh_logbook_fact_key(character, fact_number)
        if fact_key not in wnfh_logbook_unlocked_facts:
            wnfh_logbook_unlocked_facts.append(fact_key)
        return True

    def wnfh_logbook_unlocked_fact_texts(character):
        result = []
        for fact_index, fact_text in enumerate(wnfh_logbook_character_info(character).get("facts", []), 1):
            if wnfh_logbook_is_fact_unlocked(character, fact_index):
                result.append(fact_text)
        return result

    def wnfh_logbook_gallery_key(mode, name):
        return "%s:%s" % (mode, name)

    def wnfh_logbook_normalize_gallery_mode(mode):
        if mode in ("bg", "background", "backgrounds"):
            return "bg"
        if mode in ("cg", "art", "arts"):
            return "cg"
        return None

    def wnfh_logbook_is_gallery_unlocked(mode, name):
        return wnfh_logbook_gallery_key(mode, name) in wnfh_logbook_unlocked_gallery

    def wnfh_logbook_unlock_gallery(mode, name):
        """Открыть конкретное изображение в галерее дневника.

        mode — "bg" (фоны) или "cg" (арты/CG).
        Пример: $ wnfh_logbook_unlock_gallery("cg", "d8_me_kat_boathouse_wnfh")
        """
        mode = wnfh_logbook_normalize_gallery_mode(mode)
        if mode is None:
            return False
        if not wnfh_gallery_has_item(mode, name):
            return False

        gallery_key = wnfh_logbook_gallery_key(mode, name)
        if gallery_key not in wnfh_logbook_unlocked_gallery:
            wnfh_logbook_unlocked_gallery.append(gallery_key)
        return True

    def wnfh_logbook_unlock_art(name):
        """Открыть арт/CG в галерее. Пример: $ wnfh_logbook_unlock_art("d8_me_kat_boathouse_wnfh")"""
        return wnfh_logbook_unlock_gallery("cg", name)

    def wnfh_logbook_unlock_cg(name):
        """Синоним wnfh_logbook_unlock_art для CG-изображений."""
        return wnfh_logbook_unlock_gallery("cg", name)

    def wnfh_logbook_unlock_background(name):
        """Открыть фон в галерее. Пример: $ wnfh_logbook_unlock_background("ext_sky_wnfh")"""
        return wnfh_logbook_unlock_gallery("bg", name)

    def wnfh_logbook_image_seen(mode, name):
        if not wnfh_logbook_is_gallery_unlocked(mode, name):
            try:
                if (mode, name) not in persistent._seen_images:
                    return False
            except Exception:
                return False

        try:
            return renpy.has_image((mode, name), exact=True)
        except TypeError:
            try:
                return renpy.has_image((mode, name))
            except Exception:
                return True
        except Exception:
            return True


    def wnfh_logbook_reset_gallery(mode=None):
        """Сбросить открытые изображения галереи.

        mode — "bg" (фоны), "cg" (арты/CG) или None (все режимы).
        Очищает и ручные открытия текущего сохранения, и просмотренные изображения.
        """
        if mode is not None:
            mode = wnfh_logbook_normalize_gallery_mode(mode)
            if mode is None:
                return False
            modes = [mode]
        else:
            modes = list(wnfh_gallery_modes)

        try:
            unlocked = store.wnfh_logbook_unlocked_gallery
        except Exception:
            unlocked = None
        if not isinstance(unlocked, list):
            unlocked = []
            store.wnfh_logbook_unlocked_gallery = unlocked

        removed = 0
        for gallery_mode in modes:
            prefix = gallery_mode + ":"
            kept = []
            for gallery_key in unlocked:
                if isinstance(gallery_key, basestring) and gallery_key.startswith(prefix):
                    removed += 1
                else:
                    kept.append(gallery_key)
            unlocked[:] = kept

            try:
                seen = persistent._seen_images
            except Exception:
                seen = None
            if seen is not None:
                for image_name in wnfh_gallery_image_names(gallery_mode):
                    try:
                        seen_key = (gallery_mode, image_name)
                        if seen_key in seen:
                            seen.discard(seen_key)
                            removed += 1
                    except Exception:
                        pass

        try:
            renpy.save_persistent()
        except Exception:
            pass
        return removed > 0


    def wnfh_logbook_button_parts(background_color=None, line_color=None, gradient_color=None, base_alpha=1.0, gradient_from_left=False):
        button_time = renpy.store.wnfh_tymeofday

        background_element = wnfh_frames_elements["game_menu_selector_button_bg"]
        gradient_element = wnfh_frames_elements["game_menu_selector_button_gradient"]
        line_element = wnfh_frames_elements["game_menu_selector_button_double_line"]

        if background_color is None:
            background_color = wnfh_tint_color[button_time][background_element[4]]
        if line_color is None:
            line_color = wnfh_tint_color[button_time][line_element[4]]
        if gradient_color is None:
            gradient_color = wnfh_tint_color[button_time][gradient_element[4]]

        gradient_image = gradient_element[0]
        if gradient_from_left:
            gradient_image = Transform(
                gradient_element[0],
                crop=wnfh_logbook_left_gradient_crop,
            )

        background = Frame(
            Transform(background_element[0], matrixcolor=TintMatrix(background_color), alpha=base_alpha),
            left=background_element[3],
            top=0,
        )
        foreground = Frame(
            Transform(line_element[0], matrixcolor=TintMatrix(line_color)),
            left=line_element[3],
            top=6,
        )
        hover_background = Fixed(
            Frame(
                Transform(background_element[0], matrixcolor=TintMatrix(background_color), alpha=base_alpha),
                left=background_element[3],
                top=0,
            ),
            Frame(
                Transform(gradient_image, matrixcolor=TintMatrix(gradient_color), alpha=0.6),
                left=gradient_element[3],
                top=0,
            ),
            Frame(
                Transform(gradient_image, alpha=0.1),
                left=gradient_element[3],
                top=0,
            ),
        )
        return background, foreground, hover_background


screen wnfh_logbook_back_button(back_action, button_y=0.08):
    $ wnfh_logbook_back_button_time = renpy.store.wnfh_tymeofday
    $ wnfh_logbook_back_button_bg, wnfh_logbook_back_button_fg, wnfh_logbook_back_button_hover_bg = wnfh_logbook_button_parts()

    button:
        style "wnfh_buttons"
        xysize (180, 60)
        pos (0.1, button_y)
        anchor (0.5, 0.5)
        background wnfh_logbook_back_button_bg
        foreground wnfh_logbook_back_button_fg
        hover_background wnfh_logbook_back_button_hover_bg
        action back_action
        text "Назад":
            style "wnfh_text_" + wnfh_logbook_back_button_time
            size 26
            at wnfh_mm_button_hover_atl()


screen wnfh_logbook_header(title, back_action):
    $ wnfh_logbook_header_time = renpy.store.wnfh_tymeofday
    $ wnfh_logbook_header_debug_bg = frame_black if persistent.wnfh_debug_color else frame_transparent

    use wnfh_logbook_back_button(back_action, 0.08)

    frame:
        area(0.5, 0.08, wnfh_frames_elements["settings_main_title_bg"][1] + 40, wnfh_frames_elements["settings_main_title_bg"][2] + 20)
        xanchor 0.5
        yanchor 0.5
        background wnfh_logbook_header_debug_bg
        vbox:
            pos (0.5, 0.5)
            xanchor 0.5
            yanchor 0.5
            spacing 0
            for element in ["settings_main_title_line", "settings_main_title_bg", "settings_main_title_line"]:
                frame:
                    if persistent.wnfh_debug_color:
                        background wnfh_frames_elements[element][5]
                    else:
                        background frame_transparent
                    area(0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2])
                    padding (0, 0)
                    xanchor 0.5
                    add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                        matrixcolor TintMatrix(wnfh_tint_color[wnfh_logbook_header_time][wnfh_frames_elements[element][4]])
        text title:
            style "wnfh_title_1_" + wnfh_logbook_header_time


screen wnfh_logbook():
    modal main_menu

    $ debug_frame = {
        "black":     frame_black      if persistent.wnfh_debug_color else frame_transparent,
        "red":       frame_red        if persistent.wnfh_debug_color else frame_transparent,
        "green":     frame_green      if persistent.wnfh_debug_color else frame_transparent,
        "blue":      frame_blue       if persistent.wnfh_debug_color else frame_transparent,
        "purple":    frame_purpl      if persistent.wnfh_debug_color else frame_transparent,
        "yellow":    frame_yellow     if persistent.wnfh_debug_color else frame_transparent,
        "turquoise": frame_turquoise  if persistent.wnfh_debug_color else frame_transparent,
    }

    default wnfh_button_states = [False for i in range(30)]
    default wnfh_logbook_section = None
    default wnfh_logbook_character = None
    default wnfh_logbook_gallery_mode = "bg"
    default wnfh_logbook_gallery_character = None
    default wnfh_logbook_gallery_page = 0
    default wnfh_logbook_gallery_item = None
    default wnfh_logbook_achievements_page = 0

    python:
        mm_backgrounds = {
            "night":  wnfh_gui["main_menu"]["mm_bg_night"],
            "sunset": wnfh_gui["main_menu"]["mm_bg_sunset"],
            "day":    wnfh_gui["main_menu"]["mm_bg_day"],
        }

        wnfh_logbook_sections = [
            ["characters", "Персонажи"],
            ["gallery",    "Галерея"],
            ["achievements", "Достижения"],
        ]

        wnfh_logbook_theme_bg, wnfh_logbook_theme_fg, wnfh_logbook_theme_hover_bg = wnfh_logbook_button_parts()

        if main_menu:
            wnfh_logbook_main_top = 0.18
            wnfh_logbook_main_height = 0.78
            wnfh_logbook_section_top = 0.18
            wnfh_logbook_section_height = 0.78
            wnfh_logbook_section_back_y = 0.08
        else:
            wnfh_logbook_main_top = 0.11
            wnfh_logbook_main_height = 0.85
            wnfh_logbook_section_top = 0.16
            wnfh_logbook_section_height = 0.80
            wnfh_logbook_section_back_y = 0.112

        wnfh_bars = {
            "vtumb": [im.MatrixColor(wnfh_frames_elements["logbook_vbar_tumb"][0], im.matrix.tint(*converter_hex('wnfh_tint_color', wnfh_frames_elements["logbook_vbar_tumb"][4], renpy.store.wnfh_tymeofday)))],

            "bar_full": [im.Composite(
                (25, 25),
                (0, 0), im.MatrixColor(wnfh_frames_elements["logbook_vbar_full"][0], im.matrix.tint(*converter_hex('wnfh_tint_color', wnfh_frames_elements["logbook_vbar_full"][4], renpy.store.wnfh_tymeofday))),
                (0, 0), im.MatrixColor(wnfh_frames_elements["logbook_vbar_null"][0], im.matrix.tint(*converter_hex('wnfh_tint_color', wnfh_frames_elements["logbook_vbar_null"][4], renpy.store.wnfh_tymeofday))),
                )],
            "bar_null": [im.Composite(
                (25, 25),
                (0, 0), im.MatrixColor(wnfh_frames_elements["logbook_vbar_bg"][0], im.matrix.tint(*converter_hex('wnfh_tint_color', wnfh_frames_elements["logbook_vbar_bg"][4], renpy.store.wnfh_tymeofday))),
                (0, 0), im.MatrixColor(wnfh_frames_elements["logbook_vbar_null"][0], im.matrix.tint(*converter_hex('wnfh_tint_color', wnfh_frames_elements["logbook_vbar_null"][4], renpy.store.wnfh_tymeofday))),
                )],
        }

    if main_menu:
        default current_hour = wnfh_get_usertime("hour")

        default time_period = (
            "night"  if (current_hour >= 22 or current_hour < 8) else
            "sunset" if (current_hour < 12)                      else
            "day"    if (current_hour < 19)                      else
            "sunset"
        )

    if wnfh_logbook_character not in wnfh_character_order:
        $ wnfh_logbook_character = wnfh_character_order[0]

    python:
        if main_menu:
            wnfh_logbook_close_action = [ShowMenu('main_menu'), Hide('wnfh_logbook'), Hide("wnfh_logbook_main")]
        else:
            # Возвращаемся к уже открытому меню паузы, не переоткрывая дневник.
            wnfh_logbook_close_action = [Hide('wnfh_logbook'), Hide("wnfh_logbook_main")]

        if wnfh_logbook_section is None:
            wnfh_logbook_title = "Дневник"
            wnfh_logbook_back_action = wnfh_logbook_close_action
        elif wnfh_logbook_section == "gallery" and wnfh_logbook_gallery_item is not None:
            wnfh_logbook_title = "Галерея"
            wnfh_logbook_back_action = SetScreenVariable("wnfh_logbook_gallery_item", None)
        else:
            wnfh_logbook_title = {
                "characters": "Персонажи",
                "gallery": "Галерея",
                "achievements": "Достижения",
            }.get(wnfh_logbook_section, "Дневник")
            wnfh_logbook_back_action = [
                SetScreenVariable("wnfh_logbook_section", None),
                SetScreenVariable("wnfh_logbook_gallery_item", None),
                Show("wnfh_logbook_main"),
            ]

    on "show" action Show("wnfh_logbook_main")
    on "hide" action Hide("wnfh_logbook_main")
    key "game_menu" action wnfh_logbook_back_action
    key "screenshot" action NullAction()

    if main_menu:
        frame:
            background mm_backgrounds[time_period]
            area(0.0, 0.0, 1.0, 1.0)
        add wnfh_gui["main_menu"]["vignette"]

    if main_menu:
        use wnfh_logbook_header(wnfh_logbook_title, wnfh_logbook_back_action)
    elif wnfh_logbook_section is not None:
        use wnfh_logbook_back_button(wnfh_logbook_back_action, wnfh_logbook_section_back_y)

    if wnfh_logbook_section is None:
        frame at wjuh_bg:
            area(0.01, wnfh_logbook_main_top, 500, wnfh_logbook_main_height)
            xanchor 0.0 yanchor 0.0
            background debug_frame["red"]
            viewport id "wnfh_logbook_menu":
                draggable True
                mousewheel True
                scrollbars None
                vbox:
                    pos (0.5, 0.5)
                    xanchor 0.5 yanchor 0.5
                    spacing 16
                    for section_id, section_title in wnfh_logbook_sections:
                        button:
                            style "wnfh_buttons"
                            xysize (450, 96)
                            background wnfh_logbook_theme_bg
                            foreground wnfh_logbook_theme_fg
                            hover_background wnfh_logbook_theme_hover_bg
                            action [SetScreenVariable("wnfh_logbook_section", section_id), Hide("wnfh_logbook_main")]
                            text section_title + " >":
                                style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                at wnfh_mm_button_hover_atl()

    elif wnfh_logbook_section == "characters":
        $ wnfh_logbook_selected_character = wnfh_logbook_character
        if not wnfh_logbook_is_character_unlocked(wnfh_logbook_selected_character):
            $ wnfh_logbook_selected_character = wnfh_logbook_first_unlocked_character()

        if wnfh_logbook_selected_character is not None:
            $ wnfh_logbook_char_info = wnfh_logbook_character_info(wnfh_logbook_selected_character)
            $ wnfh_logbook_char_color = wnfh_characters[wnfh_logbook_selected_character][1]
            $ wnfh_logbook_char_points = wnfh_Data.getChoice_points_sum(wnfh_logbook_selected_character)
            $ wnfh_logbook_char_avatar = wnfh_gui["avatars"].get(wnfh_logbook_selected_character, wnfh_gui["avatars"]["placeholder"])
            $ wnfh_logbook_visible_facts = wnfh_logbook_unlocked_fact_texts(wnfh_logbook_selected_character)

        frame at wjuh_bg:
            area(0.01, wnfh_logbook_section_top, 500, wnfh_logbook_section_height)
            xanchor 0.0 yanchor 0.0
            background Frame(Transform(wnfh_gui["tint_elements"]["frame_bg"], matrixcolor=TintMatrix("#000000"), alpha=0.72), left=25, top=0)
            padding (22, 20)
            vbox:
                spacing 12
                frame:
                    xysize (456, 52)
                    background debug_frame["black"]
                    fixed:
                        xfill True
                        yfill True
                        vbox:
                            pos (0.5, 0.5)
                            xanchor 0.5
                            yanchor 0.5
                            spacing 0
                            for element in ["logbook_char_list_line", "logbook_char_list_bg_2", "logbook_char_list_line"]:
                                frame:
                                    if persistent.wnfh_debug_color:
                                        background wnfh_frames_elements[element][5]
                                    else:
                                        background frame_transparent
                                    area(0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2])
                                    padding (0, 0)
                                    xanchor 0.5
                                    add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                                        matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
                        text "ГЛАВНЫЕ ПЕРСОНАЖИ":
                            style "wnfh_title_2_" + renpy.store.wnfh_tymeofday
                            size 26
                            xalign 0.5
                            yalign 0.5
                            yoffset 2
                hbox:
                    spacing 8
                    viewport id "wnfh_logbook_char_list":
                        xysize (414, 738)
                        draggable True
                        mousewheel True
                        scrollbars None
                        vbox:
                            spacing 8
                            for character in wnfh_character_order:
                                $ character_color = wnfh_characters[character][1]
                                $ character_unlocked = wnfh_logbook_is_character_unlocked(character)
                                $ character_selected = (character_unlocked and character == wnfh_logbook_selected_character)
                                $ character_avatar = wnfh_gui["avatars"].get(character, wnfh_gui["avatars"]["placeholder"])
                                $ character_name = wnfh_characters[character][0] if character_unlocked else "???"
                                $ character_btn_bg, character_btn_fg, character_btn_hover_bg = wnfh_logbook_button_parts(gradient_color=character_color, gradient_from_left=True)
                                button:
                                    style "wnfh_buttons"
                                    xysize (404, 80)
                                    background character_btn_bg
                                    foreground character_btn_fg
                                    hover_background character_btn_hover_bg
                                    sensitive character_unlocked
                                    action SetScreenVariable("wnfh_logbook_character", character)
                                    fixed:
                                        xysize (404, 80)
                                        if character_unlocked:
                                            add Transform(character_avatar, crop=(270, 70, 460, 460), xysize=(78, 78)):
                                                xpos 4
                                                yalign 0.5
                                        else:
                                            add Transform(character_avatar, crop=(270, 70, 460, 460), xysize=(78, 78), matrixcolor=TintMatrix("#000000")):
                                                xpos 4
                                                yalign 0.5
                                        text character_name:
                                            style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                            size 21
                                            xpos 0.96
                                            xanchor 1.0
                                            yalign 0.5
                                            xmaximum 280
                                            text_align 1.0
                                            if character_selected:
                                                color wnfh_tint_color[renpy.store.wnfh_tymeofday][1]
                                            if not character_unlocked:
                                                color "#77808F"
                    vbar value YScrollValue("wnfh_logbook_char_list"):
                        top_bar Frame(wnfh_bars["bar_null"][0], wnfh_frames_elements["logbook_vbar_null"][1], wnfh_frames_elements["logbook_vbar_null"][1])
                        bottom_bar Frame(wnfh_bars["bar_null"][0], wnfh_frames_elements["logbook_vbar_null"][1], wnfh_frames_elements["logbook_vbar_null"][1])
                        thumb wnfh_bars["vtumb"][0]
                        hover_thumb wnfh_bars["vtumb"][0]
                        xmaximum 32
                        yfill True

        frame at wjuh_bg:
            area(0.95, wnfh_logbook_section_top, 1250, wnfh_logbook_section_height)
            xanchor 1.0 yanchor 0.0
            background Frame(Transform(wnfh_frames_elements["logbook_box_bg"][0], matrixcolor=TintMatrix("#000000"), alpha=0.82), left=25, top=0)
            padding (28, 24)

            if wnfh_logbook_selected_character is None:
                vbox:
                    xalign 0.5
                    yalign 0.5
                    spacing 18
                    add Transform(wnfh_gui["avatars"]["placeholder"], crop=(270, 70, 460, 460), xysize=(220, 220), matrixcolor=TintMatrix("#000000")):
                        xalign 0.5
                    text "Информация о героях пока закрыта":
                        style "wnfh_logbook_body"
                        size 26
                        xalign 0.5
                        text_align 0.5
                    text "Встретьте кого-нибудь в истории, чтобы открыть его карточку.":
                        style "wnfh_logbook_body"
                        size 19
                        color "#8E9BAD"
                        xalign 0.5
                        text_align 0.5
                        xmaximum 900
            else:
                hbox:
                    spacing 24
                    vbox:
                        xsize 380
                        spacing 10
                        add wnfh_logbook_char_avatar:
                            xalign 0.5
                            zoom 0.33
                        viewport:
                            xysize (380, 410)
                            draggable True
                            mousewheel True
                            scrollbars None
                            vbox:
                                text wnfh_logbook_char_info["bio"]:
                                    style "wnfh_logbook_body"
                                    size 21
                                    xmaximum 368
                    vbox:
                        xsize 224
                        spacing 8
                        text "Текущие очки отношений:":
                            style "wnfh_logbook_body"
                            size 24
                            xalign 0.5
                            xmaximum 224
                            text_align 0.5
                        text str(wnfh_logbook_char_points):
                            style "wnfh_text_" + renpy.store.wnfh_tymeofday
                            size 128
                            color wnfh_logbook_char_color
                            xalign 0.5
                    vbox:
                        xsize 516
                        spacing 10
                        text "Интересные факты:":
                            style "wnfh_logbook_body"
                            size 24
                            text_align 0.0
                            xalign 0.0
                        viewport:
                            xysize (516, 690)
                            draggable True
                            mousewheel True
                            scrollbars None
                            vbox:
                                spacing 12
                                if wnfh_logbook_visible_facts:
                                    for fact in wnfh_logbook_visible_facts:
                                        text "— " + fact:
                                            style "wnfh_logbook_body"
                                            size 20
                                            text_align 0.0
                                            xalign 0.0
                                            xmaximum 508
                                else:
                                    text "Сведения пока не открыты. Они будут появляться по мере развития сюжета.":
                                        style "wnfh_logbook_body"
                                        size 19
                                        color "#8E9BAD"
                                        text_align 0.0
                                        xalign 0.0
                                        xmaximum 508

    elif wnfh_logbook_section == "gallery":
        $ wnfh_logbook_gallery_modes = [("bg", "Фоны"), ("cg", "Арты / CG")]
        $ wnfh_logbook_gallery_filter_characters = wnfh_gallery_mode_characters(wnfh_logbook_gallery_mode)
        if wnfh_logbook_gallery_character not in wnfh_logbook_gallery_filter_characters:
            $ wnfh_logbook_gallery_character = None
        $ wnfh_logbook_gallery_pages = wnfh_gallery_filtered_pages(wnfh_logbook_gallery_mode, wnfh_logbook_gallery_character)
        $ wnfh_logbook_gallery_page_index = wnfh_logbook_gallery_page
        if wnfh_logbook_gallery_page_index >= len(wnfh_logbook_gallery_pages):
            $ wnfh_logbook_gallery_page_index = len(wnfh_logbook_gallery_pages) - 1
        if wnfh_logbook_gallery_page_index < 0:
            $ wnfh_logbook_gallery_page_index = 0

        frame at wjuh_bg:
            area(0.5, wnfh_logbook_section_top, 1760, wnfh_logbook_section_height)
            xanchor 0.5 yanchor 0.0
            background Frame(Transform(wnfh_frames_elements["logbook_box_bg"][0], matrixcolor=TintMatrix("#000000"), alpha=0.82), left=25, top=0)
            padding (30, 24)

            if wnfh_logbook_gallery_item is not None:
                button:
                    xysize (1600, 760)
                    xalign 0.5
                    yalign 0.5
                    background None
                    hover_background None
                    action SetScreenVariable("wnfh_logbook_gallery_item", None)
                    add ImageReference(wnfh_logbook_gallery_item):
                        xalign 0.5
                        yalign 0.5
                        xysize (1280, 720)
            else:
                vbox:
                    spacing 14
                    xfill True
                    hbox:
                        spacing 12
                        for gallery_mode_id, gallery_mode_title in wnfh_logbook_gallery_modes:
                            $ gallery_mode_active = (gallery_mode_id == wnfh_logbook_gallery_mode)
                            button:
                                style "wnfh_buttons"
                                xysize (170, 46)
                                background wnfh_logbook_theme_bg
                                foreground wnfh_logbook_theme_fg
                                hover_background wnfh_logbook_theme_hover_bg
                                action [SetScreenVariable("wnfh_logbook_gallery_mode", gallery_mode_id), SetScreenVariable("wnfh_logbook_gallery_character", None), SetScreenVariable("wnfh_logbook_gallery_page", 0), SetScreenVariable("wnfh_logbook_gallery_item", None)]
                                text gallery_mode_title:
                                    style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                    size 24
                                    at wnfh_mm_button_hover_atl()
                                    if gallery_mode_active:
                                        color wnfh_tint_color[renpy.store.wnfh_tymeofday][1]
                        if len(wnfh_logbook_gallery_pages) > 1:
                            null width 18
                            for gallery_page_index in range(len(wnfh_logbook_gallery_pages)):
                                $ gallery_page_active = (gallery_page_index == wnfh_logbook_gallery_page_index)
                                button:
                                    style "wnfh_buttons"
                                    xysize (46, 46)
                                    background wnfh_logbook_theme_bg
                                    foreground wnfh_logbook_theme_fg
                                    hover_background wnfh_logbook_theme_hover_bg
                                    action SetScreenVariable("wnfh_logbook_gallery_page", gallery_page_index)
                                    text str(gallery_page_index + 1):
                                        style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                        size 22
                                        at wnfh_mm_button_hover_atl()
                                        if gallery_page_active:
                                            color wnfh_tint_color[renpy.store.wnfh_tymeofday][1]
                    if wnfh_logbook_gallery_filter_characters:
                        hbox:
                            spacing 8
                            xalign 0.0
                            frame:
                                ysize 40
                                padding (0, 0)
                                background None
                                text "Персонажи:":
                                    style "wnfh_logbook_body"
                                    size 19
                                    xalign 0.5
                                    yalign 0.5
                            for gallery_filter_id in [None] + wnfh_logbook_gallery_filter_characters:
                                $ gallery_filter_active = (gallery_filter_id == wnfh_logbook_gallery_character)
                                $ gallery_filter_title = "Все" if gallery_filter_id is None else wnfh_gallery_character_name(gallery_filter_id)
                                button:
                                    style "wnfh_buttons"
                                    xminimum 64
                                    ysize 40
                                    xpadding 12
                                    ypadding 6
                                    background wnfh_logbook_theme_bg
                                    foreground wnfh_logbook_theme_fg
                                    hover_background wnfh_logbook_theme_hover_bg
                                    action [SetScreenVariable("wnfh_logbook_gallery_character", gallery_filter_id), SetScreenVariable("wnfh_logbook_gallery_page", 0), SetScreenVariable("wnfh_logbook_gallery_item", None)]
                                    text gallery_filter_title:
                                        style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                        size 18
                                        at wnfh_mm_button_hover_atl()
                                        if gallery_filter_active:
                                            color wnfh_tint_color[renpy.store.wnfh_tymeofday][1]
                    grid 4 3:
                        spacing 18
                        xalign 0.5
                        for gallery_cell in wnfh_logbook_gallery_pages[wnfh_logbook_gallery_page_index]:
                            $ gallery_image_name = gallery_cell[0]
                            if wnfh_logbook_image_seen(wnfh_logbook_gallery_mode, gallery_image_name):
                                imagebutton:
                                    action SetScreenVariable("wnfh_logbook_gallery_item", (wnfh_logbook_gallery_mode, gallery_image_name))
                                    idle Transform(ImageReference((wnfh_logbook_gallery_mode, gallery_image_name)), xysize=(357, 200))
                                    hover Transform(ImageReference((wnfh_logbook_gallery_mode, gallery_image_name)), xysize=(357, 200), alpha=0.82)
                                    hover_sound wnfh_gui["sound"]["plimp"]
                            else:
                                button:
                                    xysize (357, 200)
                                    action NullAction()
                                    background Solid("#04060Cb0")
                                    hover_background Solid("#04060Cb0")
                                    text "ЕЩЁ НЕ ОТКРЫТО":
                                        style "wnfh_logbook_body"
                                        size 18
                                        color "#AAB6C6"
                                        xalign 0.5
                                        yalign 0.5
                        for gallery_empty in range(12 - len(wnfh_logbook_gallery_pages[wnfh_logbook_gallery_page_index])):
                            null

    elif wnfh_logbook_section == "achievements":
        python:
            wnfh_logbook_ach_data = wnfh_Data.load_json("ach") or {}
            wnfh_logbook_ach_keys = list(wnfh_ach_list.keys())
            wnfh_logbook_ach_pages = (len(wnfh_logbook_ach_keys) + 9) // 10
            if wnfh_logbook_ach_pages < 1:
                wnfh_logbook_ach_pages = 1
            wnfh_logbook_ach_page = wnfh_logbook_achievements_page
            if wnfh_logbook_ach_page >= wnfh_logbook_ach_pages:
                wnfh_logbook_ach_page = wnfh_logbook_ach_pages - 1
            wnfh_logbook_ach_slice = wnfh_logbook_ach_keys[wnfh_logbook_ach_page * 10:(wnfh_logbook_ach_page + 1) * 10]
            wnfh_logbook_ach_received = 0
            for wnfh_ach_key in wnfh_logbook_ach_keys:
                if wnfh_logbook_ach_data.get(wnfh_ach_key, {}).get("Получено", False):
                    wnfh_logbook_ach_received += 1

        frame at wjuh_bg:
            area(0.5, wnfh_logbook_section_top, 1760, wnfh_logbook_section_height)
            xanchor 0.5 yanchor 0.0
            background Frame(Transform(wnfh_frames_elements["logbook_box_bg"][0], matrixcolor=TintMatrix("#000000"), alpha=0.82), left=25, top=0)
            padding (30, 22)
            vbox:
                spacing 12
                hbox:
                    xfill True
                    text "Получено %d из %d" % (wnfh_logbook_ach_received, len(wnfh_logbook_ach_keys)):
                        style "wnfh_logbook_body"
                        size 22
                        text_align 0.0
                        xalign 0.0
                    if wnfh_logbook_ach_pages > 1:
                        hbox:
                            xalign 1.0
                            spacing 8
                            for wnfh_ach_page_index in range(wnfh_logbook_ach_pages):
                                button:
                                    style "wnfh_buttons"
                                    xysize (46, 46)
                                    background wnfh_logbook_theme_bg
                                    foreground wnfh_logbook_theme_fg
                                    hover_background wnfh_logbook_theme_hover_bg
                                    action SetScreenVariable("wnfh_logbook_achievements_page", wnfh_ach_page_index)
                                    text str(wnfh_ach_page_index + 1):
                                        style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                        size 22
                                        at wnfh_mm_button_hover_atl()
                                        if wnfh_ach_page_index == wnfh_logbook_ach_page:
                                            color wnfh_tint_color[renpy.store.wnfh_tymeofday][1]
                grid 2 5:
                    spacing 12
                    xalign 0.5
                    for wnfh_ach_key in wnfh_logbook_ach_slice:
                        $ wnfh_ach = wnfh_ach_list[wnfh_ach_key]
                        $ wnfh_ach_got = bool(wnfh_logbook_ach_data.get(wnfh_ach_key, {}).get("Получено", False))
                        frame:
                            xysize (840, 134)
                            background Frame(Transform(wnfh_frames_elements["logbook_char_list_bg"][0], matrixcolor=TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][1] if wnfh_ach_got else "#000000"), alpha=(0.82 if wnfh_ach_got else 0.72)), left=25, top=0)
                            hbox:
                                spacing 14
                                xalign 0.5
                                yalign 0.5
                                frame:
                                    xysize (84, 84)
                                    background "#05070DAA"
                                    if wnfh_ach_got:
                                        add Transform(wnfh_ach[0], xysize=(78, 78)):
                                            xalign 0.5
                                            yalign 0.5
                                    else:
                                        text "?":
                                            style "wnfh_text_" + renpy.store.wnfh_tymeofday
                                            size 50
                                            color "#657186"
                                            xalign 0.5
                                            yalign 0.5
                                vbox:
                                    xsize 560
                                    yalign 0.5
                                    spacing 2
                                    text wnfh_ach[1]:
                                        style "wnfh_logbook_body"
                                        size 22
                                        text_align 0.0
                                        xalign 0.0
                                        color ("#FFFFFF" if wnfh_ach_got else "#B7C1CE")
                                    text wnfh_ach[2]:
                                        style "wnfh_logbook_body"
                                        size 17
                                        text_align 0.0
                                        xalign 0.0
                                        color ("#D8DEE9" if wnfh_ach_got else "#8E9BAD")
                                vbox:
                                    xsize 120
                                    yalign 0.5
                                    spacing 4
                                    hbox:
                                        spacing 6
                                        xalign 0.5
                                        add Transform(wnfh_ach[3], xysize=(46, 46), alpha=(1.0 if wnfh_ach_got else 0.42))
                                        add Transform(wnfh_gui["avatars"][wnfh_ach[4]], xysize=(76, 76), alpha=(1.0 if wnfh_ach_got else 0.38))
                                    text ("ПОЛУЧЕНО" if wnfh_ach_got else "НЕ ПОЛУЧЕНО"):
                                        style "wnfh_logbook_small"
                                        size 14
                                        xalign 0.5
                                        color ("#FFFFFF" if wnfh_ach_got else "#8E9BAD")
                    for wnfh_ach_empty in range(10 - len(wnfh_logbook_ach_slice)):
                        null


screen wnfh_logbook_main():
    $ debug_frame = {
        "black":     frame_black      if persistent.wnfh_debug_color else frame_transparent,
        "red":       frame_red        if persistent.wnfh_debug_color else frame_transparent,
        "green":     frame_green      if persistent.wnfh_debug_color else frame_transparent,
        "blue":      frame_blue       if persistent.wnfh_debug_color else frame_transparent,
        "purple":    frame_purpl      if persistent.wnfh_debug_color else frame_transparent,
        "yellow":    frame_yellow     if persistent.wnfh_debug_color else frame_transparent,
        "turquoise": frame_turquoise  if persistent.wnfh_debug_color else frame_transparent,
    }
    
    default wnfh_button_states = [False for i in range(30)]

    $ wnfh_logbook_widgets_top = 0.18 if main_menu else 0.11
    on "show" action Function(update_usertime)
    frame at govno_ebanoe2:
        area(0.95, wnfh_logbook_widgets_top, 1250, 823)
        xanchor 1.0 yanchor 0.0
        background debug_frame["yellow"] 
        if persistent.wnfh_widget_clock:
            frame: # =============================================== Часики
                background debug_frame["black"]
                area(1.0, 0.0, wnfh_frames_elements["widget_clock_box_bg"][1] + 40, wnfh_frames_elements["widget_clock_box_bg"][2] + 20)
                xanchor 1.0 yanchor 0.0
                vbox: # ================================================ Фон таблички из трёх кусков
                    pos (0.5, 0.5)
                    xanchor 0.5 yanchor 0.5
                    spacing 0
                    for element in ["widget_clock_box_line", "widget_clock_box_bg", "widget_clock_box_line"]:
                        frame:
                            if persistent.wnfh_debug_color:
                                background wnfh_frames_elements[element][5]
                            else:
                                background frame_transparent
                            area(0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2]) padding(0, 0) xanchor 0.5
                            add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                                matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
                hbox:
                    spacing 5
                    anchor (0.5, 0.5) pos (0.5, 0.5)
                    for element in ["hour", "separator", "mins"]:
                        frame:
                            background debug_frame["black"]
                            area(0.0, 0.5, 22, 40)
                            xanchor 0.0 yanchor 0.5
                            text str(wnfh_get_usertime(element)):
                                style "wnfh_text_" + renpy.store.wnfh_tymeofday
        
            timer 1:
                repeat True
                action Function(update_usertime)
    
        if persistent.wnfh_widget_music_player:
            #frame at atl_wnfh_widget_music: # =============================================== Музыка
            frame:
                background debug_frame["black"]
                area(0.0, 0.0, wnfh_frames_elements["widget_music_box_bg"][1] + 40, wnfh_frames_elements["widget_music_box_bg"][2] + 20)
                xanchor 0.0 yanchor 0.0
                vbox: # ================================================ Фон таблички из трёх кусков
                    pos (0.5, 0.5)
                    xanchor 0.5 yanchor 0.5
                    spacing 0
                    for element in ["widget_music_box_line", "widget_music_box_bg", "widget_music_box_line"]:
                        frame:
                            if persistent.wnfh_debug_color:
                                background wnfh_frames_elements[element][5]
                            else:
                                background frame_transparent
                            area(0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2]) padding(0, 0) xanchor 0.5
                            add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                                matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
                text getMusicName():
                    xmaximum wnfh_frames_elements["widget_music_box_bg"][1]
                    style "wnfh_text_" + renpy.store.wnfh_tymeofday
        if persistent.wnfh_widget_lp:
            frame: # ================================================ Фрейм таблички
                area(1.0, 0.08, wnfh_frames_elements["widget_lp_box_bg"][1] + 40, wnfh_frames_elements["widget_lp_box_bg"][2] + 20)
                xanchor 1.0 yanchor 0.0
                background debug_frame["turquoise"]
                vbox: # ================================================ Фон таблички из трёх кусков
                    pos (0.5, 0.5)
                    xanchor 0.5 yanchor 0.5
                    spacing 0
                    for element in ["widget_lp_box_line", "widget_lp_box_bg", "widget_lp_box_line"]:
                        frame:
                            if persistent.wnfh_debug_color:
                                background wnfh_frames_elements[element][5]
                            else:
                                background frame_transparent
                            area(0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2]) padding(0, 0) xanchor 0.5
                            add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                                matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
                grid 5 2: # ================================================ Ебальники с очками
                    spacing 5
                    anchor (0.5, 0.5) pos (0.5, 0.5)
                    
                    $ character_with_img = [character for character in wnfh_character_order]
                    for index, character in enumerate(character_with_img, start = 21 - len(character_with_img)):
                        frame:
                            background debug_frame["black"]
                            area(0.5, 0.5, 160, wnfh_frames_elements["widget_lp_box_bg"][2] / 2)
                            xanchor 0.5 yanchor 0.5
                            hbox: # ================================================ Ебальники с очками
                                spacing 0
                                anchor (0.5, 0.5) pos (0.5, 0.5)
                                frame: # ================================================ Ебальники
                                    if persistent.wnfh_debug_color:
                                        background wnfh_characters[character][1]
                                    else:
                                        background frame_transparent
                                    area(0.0, 0.5, 70, 90)
                                    xanchor 0.0 yanchor 0.5
                                    if renpy.store.wnfh_tymeofday == "day":
                                        add (wnfh_gui["avatars"][character]):
                                            xalign 0.5 yanchor 0.5 xpos 0.5 ypos 0.5
                                            zoom 0.1
                                    else:
                                        add (wnfh_gui["avatars"][character]):
                                            matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][3])
                                            xalign 0.5 yanchor 0.5 xpos 0.5 ypos 0.5
                                            zoom 0.1
                                frame: # ================================================ Очки
                                    background debug_frame["blue"]
                                    area(1.0, 0.5, 60, 90)
                                    xanchor 1.0 yanchor 0.5
                                    text str(wnfh_Data.getChoice_points_sum(character)):
                                        style "wnfh_lp_counter"
                                        color wnfh_characters[character][1]
                        #frame: # ================================================ РАЗДЕЛИТЕЛЬ
                        #    area (0.5, 0.0, wnfh_frames_elements["logbook_char_list_bg_2"][1] + 40, wnfh_frames_elements["logbook_char_list_bg_2"][2] + 20)
                        #    xanchor 0.5 yanchor 0.0
                        #    background debug_frame["blue"]
                        #    vbox: # ================================================ Фон таблички из трёх кусков
                        #        pos (0.5, 0.5)
                        #        xanchor 0.5 yanchor 0.5
                        #        spacing 0
                        #        for element in ["logbook_char_list_line", "logbook_char_list_bg_2", "logbook_char_list_line"]:
                        #            frame at wnfh_frames_elements[element][6]:
                        #            #frame:
                        #                if persistent.wnfh_debug_color:
                        #                    background wnfh_frames_elements[element][5]
                        #                else:
                        #                    background frame_transparent
                        #                area (0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2]) padding(0, 0) xanchor 0.5
                        #                add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                        #                    matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
                        #    text "Главные персонажи":
                        #        style "wnfh_text_" + renpy.store.wnfh_tymeofday
#
                        #$ character_order = ["kat", "un", "mi", "dv", "usw", "sl", "mt", "din", "sv", "mz"]
                        #$ character_with_img = [character for character in character_order]
                        #for element, character in enumerate(character_with_img, start = 21 - len(character_with_img)):
                        #    frame:
                        #        area (0.5, 0.0, wnfh_frames_elements["logbook_char_list_bg"][1] + 40, wnfh_frames_elements["logbook_char_list_bg"][2] + 20)
                        #        xanchor 0.5 yanchor 0.0
                        #        background debug_frame["blue"]
                        #        vbox: # ================================================ Фон таблички из трёх кусков
                        #            pos (0.5, 0.5)
                        #            xanchor 0.5 yanchor 0.5
                        #            spacing 0
                        #            for element in ["logbook_char_list_line", "logbook_char_list_bg", "logbook_char_list_line"]:
                        #                frame at wnfh_frames_elements[element][6]:
                        #                #frame:
                        #                    if persistent.wnfh_debug_color:
                        #                        background wnfh_frames_elements[element][5]
                        #                    else:
                        #                        background frame_transparent
                        #                    area (0.5, 0.0, wnfh_frames_elements[element][1], wnfh_frames_elements[element][2]) padding(0, 0) xanchor 0.5
                        #                    add Frame(wnfh_frames_elements[element][0], left=wnfh_frames_elements[element][3], top=0):
                        #                        matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][wnfh_frames_elements[element][4]])
#
                        #        
                        #        frame: # ================================================ Тонировка при наведении
                        #            if wnfh_button_states[index]:
                        #                add Frame(wnfh_frames_elements["logbook_char_list_gradient"][0], left=wnfh_frames_elements["logbook_char_list_gradient"][3], right=400, top=0):
                        #                    xalign 0.5 yalign 0.5 alpha 0.6
                        #                    matrixcolor TintMatrix(wnfh_characters[character][1])
                        #                    at wnfh_gradient
                        #                add Frame(wnfh_frames_elements["logbook_char_list_gradient"][0], left=wnfh_frames_elements["logbook_char_list_gradient"][3], right=400, top=0):
                        #                    xalign 0.5 yalign 0.5 alpha 0.1
                        #                    at wnfh_gradient
                        #            else:
                        #                add Frame(wnfh_frames_elements["logbook_char_list_gradient"][0], left=wnfh_frames_elements["logbook_char_list_gradient"][3], right=400, top=0):
                        #                    xalign 0.5 yalign 0.5 alpha 0.6
                        #                    matrixcolor TintMatrix(wnfh_characters[character][1])
                        #                    at wnfh_gradient
                        #                add Frame(wnfh_frames_elements["logbook_char_list_gradient"][0], left=wnfh_frames_elements["logbook_char_list_gradient"][3], right=400, top=0):
                        #                    xalign 0.5 yalign 0.5 alpha 0.1
                        #                    at wnfh_gradient
                        #            area(0.5, 0.5, wnfh_frames_elements["logbook_char_list_bg"][1], wnfh_frames_elements["logbook_char_list_bg"][2]) padding(0, 0) xanchor 0.5 yanchor 0.5
                        #            background debug_frame["purple"]
                        #            textbutton wnfh_characters[character][0]: # ================================================ Текст кнопок
                        #                style "wnfh_buttons"
                        #                text_style "wnfh_ach_title_1_" + renpy.store.wnfh_tymeofday
                        #                text_text_align 1.0
                        #                hovered ToggleDict(wnfh_button_states, character)
                        #                unhovered ToggleDict(wnfh_button_states, character)
                        #                #action button[2]
                        #                at wnfh_mm_button_hover_atl()
                        #        viewport:
                        #            xmaximum 200
                        #            ymaximum 80
                        #        
                        #            pos (0.01, 0.5)
                        #            xanchor 0.0 yanchor 0.5
                        #        
                        #            add debug_frame["green"]
                        #        
                        #            if renpy.store.wnfh_tymeofday == "day":
                        #                add Transform(
                        #                    wnfh_gui["avatars"][character],
                        #                    xpos = 0.5, ypos = 0.8,
                        #                    xanchor = 0.5, yanchor = 0.5,
                        #                    zoom = 0.25
                        #                )
                        #            else:
                        #                add Transform(
                        #                    wnfh_gui["avatars"][character],
                        #                    matrixcolor = TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][3]),
                        #                    xpos = 0.5, ypos = 0.8,
                        #                    xanchor = 0.5, yanchor = 0.5,
                        #                    zoom = 0.25
                        #                )
                #frame:
                #    background debug_frame["green"]
                #    area(1.0, 0.5, 50, 1.0)
                #    xanchor 0.0 yanchor 0.5
                #    vbar value YScrollValue("logbook_char_list"):
                #        top_bar Frame(wnfh_bars["bar_null"][0], wnfh_frames_elements["logbook_vbar_null"][1], wnfh_frames_elements["logbook_vbar_null"][1])
                #        bottom_bar Frame(wnfh_bars["bar_null"][0], wnfh_frames_elements["logbook_vbar_null"][1], wnfh_frames_elements["logbook_vbar_null"][1])
                #        thumb wnfh_bars["vtumb"][0]
                #        hover_thumb wnfh_bars["vtumb"][0]
                #        xmaximum 33 ymaximum 1.0
                #        pos (0.5, 0.5)
                #        anchor (0.5, 0.5)
#
            #frame:
            #    area (0.45, 0.0, 600, 600)
            #    xanchor 0.5 yanchor 0.0
            #    background debug_frame["green"]
            #    if renpy.store.wnfh_tymeofday == "day":
            #        add wnfh_gui["avatars"]["mi"]:
            #            xanchor 0.5 yanchor 0.5 xpos 0.5 ypos 0.5
            #            zoom 0.7
            #    else:
            #        add wnfh_gui["avatars"]["mi"]:
            #            matrixcolor TintMatrix(wnfh_tint_color[renpy.store.wnfh_tymeofday][3])
            #            xanchor 0.5 yanchor 0.5 xpos 0.5 ypos 0.5
            #            zoom 0.7
            #frame:
            #    area(0.45, 1.0, 600, 200)
            #    xanchor 0.5 yanchor 1.0
            #    background debug_frame["blue"]
            #    text "какой-то текст":
            #        style "wnfh_ach_title_2_" + renpy.store.wnfh_tymeofday
            #frame:
            #    area(0.95, 0.0, 600, 600)
            #    xanchor 1.0 yanchor 0.0
            #    background debug_frame["green"]
            #    text "Галерея":
            #        style "wnfh_text_" + renpy.store.wnfh_tymeofday
            #frame:
            #    area(0.95, 1.0, 600, 200)
            #    xanchor 1.0 yanchor 1.0
            #    background debug_frame["purple"]
            #    text "Достижения":
            #        style "wnfh_text_" + renpy.store.wnfh_tymeofday
