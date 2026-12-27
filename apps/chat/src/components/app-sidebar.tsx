import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@uzh-bf/design-system'
import { Plus } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type * as React from 'react'
import { twMerge } from 'tailwind-merge'
import { ParticipantDataUseSettings } from '@/src/components/ParticipantDataUse'
import { useChatStore } from '@/src/stores/chatStore'
import { useSettingsStore } from '@/src/stores/settingsStore'
import { useChatUi } from './chat-ui-context'
import { CreditsFooter } from './credits-footer'
import { ModeSwitcher } from './mode-switcher'
import { SettingsPanel } from './settings-panel'
import { ThreadList } from './thread-list'
import { toolbarIconButtonClassName } from './ui/toolbar-icon-button'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const t = useTranslations()
  const { chatbotId } = useParams<{ chatbotId: string }>()
  const router = useRouter()
  const { createThread, participationRequired } = useChatStore()
  const authMode = useSettingsStore((s) => s.authMode)
  const { setOpenMobile } = useSidebar()
  const { assessment, compact, headerless } = useChatUi()

  const handleNewThread = async () => {
    if (participationRequired) return
    try {
      const threadId = await createThread(chatbotId)
      router.push(`/${chatbotId}/threads/${threadId}`)
      setOpenMobile(false)
    } catch {
      /* handled centrally */
    }
  }

  return (
    <Sidebar {...props}>
      <SidebarHeader className="px-3 py-1.5">
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex min-w-0 items-center gap-1">
              {/* A framed chat has no header bar, so the mode menu moves here,
                  next to the conversations it applies to. */}
              {headerless ? (
                <ModeSwitcher className="min-w-0 flex-1" fullWidth />
              ) : null}
              {/* Name lives in the persistent top header now (assistant.tsx
                  SidebarMain) — showing it again here while the sidebar is
                  open would just duplicate it. */}
              {authMode === 'anonymous' && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      tabIndex={0}
                      data-cy="chat-guest-account"
                      className="ml-2 inline-flex shrink-0 items-center rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-700"
                    >
                      {t('chat.sidebar.guestLabel')}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    {t('chat.sidebar.guestAccountHint')}
                  </TooltipContent>
                </Tooltip>
              )}
              {!assessment && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      data-cy="chat-new-thread-button"
                      onClick={handleNewThread}
                      disabled={participationRequired}
                      className={twMerge(toolbarIconButtonClassName, 'ml-auto')}
                    >
                      <Plus className="size-4" />
                      <span className="sr-only">
                        {t('chat.sidebar.newChat')}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t('chat.sidebar.newChat')}</TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  {/* The design-system trigger ships a hardcoded English
                      "Toggle Sidebar" sr-only label; an explicit aria-label
                      wins over it so screen readers follow the UI locale. */}
                  <SidebarTrigger
                    className={toolbarIconButtonClassName}
                    aria-label={t('chat.sidebar.closeSidebar')}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {t('chat.sidebar.closeSidebar')}
                </TooltipContent>
              </Tooltip>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {!assessment && (
          <>
            <p className="text-foreground px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide">
              {t('chat.sidebar.conversationsLabel')}
            </p>
            <ThreadList />
          </>
        )}
      </SidebarContent>

      <SidebarRail aria-label={t('chat.sidebar.toggleSidebar')} />
      <SidebarFooter className="p-0">
        <ParticipantDataUseSettings chatbotId={chatbotId} />
        <SettingsPanel />
        <CreditsFooter />
        {compact ? (
          // A framed chat is short, so the sidebar's height goes to the
          // conversation history: logo and legal line share one small row.
          <div
            data-cy="chat-sidebar-legal"
            className="flex items-center gap-2 border-t px-3 py-1"
          >
            <Link
              href="https://www.klicker.uzh.ch"
              target="_blank"
              className="focus-visible:ring-ring inline-flex h-6 shrink-0 items-center rounded-sm focus-visible:outline-none focus-visible:ring-1"
            >
              <Image
                src="/KlickerLogo.png"
                alt={t('chat.sidebar.logoAlt')}
                width={120}
                height={60}
                unoptimized
                className="h-4 w-auto object-contain"
              />
              <span className="sr-only">{t('chat.common.opensInNewTab')}</span>
            </Link>
            <p className="text-muted-foreground min-w-0 text-[10px] leading-tight">
              {t('chat.sidebar.copyright', {
                year: String(new Date().getFullYear()),
              })}
            </p>
          </div>
        ) : (
          <>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" asChild>
                  <Link
                    href="https://www.klicker.uzh.ch"
                    target="_blank"
                    className="flex items-center justify-center"
                  >
                    <Image
                      src="/KlickerLogo.png"
                      alt={t('chat.sidebar.logoAlt')}
                      width={120}
                      height={60}
                      unoptimized
                      className="h-6 w-auto object-contain md:h-8"
                    />
                    {/* The link leaves the app in a new tab; nothing but the
                        accessible name can carry that hint here. */}
                    <span className="sr-only">
                      {t('chat.common.opensInNewTab')}
                    </span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
            {/* Legal line of the standalone chat view, which renders no footer
                band of its own; embedded mode shows neither this sidebar nor a
                footer. */}
            <p className="text-muted-foreground px-3 pb-2 text-center text-xs">
              {t('chat.sidebar.copyright', {
                year: String(new Date().getFullYear()),
              })}
            </p>
          </>
        )}
      </SidebarFooter>
    </Sidebar>
  )
}
