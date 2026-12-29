# How the Mac's disk image is laid out (1078), read by dmgbuild (package-mac.mjs runs it, giving `app` and `background`):
# Kuraa at the left, a link to the Applications folder at the right, over a picture that says which way to drag. dmgbuild
# writes the window's layout itself (the .DS_Store), without Finder, so it is the same on CI's Macs as here.
import os.path

app = defines['app']  # noqa: F821 (dmgbuild gives `defines`)
name = os.path.basename(app)

format = 'UDZO'
files = [app]
symlinks = {'Applications': '/Applications'}
background = defines['background']  # noqa: F821

# The picture's size (background.svg), and each icon's middle on it.
window_rect = ((200, 160), (640, 400))
default_view = 'icon-view'
show_toolbar = False
show_status_bar = False
show_pathbar = False
show_sidebar = False
show_tab_view = False
show_icon_preview = False
include_icon_view_settings = True
include_list_view_settings = False
arrange_by = None
icon_size = 128
text_size = 13
label_pos = 'bottom'
icon_locations = {name: (170, 185), 'Applications': (470, 185)}
