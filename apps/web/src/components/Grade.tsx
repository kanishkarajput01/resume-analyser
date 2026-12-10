import { tierFor } from '@/lib/grade'
import styles from './Grade.module.scss'

/** Square letter-grade badge (S–F) for a 1–10 rating. */
export function Grade({ rating, size = 'md' }: { rating: number; size?: 'sm' | 'md' | 'lg' }) {
  const tier = tierFor(rating)
  return (
    <span className={styles.grade} data-tier={tier} data-size={size} aria-label={`Grade ${tier}`}>
      {tier}
    </span>
  )
}
