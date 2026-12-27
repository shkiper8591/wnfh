init -1:
    style wnfh_scheme_text is default:
        font wnfh_FONTS + "IntroDemo-BlackCAPS.otf"
        color "#FFFFFF"
        outlines [(0, "#000", 2, 2)]
        size 18
        text_align 0.0
        align (0.0, 0.0)
        kerning 0.6
        line_spacing 2

    style wnfh_scheme_small is wnfh_scheme_text:
        size 13

    style wnfh_scheme_node_button is default:
        background None
        padding (0, 0)
        hover_sound wnfh_gui["sound"]["plimp"]
        mouse "button"


init -1 python:
    wnfh_scheme_bridge_path = wnfh_GUI + "tint_elements/scheme_bridge.png"

    def wnfh_scheme_button_parts(background_color, line_color, gradient_color, base_alpha=1.0, line_alpha=1.0, hover=True):
        background_element = wnfh_frames_elements["game_menu_selector_button_bg"]
        gradient_element = wnfh_frames_elements["game_menu_selector_button_gradient"]
        line_element = wnfh_frames_elements["game_menu_selector_button_double_line"]

        background = Frame(
            Transform(background_element[0], matrixcolor=TintMatrix(background_color), alpha=base_alpha),
            left=background_element[3],
            top=0,
        )
        foreground = Frame(
            Transform(line_element[0], matrixcolor=TintMatrix(line_color), alpha=line_alpha),
            left=line_element[3],
            top=6,
        )
        if not hover:
            return background, foreground, background

        hover_background = Fixed(
            Frame(
                Transform(background_element[0], matrixcolor=TintMatrix(background_color), alpha=base_alpha),
                left=background_element[3],
                top=0,
            ),
            Frame(
                Transform(gradient_element[0], matrixcolor=TintMatrix(gradient_color), alpha=0.6),
                left=gradient_element[3],
                top=0,
            ),
            Frame(
                Transform(gradient_element[0], alpha=0.1),
                left=gradient_element[3],
                top=0,
            ),
        )
        return background, foreground, hover_background


    def wnfh_scheme_panel_parts():
        theme = wnfh_scheme_theme_colors()
        line_element = wnfh_frames_elements["logbook_box_double_line"]

        background = Solid(wnfh_scheme_with_alpha(theme["background"], 0.93))
        foreground = Frame(
            Transform(line_element[0], matrixcolor=TintMatrix(theme["line"])),
            left=line_element[3],
            top=6,
        )
        return background, foreground


    def wnfh_scheme_scrollbar_parts():
        timeofday = renpy.store.wnfh_tymeofday
        null_element = wnfh_frames_elements["logbook_vbar_null"]
        bg_element = wnfh_frames_elements["logbook_vbar_bg"]
        thumb_element = wnfh_frames_elements["logbook_vbar_tumb"]

        null_image = im.MatrixColor(
            null_element[0],
            im.matrix.tint(*converter_hex('wnfh_tint_color', null_element[4], timeofday)),
        )
        bg_image = im.MatrixColor(
            bg_element[0],
            im.matrix.tint(*converter_hex('wnfh_tint_color', bg_element[4], timeofday)),
        )
        thumb_image = im.MatrixColor(
            thumb_element[0],
            im.matrix.tint(*converter_hex('wnfh_tint_color', thumb_element[4], timeofday)),
        )
        bar_image = im.Composite(
            (25, 25),
            (0, 0), bg_image,
            (0, 0), null_image,
        )
        return Frame(bar_image, null_element[1], null_element[1]), thumb_image


    def wnfh_scheme_lock_icon(color):
        return Fixed(
            Solid(color, xysize=(14, 9), xpos=2, ypos=9),
            Solid(color, xysize=(2, 8), xpos=5, ypos=2),
            Solid(color, xysize=(2, 8), xpos=11, ypos=2),
            Solid(color, xysize=(8, 2), xpos=5, ypos=2),
            xysize=(18, 20),
        )


transform wnfh_scheme_new_glow:
    alpha 0.08
    linear 1.0 alpha 0.30
    linear 1.0 alpha 0.08
    repeat


