export type LanguageCode = 'en' | 'ha'

export type LanguageOption = {
  code: LanguageCode
  label: string
  nativeLabel: string
  short: string
}

export const LANGUAGES: readonly LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', short: 'EN' },
  { code: 'ha', label: 'Hausa', nativeLabel: 'Hausa', short: 'HA' },
] as const
