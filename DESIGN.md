## Fork UX decisions

The application design language remains canonical in `apps/readest-app/DESIGN.md`. This file records
fork-specific product decisions that should survive future upstream merges.

### Mobile reading

- Books open with header and footer controls visible on web and native apps so Read Aloud is
  discoverable. The header's Enter Focus Mode icon opts into hidden controls; a center tap or desktop
  edge hover reveals them temporarily, and Exit Focus Mode pins them again. Focus mode is session-only
  and opening a book starts with menus visible. Page turns, pointer leave, and ordinary reading taps
  never unpin controls; authored links, selection, highlights, narration follow, and keyboard navigation
  retain their existing meanings. The audio mini player stacks above the visible footer. The reader
  reserves measured toolbar clearance while pinned, including when page headers/footers are disabled;
  entering focus restores the saved reading margins without changing those preferences.
- Controls dismiss only through an explicit reading-surface action or navigation. Focused controls,
  open menus, settings, and dialogs must not be hidden by a timer.
- The quick typography panel exposes the active serif/sans-serif category, its bundled or custom
  typeface, font size, page margin, and line spacing. It writes the existing per-book view settings,
  keeps the current passage, and leaves the full Font and Layout settings available through More
  Settings.
- Fresh mobile defaults favour non-justified text and comfortable spacing, but quick controls never
  reset saved preferences or force overrides over authored poetry, tables, RTL, or fixed-layout
  content.
- Reader chrome uses existing safe-area, orientation, theme, e-ink, and responsive mechanisms rather
  than introducing a separate mobile shell.
- Independent deployments keep annotation creation, viewing, notes, highlights, and clearing, but do
  not expose annotation-file import or export in reader menus and do not respond to those commands.
  Standard Readest deployments retain the transfer actions.
- Independent deployments do not expose or respond to manual Pair/Manage Audiobook actions. Existing
  pairings remain stored and playable, and catalog-provided narration, read-along highlighting, and
  voice selection keep their standard reader controls.
- Independent deployments do not expose proofreading in the selection toolbar, its customizer, or
  the book menu, and its shortcut cannot open the proofreader or replacement-rule manager. Existing
  rules remain stored and continue to transform content; standard Readest deployments remain unchanged.
- Independent deployments expose a single reading pane and no Parallel Read actions. Opening a saved
  multi-book reader route uses its first book without deleting either library book or changing either
  saved passage; standard Readest deployments retain parallel reading.
- Independent deployments do not expose integration settings or mount their sub-pages. Settings
  search, saved tabs, and direct navigation fall back to a supported panel without deleting stored
  credentials; catalog access, local reading, downloads, and managed narration remain available.
- Independent deployments do not expose custom TTS service setup, upgrade prompts, or search results.
  Saved custom endpoints remain stored but are not contacted; recorded and catalog narration, supported
  voices, playback speed, and read-along highlighting remain available.
- A shared library (`SHARED_LIBRARY_ONLY`) is the only source of books. It shows no Import menu, tile
  or button, no catalog manager, no Auto Import on File Open, no Backup & Restore and no Open Books
  shortcut, and it ignores dropped, opened and shared files, shared pages and links, other catalogs,
  media servers, storage services and nearby devices. Browse, Discover and search lead to the
  operator's catalog, the one way to add a book. Fonts, dictionaries and background images can still
  be imported: they are not books. Standard Readest deployments keep every source.

### Audio player

- The player keeps to what an audiobook listener expects: previous chapter, back 30 seconds, play,
  forward 30 seconds, next chapter, then speed and voice. The chapter name opens the chapter list.
  No sleep timer, A-B repeat, sentence pause, car mode or clips. Lock-screen and headset buttons do
  the same as the buttons on screen.
- The player has no download row. Play on a book page saves the recording by itself on Wi-Fi where the
  device reports it, and the library's Downloads page lists, keeps and deletes what is saved.
