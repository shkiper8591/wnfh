default wnfh_logbook_unlocked_characters = []
default wnfh_logbook_unlocked_facts = []


init python:
    # Редактируемый контент раздела «Персонажи».
    # bio — абзац под портретом.
    wnfh_logbook_characters_info = {
        "kat": {
            "bio": "Новенькая в отряде. Смелая, ироничная и очень наблюдательная. Не спешит открываться незнакомым людям, но ради близких готова на многое.",
        },
        "un": {
            "bio": "Тихая, деликатная и очень наблюдательная. Любит рисовать и подолгу остаётся наедине с собой; рядом с ней хочется говорить тише.",
        },
        "mi": {
            "bio": "Энергичная, общительная и непоседливая. Заряжает окружающих оптимизмом, обожает музыку и терпеть не может скуку.",
        },
        "dv": {
            "bio": "Дерзкая и независимая. Производит впечатление грозы лагеря, но за этой бронёй скрывается честный и преданный человек.",
        },
        "usw": {
            "bio": "Заводная и озорная, вечно втягивает окружающих в свои авантюры. Под детской непосредственностью прячет ответственность, о которой не любит говорить вслух.",
        },
        "sl": {
            "bio": "Отзывчивая, деятельная и ответственная. Ей хочется помочь каждому, поэтому она часто забывает, что помощь иногда нужна и ей самой.",
        },
        "mt": {
            "bio": "Вожатая отряда. Строгая и требовательная, но под её командирским тоном прячется искренняя забота о воспитанниках.",
        },
        "din": {
            "bio": "Спокойная и вдумчивая. Не терпит суеты и пустых разговоров, зато внимательна к тем, кто ей по-настоящему интересен.",
        },
        "sv": {
            "bio": "Открытая, бойкая и доброжелательная. Умеет организовать окружающих и поддержать тех, кому в этот момент непросто.",
        },
        "mz": {
            "bio": "Хозяйка библиотеки и строгая хранительница порядка. Ворчливая и требовательная, но переживает за своё дело и за тех, кто приходит к ней за помощью.",
        },
    }

    # Факты персонажей: тег из wnfh_character_order -> {номер факта: текст}.
    # Номер указан явно и совпадает с номером в команде wnfh_logbook_unlock_fact.
    # Пример:
    #     "kat": {
    #         1: "Текст первого факта.",
    #         2: "Текст второго факта.",
    #     },
    wnfh_logbook_characters_facts = {
        "kat": {
            1: "Новенькая в отряде: держится настороженно и не сразу подпускает к себе.",
            2: "Замечает мелкие детали и хорошо чувствует, когда собеседник недоговаривает.",
            3: "Ценит людей, которые держат слово и не бросают в беде.",
            4: "Колючие шутки — её способ скрыть смущение.",
        },
        "un": {
            1: "Обожает рисовать и может часами не замечать, что происходит вокруг.",
            2: "Предпочитает тишину и небольшие компании шумным сборищам.",
            3: "Стесняется громких комплиментов, но тонко чувствует искренность.",
            4: "В её рисунках гораздо больше решимости, чем в словах.",
        },
        "mi": {
            1: "Очень долго рассказывает о своей семье и почти не устаёт от собственного рассказа.",
            2: "Боится американцев из-за пережитого в детстве опыта.",
            3: "Так ответственно относится к порядку в своём кружке, что умудряется там же засыпать.",
            4: "Не любит муравьёв после того, как они покусали её, пока она тыкала муравейник веткой.",
            5: "Обожает чай редких сортов, но никогда не выговаривает их названия с первого раза.",
            6: "Ненавидит манную кашу.",
            7: "Характер общительный. Пока не замужем.",
        },
        "dv": {
            1: "Остра на язык и не боится вступать в спор.",
            2: "Не терпит несправедливости, даже если защищать приходится того, кто ей не нравится.",
            3: "Любит громкую музыку и умеет постоять за себя.",
            4: "Свою уязвимость прячет за сарказмом и вызовом.",
        },
        "usw": {
            1: "Неутомимая выдумщица: её розыгрыши успевают надоесть раньше, чем она сама.",
            2: "Обожает приключения и с трудом высиживает на месте дольше пяти минут.",
            3: "Гораздо внимательнее и взрослее, чем хочет казаться.",
            4: "Старается сохранить юный задор, совмещая его с вполне взрослыми заботами.",
        },
        "sl": {
            1: "Берёт на себя организацию дел, когда остальные ещё только собираются с мыслями.",
            2: "Ко всем относится внимательно и старается никого не оставлять в стороне.",
            3: "Редко жалуется на усталость и просит помощи, даже когда она действительно нужна.",
            4: "Верит, что доброе дело убедительнее любых слов.",
        },
        "mt": {
            1: "Ведёт отряд твёрдой рукой и требует порядка во всём.",
            2: "Переживает за каждого пионера, хотя не всегда показывает это открыто.",
            3: "Умеет быть неожиданно мягкой, когда ситуация того действительно требует.",
            4: "Её строгость — не каприз, а попытка уберечь от лишних ошибок.",
        },
        "din": {
            1: "Не любит лишней суеты и предпочитает сначала всё как следует обдумать.",
            2: "Замечает детали, которые обычно ускользают от остальных.",
            3: "Говорит прямо и не тратит слов на пустые любезности.",
        },
        "sv": {
            1: "Легко находит общий язык с новыми людьми и быстро становится своей в компании.",
            2: "Не боится брать на себя ответственность, если видит, что дело стоит того.",
            3: "Умеет подбодрить в нужный момент, даже если сама устала.",
        },
        "mz": {
            1: "Ответственно относится к работе в библиотеке и трепетно следит за порядком.",
            2: "Любит книги и печатную технику, с которой умеет обращаться на «ты».",
            3: "Строгость прячет за ворчливым тоном, но переживает за дело и людей искренне.",
            4: "Ценит честность и не выносит, когда правила нарушают без уважения.",
        },
    }

    wnfh_logbook_default_character_info = {
        "bio": "Информация о герое будет дополняться по мере развития сюжета.",
    }

    def wnfh_logbook_character_info(character):
        return wnfh_logbook_characters_info.get(character, wnfh_logbook_default_character_info)

    def wnfh_logbook_character_facts(character):
        return wnfh_logbook_characters_facts.get(character, {})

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

        if fact_number not in wnfh_logbook_character_facts(character):
            return False

        if not wnfh_logbook_unlock_character(character):
            return False

        fact_key = wnfh_logbook_fact_key(character, fact_number)
        if fact_key not in wnfh_logbook_unlocked_facts:
            wnfh_logbook_unlocked_facts.append(fact_key)
        return True

    def wnfh_logbook_unlocked_fact_texts(character):
        result = []
        facts = wnfh_logbook_character_facts(character)
        fact_numbers = sorted(facts.keys())
        for fact_number in fact_numbers:
            if wnfh_logbook_is_fact_unlocked(character, fact_number):
                result.append(facts[fact_number])
        return result


