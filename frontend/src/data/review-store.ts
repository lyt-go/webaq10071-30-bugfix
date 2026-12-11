import { REVIEW_STORAGE_KEY, type ReleaseReview, type ReviewStoreState } from '@/domain/review'
import { SEED_REVIEWS } from './review-seed'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function readStore(): ReviewStoreState {
  const fallback: ReviewStoreState = { reviews: clone(SEED_REVIEWS) }
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback
  }
  const raw = window.localStorage.getItem(REVIEW_STORAGE_KEY)
  if (!raw) {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as ReviewStoreState
    if (!parsed || !Array.isArray(parsed.reviews)) {
      window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback))
      return fallback
    }
    return parsed
  } catch {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(fallback))
    return fallback
  }
}

let cache: ReviewStoreState | null = null

export function allReviews(): ReleaseReview[] {
  if (cache === null) {
    cache = readStore()
  }
  return cache.reviews
}

export function getReview(id: number): ReleaseReview | undefined {
  return allReviews().find((review) => review.id === id)
}

export function saveReviews(reviews: ReleaseReview[]): void {
  const next: ReviewStoreState = { reviews }
  cache = next
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(next))
  }
}

export function upsertReview(review: ReleaseReview): void {
  const reviews = allReviews()
  const index = reviews.findIndex((item) => item.id === review.id)
  const next = [...reviews]
  if (index >= 0) {
    next[index] = clone(review)
  } else {
    next.push(clone(review))
  }
  saveReviews(next)
}

export function resetReviews(): ReleaseReview[] {
  const seed = clone(SEED_REVIEWS)
  saveReviews(seed)
  return seed
}

export function reviewStorageKey(): string {
  return REVIEW_STORAGE_KEY
}
