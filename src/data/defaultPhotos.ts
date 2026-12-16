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
];
