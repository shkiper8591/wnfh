init python:
    # wnfh_gallery_character_tags находится в scripts/config/wnfh_lists.rpy.

    wnfh_gallery_modes = ("bg", "cg")
    wnfh_gallery_page_size = 12

    # Сборные изображения, которые объявлены в коде, а не лежат файлами в images/bg или images/cg.
    wnfh_gallery_extra_items = {
        "bg": ["int_dining_hall_day_vedro_wnfh", "int_editorial_day_bumaga_wnfh"],
        "cg": ["d12_guitar_hit_wnfh"],
    }

    def wnfh_gallery_image_names(mode):
        if mode == "bg":
            source = wnfh_backgrounds
        elif mode == "cg":
            source = wnfh_graphics
        else:
            return []

        names = []
        for item in source:
            item_name = item[0]
            if item_name not in names:
                names.append(item_name)
        for item_name in wnfh_gallery_extra_items.get(mode, []):
            if item_name not in names:
                names.append(item_name)
        names.sort()
        return names

    def wnfh_gallery_items(mode):
        result = []
        for item_name in wnfh_gallery_image_names(mode):
            result.append((item_name, list(wnfh_gallery_character_tags.get(item_name, []))))
        return result

    def wnfh_gallery_has_item(mode, name):
        for item_name in wnfh_gallery_image_names(mode):
            if item_name == name:
                return True
        return False

    def wnfh_gallery_character_name(character):
        try:
            character_name = wnfh_characters[character][0]
            if character_name:
                return character_name
        except Exception:
            pass
        return character

    def wnfh_gallery_mode_characters(mode):
        present = []
        for item_name, item_tags in wnfh_gallery_items(mode):
            for tag in item_tags:
                if tag not in present:
                    present.append(tag)

        ordered = []
        for tag in wnfh_character_order:
            if tag in present:
                ordered.append(tag)

        extra = []
        for tag in present:
            if tag not in ordered:
                extra.append(tag)
        extra.sort(key=lambda tag: wnfh_gallery_character_name(tag))
        return ordered + extra

    def wnfh_gallery_filtered_items(mode, character=None):
        result = []
        for item_name, item_tags in wnfh_gallery_items(mode):
            if character is None or character in item_tags:
                result.append((item_name, item_tags))
        return result

    def wnfh_gallery_filtered_pages(mode, character=None):
        items = wnfh_gallery_filtered_items(mode, character)
        pages = []
        page = []
        for item in items:
            page.append(item)
            if len(page) >= wnfh_gallery_page_size:
                pages.append(page)
                page = []
        if page or not pages:
            pages.append(page)
        return pages

    # Совместимость со старыми экранами: mode -> страницы -> [имя, миниатюра].
    wnfh_gallery_grid = {}
    for wnfh_gallery_mode_key in wnfh_gallery_modes:
        wnfh_gallery_grid_pages = []
        for wnfh_gallery_page_items in wnfh_gallery_filtered_pages(wnfh_gallery_mode_key):
            wnfh_gallery_grid_page = []
            for wnfh_gallery_item_name, wnfh_gallery_item_tags in wnfh_gallery_page_items:
                wnfh_gallery_grid_page.append([wnfh_gallery_item_name, False])
            wnfh_gallery_grid_pages.append(tuple(wnfh_gallery_grid_page))
        wnfh_gallery_grid[wnfh_gallery_mode_key] = tuple(wnfh_gallery_grid_pages)

