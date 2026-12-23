# Fonts for the link-preview cards

Static instances of the site's own Google Fonts, committed as TTFs because
the card renderer (Satori, via `next/og`) takes font data as buffers and reads
neither woff2 nor `next/font`. Each file is the instance Google Fonts serves
for that weight (fonts.gstatic.com); the families live in
https://github.com/google/fonts under `ofl/`.

All are licensed under the SIL Open Font License, Version 1.1
(https://openfontlicense.org), which permits bundling and redistribution.

| Family        | Files                                        | Copyright                                                                                   |
| ------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Alegreya      | Alegreya-Regular                             | Copyright 2011 The Alegreya Project Authors (https://github.com/huertatipografica/Alegreya) |
| Archivo       | Archivo-Regular, Archivo-Bold                | Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo)        |
| Grenze Gotisch | GrenzeGotisch-Bold                          | Copyright 2020 The Grenze Gotisch Project Authors (https://github.com/Omnibus-Type/Grenze-Gotisch) |
| Newsreader    | Newsreader-Regular, Newsreader-Bold          | Copyright 2020 The Newsreader Project Authors (https://github.com/productiontype/Newsreader) |
| Source Sans 3 | SourceSans3-Regular, SourceSans3-SemiBold    | Copyright 2010-2020 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'          |
| IBM Plex Serif| IBMPlexSerif-Medium                          | Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"                                   |
| IBM Plex Mono | IBMPlexMono-Regular, IBMPlexMono-Medium      | Copyright © 2017 IBM Corp. with Reserved Font Name "Plex"                                   |
| Encode Sans   | EncodeSans-Regular, -Bold, -SemiExpanded-ExtraBold, -Expanded-ExtraBold, -Expanded-Black, -Condensed-ExtraBold | Copyright 2020 The Encode Project Authors (https://github.com/thundernixon/Encode-Sans), with Reserved Font Name "Encode Sans" |
| Fredoka       | Fredoka-Medium, Fredoka-SemiBold             | Copyright 2016 The Fredoka Project Authors (https://github.com/hafontia/Fredoka-One)      |
| Courier Prime | CourierPrime-Regular, CourierPrime-Bold      | Copyright 2015 The Courier Prime Project Authors (https://github.com/quoteunquoteapps/CourierPrime) |
| Stick No Bills | StickNoBills-ExtraBold                      | Copyright 2021 The Stick No Bills Project Authors (https://github.com/mooniak/stick-no-bills-font) |

The fonts are used unmodified and are not sold; the Reserved Font Names are
not used for any derived font.
