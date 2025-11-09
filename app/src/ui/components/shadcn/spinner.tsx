import { LoaderCircleIcon, type LucideProps } from 'lucide-react'
import { cn } from '@/ui/utils'

export const Spinner = ({ className, ...props }: LucideProps) => (
  <LoaderCircleIcon 
    className={cn('animate-spin', className)} 
    {...props} 
  />
)

