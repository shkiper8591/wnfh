label d11_un_lr_morning:

    stop sound fadeout 2.0
    scene bg ext_path_night with slide_left_blure_dissolve2
    play ambience ambience_camp_center_night fadein 2.0
    $ renpy.pause(0.25)
    $ wnfh_set_time("night")
    $ renpy.pause(0.25)
    window show dissolve

    "placeholder"