import { LoaderCircle, type LucideProps } from 'lucide-react'
import { cn } from '@/ui/utils'

export const Spinner = ({ className, ...props }: LucideProps) => (
  <LoaderCircle
    className={cn('animate-spin', className)}
    {...props}
  />
)