screen wnfh_characters_menu(wnfh_section_top, wnfh_section_height, wnfh_bars, debug_frame, wnfh_selected_character):
    $ wnfh_characters_selected = wnfh_selected_character
    if not wnfh_logbook_is_character_unlocked(wnfh_characters_selected):
        $ wnfh_characters_selected = wnfh_logbook_first_unlocked_character()

    if wnfh_characters_selected is not None:
        $ wnfh_characters_info = wnfh_logbook_character_info(wnfh_characters_selected)
        $ wnfh_characters_color = wnfh_characters[wnfh_characters_selected][1]
        $ wnfh_characters_points = wnfh_Data.getChoice_points_sum(wnfh_characters_selected)
        $ wnfh_characters_avatar = wnfh_gui["avatars"].get(wnfh_characters_selected, wnfh_gui["avatars"]["placeholder"])
        $ wnfh_characters_visible_facts = wnfh_logbook_unlocked_fact_texts(wnfh_characters_selected)

    frame at wjuh_bg:
        area(0.01, wnfh_section_top, 500, wnfh_section_height)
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
                            $ character_selected = (character_unlocked and character == wnfh_characters_selected)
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
        area(0.95, wnfh_section_top, 1250, wnfh_section_height)
        xanchor 1.0 yanchor 0.0
        background Frame(Transform(wnfh_frames_elements["logbook_box_bg"][0], matrixcolor=TintMatrix("#000000"), alpha=0.82), left=25, top=0)
        padding (28, 24)

        if wnfh_characters_selected is None:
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
                    add wnfh_characters_avatar:
                        xalign 0.5
                        zoom 0.33
                    viewport:
                        xysize (380, 410)
                        draggable True
                        mousewheel True
                        scrollbars None
                        vbox:
                            text wnfh_characters_info["bio"]:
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
                    text str(wnfh_characters_points):
                        style "wnfh_text_" + renpy.store.wnfh_tymeofday
                        size 128
                        color wnfh_characters_color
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
                            if wnfh_characters_visible_facts:
                                for fact in wnfh_characters_visible_facts:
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
