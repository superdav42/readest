import { useEffect, useRef } from 'react';

interface UseAutoFocusOptions {
  ref?: React.RefObject<HTMLElement | null>;
  delay?: number;
  condition?: boolean;
  preventScroll?: boolean;
  /** Leave focus alone while the user is typing in a text field (e.g. the library search box). */
  yieldToTextEntry?: boolean;
}

const NON_TEXT_INPUTS = [
  'button',
  'checkbox',
  'radio',
  'range',
  'submit',
  'reset',
  'file',
  'color',
];

/** True while a text field or editable element has the focus. */
export const isTextEntryFocused = (): boolean => {
  const active = typeof document !== 'undefined' ? document.activeElement : null;
  if (!(active instanceof HTMLElement)) return false;
  if (active.isContentEditable || active instanceof HTMLTextAreaElement) return true;
  return active instanceof HTMLInputElement && !NON_TEXT_INPUTS.includes(active.type);
};

export const useAutoFocus = <T extends HTMLElement = HTMLDivElement>(
  options: UseAutoFocusOptions = {},
) => {
  const {
    delay = 0,
    condition = true,
    preventScroll = false,
    yieldToTextEntry = false,
    ref,
  } = options;
  const localRef = useRef<T>(null);
  const focusRef = ref || localRef;

  useEffect(() => {
    if (condition && focusRef.current) {
      const focusElement = () => {
        // Taking focus from an input closes the on-screen keyboard mid-word on phones.
        if (yieldToTextEntry && isTextEntryFocused()) return;
        focusRef.current?.focus({ preventScroll });
      };

      if (delay > 0) {
        const timer = setTimeout(focusElement, delay);
        return () => clearTimeout(timer);
      } else {
        focusElement();
      }
    }
    return;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [condition, delay, preventScroll]);

  return focusRef as React.RefObject<T>;
};