screen wnfh_scheme_graph(day, recap=False):
    default wnfh_scheme_selected_node = None

    $ wnfh_scheme_layout = wnfh_scheme_build_layout(day, recap)
    $ wnfh_scheme_node_map = wnfh_scheme_layout["node_map"]
    if wnfh_scheme_selected_node is not None and wnfh_scheme_selected_node not in wnfh_scheme_node_map:
        $ wnfh_scheme_selected_node = None
    $ wnfh_scheme_detail = wnfh_scheme_build_detail(day, wnfh_scheme_selected_node, recap)
    $ wnfh_scheme_legend_data = wnfh_scheme_legend()
    $ wnfh_scheme_theme = wnfh_scheme_theme_colors()
    $ wnfh_scheme_panel_bg, wnfh_scheme_panel_fg = wnfh_scheme_panel_parts()
    $ wnfh_scheme_scroll_top, wnfh_scheme_scroll_thumb = wnfh_scheme_scrollbar_parts()
    $ wnfh_scheme_theme_soft = wnfh_scheme_with_alpha(wnfh_scheme_theme["light"], 0.7)
    $ wnfh_scheme_theme_muted = wnfh_scheme_with_alpha(wnfh_scheme_theme["light"], 0.55)
    # Свой id прокрутки на каждый день: при переключении вкладки схема
    # открывается с начала, а не на позиции, оставшейся от другого дня.
    $ wnfh_scheme_canvas_id = "wnfh_scheme_canvas_%s_%s" % (day, "recap" if recap else "map")

    python:
        if recap:
            wnfh_scheme_graph_top = 150
            wnfh_scheme_graph_bottom = 96
        elif main_menu:
            wnfh_scheme_graph_top = 214
            wnfh_scheme_graph_bottom = 28
        else:
            wnfh_scheme_graph_top = 172
            wnfh_scheme_graph_bottom = 28
        wnfh_scheme_graph_height = 1080 - wnfh_scheme_graph_top - wnfh_scheme_graph_bottom
        wnfh_scheme_canvas_width = 1460
        wnfh_scheme_detail_width = 386
        wnfh_scheme_detail_left = 1506
        wnfh_scheme_detail_height = wnfh_scheme_graph_height
        wnfh_scheme_has_vbar = wnfh_scheme_layout["height"] > wnfh_scheme_graph_height
        if wnfh_scheme_has_vbar:
            wnfh_scheme_view_width = wnfh_scheme_canvas_width - 30
        else:
            wnfh_scheme_view_width = wnfh_scheme_canvas_width
        wnfh_scheme_empty_text = "ЗА ЭТОТ ДЕНЬ ЕЩЁ НЕТ КЛЮЧЕВЫХ СОБЫТИЙ"
        if recap and wnfh_scheme_layout["empty"]:
            wnfh_scheme_empty_text = "ЗА ЭТОТ ДЕНЬ НЕ БЫЛО КЛЮЧЕВЫХ СОБЫТИЙ"

    frame:
        xpos 28
        ypos wnfh_scheme_graph_top
        xysize (wnfh_scheme_canvas_width, wnfh_scheme_graph_height)
        background wnfh_scheme_panel_bg
        foreground wnfh_scheme_panel_fg
        padding (0, 0)

        fixed:
            xysize (wnfh_scheme_canvas_width, wnfh_scheme_graph_height)

            if wnfh_scheme_layout["empty"]:
                vbox:
                    xpos 42
                    ypos 40
                    spacing 12
                    text wnfh_scheme_empty_text:
                        style "wnfh_scheme_small"
                        size 22
                        color wnfh_scheme_theme["accent"]
                    text "ОТКРОЙТЕ ПЕРВЫЙ ВЫБОР, ФЛАГ ИЛИ ИЗМЕНЕНИЕ ОТНОШЕНИЙ":
                        style "wnfh_scheme_small"
                        size 14
                        color wnfh_scheme_theme_soft
            else:
                viewport:
                    id wnfh_scheme_canvas_id
                    xpos 0
                    ypos 0
                    xysize (wnfh_scheme_view_width, wnfh_scheme_graph_height)
                    child_size (wnfh_scheme_layout["width"], wnfh_scheme_layout["height"])
                    draggable True
                    mousewheel True
                    scrollbars None

                    fixed:
                        xysize (wnfh_scheme_layout["width"], wnfh_scheme_layout["height"])
                        add Solid("#00000000") xpos 0 ypos 0 xysize (wnfh_scheme_layout["width"], wnfh_scheme_layout["height"])

                        for edge_line in wnfh_scheme_layout["edges"]:
                            add Solid(edge_line["color"]) xpos edge_line["x"] ypos edge_line["y"] xysize (edge_line["w"], edge_line["h"])

                        for bridge in wnfh_scheme_layout["bridges"]:
                            add Transform(wnfh_scheme_bridge_path, xysize=(bridge["w"], bridge["h"]), matrixcolor=TintMatrix(bridge["color"]), alpha=bridge["alpha"]) xpos bridge["x"] ypos bridge["y"]

                        for stub in wnfh_scheme_layout["stubs"]:
                            add Solid(stub["color"]) xpos stub["line_x"] ypos stub["line_y"] xysize (stub["line_w"], stub["line_h"])
                            add Solid(stub["color"]) xpos stub["box_x"] ypos stub["box_y"] xysize (stub["box_size"], stub["box_size"])
                            add Solid(wnfh_scheme_theme["background"]) xpos stub["box_x"] + 2 ypos stub["box_y"] + 2 xysize (stub["box_size"] - 4, stub["box_size"] - 4)
                            text "?":
                                style "wnfh_scheme_small"
                                size 12
                                color stub["color"]
                                xpos stub["box_x"] + 5
                                ypos stub["box_y"] - 1

                        for node in wnfh_scheme_layout["nodes"]:
                            if node["glow"]:
                                add Solid(node["glow_color"]) xpos node["x"] - 8 ypos node["y"] - 8 xysize (node["w"] + 16, node["h"] + 16) at wnfh_scheme_new_glow

                        for node in wnfh_scheme_layout["nodes"]:
                            $ wnfh_scheme_node_bg, wnfh_scheme_node_fg, wnfh_scheme_node_hover = wnfh_scheme_button_parts(node["background_color"], node["line_color"], node["gradient_color"], node["base_alpha"], node["line_alpha"], not node["locked"])
                            button:
                                style "wnfh_scheme_node_button"
                                xpos node["x"]
                                ypos node["y"]
                                xysize (node["w"], node["h"])
                                background wnfh_scheme_node_bg
                                foreground wnfh_scheme_node_fg
                                hover_background wnfh_scheme_node_hover
                                action SetLocalVariable("wnfh_scheme_selected_node", node["id"])

                                fixed:
                                    xysize (node["w"], node["h"])
                                    text node["type_label"]:
                                        style "wnfh_scheme_small"
                                        size 12
                                        color node["type_color"]
                                        xpos 14
                                        ypos 10
                                    if node["new_badge"]:
                                        text node["new_badge"]:
                                            style "wnfh_scheme_small"
                                            size 11
                                            color node["badge_color"]
                                            xpos node["w"] - 66
                                            ypos 11

                                    if node["locked"]:
                                        add wnfh_scheme_lock_icon(node["lock_color"]) xpos node["w"] - 36 ypos 8
                                        text node["title_display"]:
                                            style "wnfh_scheme_text"
                                            size 16
                                            color node["title_color"]
                                            xpos 14
                                            ypos 29
                                        if node["kind"] == "choice":
                                            for option_index, option in enumerate(node["options"]):
                                                $ wnfh_scheme_placeholder_y = node["rows_start"] + option_index * node["row_h"] + 8
                                                $ wnfh_scheme_placeholder_color = node["placeholder_color"]
                                                add Solid(wnfh_scheme_placeholder_color) xpos 20 ypos wnfh_scheme_placeholder_y xysize (node["w"] - 40, 8)
                                    else:
                                        if node["kind"] != "points":
                                            text node["title_display"]:
                                                style "wnfh_scheme_text"
                                                size 15
                                                color node["title_color"]
                                                xpos 14
                                                ypos 28
                                                xmaximum node["w"] - 28
                                                line_spacing -1

                                        if node["kind"] == "choice":
                                            for option_index, option in enumerate(node["options"]):
                                                $ wnfh_scheme_option_y = node["rows_start"] + option_index * node["row_h"]
                                                $ wnfh_scheme_option_bg = option["row_bg"]
                                                $ wnfh_scheme_option_text_color = option["text_color"]
                                                $ wnfh_scheme_option_text = option["label"]
                                                $ wnfh_scheme_option_marker = option["marker_color"]
                                                $ wnfh_scheme_option_effect = option["effect_text"]
                                                $ wnfh_scheme_option_row_h = node["row_h"] - 2
                                                frame:
                                                    xpos 10
                                                    ypos wnfh_scheme_option_y
                                                    xysize (node["w"] - 20, wnfh_scheme_option_row_h)
                                                    background Solid(wnfh_scheme_option_bg)
                                                    padding (0, 0)
                                                    add Solid(wnfh_scheme_option_marker) xpos 7 ypos 15 xysize (7, 7)
                                                    text wnfh_scheme_option_text:
                                                        style "wnfh_scheme_text"
                                                        size 12
                                                        color wnfh_scheme_option_text_color
                                                        xpos 21
                                                        ypos 4
                                                        xmaximum node["w"] - 42
                                                    text wnfh_scheme_option_effect:
                                                        style "wnfh_scheme_small"
                                                        size 10
                                                        color "#FFFFFF"
                                                        xpos 21
                                                        ypos 20
                                                        xmaximum node["w"] - 42
                                                        line_spacing 0

                                        elif node["kind"] == "flag":
                                            text node["flag_value_text"]:
                                                style "wnfh_scheme_small"
                                                size 13
                                                color node["flag_value_color"]
                                                xpos 14
                                                ypos 60

                                        elif node["kind"] == "points":
                                            for point_index, point_row in enumerate(node["point_rows"]):
                                                $ wnfh_scheme_point_text = point_row["text"]
                                                $ wnfh_scheme_point_color = point_row["color"]
                                                text wnfh_scheme_point_text:
                                                    style "wnfh_scheme_text"
                                                    size 15
                                                    color wnfh_scheme_point_color
                                                    xpos 14
                                                    ypos 40 + point_index * 24
                                                    xmaximum node["w"] - 28

                if wnfh_scheme_has_vbar:
                    vbar value YScrollValue(wnfh_scheme_canvas_id):
                        xpos wnfh_scheme_view_width + 2
                        ypos 8
                        xmaximum 24
                        ysize wnfh_scheme_graph_height - 16
                        top_bar wnfh_scheme_scroll_top
                        bottom_bar wnfh_scheme_scroll_top
                        thumb wnfh_scheme_scroll_thumb
                        hover_thumb wnfh_scheme_scroll_thumb

    frame:
        xpos wnfh_scheme_detail_left
        ypos wnfh_scheme_graph_top
        xysize (wnfh_scheme_detail_width, wnfh_scheme_detail_height)
        background wnfh_scheme_panel_bg
        foreground wnfh_scheme_panel_fg
        padding (18, 16)

        viewport:
            id "wnfh_scheme_detail_view"
            xpos 0
            ypos 0
            xysize (wnfh_scheme_detail_width - 36, wnfh_scheme_detail_height - 32)
            draggable True
            mousewheel True
            scrollbars None

            vbox:
                spacing 8
                xsize 330

                if wnfh_scheme_detail is None:
                    text "СХЕМА ПРОХОЖДЕНИЙ":
                        style "wnfh_scheme_text"
                        size 22
                        color wnfh_scheme_theme["accent"]
                        xmaximum 330
                    text "Нажмите на узел, чтобы увидеть выбор, влияние на героев и открытые ветки.":
                        style "wnfh_scheme_small"
                        size 15
                        color wnfh_scheme_theme_soft
                        xmaximum 330
                        line_spacing 2
                    null height 6
                    text "ЛЕГЕНДА":
                        style "wnfh_scheme_small"
                        size 12
                        color wnfh_scheme_theme_muted
                    for legend_item in wnfh_scheme_legend_data:
                        hbox:
                            spacing 9
                            if legend_item["locked"]:
                                add wnfh_scheme_lock_icon(wnfh_scheme_with_alpha(wnfh_scheme_theme["line"], 0.7)) xysize (18, 20) yalign 0.5
                            else:
                                add Solid(legend_item["color"]) xysize (14, 14) yalign 0.5
                            text legend_item["text"]:
                                style "wnfh_scheme_small"
                                size 14
                                color "#FFFFFF"
                    null height 8
                    text "ОТКРЫТО УЗЛОВ: %d / %d" % (wnfh_scheme_layout["opened_count"], wnfh_scheme_layout["node_count"]):
                        style "wnfh_scheme_small"
                        size 13
                        color wnfh_scheme_theme_muted
                    if recap:
                        text "НОВЫХ ЗА ЭТОТ ДЕНЬ: %d" % wnfh_scheme_layout["new_count"]:
                            style "wnfh_scheme_small"
                            size 13
                            color wnfh_scheme_theme["accent"]
                    text "Колесо мыши прокручивает схему по вертикали. Перетаскивание двигает её в любую сторону.":
                        style "wnfh_scheme_small"
                        size 12
                        color wnfh_scheme_theme_muted
                        xmaximum 330
                elif wnfh_scheme_detail["locked"]:
                    text wnfh_scheme_detail["kind_label"]:
                        style "wnfh_scheme_small"
                        size 12
                        color wnfh_scheme_detail["kind_color"]
                    hbox:
                        spacing 10
                        add wnfh_scheme_lock_icon(wnfh_scheme_with_alpha(wnfh_scheme_theme["line"], 0.75)) yalign 0.5
                        text wnfh_scheme_detail["title"]:
                            style "wnfh_scheme_text"
                            size 22
                            color wnfh_scheme_theme_soft
                    for meta_line in wnfh_scheme_detail["meta_lines"]:
                        text meta_line["text"]:
                            style "wnfh_scheme_small"
                            size 14
                            color meta_line["color"]
                            xmaximum 330
                            line_spacing 2
                else:
                    text wnfh_scheme_detail["kind_label"]:
                        style "wnfh_scheme_small"
                        size 12
                        color wnfh_scheme_detail["kind_color"]
                    text wnfh_scheme_detail["title"]:
                        style "wnfh_scheme_text"
                        size 22
                        color "#FFFFFF"
                        xmaximum 330
                        line_spacing 2
                    text wnfh_scheme_detail["status"]:
                        style "wnfh_scheme_small"
                        size 12
                        color wnfh_scheme_detail["status_color"]
                    for meta_line in wnfh_scheme_detail["meta_lines"]:
                        text meta_line["text"]:
                            style "wnfh_scheme_small"
                            size 12
                            color meta_line["color"]
                            xmaximum 330

                    if wnfh_scheme_detail["is_choice"]:
                        null height 6
                        text "ВАРИАНТЫ":
                            style "wnfh_scheme_small"
                            size 12
                            color wnfh_scheme_theme_muted
                        for option_row in wnfh_scheme_detail["option_rows"]:
                            $ wnfh_scheme_detail_row_bg = wnfh_scheme_with_alpha(wnfh_scheme_theme["accent"], 0.14) if option_row["selected"] else "#00000000"
                            $ wnfh_scheme_detail_option_color = option_row["color"]
                            $ wnfh_scheme_detail_option_text = option_row["text"]
                            $ wnfh_scheme_detail_option_sub = option_row["sub"]
                            $ wnfh_scheme_detail_option_sub_color = option_row["sub_color"]
                            frame:
                                xsize 330
                                background Solid(wnfh_scheme_detail_row_bg)
                                padding (10, 8)
                                vbox:
                                    spacing 3
                                    text wnfh_scheme_detail_option_text:
                                        style "wnfh_scheme_small"
                                        size 15
                                        color wnfh_scheme_detail_option_color
                                        xmaximum 310
                                    text wnfh_scheme_detail_option_sub:
                                        style "wnfh_scheme_small"
                                        size 11
                                        color wnfh_scheme_detail_option_sub_color
                                        xmaximum 310
                                        line_spacing 1
                        if wnfh_scheme_detail.get("branch_note"):
                            text wnfh_scheme_detail["branch_note"]:
                                style "wnfh_scheme_small"
                                size 13
                                color wnfh_scheme_theme_muted
                                xmaximum 330
                                line_spacing 2

                    if wnfh_scheme_detail["info_rows"]:
                        null height 6
                        text "ПОДРОБНОСТИ":
                            style "wnfh_scheme_small"
                            size 12
                            color wnfh_scheme_theme_muted
                        for info_row in wnfh_scheme_detail["info_rows"]:
                            text info_row["text"]:
                                style "wnfh_scheme_small"
                                size 14
                                color info_row["color"]
                                xmaximum 330
                                line_spacing 2


