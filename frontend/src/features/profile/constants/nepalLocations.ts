import type { SelectOption } from '../../../components/ui/Select'

export const NEPAL_PROVINCES: SelectOption[] = [
  { value: 'gandaki', label: 'Gandaki Province' },
  { value: 'bagmati', label: 'Bagmati Province' },
  { value: 'koshi', label: 'Koshi Province' },
  { value: 'madhesh', label: 'Madhesh Province' },
  { value: 'lumbini', label: 'Lumbini Province' },
  { value: 'karnali', label: 'Karnali Province' },
  { value: 'sudurpashchim', label: 'Sudurpashchim Province' },
]

export const NEPAL_DISTRICTS_BY_PROVINCE: Record<string, string[]> = {
  gandaki: [
    'Kaski', 'Baglung', 'Gorkha', 'Lamjung', 'Manang', 'Mustang',
    'Myagdi', 'Nawalpur', 'Parbat', 'Syangja', 'Tanahun',
  ],
  bagmati: [
    'Kathmandu', 'Lalitpur', 'Bhaktapur', 'Chitwan', 'Dhading', 'Dolakha',
    'Kabhrepalanchok', 'Makwanpur', 'Nuwakot', 'Ramechhap', 'Rasuwa',
    'Sindhuli', 'Sindhupalchok',
  ],
  koshi: [
    'Morang', 'Sunsari', 'Jhapa', 'Ilam', 'Bhojpur', 'Dhankuta', 'Khotang',
    'Okhaldhunga', 'Panchthar', 'Sankhuwasabha', 'Solukhumbu', 'Taplejung',
    'Terhathum', 'Udayapur',
  ],
  madhesh: [
    'Bara', 'Dhanusha', 'Mahottari', 'Parsa', 'Rautahat', 'Saptari', 'Sarlahi', 'Siraha',
  ],
  lumbini: [
    'Rupandehi', 'Kapilvastu', 'Banke', 'Bardiya', 'Dang', 'Gulmi',
    'Nawalparasi West', 'Palpa', 'Pyuthan', 'Rolpa', 'Rukum East', 'Arghakhanchi',
  ],
  karnali: [
    'Surkhet', 'Dailekh', 'Dolpa', 'Humla', 'Jajarkot', 'Jumla',
    'Kalikot', 'Mugu', 'Rukum West', 'Salyan',
  ],
  sudurpashchim: [
    'Kailali', 'Kanchanpur', 'Achham', 'Baitadi', 'Bajhang', 'Bajura',
    'Dadeldhura', 'Darchula', 'Doti',
  ],
}

export const GENDER_OPTIONS: SelectOption[] = [
  { value: '', label: 'Not specified' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
]

export const LANGUAGE_OPTIONS: SelectOption[] = [
  { value: 'en', label: 'English' },
  { value: 'ne', label: 'Nepali (नेपाली)' },
]

export const TIMEZONE_OPTIONS: SelectOption[] = [
  { value: 'Asia/Kathmandu', label: 'Asia/Kathmandu (NPT +05:45)' },
  { value: 'UTC', label: 'UTC (+00:00)' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST +05:30)' },
]
