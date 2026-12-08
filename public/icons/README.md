# Site icons (v2)

The flat shush emoji from the top-left logo, baked to static files. Filenames carry the version (`-v2`), so a new design means new URLs and no CDN or iOS cache can reuse an old icon. Constants live in `lib/site-icons.ts`; bump `ICON_VERSION` and regenerate together.

Source: `shush-v2.svg` is Twemoji 1f92b (Copyright 2020 Twitter, Inc and other contributors, CC-BY 4.0, https://github.com/jdecked/twemoji). It is the same flat emoji art `next/og` drew for the old `/icon`, now baked in so there is no runtime fetch.

Regenerate (rsvg-convert + ImageMagick): render the SVG at each size; opaque icons sit on white, the emoji at 86 to 90% of the canvas (66% for the maskable icon, inside the safe zone). The favicon `.ico` holds 16, 32 and 48 px.
