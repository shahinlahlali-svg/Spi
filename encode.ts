/**
 * SpinAvis — encode/decode business data into a URL-safe base64 string.
 * This allows all data to live inside the QR code URL itself — no server needed.
 *
 * We strip heavy fields (photos) from the encoded payload to keep the URL short.
 * Only what the customer needs to see is encoded.
 */

import type { Business } from './store'

export interface PublicBusinessPayload {
  name: string
  category: string
  slogan: string
  primaryColor: string
  logoUrl: string          // kept — usually small or empty
  promoText: string
  fontSize: string
  googleReviewLink: string
  prizes: { label: string; color: string; emoji: string }[]
  socialLinks: { instagram?: string; facebook?: string; tiktok?: string; website?: string }
}

/** Strip heavy fields, return lean payload */
export function toPublicPayload(b: Business): PublicBusinessPayload {
  return {
    name: b.name,
    category: b.category,
    slogan: b.slogan,
    primaryColor: b.primaryColor,
    logoUrl: b.logoUrl,          // base64 logos can be large; if > 200 chars, omit
    promoText: b.promoText,
    fontSize: b.fontSize,
    googleReviewLink: b.googleReviewLink,
    prizes: b.prizes.map(p => ({ label: p.label, color: p.color, emoji: p.emoji })),
    socialLinks: b.socialLinks,
  }
}

/** Encode payload to URL-safe base64 */
export function encodePayload(payload: PublicBusinessPayload): string {
  try {
    const json = JSON.stringify(payload)
    // btoa only works with latin-1; use encodeURIComponent to handle unicode
    const encoded = btoa(encodeURIComponent(json).replace(/%([0-9A-F]{2})/g,
      (_, p1) => String.fromCharCode(parseInt(p1, 16))))
    // Make URL-safe
    return encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
  } catch {
    return ''
  }
}

/** Decode URL-safe base64 back to payload */
export function decodePayload(encoded: string): PublicBusinessPayload | null {
  try {
    console.log('[v0] Decoding - input length:', encoded.length)
    // Restore standard base64
    let b64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    while (b64.length % 4) b64 += '='
    console.log('[v0] Decoding - restored b64 length:', b64.length)
    
    const json = decodeURIComponent(
      atob(b64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
    )
    console.log('[v0] Decoding - JSON length:', json.length, 'preview:', json.slice(0, 100))
    
    const payload = JSON.parse(json) as PublicBusinessPayload
    console.log('[v0] Decoding - SUCCESS, business name:', payload.name)
    return payload
  } catch (err) {
    console.error('[v0] Decoding - FAILED:', err)
    return null
  }
}

/** Build the full QR URL for a given business */
export function buildQrUrl(business: Business, origin: string): string {
  const slug = business.slug
  const payload = toPublicPayload(business)
  
  // Aggressive size reduction for QR code compatibility
  // 1. Strip logo if base64 (data:image)
  if (payload.logoUrl && payload.logoUrl.startsWith('data:')) {
    payload.logoUrl = ''
  }
  // 2. Trim long texts
  if (payload.slogan && payload.slogan.length > 80) {
    payload.slogan = payload.slogan.slice(0, 80) + '...'
  }
  if (payload.promoText && payload.promoText.length > 100) {
    payload.promoText = payload.promoText.slice(0, 100) + '...'
  }
  // 3. Limit prizes to 6 max
  if (payload.prizes.length > 6) {
    payload.prizes = payload.prizes.slice(0, 6)
  }
  
  const encoded = encodePayload(payload)
  if (!encoded) {
    console.error('[v0] buildQrUrl - encoding failed')
    return `${origin}/r/${slug}`
  }
  
  const fullUrl = `${origin}/r/${slug}?d=${encoded}`
  console.log('[v0] QR URL length:', fullUrl.length, 'chars')
  console.log('[v0] QR URL encoded param length:', encoded.length, 'chars')
  
  // Test decode immediately to verify it works
  const testDecode = decodePayload(encoded)
  if (!testDecode) {
    console.error('[v0] buildQrUrl - DECODE TEST FAILED! URL will not work!')
  } else {
    console.log('[v0] buildQrUrl - decode test OK, business:', testDecode.name)
  }
  
  // If URL is too long (>800 chars), QR might fail to scan
  if (fullUrl.length > 800) {
    console.warn('[v0] QR URL too long, might be hard to scan')
  }
  
  return fullUrl
}
