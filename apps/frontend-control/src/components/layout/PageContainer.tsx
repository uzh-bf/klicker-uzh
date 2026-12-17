import { twMerge } from 'tailwind-merge'

// Content column: 16px inset on phones, 24px from 720px, capped at 1040px.
function PageContainer({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={twMerge(
        'mx-auto w-full max-w-[1040px] pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] [overflow-wrap:anywhere] min-[720px]:pl-[max(24px,env(safe-area-inset-left))] min-[720px]:pr-[max(24px,env(safe-area-inset-right))]',
        className
      )}
    >
      {children}
    </div>
  )
}

export default PageContainer
