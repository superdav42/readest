// Modified 2026-12-19 for the Gutenberg AI fork of Readest; see MODIFICATIONS.md: names the
// deployment (APP_NAME) instead of Readest.
import Image from 'next/image';
import { APP_NAME } from '@/utils/appBrand';

export default function Offline() {
  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-gray-100 text-center'>
      <div className='mb-4'>
        <Image src='/icon.png' alt='App Icon' width={100} height={100} className='rounded-lg' />
      </div>

      <h1 className='text-2xl font-bold text-gray-800'>{APP_NAME}</h1>

      <p className='mt-2 text-gray-600'>
        It seems you&apos;re offline. Please check your internet connection and try again.
      </p>
    </div>
  );
}