init 2:
    screen wnfh_gallery_menu():

        tag menu
        modal True

        key "game_menu":
            action NullAction()

        key "screenshot":
            action NullAction()
        python:
        
            from random import randrange
            
            def menu_img_status(imgf, condition="hover"):
                if condition == "hover":
                    return im.MatrixColor(imgf, im.matrix.contrast(1.7))
                if condition == "insensitive":
                    return im.Alpha(imgf, 0.38)

            menu_hovered_action_plimp = Play("sound", wnfh_gui["sound"]["plimp"])
        # Основные элементы

        frame:
            background wnfh_gui["img"]["fon"]
            area (0.0, 0.0, 1.0, 1.0)

            # Назад   
            
            imagebutton:
                action ShowMenu("wnfh_menu")
                idle wnfh_gui["gallery"]["back"]
                hover wnfh_gui["gallery"]["back"]
                hover_sound wnfh_gui["sound"]["plimp"]
                at wnfh_menu_pos_atl(0.82, 0.1, 0.082, 0.0)

            hbox:
                align(0.5, 0.5)
                spacing 40

                for mode in ("bg", "cg"):
                    imagebutton:
                        action Show("wnfh_gallery", transition=dissolve)
                        idle (wnfh_gui["gallery"][mode])
                        hover im.MatrixColor(wnfh_gui["gallery"][mode], im.matrix.contrast(1.1))
                        hovered [SetVariable("wnfh_gallery_mode", mode), SetVariable("wnfh_gallery_page", 0)]
                        hover_sound wnfh_gui["sound"]["plimp"]
                        at wnfh_gallery_mode_atl

    $ wnfh_gallery_mode = None

    $ wnfh_gallery_page = 0

    screen wnfh_gallery():

        tag menu
        modal True

        key "game_menu":
            action NullAction()

        key "screenshot":
            action NullAction()

        python:
        
            from random import randrange
            
            def menu_img_status(imgf, condition="hover"):
                if condition == "hover":
                    return im.MatrixColor(imgf, im.matrix.contrast(1.7))
                if condition == "insensitive":
                    return im.Alpha(imgf, 0.38)

            menu_hovered_action_plimp = Play("sound", wnfh_gui["sound"]["plimp"])

            def gallery_make_thumb(imgf):
                return im.Scale(imgf, 357, 200)

            columns = 4
            rows = 3
            cells = rows * columns

        # Основные элементы

        frame:
            background wnfh_gui["img"]["fon"]
            area(0.0, 0.0, 1.0, 1.0)

            # Назад
            
            imagebutton:
                action ShowMenu("wnfh_gallery_menu")
                idle wnfh_gui["gallery"]["back"]
                hover wnfh_gui["gallery"]["back"]
                hover_sound wnfh_gui["sound"]["plimp"]
                at wnfh_menu_pos_atl(0.82, 0.1, 0.082, 0.0)
            
            # Галерея
        
            vbox:
                align(0.5, 0.0)

                null height 50
                
                text u"Галерея":
                    align(0.5, 0.0)
                    font wnfh_FONTS + "msjhl.ttc"
                    size 42
                    kerning 2.2

                null height 25

                hbox:

                    null width 84

                    grid columns rows:
                        spacing 37

                        for img in wnfh_gallery_grid[wnfh_gallery_mode][wnfh_gallery_page]:
                            if wnfh_logbook_image_seen(wnfh_gallery_mode, img[0]):
                                $ th = gallery_make_thumb(ImageReference((wnfh_gallery_mode, img[0]))) if not img[1] else gallery_make_thumb(img[1])
                                imagebutton:
                                    action Show("wnfh_gallery_item", transition=wnfh_fade(0.5, color="black"), item=(wnfh_gallery_mode, img[0]))
                                    idle im.Composite((383, 268), (13, 13), im.Alpha(th, 0.9), (0, 0), wnfh_gui["gallery"]["idle_frame"])
                                    hover im.Composite((383, 268), (13, 13), th, (0, 0), wnfh_gui["gallery"]["hover_frame"])
                                    hover_sound wnfh_gui["sound"]["plimp"]
                                    at wnfh_gallery_item_atl
                            else:
                                imagebutton:
                                    action NullAction()
                                    idle wnfh_gui["gallery"]["lock"]
                                    hover wnfh_gui["gallery"]["lock"]
                                    hover_sound wnfh_gui["sound"]["plimp"]
                                    at wnfh_gallery_item_atl

                        for i in range(cells - len(wnfh_gallery_grid[wnfh_gallery_mode][wnfh_gallery_page])):
                            null

                    null width 27

                    # pages

                    viewport:
                        id "menu_gallery_viewport"
                        draggable True
                        mousewheel True
                        scrollbars None

                        vbox:
                            yalign 0.5
                            spacing 5
                            

                            for page in range(len(wnfh_gallery_grid[wnfh_gallery_mode])):
                                if wnfh_gallery_page != page:
                                    imagebutton:
                                        action SetVariable("wnfh_gallery_page", page)
                                        idle im.FactorScale(im.Alpha(wnfh_gui["gallery"]["button_1_idle"], 0.8), 1.0)
                                        hover im.FactorScale(wnfh_gui["gallery"]["button_1_hover"], 1.0)
                                        hover_sound wnfh_gui["sound"]["plimp"]
                                        align(0.5, 0.5)
                                else:
                                    add im.FactorScale(wnfh_gui["gallery"]["button_2"], 1.0):
                                        align(0.5, 0.5)

    ##    Экран просмотра элементов галереи    ##

    screen wnfh_gallery_item(item):

        tag menu
        modal True

        key "game_menu":
            action NullAction()

        key "screenshot":
            action NullAction()

        imagebutton:
            action Show("wnfh_gallery", transition=Fade(0.25, 0.0, 0.25, color="#000"))
            idle ImageReference(item)
            hover ImageReference(item)
