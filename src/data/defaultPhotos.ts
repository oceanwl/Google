import archwayUrl from '../assets/images/photo_archway_bw_1797385409744.jpg';
import cafeUrl from '../assets/images/photo_cafe_morning_1797385408273.jpg';
import classicCarUrl from '../assets/images/photo_classic_car_1797385409778.jpg';
import coastRainbowUrl from '../assets/images/photo_coast_rainbow_1797385410146.jpg';
import kyotoPagodaUrl from '../assets/images/photo_kyoto_pagoda_1797385409846.jpg';
import type {PhotoFolder, PhotoItem} from '../types';

export const STARTER_PHOTOS: PhotoItem[] = [
  {
    id: 'starter-archway',
    url: archwayUrl,
    dateText: '8 May 2025',
    timeText: '8:42 PM',
    createdAt: 1746736920000,
    label: 'Stone Courtyard Arch',
  },
  {
    id: 'starter-coast-rainbow',
    url: coastRainbowUrl,
    dateText: '12 May 2025',
    timeText: '5:18 PM',
    createdAt: 1747070280000,
    label: 'Coastal Rainbow',
  },
  {
    id: 'starter-kyoto',
    url: kyotoPagodaUrl,
    dateText: '16 May 2025',
    timeText: '6:05 PM',
    createdAt: 1747418700000,
    label: 'Kyoto Sunset',
  },
  {
    id: 'starter-cafe',
    url: cafeUrl,
    dateText: '20 May 2025',
    timeText: '9:14 AM',
    createdAt: 1747732440000,
    label: 'Morning Espresso',
  },
  {
    id: 'starter-classic-car',
    url: classicCarUrl,
    dateText: '24 May 2025',
    timeText: '4:37 PM',
    createdAt: 1748104620000,
    label: 'Coastal Drive',
  },
];

const DREAM_DESTINATIONS_FILES: string[] = [
  'File_005.png',
  'File_008.png',
  'File_011.png',
  'File_013.png',
  'File_014.png',
  'File_015.png',
  'File_016.png',
  'File_019.png',
  'File_026.png',
  'File_031.png',
  'File_034.png',
  'File_035.png',
  'File_040.png',
  'IMG_3085.JPG',
  'IMG_3089.JPG',
  'IMG_3092.JPG',
  'IMG_3096.JPG',
  'IMG_3102.JPG',
  'IMG_3104.JPG',
  'IMG_3106.JPG',
  'IMG_3111.JPG',
  'IMG_3118.JPG',
  'IMG_3120.JPG',
  'IMG_3126.JPG',
  'IMG_3127.jpeg',
  'IMG_3128.JPG',
  'IMG_3131.JPG',
  'IMG_3134.jpg',
  'IMG_3136.jpeg',
  'IMG_3138.JPG',
  'IMG_3140.JPG',
  'IMG_3141.jpeg',
  'IMG_3144.JPG',
  'IMG_3148.JPG',
  'IMG_3151.JPG',
  'IMG_3155.JPG',
  'IMG_3158.jpeg',
  'IMG_3159.JPG',
  'IMG_3160.jpeg',
  'IMG_3161.JPG',
  'IMG_3162.JPG',
  'IMG_3163.JPG',
  'IMG_3166.jpeg',
  'IMG_7748.JPG',
];

const DREAM_BASE_TIMESTAMP = 1748862000000; // 2 Jun 2025

