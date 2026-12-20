'use client';
// Modified 2026-12-19 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md: names and
// links the deployment (APP_NAME, APP_URL) instead of Readest.

import React from 'react';
import { APP_NAME, APP_URL } from '@/utils/appBrand';

/** A deployment's own tagline; without one the page's translated tagline is shown. */
const CUSTOM_TAGLINE = process.env['NEXT_PUBLIC_APP_TAGLINE'];

interface PageFooterProps {
  tagline: string;
}

export const PageFooter: React.FC<PageFooterProps> = ({ tagline }) => (
  <p className='text-base-content/50 mt-6 text-center text-xs'>
    <a
      href={APP_NAME === 'Readest' ? 'https://readest.com' : APP_URL}
      className='hover:text-base-content/80 font-medium transition-colors'
      target='_blank'
      rel='noopener'
    >
      {APP_NAME}
    </a>
    <span className='mx-1.5'>·</span>
    <span>{CUSTOM_TAGLINE || tagline}</span>
  </p>
);
