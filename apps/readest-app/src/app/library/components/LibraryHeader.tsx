// Modified 2026-12-21 for the Gutenberg AI fork of Readest (AGPL-3.0); see MODIFICATIONS.md.
import clsx from 'clsx';
import React, { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from 'react-responsive';
import { FaChevronDown, FaSearch } from 'react-icons/fa';
import { MdManageSearch } from 'react-icons/md';
import { PiPlus } from 'react-icons/pi';
import { PiSelectionAll, PiSelectionAllFill } from 'react-icons/pi';
import { PiDotsThreeCircle } from 'react-icons/pi';
import { MdOutlineMenu } from 'react-icons/md';
import { IoMdCloseCircle } from 'react-icons/io';

import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import type { LibrarySearchConfig, LibrarySearchTarget } from '@/types/book';
import { useLibraryStore } from '@/store/libraryStore';
import { useTrafficLight } from '@/hooks/useTrafficLight';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import useShortcuts from '@/hooks/useShortcuts';
import WindowButtons from '@/components/WindowButtons';
import Dropdown from '@/components/Dropdown';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import BrowseLibraryButton from '@/components/BrowseLibraryButton';
import { isSharedLibraryOnly } from '@/services/gutenbergLibrary';
import SettingsMenu from './SettingsMenu';
import ImportMenu from './ImportMenu';
import LibrarySearchOptionsMenu from './LibrarySearchOptionsMenu';
import ViewMenu from './ViewMenu';

interface LibraryHeaderProps {
  isSelectMode: boolean;
  isSelectAll: boolean;
  onPullLibrary: () => void;
  onImportBooksFromFiles: () => void;
  onImportPastedText?: () => void;
  onImportBooksFromDirectory?: () => void;
  onImportFromWebBrowser?: () => void;
  onImportBookFromNovelUrl?: () => void;
  onOpenCatalogManager: () => void;
  onOpenFeeds: () => void;
  onToggleSelectMode: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  searchQuery: string;
  searchTarget: LibrarySearchTarget;
  searchConfig: LibrarySearchConfig;
  onSearchConfigChange: (config: LibrarySearchConfig) => void;
  onSearchQueryChange: (query: string) => void;
  onSearchTargetChange: (target: LibrarySearchTarget) => void;
}

const LibraryHeader: React.FC<LibraryHeaderProps> = ({
  isSelectMode,
  isSelectAll,
  onPullLibrary,
  onImportBooksFromFiles,
  onImportPastedText,
  onImportBooksFromDirectory,
  onImportFromWebBrowser,
  onImportBookFromNovelUrl,
  onOpenCatalogManager,
  onOpenFeeds,
  onToggleSelectMode,
  onSelectAll,
  onDeselectAll,
  searchQuery,
  searchTarget,
  searchConfig,
  onSearchConfigChange,
  onSearchQueryChange,
  onSearchTargetChange,
}) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { systemUIVisible, statusBarHeight } = useThemeStore();
  const { currentBookshelf } = useLibraryStore();

  const headerRef = useRef<HTMLDivElement>(null);
  const { isTrafficLightVisible } = useTrafficLight(headerRef);
  const iconSize18 = useResponsiveSize(18);
  // Phones: the long "Search in N Book(s)..." placeholder is cut off, so use the short one.
  const isNarrow = useMediaQuery({ maxWidth: 640 });
  const { safeAreaInsets: insets, isIPhoneDuo } = useThemeStore();

  useShortcuts({
    onToggleSelectMode,
  });

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onSearchQueryChange(e.target.value);
  };

  // Phones: while typing, the field takes the whole header row; the trailing
  // actions (view, sort, language) return when the field loses the focus.
  // Windows with a title bar keep the header (and its drag handler) as is.
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const isSearchExpanded =
    isNarrow && !isSelectMode && !appService?.hasWindowBar && isSearchFocused;
  // Phones: Import steps aside whenever a query is shown, so Clear doesn't cover the text.
  const hideImport = isSearchExpanded || (isNarrow && !!searchQuery);
  // Phones: beside Browse, Language, View and Settings the resting field is about 116px
  // wide, and "Search Books..." showed as "S…". The short word fits; the room kept at the
  // end of the field for Import is given back when there is nothing to import.
  const isRestingPhoneSearch = isNarrow && !isSearchExpanded && searchTarget !== 'text';
  const nothingAtFieldEnd = isNarrow && isSharedLibraryOnly() && searchTarget !== 'text';

  // Android's Back hides the keyboard but leaves the focus in the field, which
  // kept the header expanded with its menus out of reach. Once the keyboard has
  // been seen and goes away, let go of the focus. The keyboard shows as the
  // visual viewport falling below the tallest height seen at this width (some
  // webviews shrink the layout viewport with it, so no inset is measurable).
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tallestViewportRef = useRef({ width: 0, height: 0 });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const track = () => {
      const tallest = tallestViewportRef.current;
      if (Math.round(vv.width) !== tallest.width) {
        tallestViewportRef.current = { width: Math.round(vv.width), height: vv.height };
      } else if (vv.height > tallest.height) {
        tallest.height = vv.height;
      }
    };
    track();
    vv.addEventListener('resize', track);
    return () => vv.removeEventListener('resize', track);
  }, []);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!isSearchExpanded) return;
    const handleNativeKeyboard = (event: Event) => {
      const { visible } = (event as CustomEvent<{ visible?: boolean }>).detail ?? {};
      if (visible === false) searchInputRef.current?.blur();
    };
    window.addEventListener('native-keyboard', handleNativeKeyboard);
    // A keyboard covers well over 150 px; a browser bar showing or hiding moves
    // the viewport by about 56 px, so it neither opens nor closes the keyboard.
    // A width change (pinch zoom, rotation) starts over instead of blurring.
    let keyboardWidth = 0;
    const update = () => {
      if (!vv) return;
      const { width, height } = tallestViewportRef.current;
      const covered = height - vv.height;
      if (keyboardWidth && keyboardWidth !== width) keyboardWidth = 0;
      else if (covered > 150) keyboardWidth = width;
      else if (keyboardWidth && covered < 100) searchInputRef.current?.blur();
    };
    vv?.addEventListener('resize', update);
    update();
    return () => {
      window.removeEventListener('native-keyboard', handleNativeKeyboard);
      vv?.removeEventListener('resize', update);
    };
  }, [isSearchExpanded]);

  const windowButtonVisible = appService?.hasWindowBar && !isTrafficLightVisible;
  const currentBooksCount = currentBookshelf.length;
  const ownBooksOnly = isSharedLibraryOnly();

  if (!insets) return null;

  const isMobile = appService?.isMobile || window.innerWidth <= 640;

  return (
    <div
      ref={headerRef}
      className={clsx(
        'titlebar z-10 flex h-[52px] w-full items-center py-2 pr-4 sm:h-[44px]',
        windowButtonVisible ? 'sm:pr-4' : 'sm:pr-6',
        isTrafficLightVisible ? 'pl-16' : 'pl-0 sm:pl-2',
      )}
      style={{
        marginTop: appService?.hasSafeAreaInset
          ? `max(${insets.top}px, ${systemUIVisible ? statusBarHeight : 0}px)`
          : '0px',
        // Keep the trailing buttons clear of iPhone Duo's side status strip /
        // camera cutout (#6307); bases match pl-0 / pr-4. Only with a side
        // inset, so responsive sm:pl-2 / sm:pr-6 keep applying otherwise.
        ...(isIPhoneDuo && (insets.left || insets.right)
          ? { paddingLeft: `${insets.left}px`, paddingRight: `${insets.right + 16}px` }
          : {}),
      }}
    >
      <div className='flex w-full items-center justify-between space-x-3 sm:space-x-12'>
        {/* Phones: the field gives way first (shrink 1000 against the group's 1) down to the
            room its short placeholder needs (min-w-28); past that a long language name in the
            group is cut short. Shrink factors below 1 would leave the row overflowing. */}
        <div className='exclude-title-bar-mousedown relative flex w-full items-center ps-4 max-sm:min-w-28 max-sm:shrink-[1000]'>
          <div className='relative flex h-9 w-full items-center sm:h-7'>
            {/* The icon doubles as the mode indicator and toggle: magnifier
                for book search, full-text glyph for content search. */}
            <div className='absolute inset-y-0 start-0 z-10 flex items-center'>
              <button
                type='button'
                aria-pressed={searchTarget === 'text'}
                aria-label={searchTarget === 'text' ? _('Full Text Search') : _('Search Books')}
                title={searchTarget === 'text' ? _('Full Text Search') : _('Search Books')}
                className={clsx(
                  'text-base-content/55 hover:text-base-content',
                  'not-eink:transition-colors ms-1.5 flex h-7 min-h-7 items-center justify-center',
                  'touch-target w-8 rounded-full bg-transparent duration-150',
                  'focus-visible:ring-base-content/15 focus-visible:outline-hidden focus-visible:ring-2',
                )}
                onClick={() => onSearchTargetChange(searchTarget === 'text' ? 'books' : 'text')}
              >
                {searchTarget === 'text' ? (
                  <MdManageSearch className='h-5 w-5 -translate-y-[1px]' />
                ) : (
                  <FaSearch className='h-3.5 w-3.5' />
                )}
              </button>
            </div>
            <input
              ref={searchInputRef}
              type='text'
              value={searchQuery}
              placeholder={
                searchTarget === 'text'
                  ? _('Search contents in {{count}} Book(s)...', { count: currentBooksCount })
                  : currentBooksCount > 1 && !isNarrow
                    ? _('Search in {{count}} Book(s)...', {
                        count: currentBooksCount,
                      })
                    : isRestingPhoneSearch
                      ? _('Search')
                      : _('Search Books...')
              }
              aria-label={isRestingPhoneSearch ? _('Search Books...') : undefined}
              onChange={handleSearchChange}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              spellCheck='false'
              className={clsx(
                'window-drag-input search-input input h-9 w-full rounded-full ps-10 sm:h-7 sm:pe-[30%]',
                nothingAtFieldEnd && !searchQuery ? 'pe-2' : 'pe-12',
                'bg-base-300/45 border-0',
                'font-sans text-sm font-light',
                'placeholder:text-base-content/50 truncate',
                'focus:outline-hidden focus:ring-0',
              )}
            />
            {searchTarget === 'text' && (
              <div
                className={clsx(
                  'not-eink:bg-base-300/70 not-eink:hover:bg-base-300 not-eink:transition-colors',
                  'absolute end-0 flex h-full w-9 items-center justify-center rounded-e-full duration-150',
                )}
              >
                <Dropdown
                  label={_('Search Options')}
                  className='dropdown-bottom dropdown-end'
                  menuClassName='no-triangle mt-1'
                  buttonClassName={clsx(
                    'btn btn-ghost h-full min-h-0 w-9 rounded-none rounded-e-full p-0',
                    'bg-transparent! hover:bg-transparent!',
                  )}
                  toggleButton={
                    <FaChevronDown role='none' className='text-base-content/50 h-3 w-3' />
                  }
                >
                  <LibrarySearchOptionsMenu
                    config={searchConfig}
                    onConfigChange={onSearchConfigChange}
                  />
                </Dropdown>
              </div>
            )}
          </div>
          <div
            className={clsx(
              'text-base-content/50 absolute flex items-center gap-1',
              searchTarget === 'text' ? 'end-14' : 'end-4',
            )}
          >
            {searchQuery && (
              <button
                type='button'
                // Keep the focus (and the phone keyboard) in the field.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onSearchQueryChange('')}
                className='touch-target text-base-content/40 hover:text-base-content/75 pe-1'
                aria-label={_('Clear Search')}
              >
                <IoMdCloseCircle className='h-4 w-4' />
              </button>
            )}
            {/* Phones: while searching only Clear stays, so it doesn't cover the text. */}
            {searchTarget !== 'text' && !hideImport && (
              <>
                {/* A shared library is the only source of books: nothing to import. */}
                {!ownBooksOnly && (
                  <>
                    <span className='bg-base-content/50 mx-2 h-4 w-[0.5px]'></span>
                    <Dropdown
                      label={_('Import Books')}
                      className={clsx(
                        'exclude-title-bar-mousedown dropdown-bottom dropdown-center cursor-pointer',
                      )}
                      buttonClassName='p-0 h-6 min-h-6 w-6 flex touch-target items-center justify-center bg-transparent!'
                      toggleButton={<PiPlus role='none' className='m-0.5 h-5 w-5' />}
                    >
                      <ImportMenu
                        onImportBooksFromFiles={onImportBooksFromFiles}
                        onImportPastedText={onImportPastedText}
                        onImportBooksFromDirectory={onImportBooksFromDirectory}
                        onImportFromWebBrowser={onImportFromWebBrowser}
                        onImportBookFromNovelUrl={onImportBookFromNovelUrl}
                        onOpenCatalogManager={onOpenCatalogManager}
                        onOpenFeeds={onOpenFeeds}
                      />
                    </Dropdown>
                  </>
                )}
                {isMobile ? null : (
                  <button
                    onClick={onToggleSelectMode}
                    aria-label={_('Select Books')}
                    title={_('Select Books')}
                    className='h-6'
                  >
                    {isSelectMode ? (
                      <PiSelectionAllFill role='button' className='text-base-content/75 h-6 w-6' />
                    ) : (
                      <PiSelectionAll role='button' className='text-base-content/75 h-6 w-6' />
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {isSelectMode ? (
          <div
            className={clsx(
              'flex h-full items-center',
              'w-max-[72px] w-min-[72px] sm:w-max-[80px] sm:w-min-[80px]',
            )}
          >
            <button
              onClick={isSelectAll ? onDeselectAll : onSelectAll}
              className='btn btn-ghost text-base-content/85 h-8 min-h-8 w-[72px] p-0 sm:w-[80px]'
              aria-label={isSelectAll ? _('Deselect') : _('Select All')}
            >
              <span className='font-sans text-base font-normal sm:text-sm whitespace-nowrap truncate'>
                {isSelectAll ? _('Deselect') : _('Select All')}
              </span>
            </button>
            {/* Mounted without buttons so the header still drags the window (#6917). */}
            {appService?.hasWindowBar && (
              <WindowButtons
                headerRef={headerRef}
                showMinimize={false}
                showMaximize={false}
                showClose={false}
              />
            )}
          </div>
        ) : isSearchExpanded ? null : (
          <div className='flex h-full shrink-0 items-center gap-x-2 max-sm:min-w-0 max-sm:shrink sm:gap-x-4'>
            <BrowseLibraryButton className='exclude-title-bar-mousedown shrink-0' />
            <LanguageSwitcher className='exclude-title-bar-mousedown min-w-0' />
            <Dropdown
              label={_('View Menu')}
              className='exclude-title-bar-mousedown dropdown-bottom dropdown-end'
              buttonClassName='btn btn-ghost h-8 min-h-8 w-8 p-0'
              toggleButton={<PiDotsThreeCircle role='none' size={iconSize18} />}
            >
              <ViewMenu />
            </Dropdown>
            <Dropdown
              label={_('Settings Menu')}
              className='exclude-title-bar-mousedown dropdown-bottom dropdown-end'
              buttonClassName='btn btn-ghost h-8 min-h-8 w-8 p-0'
              toggleButton={<MdOutlineMenu role='none' size={iconSize18} />}
            >
              <SettingsMenu onPullLibrary={onPullLibrary} />
            </Dropdown>
            {appService?.hasWindowBar && (
              <WindowButtons
                headerRef={headerRef}
                showMinimize={windowButtonVisible}
                showMaximize={windowButtonVisible}
                showClose={windowButtonVisible}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LibraryHeader;
