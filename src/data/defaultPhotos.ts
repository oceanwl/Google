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
  'IMG_3108.JPG',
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
  forcedPhoto: null,
};

export const DEFAULT_PHOTO_FOLDERS: PhotoFolder[] = [
  {
    id: 'folder-recents',
    name: 'Recents',
    photos: STARTER_PHOTOS,
    forcedPhoto: null,
  },
  {
    id: 'folder-favourites',
    name: 'Favourites',
    photos: [
      STARTER_PHOTOS[1],
      STARTER_PHOTOS[2],
      STARTER_PHOTOS[3],
    ],
    forcedPhoto: null,
  },
  DREAM_DESTINATIONS_FOLDER,
];