screen wnfh_schematic():
    modal main_menu

    default wnfh_scheme_selected_day = None
    default wnfh_scheme_menu_hour = wnfh_get_usertime("hour")
    default wnfh_scheme_menu_period = (
        "night"  if (wnfh_scheme_menu_hour >= 22 or wnfh_scheme_menu_hour < 8) else
        "sunset" if (wnfh_scheme_menu_hour < 12)                              else
        "day"    if (wnfh_scheme_menu_hour < 19)                              else
        "sunset"
    )

    $ wnfh_scheme_menu_time = renpy.store.wnfh_tymeofday
    $ wnfh_scheme_menu_days = wnfh_scheme_available_days()
    if wnfh_scheme_selected_day not in wnfh_scheme_menu_days:
        $ wnfh_scheme_selected_day = wnfh_scheme_default_day()
    $ wnfh_scheme_tab_text_style = "wnfh_text_" + wnfh_scheme_menu_time
    $ wnfh_scheme_screen_theme = wnfh_scheme_theme_colors()
    $ wnfh_scheme_screen_theme_soft = wnfh_scheme_with_alpha(wnfh_scheme_screen_theme["light"], 0.7)
    $ wnfh_scheme_screen_panel_bg, wnfh_scheme_screen_panel_fg = wnfh_scheme_panel_parts()

    python:
        if main_menu:
            wnfh_scheme_menu_close_action = [ShowMenu('main_menu'), Hide('wnfh_schematic')]
            wnfh_scheme_tabs_x = 54
            wnfh_scheme_tabs_y = 154
            wnfh_scheme_menu_bg = wnfh_gui["main_menu"]["mm_bg_" + wnfh_scheme_menu_period]
        else:
            wnfh_scheme_menu_close_action = [Hide('wnfh_schematic')]
            wnfh_scheme_tabs_x = 310
            wnfh_scheme_tabs_y = 98
            wnfh_scheme_menu_bg = None
        wnfh_scheme_backdrop_color = wnfh_scheme_with_alpha(wnfh_scheme_screen_theme["background"], 0.9)

    if main_menu:
        frame:
            background wnfh_scheme_menu_bg
            area (0.0, 0.0, 1.0, 1.0)
        add wnfh_gui["main_menu"]["vignette"]
        use wnfh_logbook_header("Схема", wnfh_scheme_menu_close_action)
    else:
        add Solid(wnfh_scheme_backdrop_color) xpos 0 ypos 81 xysize (1920, 999)
        use wnfh_logbook_back_button(wnfh_scheme_menu_close_action, 0.115)

    key "game_menu" action wnfh_scheme_menu_close_action
    key "screenshot" action NullAction()

    if not wnfh_scheme_menu_days:
        frame:
            xpos 0.5
            ypos 0.55
            anchor (0.5, 0.5)
            xysize (900, 320)
            background wnfh_scheme_screen_panel_bg
            foreground wnfh_scheme_screen_panel_fg
            padding (40, 32)
            vbox:
                xpos 40
                ypos 30
                spacing 14
                text "СХЕМА ПОКА ПУСТА":
                    style "wnfh_scheme_text"
                    size 36
                    color wnfh_scheme_screen_theme["accent"]
                text "ОТКРОЙТЕ ПЕРВЫЙ ДЕНЬ, И ЗДЕСЬ ПОЯВЯТСЯ ВЫБОРЫ, ФЛАГИ И ИЗМЕНЕНИЯ ОТНОШЕНИЙ.":
                    style "wnfh_scheme_small"
                    size 17
                    color wnfh_scheme_screen_theme_soft
                    xmaximum 800
    else:
        frame:
            xpos wnfh_scheme_tabs_x
            ypos wnfh_scheme_tabs_y
            background None
            padding (0, 0)
            hbox:
                spacing 6
                for day in wnfh_scheme_menu_days:
                    $ wnfh_scheme_tab_bg, wnfh_scheme_tab_fg, wnfh_scheme_tab_hover_bg = wnfh_logbook_button_parts()
                    $ wnfh_scheme_tab_text_color = "#FFFFFF"
                    if day == wnfh_scheme_selected_day:
                        $ wnfh_scheme_tab_text_color = wnfh_tint_color[wnfh_scheme_menu_time][0]
                    $ wnfh_scheme_tab_label = wnfh_scheme_day_short_title(day)
                    button:
                        style "wnfh_buttons"
                        xysize (126, 44)
                        background wnfh_scheme_tab_bg
                        foreground wnfh_scheme_tab_fg
                        hover_background wnfh_scheme_tab_hover_bg
                        action SetScreenVariable("wnfh_scheme_selected_day", day)
                        text wnfh_scheme_tab_label:
                            style wnfh_scheme_tab_text_style
                            size 20
                            color wnfh_scheme_tab_text_color
                            align (0.5, 0.5)

        use wnfh_scheme_graph(wnfh_scheme_selected_day, False)


