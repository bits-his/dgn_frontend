import { useState } from 'react'
import { Globe } from 'lucide-react'
import { PageLayout } from '@/components/PageLayout'
import { SecuritySettings } from '@/components/SecuritySettings'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useLanguage } from '@/i18n/LanguageContext'
import type { LanguageCode } from '@/i18n/languages'

export function AccountSecurityPage() {
  const { language, setLanguage, languages, t } = useLanguage()
  const [savedMsg, setSavedMsg] = useState('')

  const handleChange = (code: string) => {
    const next = languages.find((l) => l.code === code)
    if (!next) return
    setLanguage(next.code as LanguageCode)
    setSavedMsg(next.code)
  }

  return (
    <PageLayout
      title={t('Security')}
      description={t('Manage two-factor sign-in, password, active devices, and recent account activity.')}
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700">
                <Globe className="size-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">{t('Language')}</h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {t('Choose your preferred display language on this device.')}
                </p>
                {savedMsg && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700">
                    {t('Language updated to {language}.', {
                      language: languages.find((l) => l.code === savedMsg)?.nativeLabel || savedMsg,
                    })}
                  </p>
                )}
              </div>
            </div>

            <div className="w-full sm:w-44 shrink-0">
              <Select value={language} onValueChange={handleChange}>
                <SelectTrigger
                  aria-label={t('Display language')}
                  className="h-9 rounded-lg border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-900 shadow-none"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languages.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      {lang.nativeLabel}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <SecuritySettings />
      </div>
    </PageLayout>
  )
}