export const DREAM_DESTINATIONS_PHOTOS: PhotoItem[] = DREAM_DESTINATIONS_FILES.map(
  (filename, index) => {
    const createdAt = DREAM_BASE_TIMESTAMP + index * 3600000;
    const d = new Date(createdAt);
    const label = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    return {
      id: `dream-dest-${index + 1}-${filename.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      url: `${import.meta.env.BASE_URL}assets/dream-destinations/${encodeURIComponent(filename)}`,
      dateText: d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      timeText: d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }),
      createdAt,
      label,
    };
  },
);

export const DREAM_DESTINATIONS_FOLDER: PhotoFolder = {
  id: 'folder-dream-destinations',
  name: 'Dream Destinations',
  photos: DREAM_DESTINATIONS_PHOTOS,
  forcedPhoto:
    DREAM_DESTINATIONS_PHOTOS.find((p) => p.url.endsWith('/File_035.png')) ??
    null,
};

const GROCERY_SHOPPING_FILES: string[] = [
  'File_003.png',
  'File_008.png',
  'File_009.png',
  'File_010.png',
  'File_017.png',
  'File_018.png',
  'File_022.png',
  'File_024.png',
  'File_025.png',
  'File_027.png',
  'File_033.png',
  'IMG_3184.jpeg',
  'IMG_3185.JPG',
  'IMG_3186.jpeg',
  'IMG_3188.JPG',
  'IMG_3190.JPG',
  'IMG_3196.JPG',
  'IMG_3197.JPG',
  'IMG_3199.jpeg',
  'IMG_3200.JPG',
  'IMG_3202.JPG',
  'IMG_3203.jpeg',
  'IMG_3204.jpeg',
  'IMG_3209.jpeg',
  'IMG_3210.JPG',
  'IMG_3212.JPG',
  'IMG_3214.jpeg',
  'IMG_3218.JPG',
  'IMG_3220.PNG',
  'IMG_3222.PNG',
  'IMG_3223.JPG',
  'IMG_3224.jpeg',
  'IMG_3225.JPG',
  'IMG_3226.JPG',
  'IMG_3228.JPG',
  'IMG_3229.JPG',
  'IMG_3230.JPG',
  'IMG_3231.JPG',
  'IMG_3232.JPG',
  'IMG_3233.JPG',
  'IMG_3235.JPG',
  'IMG_3236.jpeg',
  'IMG_3237.jpeg',
];

const GROCERY_BASE_TIMESTAMP = 1766473200000; // 23 Dec 2025

export const GROCERY_SHOPPING_PHOTOS: PhotoItem[] = GROCERY_SHOPPING_FILES.map(
  (filename, index) => {
    const createdAt = GROCERY_BASE_TIMESTAMP + index * 3600000;
    const d = new Date(createdAt);
    const label = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    return {
      id: `grocery-shop-${index + 1}-${filename.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      url: `${import.meta.env.BASE_URL}assets/grocery-shopping/${encodeURIComponent(filename)}`,
      dateText: d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      timeText: d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }),
      createdAt,
      label,
    };
  },
);

export const GROCERY_SHOPPING_FOLDER: PhotoFolder = {
  id: 'folder-grocery-shopping',
  name: 'Grocery Shopping',
  photos: GROCERY_SHOPPING_PHOTOS,
  forcedPhoto:
    GROCERY_SHOPPING_PHOTOS.find((p) => p.url.endsWith('/File_003.png')) ??
    null,
};

const BOOKS_FILES: string[] = [
  'File_000.png',
  'File_001.png',
  'File_004.png',
  'File_006.png',
  'File_011.png',
  'File_016.png',
  'File_017.png',
  'File_028.png',
  'File_031.png',
  'File_035.png',
  'IMG_3249.JPG',
  'IMG_3250.JPG',
  'IMG_3252.JPG',
  'IMG_3254.jpeg',
  'IMG_3255.JPG',
  'IMG_3256.JPG',
  'IMG_3257.JPG',
  'IMG_3259.JPG',
  'IMG_3260.JPG',
  'IMG_3261.JPG',
  'IMG_3262.PNG',
  'IMG_3265.JPG',
  'IMG_3266.JPG',
  'IMG_3267.JPG',
  'IMG_3268.jpeg',
  'IMG_3269.JPG',
  'IMG_3271.JPG',
  'IMG_3273.JPG',
  'IMG_3274.JPG',
  'IMG_3275.JPG',
  'IMG_3276.JPG',
  'IMG_3278.JPG',
  'IMG_3279.JPG',
  'IMG_3283.JPG',
  'IMG_3284.JPG',
  'IMG_3285.JPG',
  'IMG_3288.JPG',
  'IMG_3289.JPG',
  'IMG_3291.JPG',
  'IMG_3303.JPG',
  'IMG_3308.jpeg',
];

const BOOKS_BASE_TIMESTAMP = 1766818800000; // 27 Dec 2025

export const BOOKS_PHOTOS: PhotoItem[] = BOOKS_FILES.map((filename, index) => {
  const createdAt = BOOKS_BASE_TIMESTAMP + index * 3600000;
  const d = new Date(createdAt);
  const label = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  return {
    id: `books-${index + 1}-${filename.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    url: `${import.meta.env.BASE_URL}assets/books/${encodeURIComponent(filename)}`,
    dateText: d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    timeText: d.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }),
    createdAt,
    label,
  };
});

export const BOOKS_FOLDER: PhotoFolder = {
  id: 'folder-books',
  name: 'Books',
  photos: BOOKS_PHOTOS,
  forcedPhoto:
    BOOKS_PHOTOS.find((p) => p.url.endsWith('/File_000.png')) ?? null,
};

export const DEFAULT_PHOTO_FOLDERS: PhotoFolder[] = [
  DREAM_DESTINATIONS_FOLDER,
  GROCERY_SHOPPING_FOLDER,
  BOOKS_FOLDER,
];