screen wnfh_scheme_day_recap(day):
    modal True
    key "game_menu" action Return()
    key "screenshot" action NullAction()

    $ wnfh_scheme_recap_time = renpy.store.wnfh_tymeofday
    $ wnfh_scheme_recap_text_style = "wnfh_text_" + wnfh_scheme_recap_time
    $ wnfh_scheme_recap_new_count = len(wnfh_scheme_day_new_ids(day))
    $ wnfh_scheme_recap_button_bg, wnfh_scheme_recap_button_fg, wnfh_scheme_recap_button_hover_bg = wnfh_logbook_button_parts()
    $ wnfh_scheme_recap_theme = wnfh_scheme_theme_colors()
    $ wnfh_scheme_recap_header = u"%s. ИТОГИ" % wnfh_scheme_day_title(day)
    if wnfh_scheme_recap_new_count:
        $ wnfh_scheme_recap_subtitle = u"ОТКРЫТО ЗА ДЕНЬ: %d" % wnfh_scheme_recap_new_count
        $ wnfh_scheme_recap_subtitle_color = wnfh_scheme_recap_theme["light"]
    else:
        $ wnfh_scheme_recap_subtitle = u"НОВЫХ ОТКРЫТИЙ ЗА ЭТОТ ДЕНЬ НЕТ"
        $ wnfh_scheme_recap_subtitle_color = wnfh_scheme_with_alpha(wnfh_scheme_recap_theme["light"], 0.7)
    $ wnfh_scheme_recap_backdrop = wnfh_scheme_with_alpha(wnfh_scheme_recap_theme["background"], 0.97)
    $ wnfh_scheme_recap_soft = wnfh_scheme_with_alpha(wnfh_scheme_recap_theme["light"], 0.7)
    $ wnfh_scheme_recap_muted = wnfh_scheme_with_alpha(wnfh_scheme_recap_theme["light"], 0.55)

    add Solid(wnfh_scheme_recap_backdrop) xpos 0 ypos 0 xysize (1920, 1080)
    add wnfh_gui["main_menu"]["vignette"]

    text "СХЕМА ПРОХОЖДЕНИЯ":
        style "wnfh_scheme_small"
        size 15
        color wnfh_scheme_recap_soft
        xpos 58
        ypos 30
    text wnfh_scheme_recap_header:
        style "wnfh_scheme_text"
        size 48
        color wnfh_scheme_recap_theme["accent"]
        xpos 56
        ypos 52
        outlines [(0, "#000000", 4, 2)]
    text wnfh_scheme_recap_subtitle:
        style "wnfh_scheme_small"
        size 19
        color wnfh_scheme_recap_subtitle_color
        xpos 60
        ypos 112
    text "ВЫБОРЫ, ФЛАГИ И ИЗМЕНЕНИЯ ОТНОШЕНИЙ ЭТОГО ДНЯ":
        style "wnfh_scheme_small"
        size 13
        color wnfh_scheme_recap_soft
        xpos 900
        ypos 46
        xanchor 0.5
        text_align 0.5
    text "СВЕТЛЫМ ВЫДЕЛЕНО ТО, ЧТО ОТКРЫЛОСЬ ВПЕРВЫЕ":
        style "wnfh_scheme_small"
        size 12
        color wnfh_scheme_recap_theme["light"]
        xpos 900
        ypos 72
        xanchor 0.5

    use wnfh_scheme_graph(day, True)

    button:
        style "wnfh_buttons"
        xpos 1470
        ypos 992
        xysize (350, 58)
        background wnfh_scheme_recap_button_bg
        foreground wnfh_scheme_recap_button_fg
        hover_background wnfh_scheme_recap_button_hover_bg
        action Return()
        text "Продолжить":
            style wnfh_scheme_recap_text_style
            size 26
            color wnfh_tint_color[wnfh_scheme_recap_time][0]
            at wnfh_mm_button_hover_atl()

    text "КОЛЕСО МЫШИ — ВЕРТИКАЛЬНАЯ ПРОКРУТКА · ПЕРЕТАСКИВАНИЕ — В ЛЮБУЮ СТОРОНУ":
        style "wnfh_scheme_small"
        size 12
        color wnfh_scheme_recap_muted
        xpos 58
        ypos 1014
