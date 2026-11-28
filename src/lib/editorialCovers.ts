export interface EditorialCoverPreset {
  id: string;
  label: string;
  url: string;
}

export const EDITORIAL_COVER_PRESETS: EditorialCoverPreset[] = [
  {
    id: 'celebration',
    label: 'Evening Toast',
    url: '/src/assets/images/editorial_wedding_film_1795852609665.jpg',
  },
  {
    id: 'journey',
    label: 'Coastal Highway',
    url: '/src/assets/images/editorial_roadtrip_film_1795852610036.jpg',
  },
  {
    id: 'gathering',
    label: 'Midnight Flash',
    url: '/src/assets/images/editorial_party_flash_1795852610756.jpg',
  },
  {
    id: 'analog',
    label: '35mm Studio',
    url: '/src/assets/images/editorial_scrapbook_flatlay_1795852610254.jpg',
  },
];

export const DEFAULT_EVENT_COVER = EDITORIAL_COVER_PRESETS[3].url;
